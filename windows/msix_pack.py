#!/usr/bin/env python3
"""Pack a folder into an unsigned MSIX, the same layout makeappx.exe writes, so the
Windows app can be packed on a Mac or Linux machine (makeappx only runs on Windows).

    python3 windows/msix_pack.py <layout folder with AppxManifest.xml> <out.msix>

The MSIX is a ZIP64 file:
  - every payload file, then AppxBlockMap.xml, then [Content_Types].xml;
  - each file is deflated in 64 KiB blocks (a full flush after each block, so every block
    can be read on its own); AppxBlockMap.xml has the SHA-256 of each uncompressed block
    and its compressed size, which Windows checks when it installs the package;
  - local headers use a data descriptor (sizes after the data), the central directory
    carries the ZIP64 sizes and offsets, like makeappx's output.
Unsigned: the Microsoft Store signs it.
"""
import base64
import hashlib
import os
import struct
import sys
import time
import zlib
from xml.sax.saxutils import quoteattr

BLOCK = 64 * 1024
CONTENT_TYPES = {
    "dll": "application/x-msdownload", "exe": "application/x-msdownload", "xml": "text/xml",
    "svg": "image/svg+xml", "txt": "text/plain", "json": "application/json", "css": "text/css",
    "png": "image/png", "ico": "image/vnd.microsoft.icon", "js": "application/x-javascript",
    "html": "text/html",
}
# Characters a ZIP item name may keep as they are (others are %-encoded, as in OPC).
SAFE = set("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~/!$&'()*+,;=:@")


def zip_name(rel):
    return "".join(c if c in SAFE else "".join(f"%{b:02X}" for b in c.encode()) for c in rel)


