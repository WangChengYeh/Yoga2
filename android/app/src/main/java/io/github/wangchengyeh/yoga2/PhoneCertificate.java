package io.github.wangchengyeh.yoga2;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.math.BigInteger;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.security.PrivateKey;
import java.security.PublicKey;
import java.security.SecureRandom;
import java.security.Signature;
import java.security.cert.Certificate;
import java.security.cert.CertificateFactory;
import java.security.cert.X509Certificate;
import java.security.spec.ECGenParameterSpec;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.Base64;
import javax.net.ssl.KeyManagerFactory;
import javax.net.ssl.SSLContext;

/** The phone's own certificates for 「讓 AI 操作」 on the Wi-Fi (docs/REMOTE.md), no domain needed: one that signs, which the person's computer trusts once,
 *  and one it signs for the address the phone has now. The same as the iPhone's (ios/Yoga2/PhoneCertificate.swift). The signing one can vouch for no
 *  website: every DNS name is excluded in it, and it can make no other that signs. Plain Java, run by tests/java/RemoteServerTest.java; where the
 *  signing key lives (AndroidKeyStore) is RemoteBridge's. */
final class PhoneCertificate {
    private PhoneCertificate() { }
    static final String NAME = "Yoga 3D City phone";
    private static final int CA_DAYS = 3650, DAYS = 365;

    /** The one that signs: ten years, made once. */
    static X509Certificate authority(PublicKey key, PrivateKey signs) throws GeneralSecurityException {
        return signed(NAME, key, CA_DAYS, NAME, signs, seq(
            extension("551d13", true, seq(tlv(0x01, 0xff), tlv(0x02, 0))),              // basicConstraints: signs, and nothing below it does
            extension("551d0f", true, tlv(0x03, 2, 0x04)),                              // keyUsage: certificates only
            extension("551d0e", false, tlv(0x04, name(key))),                           // subjectKeyIdentifier
            extension("551d1e", true, seq(tlv(0xa1, seq(tlv(0x82)))))));                // nameConstraints: no DNS name at all
    }

    /** The one for an address: a year. */
    static X509Certificate forAddress(byte[] address, PublicKey key, X509Certificate authority, PrivateKey signs) throws GeneralSecurityException {
        return signed(NAME + " " + new RemoteGuard.Net(address, 32).text(), key, DAYS, NAME, signs, seq(
            extension("551d13", true, seq()),                                           // basicConstraints: signs nothing
            extension("551d0f", true, tlv(0x03, 7, 0x80)),                              // keyUsage: digital signature
            extension("551d25", false, seq(tlv(0x06, hex("2b06010505070301")))),        // extKeyUsage: a server
            extension("551d11", false, seq(tlv(0x87, address))),                        // subjectAltName: the address, nothing else
            extension("551d0e", false, tlv(0x04, name(key))),                           // subjectKeyIdentifier
            extension("551d23", false, seq(tlv(0x80, name(authority.getPublicKey())))))); // authorityKeyIdentifier
    }

    /** What the server shows at this address: a new key in memory, its certificate, and the one that signed it. */
    static SSLContext at(byte[] address, X509Certificate authority, PrivateKey signs) throws GeneralSecurityException, java.io.IOException {
        KeyPairGenerator makes = KeyPairGenerator.getInstance("EC"); makes.initialize(new ECGenParameterSpec("secp256r1"));
        KeyPair own = makes.generateKeyPair();
        KeyStore held = KeyStore.getInstance(KeyStore.getDefaultType()); held.load(null, null);
        held.setKeyEntry("phone", own.getPrivate(), new char[0], new Certificate[]{forAddress(address, own.getPublic(), authority, signs), authority});
        KeyManagerFactory keys = KeyManagerFactory.getInstance(KeyManagerFactory.getDefaultAlgorithm()); keys.init(held, new char[0]);
        SSLContext tls = SSLContext.getInstance("TLS"); tls.init(keys.getKeyManagers(), null, null);
        return tls;
    }

