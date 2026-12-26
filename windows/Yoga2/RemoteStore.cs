using System;
using System.IO;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using System.Text;

namespace Yoga2;

/// What the Windows app keeps for 「讓 AI 操作」 (issue 2783, docs/REMOTE.md), in %LOCALAPPDATA%\Yoga2\remote: that it is on, the key for the AI, and the authority that signs the
/// certificate. The key and the authority's private key are sealed by Windows for this user on this computer (DPAPI: RemoteBridge gives seal and open), so a copy of the file is
/// of no use elsewhere. Nothing here writes a log. Plain .NET, run by windows/Tests/RemoteTest.cs.
sealed class RemoteStore
{
    readonly string folder;
    readonly Func<byte[], byte[]> seal, open;
    readonly object gate = new();
    string? key;
    (X509Certificate2 Certificate, ECDsa Key)? authority;
    public RemoteStore(string folder, Func<byte[], byte[]> seal, Func<byte[], byte[]> open) { this.folder = folder; this.seal = seal; this.open = open; }

    /// The name changes with the words agreed to: whoever had it on before them starts with it off.
    string Wish => Path.Combine(folder, "on." + RemoteGuard.Agreed);
    public bool On
    {
        get => File.Exists(Wish);
        set { if (value) Write(Wish, Array.Empty<byte>()); else Drop("on." + RemoteGuard.Agreed); }
    }

    public string Key
    {
        get
        {
            lock (gate)
            {
                if (key != null) return key;
                if (Read("key") is { } had && Encoding.ASCII.GetString(had) is var text && RemoteGuard.IsKey(text)) return key = text;
                key = RemoteGuard.NewKey(); Keep("key", Encoding.ASCII.GetBytes(key));
                return key;
            }
        }
    }
    /// The next one asked for is new.
    public void ForgetKey() { lock (gate) { key = null; Drop("key"); } }

    /// Made once and kept, so the AI's side trusts once. The two belong together: one without the other, or at its end, and both are made anew.
    public (X509Certificate2 Certificate, ECDsa Key) Authority
    {
        get
        {
            lock (gate)
            {
                if (authority is { } now) return now;
                string file = Path.Combine(folder, "authority.cer");
                if (File.Exists(file) && Read("authority") is { } secret)
                    try
                    {
                        var had = new X509Certificate2(File.ReadAllBytes(file)); var its = ECDsa.Create(); its.ImportPkcs8PrivateKey(secret, out _);
                        using var shown = had.GetECDsaPublicKey();
                        if (shown != null && had.NotAfter > DateTime.Now && shown.ExportSubjectPublicKeyInfo().AsSpan().SequenceEqual(its.ExportSubjectPublicKeyInfo())) { authority = (had, its); return (had, its); }
                    }
                    catch (CryptographicException) { /* not whole: made anew */ }
                var made = RemoteCertificate.NewKey(); var certificate = RemoteCertificate.Authority(made);
                Keep("authority", made.ExportPkcs8PrivateKey()); Write(file, certificate.RawData);
                authority = (certificate, made); return (certificate, made);
            }
        }
    }

    /// null: there is none, or this user cannot open it.
    byte[]? Read(string name) { try { return open(File.ReadAllBytes(Path.Combine(folder, name))); } catch (Exception no) when (no is IOException or UnauthorizedAccessException or CryptographicException) { return null; } }
    void Drop(string name) { string file = Path.Combine(folder, name); if (File.Exists(file)) File.Delete(file); }
    void Keep(string name, byte[] secret) => Write(Path.Combine(folder, name), seal(secret));
    void Write(string file, byte[] data) { Directory.CreateDirectory(folder); File.WriteAllBytes(file, data); }
}
