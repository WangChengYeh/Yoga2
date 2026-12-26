using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Net.NetworkInformation;
using System.Net.Security;
using System.Net.Sockets;
using System.Security.Authentication;
using System.Security.Cryptography.X509Certificates;
using System.Text;
using System.Threading.Tasks;
using Yoga2;

// Issue 2783: the Windows app's server for 「讓 AI 操作」, opened for real on 127.0.0.1 and connected to over TLS, as an AI's computer that trusts its certificate and no other.
static class RemoteTest
{
    const string Key = "abcdefghjkmnpqrstuvwxyz234";
    static readonly List<string> Heard = new();
    static void Check(bool ok, string what) => RoundGateTest.Check(ok, "issue 2783: " + what);

    static async Task<string> Say(X509Certificate2 trusts, int port, string text, SslProtocols how = SslProtocols.None)
    {
        using var client = new TcpClient(); await client.ConnectAsync("127.0.0.1", port);
        using var wire = new SslStream(client.GetStream());
        var chain = new X509ChainPolicy { TrustMode = X509ChainTrustMode.CustomRootTrust, RevocationMode = X509RevocationMode.NoCheck }; chain.CustomTrustStore.Add(trusts);
        await wire.AuthenticateAsClientAsync(new SslClientAuthenticationOptions { TargetHost = "127.0.0.1", CertificateChainPolicy = chain, EnabledSslProtocols = how });
        var all = new MemoryStream(); var some = new byte[4096];
        try { await wire.WriteAsync(Encoding.UTF8.GetBytes(text)); for (int n; (n = await wire.ReadAsync(some).AsTask().WaitAsync(TimeSpan.FromSeconds(10))) > 0;) all.Write(some, 0, n); } catch (IOException) { /* cut */ }
        return Encoding.UTF8.GetString(all.ToArray());
    }
    static int Status(string answer) => answer.Length == 0 ? 0 : int.Parse(answer.Split(' ')[1]);
    static async Task<bool> Fails(Func<Task> what) { try { await what(); return false; } catch (Exception e) when (e is AuthenticationException or IOException or SocketException) { return true; } }