def dos_time(t):
    lt = time.localtime(t)
    return ((lt.tm_hour << 11) | (lt.tm_min << 5) | (lt.tm_sec // 2),
            ((lt.tm_year - 1980) << 9) | (lt.tm_mon << 5) | lt.tm_mday)


class Writer:
    def __init__(self, path):
        self.f = open(path, "wb")
        self.entries = []  # (name bytes, method, crc, csize, usize, offset, time, date)
        self.t, self.d = dos_time(time.time())

    def add(self, name, data):
        """Writes one entry; returns (local header size, [(hash, compressed size)])."""
        nb = name.encode()
        offset = self.f.tell()
        method = 8 if data else 0
        self.f.write(struct.pack("<IHHHHHIIIHH", 0x04034B50, 45, 0x8, method, self.t, self.d, 0, 0, 0, len(nb), 0))
        self.f.write(nb)
        blocks, csize = [], 0
        comp = zlib.compressobj(6, zlib.DEFLATED, -15)
        for i in range(0, len(data), BLOCK):
            chunk = data[i:i + BLOCK]
            last = i + BLOCK >= len(data)
            out = comp.compress(chunk) + comp.flush(zlib.Z_FINISH if last else zlib.Z_FULL_FLUSH)
            self.f.write(out)
            csize += len(out)
            blocks.append((base64.b64encode(hashlib.sha256(chunk).digest()).decode(), len(out)))
        crc = zlib.crc32(data) & 0xFFFFFFFF
        self.f.write(struct.pack("<IIQQ", 0x08074B50, crc, csize, len(data)))
        self.entries.append((nb, method, crc, csize, len(data), offset))
        return 30 + len(nb), blocks

    def close(self):
        cd_start = self.f.tell()
        for nb, method, crc, csize, usize, offset in self.entries:
            extra = struct.pack("<HHQQQ", 0x0001, 24, usize, csize, offset)
            self.f.write(struct.pack("<IHHHHHHIIIHHHHHII", 0x02014B50, 45, 45, 0x8, method, self.t, self.d,
                                     crc, 0xFFFFFFFF, 0xFFFFFFFF, len(nb), len(extra), 0, 0, 0, 0, 0xFFFFFFFF))
            self.f.write(nb + extra)
        cd_size = self.f.tell() - cd_start
        z64 = self.f.tell()
        n = len(self.entries)
        self.f.write(struct.pack("<IQHHIIQQQQ", 0x06064B50, 44, 45, 45, 0, 0, n, n, cd_size, cd_start))
        self.f.write(struct.pack("<IIQI", 0x07064B50, 0, z64, 1))
        self.f.write(struct.pack("<IHHHHIIH", 0x06054B50, 0xFFFF, 0xFFFF, 0xFFFF, 0xFFFF, 0xFFFFFFFF, 0xFFFFFFFF, 0))
        self.f.close()


def pack(layout, out):
    files = []
    for root, dirs, names in os.walk(layout):
        dirs.sort()
        for n in sorted(names):
            rel = os.path.relpath(os.path.join(root, n), layout).replace(os.sep, "/")
            if rel not in ("AppxBlockMap.xml", "[Content_Types].xml", "AppxSignature.p7x"):
                files.append(rel)
    if "AppxManifest.xml" not in files:
        sys.exit(f"{layout} has no AppxManifest.xml")
    # makeappx puts the manifest after the payload.
    files.remove("AppxManifest.xml")
    files.append("AppxManifest.xml")

    w = Writer(out)
    blockmap = ['<?xml version="1.0" encoding="UTF-8" standalone="no"?>'
                '<BlockMap xmlns="http://schemas.microsoft.com/appx/2010/blockmap" '
                'HashMethod="http://www.w3.org/2001/04/xmlenc#sha256">']
    exts = {}
    for rel in files:
        with open(os.path.join(layout, rel), "rb") as fh:
            data = fh.read()
        lfh, blocks = w.add(zip_name(rel), data)
        attrs = f'Name={quoteattr(rel.replace("/", chr(92)))} Size="{len(data)}" LfhSize="{lfh}"'
        if blocks:
            blockmap.append(f"<File {attrs}>" + "".join(f'<Block Hash="{h}" Size="{s}"/>' for h, s in blocks) + "</File>")
        else:
            blockmap.append(f"<File {attrs}/>")
        if rel != "AppxManifest.xml":
            ext = rel.rsplit("/", 1)[-1].rsplit(".", 1)
            exts.setdefault(ext[1].lower() if len(ext) == 2 else None, rel)
    blockmap.append("</BlockMap>")
    w.add("AppxBlockMap.xml", "".join(blockmap).encode())

    types = ['<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">']
    for ext in exts:
        if ext is not None:
            types.append(f'<Default Extension={quoteattr(ext)} ContentType="{CONTENT_TYPES.get(ext, "application/octet-stream")}" />')
    for rel in files:  # files with no extension need their own entry
        base = rel.rsplit("/", 1)[-1]
        if "." not in base:
            types.append(f'<Override PartName={quoteattr("/" + zip_name(rel))} ContentType="application/octet-stream" />')
    types.append('<Override PartName="/AppxManifest.xml" ContentType="application/vnd.ms-appx.manifest+xml" />'
                 '<Override PartName="/AppxBlockMap.xml" ContentType="application/vnd.ms-appx.blockmap+xml" /></Types>')
    w.add("[Content_Types].xml", "".join(types).encode())
    w.close()


def verify(path):
    """Checks a package the way Windows does on install: every block's hash and size in
    AppxBlockMap.xml, read from the ZIP on its own. Returns the number of files checked."""
    import re
    import zipfile
    with zipfile.ZipFile(path) as z, open(path, "rb") as raw:
        bm = z.read("AppxBlockMap.xml").decode()
        infos = {i.filename: i for i in z.infolist()}
        count = 0
        for m in re.finditer(r'<File Name="([^"]*)" Size="(\d+)" LfhSize="(\d+)"(?:/>|>(.*?)</File>)', bm):
            name, size, lfh, inner = m.group(1).replace("\\", "/"), int(m.group(2)), int(m.group(3)), m.group(4) or ""
            info = infos[zip_name(name)]
            raw.seek(info.header_offset)
            head = raw.read(30)
            if 30 + struct.unpack("<HH", head[26:30])[0] + struct.unpack("<HH", head[26:30])[1] != lfh:
                raise ValueError(f"{name}: LfhSize")
            raw.seek(info.header_offset + lfh)
            got = 0
            for h, s in re.findall(r'<Block Hash="([^"]+)"(?: Size="(\d+)")?/>', inner):
                chunk = raw.read(int(s)) if s else raw.read(min(BLOCK, size - got))
                block = zlib.decompressobj(-15).decompress(chunk) if s else chunk
                if base64.b64encode(hashlib.sha256(block).digest()).decode() != h:
                    raise ValueError(f"{name}: block hash")
                got += len(block)
            if got != size or info.file_size != size:
                raise ValueError(f"{name}: size")
            count += 1
        return count


if __name__ == "__main__":
    if len(sys.argv) == 3 and sys.argv[1] == "--verify":
        print(f"{verify(sys.argv[2])} files: every block matches AppxBlockMap.xml")
    elif len(sys.argv) == 3:
        pack(sys.argv[1], sys.argv[2])
    else:
        sys.exit(__doc__)
