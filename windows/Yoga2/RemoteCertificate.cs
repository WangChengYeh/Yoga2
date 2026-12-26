using System;
using System.Net;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;

namespace Yoga2;

/// The certificates the computer makes itself for 「讓 AI 操作」 (docs/REMOTE.md), the same as the phones' (ios/Yoga2/PhoneCertificate.swift): a small authority, made
/// once, and one it signs for the address the computer has now. The authority can vouch for addresses only, never for a name, so who trusts it trusts it for nothing
/// else. Plain .NET, run by windows/Tests/RemoteTest.cs; where the authority's key is kept is RemoteStore's.
static class RemoteCertificate
{
    const string Called = "CN=Yoga 3D City computer", Own = "CN=Yoga 3D City on this device";
    static readonly byte[] NoNames = { 0x30, 6, 0xA1, 4, 0x30, 2, 0x82, 0 }; // name constraints: every DNS name is shut out
    public const int Lasts = 365, Renewed = 30; // days; a new one is made that long before its end

    public static ECDsa NewKey() => ECDsa.Create(ECCurve.NamedCurves.nistP256);

    public static X509Certificate2 Authority(ECDsa key)
    {
        var ask = new CertificateRequest(Called, key, HashAlgorithmName.SHA256);
        ask.CertificateExtensions.Add(new X509BasicConstraintsExtension(true, true, 0, true));
        ask.CertificateExtensions.Add(new X509KeyUsageExtension(X509KeyUsageFlags.KeyCertSign, true));
        ask.CertificateExtensions.Add(new X509Extension("2.5.29.30", NoNames, true));
        ask.CertificateExtensions.Add(new X509SubjectKeyIdentifierExtension(ask.PublicKey, false));
        return Sign(ask, new X500DistinguishedName(Called), key, 3650);
    }

    /// For this address, with its own new key in it, as SslStream wants it.
    public static X509Certificate2 Server(byte[] address, X509Certificate2 authority, ECDsa authorityKey)
    {
        using var key = NewKey();
        var ask = new CertificateRequest(Own, key, HashAlgorithmName.SHA256);
        var at = new SubjectAlternativeNameBuilder(); at.AddIpAddress(new IPAddress(address));
        ask.CertificateExtensions.Add(new X509BasicConstraintsExtension(false, false, 0, true));
        ask.CertificateExtensions.Add(new X509KeyUsageExtension(X509KeyUsageFlags.DigitalSignature, true));
        ask.CertificateExtensions.Add(new X509EnhancedKeyUsageExtension(new OidCollection { new Oid("1.3.6.1.5.5.7.3.1") }, false));
        ask.CertificateExtensions.Add(at.Build());
        ask.CertificateExtensions.Add(X509AuthorityKeyIdentifierExtension.CreateFromCertificate(authority, true, false));
        using var made = Sign(ask, authority.SubjectName, authorityKey, Lasts);
        var whole = made.CopyWithPrivateKey(key);
        if (!OperatingSystem.IsWindows()) return whole;
        // Windows' TLS runs in another process and cannot use a key that is in this one's memory alone. Read back in, Windows keeps the key among this user's own, encrypted
        // for them, until the certificate is disposed of.
        using (whole) return new X509Certificate2(whole.Export(X509ContentType.Pfx), (string?)null, X509KeyStorageFlags.DefaultKeySet);
    }

    static X509Certificate2 Sign(CertificateRequest ask, X500DistinguishedName maker, ECDsa key, int days)
    {
        byte[] serial = RandomNumberGenerator.GetBytes(16); serial[0] = (byte)(serial[0] & 0x7F | 1);
        var from = DateTimeOffset.UtcNow.AddDays(-1);
        return ask.Create(maker, X509SignatureGenerator.CreateForECDsa(key), from, from.AddDays(days), serial);
    }
}