    public static async Task Run()
    {
        // The certificates: what the phones' say (tests/remote-certificate.test.js).
        using var signs = RemoteCertificate.NewKey(); using var authority = RemoteCertificate.Authority(signs);
        using var mine = RemoteCertificate.Server(new byte[] { 127, 0, 0, 1 }, authority, signs);
        X509BasicConstraintsExtension Basic(X509Certificate2 c) => c.Extensions.OfType<X509BasicConstraintsExtension>().Single();
        Check(Basic(authority) is { CertificateAuthority: true, PathLengthConstraint: 0, Critical: true } && !Basic(mine).CertificateAuthority, "an authority one step above, a server that signs nothing");
        Check(authority.Extensions.Single(e => e.Oid!.Value == "2.5.29.30") is { Critical: true } no && no.RawData.SequenceEqual(new byte[] { 0x30, 6, 0xA1, 4, 0x30, 2, 0x82, 0 }), "it can vouch for no name");
        Check(mine.Extensions.OfType<X509SubjectAlternativeNameExtension>().Single() is var at && at.EnumerateIPAddresses().Single().ToString() == "127.0.0.1" && !at.EnumerateDnsNames().Any(), "for the address and nothing else");
        Check((authority.NotAfter - DateTime.Now).TotalDays > 3600 && (mine.NotAfter - DateTime.Now).TotalDays is > 300 and < 366 && mine.HasPrivateKey, "ten years and one");

        RemoteServer server = null!;
        server = new RemoteServer(() => Key, (n, q, body) =>
        {
            lock (Heard) Heard.Add($"{q.Method} {q.Path} {body}");
            if (q.Path == "/never") return;
            if (q.Path == "/loading") { server.Loading(n); return; }
            server.Give(n, new(200, "application/json", Encoding.UTF8.GetBytes("{\"said\":\"" + body + "\"}"), new Dictionary<string, string> { ["MCP-Protocol-Version"] = "x", ["Bad"] = "a\r\nInjected: 1" }));
        }, TimeSpan.FromSeconds(4));
        Check(server.At.Length == 0 && server.Port("127.0.0.1") == 0, "off until started");
        Check(server.Start(RemotePlace.Itself, mine, 0) && server.At.Single() == "127.0.0.1", "it listens");
        int port = server.Port("127.0.0.1"); string host = $"Host: 127.0.0.1:{port}\r\n", key = $"Authorization: Bearer {Key}\r\n", get = "GET /state HTTP/1.1\r\n";
        string good = await Say(authority, port, "POST /mcp HTTP/1.1\r\n" + host + key + "Content-Length: 6\r\n\r\n你好");
        Check(Status(good) == 200 && good.EndsWith("{\"said\":\"你好\"}") && good.Contains("MCP-Protocol-Version: x") && !good.Contains("Injected"), "let in, and answered by the page");
        Check(Status(await Say(authority, port, "GET /loading HTTP/1.1\r\n" + host + key + "\r\n")) == 503, "the page is loading");
        Check(Status(await Say(authority, port, get + host + key + "\r\n", SslProtocols.Tls12)) == 200, "TLS 1.2");
        lock (Heard) Heard.Clear();

        using (var strange = RemoteCertificate.NewKey()) using (var other = RemoteCertificate.Authority(strange)) Check(await Fails(() => Say(other, port, get + host + key + "\r\n")), "another computer's certificate, of the same name, opens nothing");
        using (var plain = new TcpClient())
        {
            await plain.ConnectAsync("127.0.0.1", port); var wire = plain.GetStream(); await wire.WriteAsync(Encoding.ASCII.GetBytes(get + host + key + "\r\n")); var some = new byte[4096]; int n; try { n = await wire.ReadAsync(some).AsTask().WaitAsync(TimeSpan.FromSeconds(10)); } catch (IOException) { n = 0; }
            Check(!Encoding.ASCII.GetString(some, 0, n).Contains("HTTP/1.1"), "plain http is not answered");
        }
        foreach (var (status, what, text) in new (int, string, string)[]
        {
            (401, "no key", get + host), (401, "empty key", get + host + "Authorization: Bearer \r\n"), (401, "longer key", get + host + $"Authorization: Bearer {Key}x\r\n"), (401, "shorter key", get + host + $"Authorization: Bearer {Key[1..]}\r\n"),
            (401, "no Bearer", get + host + $"Authorization: {Key}\r\n"), (401, "key in the address", $"GET /state?key={Key} HTTP/1.1\r\n" + host), (401, "key before the body", "POST /mcp HTTP/1.1\r\n" + host + "Content-Length: 5000\r\n"),
            (403, "a web page", get + host + key + $"Origin: http://127.0.0.1:{port}\r\n"), (403, "a web page from a file", get + host + key + "Origin: null\r\n"),
            (403, "another name", get + $"Host: evil.example:{port}\r\n" + key), (403, "localhost", get + $"Host: localhost:{port}\r\n" + key), (403, "no Host", get + key), (403, "no port", get + "Host: 127.0.0.1\r\n" + key),
            (400, "two keys", get + host + key + key), (400, "two Hosts", get + host + host + key), (400, "two lengths", get + host + key + "Content-Length: 1\r\nContent-Length: 1\r\n"), (400, "length below 0", get + host + key + "Content-Length: -1\r\n"),
            (413, "body too long", get + host + key + "Content-Length: 65537\r\n"), (413, "far too long", get + host + key + "Content-Length: 99999999999999999999\r\n"), (411, "chunked", get + host + key + "Transfer-Encoding: chunked\r\n"),
            (400, "HTTP/2", "GET /state HTTP/2\r\n" + host + key), (400, "no path", "GET state HTTP/1.1\r\n" + host + key), (400, "no colon", get + host + key + "hello\r\n"), (400, "folded", get + host + key + " more\r\n"), (431, "head too long", get + host + key + "X: " + new string('x', 17000) + "\r\n"),
        })
        {
            string said = await Say(authority, port, text + "\r\n"); Check(Status(said) == status && !said.Contains(Key), $"{what}: {status}");
        }
        Check((await Say(authority, port, get + host + "\r\n")).Contains("WWW-Authenticate: Bearer"), "401 says how");
        Check(Status(await Say(authority, port, "POST /mcp HTTP/1.1\r\n" + host + "Content-Length: 60000\r\n\r\n" + new string('x', 60000))) == 401, "a refusal arrives though a body was sent");
        lock (Heard) Check(Heard.Count == 0, "the page heard of none of them");

        // A page that never answers, one that is replaced, and the switch turned off with a request in the air.
        string never = "GET /never HTTP/1.1\r\n" + host + key + "\r\n";
        Check(Status(await Say(authority, port, never)) == 503, "a page that never answers");
        async Task Asked() { for (int i = 0; i < 400; i++) { lock (Heard) if (Heard.Count > 0) return; await Task.Delay(10); } }
        lock (Heard) Heard.Clear(); var waits = Say(authority, port, never); await Asked(); server.PageGone(); Check(Status(await waits) == 503, "another page");

        // Eight that say nothing: the ninth is closed at once; when their time is up there is room again.
        var idle = new List<TcpClient>(); for (int i = 0; i < 8; i++) { var one = new TcpClient(); await one.ConnectAsync("127.0.0.1", port); idle.Add(one); }
        await Task.Delay(200); Check(await Fails(() => Say(authority, port, get + host + key + "\r\n")), "the ninth");
        await Task.Delay(4500); foreach (var one in idle) one.Dispose();
        Check(Status(await Say(authority, port, get + host + key + "\r\n")) == 200, "room again after their time");

        lock (Heard) Heard.Clear(); var cut = Say(authority, port, never); await Asked(); var clock = Stopwatch.StartNew(); server.Stop();
        string left; try { left = await cut; } catch (Exception e) when (e is IOException or AuthenticationException) { left = ""; }
        Check(Status(left) != 200 && clock.ElapsedMilliseconds < 2000 && server.At.Length == 0, "turned off, an open one is cut at once");
        Check(await Fails(async () => { using var one = new TcpClient(); await one.ConnectAsync("127.0.0.1", port); }), "and nobody comes in");
        Check(server.Start(RemotePlace.Itself, mine, port) && server.Port("127.0.0.1") == port && Status(await Say(authority, port, get + host + key + "\r\n")) == 200, "on again at the same port");
        var second = new RemoteServer(() => Key, (_, _, _) => { }, TimeSpan.FromSeconds(4)); Check(!second.Start(RemotePlace.Itself, mine, port) && second.Start(RemotePlace.Itself, mine, port, 0), "a port that is taken: the next one"); second.Stop();
        // Only who comes in at that address, from its network.
        var home = new RemoteGuard.Net(new byte[] { 192, 168, 1, 5 }, new byte[] { 255, 255, 255, 0 }); byte[] me = home.Address;
        Check(RemoteGuard.OnNetwork(home, me, new byte[] { 192, 168, 1, 77 }) && RemoteGuard.OnNetwork(home, me, me) && !RemoteGuard.OnNetwork(home, me, new byte[] { 192, 168, 2, 77 }) && !RemoteGuard.OnNetwork(home, new byte[] { 10, 0, 0, 1 }, new byte[] { 192, 168, 1, 77 }) && !RemoteGuard.OnNetwork(null, me, me), "the same network and this computer, no other");
        // Another network: that address is left, the computer's own stays open.
        server.Leave("192.168.1.5"); Check(server.At.Length == 1 && Status(await Say(authority, port, get + host + key + "\r\n")) == 200, "the network's address gone, 127.0.0.1 is still there"); server.Leave("127.0.0.1"); Check(server.At.Length == 0, "each can be left");
        server.Stop();

        // Which card: a real one with a way out; never a VPN's or a virtual machine's; with none, the computer itself.
        RemotePlace.Card Card(string name, byte last, bool way, NetworkInterfaceType type = NetworkInterfaceType.Ethernet) => new(name, type, new byte[] { 10, 0, last, 2 }, new byte[] { 255, 255, 255, 0 }, way);
        var wifi = Card("Wi-Fi Intel Wireless", 1, true, NetworkInterfaceType.Wireless80211); var cable = Card("Ethernet Realtek PCIe GbE", 2, true); var vpn = Card("Work VPN TAP-Windows Adapter V9", 3, true); var tunnel = Card("wg0 WireGuard", 4, true, (NetworkInterfaceType)53);
        var wsl = Card("vEthernet (WSL) Hyper-V Virtual Ethernet Adapter", 5, false); var bridge = Card("vEthernet (External) Hyper-V Virtual Ethernet Adapter", 6, true); var box = Card("VirtualBox Host-Only Ethernet Adapter", 7, false); var lone = Card("Ethernet 2 Realtek USB", 8, false);
        var self = new RemotePlace.Card("Ethernet 3 Realtek", NetworkInterfaceType.Ethernet, new byte[] { 169, 254, 3, 4 }, new byte[] { 255, 255, 0, 0 }, false);
        string? Of(byte[]? first, params RemotePlace.Card[] all) => RemotePlace.Choose(all, first)?.Text;
        Check(Of(vpn.Address, vpn, tunnel, wsl, box, self, wifi) == "10.0.1.2" && Of(cable.Address, wifi, cable) == "10.0.2.2" && Of(wifi.Address, cable, wifi) == "10.0.1.2", "Wi-Fi or the cable, the one in use, not a VPN");
        Check(Of(null, wsl, bridge, box) == "10.0.6.2" && Of(null, lone, box) == "10.0.8.2" && Of(null, vpn, tunnel, wsl, box, self) == null && Of(null) == null, "Hyper-V's switch where it holds the card; none: this computer alone");
        Check(RemotePlace.Now() is [var itself, ..] && itself.Text == "127.0.0.1", "this machine itself is always one");

        // What is kept: sealed, the same the next time, new when it cannot be opened.
        string folder = Path.Combine(Path.GetTempPath(), "yoga2-remote-" + Guid.NewGuid().ToString("N"));
        try
        {
            byte[] Turn(byte[] b) => b.Select(x => (byte)(x ^ 0x5A)).ToArray();
            var store = new RemoteStore(folder, Turn, Turn); Check(!store.On, "off at first"); store.On = false; store.ForgetKey(); store.On = true; string first = store.Key; var made = store.Authority;
            Check(RemoteGuard.IsKey(first) && store.Key == first && Directory.GetFiles(folder).All(f => !Encoding.Latin1.GetString(File.ReadAllBytes(f)).Contains(first)) && !File.ReadAllBytes(Path.Combine(folder, "authority")).AsSpan().SequenceEqual(made.Key.ExportPkcs8PrivateKey()), "the key and the private key are not in the files as they are");
            var again = new RemoteStore(folder, Turn, Turn); Check(again.On && again.Key == first && again.Authority.Certificate.RawData.SequenceEqual(made.Certificate.RawData), "the same the next time");
            using (var next = RemoteCertificate.Server(new byte[] { 10, 0, 0, 7 }, again.Authority.Certificate, again.Authority.Key)) Check(next.Issuer == made.Certificate.Subject, "another address, signed by the same");
            again.ForgetKey(); string fresh = again.Key; Check(fresh != first && new RemoteStore(folder, Turn, Turn).Key == fresh, "a new key when asked for");
            var elsewhere = new RemoteStore(folder, Turn, _ => throw new System.Security.Cryptography.CryptographicException()); Check(elsewhere.Key != fresh && !elsewhere.Authority.Certificate.RawData.SequenceEqual(made.Certificate.RawData), "copied to another computer they open nothing");
            again.On = false; Check(!new RemoteStore(folder, Turn, Turn).On, "off stays off");
            Check(Enumerable.Range(0, 200).Select(_ => RemoteGuard.NewKey()).Distinct().Count() == 200, "no key twice");
        }
        finally { if (Directory.Exists(folder)) Directory.Delete(folder, true); }
    }
}
