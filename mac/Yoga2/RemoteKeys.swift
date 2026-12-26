import Foundation
import Security

/// What the Mac app keeps for 「讓 AI 操作」 (issue 2783, docs/REMOTE.md): the key for the AI, and the authority that signs the certificate.
///
/// In files in the app's own sandbox folder, not in the keychain. The keychain that needs no password (the iPhone's kind) is only for apps signed with a developer
/// team's entitlements, and the released app is signed ad hoc; in the login keychain every new build is another app to macOS, which then asks for the person's password. The
/// sandbox folder is this app's: macOS 14 and newer asks the person before another app may read in it. Beside that the folder and the files are this user's alone, and
/// go into no backup. What lies there opens only this app's own switch, and the authority can vouch for addresses, never for a name.
enum RemoteFiles {
    static var folder: URL = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("remote")
    static func read(_ name: String) -> Data? { try? Data(contentsOf: folder.appendingPathComponent(name)) }
    static func write(_ name: String, _ data: Data) -> Bool {
        let files = FileManager.default
        try? files.createDirectory(at: folder, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
        var kept = folder, never = URLResourceValues(); never.isExcludedFromBackup = true; try? kept.setResourceValues(never)
        let file = folder.appendingPathComponent(name); try? files.removeItem(at: file) // its rights are given as it is made, never after
        return files.createFile(atPath: file.path, contents: data, attributes: [.posixPermissions: 0o600])
    }
    static func remove(_ name: String) { try? FileManager.default.removeItem(at: folder.appendingPathComponent(name)) }
}

/// The key the AI is given: made on this Mac, on this Mac only, never in a log.
enum RemoteKey {
    private static let file = "key", lock = NSLock()
    private static var kept: String?
    static var current: String {
        lock.lock(); defer { lock.unlock() }
        if let kept { return kept }
        if let data = RemoteFiles.read(file), data.count == 26 { kept = String(decoding: data, as: UTF8.self); return kept! }
        let key = RemoteGuard.newKey(); _ = RemoteFiles.write(file, Data(key.utf8)); kept = key; return key
    }
    /// The next one asked for is new.
    static func forget() { lock.lock(); kept = nil; RemoteFiles.remove(file); lock.unlock() }
}

/// The certificates of PhoneCertificate on a Mac. The authority is made once and kept, so the AI's side trusts once; the server's own key is in memory only, and is
/// made again each time the app opens or an address changes.
enum RemoteCertificate {
    private static let called = "Yoga 3D City computer", keyFile = "authority.key", madeFile = "authority.cer", lock = NSLock()
    private static let kind: [String: Any] = [kSecAttrKeyType as String: kSecAttrKeyTypeECSECPrimeRandom, kSecAttrKeySizeInBits as String: 256]
    private static var above: (SecKey, Data)?
    private static func newKey() -> SecKey? { SecKeyCreateRandomKey(kind.merging([kSecPrivateKeyAttrs as String: [kSecAttrIsPermanent as String: false]]) { $1 } as CFDictionary, nil) }

    private static func authority() -> (SecKey, Data)? {
        if let above { return above }
        if let secret = RemoteFiles.read(keyFile), let data = RemoteFiles.read(madeFile), let certificate = SecCertificateCreateWithData(nil, data as CFData),
           let key = SecKeyCreateWithData(secret as CFData, kind.merging([kSecAttrKeyClass as String: kSecAttrKeyClassPrivate]) { $1 } as CFDictionary, nil),
           let its = SecCertificateCopyKey(certificate).flatMap({ SecKeyCopyExternalRepresentation($0, nil) as Data? }), let point = PhoneCertificate.publicBytes(key), [UInt8](its) == point { above = (key, data); return above }
        guard let key = newKey(), let secret = SecKeyCopyExternalRepresentation(key, nil) as Data?, let data = PhoneCertificate.authority(key, called: called),
              RemoteFiles.write(keyFile, secret), RemoteFiles.write(madeFile, data) else { return nil }
        above = (key, data); return above
    }
    /// What the AI's side is told to trust. No secret: it opens nothing.
    static var authorityPEM: String { lock.lock(); defer { lock.unlock() }; return authority().map { PhoneCertificate.pem($0.1) } ?? "" }

    /// The server's key and certificate for this address, as the network wants them.
    static func identity(for address: [UInt8]) -> sec_identity_t? {
        lock.lock(); defer { lock.unlock() }
        guard let (maker, authority) = authority(), let key = newKey(), let data = PhoneCertificate.server(key, address: address, authority: maker, called: called),
              let certificate = SecCertificateCreateWithData(nil, data as CFData), let above = SecCertificateCreateWithData(nil, authority as CFData),
              let one = SecIdentityCreate(nil, certificate, key), let identity = sec_identity_create_with_certificates(one, [above] as CFArray) else { return nil }
        return identity
    }
}
