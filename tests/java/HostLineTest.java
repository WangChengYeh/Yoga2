package io.github.wangchengyeh.yoga2;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;
import java.util.concurrent.*;

/** issue 2338: the phone's end of the line to the host (HostLine.java), against a host that does what one may do to it. */
public final class HostLineTest {
    interface Host { void with(DataInputStream in, OutputStream out, String head) throws Exception; }
    static String accept(String head) throws Exception {
        String key = head.split("Sec-WebSocket-Key: ")[1].split("\r\n")[0];
        return Base64.getEncoder().encodeToString(MessageDigest.getInstance("SHA-1").digest((key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").getBytes(StandardCharsets.UTF_8)));
    }
    static void yes(OutputStream out, String accept) throws IOException { out.write(("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nSec-WebSocket-Accept: " + accept + "\r\n\r\n").getBytes(StandardCharsets.UTF_8)); }
    static void say(OutputStream out, int first, byte[] data) throws IOException {
        ByteArrayOutputStream all = new ByteArrayOutputStream(); all.write(first);
        if (data.length < 126) all.write(data.length); else if (data.length < 65536) { all.write(126); all.write(data.length >> 8); all.write(data.length); } else { all.write(127); for (int s = 56; s >= 0; s -= 8) all.write((int) ((long) data.length >> s)); }
        all.write(data); out.write(all.toByteArray()); out.flush();
    }
    /** One frame of the phone's: its first byte and what it says; it has to be masked. */
    static Object[] heard(DataInputStream in) throws IOException {
        int first = in.readUnsignedByte(), second = in.readUnsignedByte(); is((second & 128) != 0, "the phone masks what it says"); long size = second & 127;
        if (size == 126) size = in.readUnsignedShort(); else if (size == 127) size = in.readLong();
        byte[] mask = new byte[4], data = new byte[(int) size]; in.readFully(mask); in.readFully(data); for (int i = 0; i < data.length; i++) data[i] ^= mask[i & 3];
        return new Object[]{first, new String(data, StandardCharsets.UTF_8)};
    }
    /** The phone hung up: with a goodbye, or the connection thrown away with something unread in it. */
    static boolean left(InputStream in) throws IOException { try { return in.read() < 0; } catch (SocketTimeoutException still) { throw still; } catch (SocketException reset) { return true; } }
    static void is(boolean right, String what) { if (!right) throw new AssertionError(what); }

    static int run(Host host, int quiet, List<String> said, Consumer2 meanwhile) throws Exception { return run(host, quiet, said, meanwhile, false); }
    static int run(Host host, int quiet, List<String> said, Consumer2 meanwhile, boolean relay) throws Exception {
        try (ServerSocket at = new ServerSocket(0, 1, InetAddress.getByName("127.0.0.1"))) {
            FutureTask<Void> other = new FutureTask<>(() -> {
                try (Socket s = at.accept()) {
                    s.setSoTimeout(20_000); DataInputStream in = new DataInputStream(s.getInputStream()); StringBuilder head = new StringBuilder();
                    while (head.indexOf("\r\n\r\n") < 0) head.append((char) in.readUnsignedByte());
                    host.with(in, s.getOutputStream(), head.toString());
                }
                return null;
            });
            new Thread(other).start();
            HostLine line = new HostLine("http://127.0.0.1:" + at.getLocalPort(), quiet, relay);
            if (meanwhile != null) meanwhile.with(line);
            int status = line.run("/api/remote/phone", "a-key-of-sixteen", said::add); other.get(30, TimeUnit.SECONDS); return status;
        }
    }
    interface Consumer2 { void with(HostLine line) throws Exception; }

    public static void main(String[] args) throws Exception {
        List<String> said = Collections.synchronizedList(new ArrayList<>()); String big = "字".repeat(40000); HostLine[] mine = new HostLine[1];
        // Said in pieces, a ping in the middle of them, something long; the phone answers each.
        int status = run((in, out, head) -> {
            is(head.startsWith("GET /api/remote/phone HTTP/1.1\r\n") && head.contains("\r\nAuthorization: Bearer a-key-of-sixteen\r\n") && head.contains("\r\nngrok-skip-browser-warning: 1\r\n"), head);
            yes(out, accept(head)); byte[] word = "慢慢來".getBytes(StandardCharsets.UTF_8);
            say(out, 1, Arrays.copyOf(word, 4)); say(out, 0x89, "x".getBytes()); say(out, 0x80, Arrays.copyOfRange(word, 4, word.length));
            Object[] pong = heard(in); is((int) pong[0] == 0x8a && pong[1].equals("x"), "a ping is answered with what it said");
            say(out, 0x81, big.getBytes(StandardCharsets.UTF_8)); while (said.size() < 2) Thread.sleep(10);
            for (String text : new String[]{"好", big, "z".repeat(300)}) { mine[0].send(text); Object[] got = heard(in); is((int) got[0] == 0x81 && got[1].equals(text), "what it says comes whole"); }
            say(out, 0x88, new byte[]{3, (byte) 232});
        }, 5000, said, line -> mine[0] = line);
        is(status == 101 && said.equals(List.of("慢慢來", big)), "heard " + said.size() + ", " + status);
        try { mine[0].send("too late"); is(false, "sent after the end"); } catch (IOException closed) { /* right */ }

        // Not let in, or not a host at all: nothing is heard.
        for (int no : new int[]{401, 404, 302}) is(run((in, out, head) -> out.write(("HTTP/1.1 " + no + " No\r\nLocation: http://elsewhere/\r\n\r\n").getBytes()), 5000, said, null) == no, "" + no);
        is(run((in, out, head) -> { yes(out, "somebody else's"); say(out, 0x81, "x".getBytes()); }, 5000, said, null) == 0, "the answer to its own key");
        is(run((in, out, head) -> { }, 5000, said, null) == 0, "hung up at once");
        // Against the rules: the line ends there.
        byte[][] wrong = {{(byte) 0x81, (byte) 0x81, 0, 0, 0, 0, 65}, {(byte) 0xc1, 1, 65}, {(byte) 0x83, 1, 65}, {(byte) 0x81, 127, 0, 0, 0, 0, 127, 0, 0, 0}, {(byte) 0x81, 127, -1, -1, -1, -1, -1, -1, -1, -1}};
        for (byte[] bytes : wrong) is(run((in, out, head) -> { yes(out, accept(head)); out.write(bytes); out.flush(); is(left(in), "the phone hung up"); }, 5000, said, null) == 101, "ended");
        is(said.size() == 2, "none of that was heard");
        // Silent: asked once, and then it is gone; one that answers stays.
        long began = System.nanoTime(); int[] pings = {0};
        run((in, out, head) -> { yes(out, accept(head)); for (int i = 0; i < 2; i++) { is((int) heard(in)[0] == 0x89, "asks whether it is there"); pings[0]++; if (i == 0) say(out, 0x8a, new byte[0]); } is(left(in), "the phone hung up"); }, 200, said, null);
        long took = (System.nanoTime() - began) / 1_000_000; is(pings[0] == 2 && took >= 550, pings[0] + " pings, " + took + " ms");
        // The relay (issue 2808) is asked with a word, which it answers without waking up, and hears nothing of the owner's host.
        run((in, out, head) -> { is(!head.contains("ngrok"), head); yes(out, accept(head)); for (int i = 0; i < 2; i++) { Object[] got = heard(in); is((int) got[0] == 0x81 && got[1].equals("ping"), "the word ping"); if (i == 0) say(out, 0x81, "pong".getBytes()); } is(left(in), "the phone hung up"); }, 200, said, null, true);
        is(said.get(said.size() - 1).equals("pong"), "" + said.size());
        // Hung up from this side, before and during.
        is(run((in, out, head) -> { yes(out, accept(head)); int had = said.size(); say(out, 0x81, "on".getBytes()); while (said.size() == had) Thread.sleep(5); /* it listens by now: hung up before, the call itself had failed */ mine[0].close(); is(left(in), "closed"); }, 5000, said, line -> mine[0] = line) == 101, "closed by us");
        for (String base : new String[]{"http://example.com", "http://127.0.0.1.example.com:80", "ftp://127.0.0.1:1"}) try { new HostLine(base, 1, false); is(false, base); } catch (IllegalArgumentException right) { /* only over TLS */ }
        System.out.println("ok");
    }
}