    /** As the person's computer takes it (NODE_EXTRA_CA_CERTS, --cacert). */
    static String pem(X509Certificate one) throws GeneralSecurityException {
        return "-----BEGIN CERTIFICATE-----\n" + Base64.getMimeEncoder(64, new byte[]{'\n'}).encodeToString(one.getEncoded()) + "\n-----END CERTIFICATE-----\n";
    }
    static X509Certificate read(InputStream said) throws GeneralSecurityException { return (X509Certificate) CertificateFactory.getInstance("X.509").generateCertificate(said); }

    private static X509Certificate signed(String subject, PublicKey key, int days, String issuer, PrivateKey signs, byte[] extensions) throws GeneralSecurityException {
        byte[] with = seq(tlv(0x06, hex("2a8648ce3d040302"))), number = new byte[16];       // ecdsa-with-SHA256
        new SecureRandom().nextBytes(number); number[0] = (byte) (number[0] & 0x3f | 0x40);  // above 0, always 16 bytes
        Instant now = Instant.now().truncatedTo(ChronoUnit.SECONDS), from = now.minus(1, ChronoUnit.DAYS); // a day back: the computer's clock may be behind
        byte[] body = seq(tlv(0xa0, tlv(0x02, 2)), tlv(0x02, new BigInteger(number).toByteArray()), with, called(issuer), seq(time(from), time(from.plus(days, ChronoUnit.DAYS))), called(subject), key.getEncoded(), tlv(0xa3, extensions));
        Signature sign = Signature.getInstance("SHA256withECDSA"); sign.initSign(signs); sign.update(body);
        return read(new ByteArrayInputStream(seq(body, with, tlv(0x03, join(new byte[1], sign.sign())))));
    }

    // DER (X.690): a tag, how long, what.
    private static byte[] tlv(int tag, byte[]... parts) {
        byte[] what = join(parts); ByteArrayOutputStream out = new ByteArrayOutputStream(); out.write(tag);
        if (what.length < 128) out.write(what.length);
        else if (what.length < 256) { out.write(0x81); out.write(what.length); }
        else { out.write(0x82); out.write(what.length >> 8); out.write(what.length); }
        out.write(what, 0, what.length); return out.toByteArray();
    }
    private static byte[] tlv(int tag, int... few) { byte[] what = new byte[few.length]; for (int i = 0; i < few.length; i++) what[i] = (byte) few[i]; return tlv(tag, new byte[][]{what}); }
    private static byte[] tlv(int tag) { return tlv(tag, new byte[0][]); }
    private static byte[] seq(byte[]... parts) { return tlv(0x30, parts); }
    private static byte[] join(byte[]... parts) { ByteArrayOutputStream all = new ByteArrayOutputStream(); for (byte[] part : parts) all.write(part, 0, part.length); return all.toByteArray(); }
    private static byte[] hex(String text) { byte[] out = new byte[text.length() / 2]; for (int i = 0; i < out.length; i++) out[i] = (byte) Integer.parseInt(text.substring(2 * i, 2 * i + 2), 16); return out; }
    private static byte[] extension(String id, boolean critical, byte[] value) { return critical ? seq(tlv(0x06, hex(id)), tlv(0x01, 0xff), tlv(0x04, value)) : seq(tlv(0x06, hex(id)), tlv(0x04, value)); }
    private static byte[] called(String name) { return seq(tlv(0x31, seq(tlv(0x06, hex("550403")), tlv(0x0c, name.getBytes(StandardCharsets.UTF_8))))); }
    /** Two digits for the year up to 2049, four after (RFC 5280, 4.1.2.5). */
    private static byte[] time(Instant at) {
        boolean two = at.atZone(ZoneOffset.UTC).getYear() < 2050;
        return tlv(two ? 0x17 : 0x18, DateTimeFormatter.ofPattern(two ? "yyMMddHHmmss'Z'" : "yyyyMMddHHmmss'Z'", java.util.Locale.ROOT).withZone(ZoneOffset.UTC).format(at).getBytes(StandardCharsets.US_ASCII));
    }
    /** A key's name in a certificate: SHA-1 of its point (RFC 5280, 4.2.1.2; a name, no protection). The point is the last 65 bytes of a P-256 key. */
    private static byte[] name(PublicKey key) throws GeneralSecurityException {
        byte[] all = key.getEncoded(); return MessageDigest.getInstance("SHA-1").digest(java.util.Arrays.copyOfRange(all, all.length - 65, all.length));
    }
}
