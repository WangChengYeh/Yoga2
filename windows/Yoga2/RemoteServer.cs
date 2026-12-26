using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Security;
using System.Net.Sockets;
using System.Security.Authentication;
using System.Security.Cryptography.X509Certificates;
using System.Text;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;

namespace Yoga2;

/// The small HTTPS server of 「讓 AI 操作」 (issue 2783, docs/REMOTE.md), the twin of the phones' (RemoteServer.swift, RemoteServer.java): one connection, one request, each through
/// RemoteGuard before the page hears of it. Nothing is said or read outside TLS, 1.2 or newer. It listens at the addresses it is given, no other of the computer's, and
/// needs no administrator. It knows no command: what a request means is the page's. Plain .NET, so the test opens it and connects (windows/Tests/RemoteTest.cs); the
/// switch, the key's place and the page are RemoteBridge's. Nothing here writes a log.
sealed class RemoteServer
{
    public sealed record Answer(int Status, string Type, byte[] Body, IReadOnlyDictionary<string, string>? Headers = null);
    public static readonly int[] Ports = { 47200, 47201, 47202, 47203 };
    const int Together = 8;                       // connections at once
    static readonly Answer IsLoading = Refused(503, "the app is loading; ask again in a few seconds");

    readonly Func<string> key;
    readonly Action<int, RemoteGuard.Request, string> page; // hands a request to the page; its answer comes back by the number
    readonly TimeSpan longest;                    // for one connection
    readonly object gate = new();
    readonly HashSet<Socket> open = new();
    readonly ConcurrentDictionary<int, TaskCompletionSource<Answer>> asked = new();
    int numbers;
    readonly Dictionary<string, TcpListener> listening = new(); // by the address each is for

    public RemoteServer(Func<string> key, Action<int, RemoteGuard.Request, string> page, TimeSpan longest) { this.key = key; this.page = page; this.longest = longest; }

    /// Listens at this address too, on the first free one of the ports, showing this certificate; false when none is free.
    public bool Start(RemoteGuard.Net net, X509Certificate2 certificate, params int[] ports)
    {
        lock (gate)
        {
            Leave(net.Text);
            foreach (int port in ports)
            {
                var one = new TcpListener(new IPAddress(net.Address), port);
                try { one.Start(Together); } catch (SocketException) { one.Stop(); continue; } // taken
                listening[net.Text] = one; _ = Listen(one, net, certificate);
                return true;
            }
            return false;
        }
    }

    /// No more at this address (the network gave another); whoever is being answered at another one is not cut.
    public void Leave(string address) { lock (gate) if (listening.Remove(address, out var one)) one.Stop(); }

    /// Off: no new connection, and those open are cut.
    public void Stop()
    {
        lock (gate)
        {
            foreach (var one in listening.Values) one.Stop();
            listening.Clear();
            foreach (var one in open) one.Dispose();
            PageGone();
        }
    }
    /// The port at this address; 0: not listening there.
    public int Port(string address) { lock (gate) return listening.TryGetValue(address, out var one) ? ((IPEndPoint)one.LocalEndpoint).Port : 0; }
    /// The addresses it listens at.
    public string[] At { get { lock (gate) return listening.Keys.ToArray(); } }

    /// The page's answer to a request; one that came too late, or twice, is nobody's.
    public void Give(int number, Answer answer) { if (asked.TryGetValue(number, out var waits)) waits.TrySetResult(answer); }
    public void Loading(int number) => Give(number, IsLoading);
    /// The page is another one now (a course opened, a reload): what the old one was asked gets no answer from it.
    public void PageGone() { foreach (var waits in asked.Values) waits.TrySetResult(IsLoading); }

    async Task Listen(TcpListener mine, RemoteGuard.Net net, X509Certificate2 certificate)
    {
        while (true)
        {
            Socket socket;
            try { socket = await mine.AcceptSocketAsync().ConfigureAwait(false); }
            catch (Exception over) when (over is SocketException or ObjectDisposedException or InvalidOperationException)
            {
                lock (gate) if (listening.GetValueOrDefault(net.Text) != mine) return;
                await Task.Delay(100).ConfigureAwait(false); continue; // who called was gone before it was answered
            }
            lock (gate)
            {
                if (listening.GetValueOrDefault(net.Text) != mine || open.Count >= Together) { socket.Dispose(); continue; }
                open.Add(socket);
            }
            _ = Task.Run(() => One(socket, net, certificate));
        }
    }

    async Task One(Socket socket, RemoteGuard.Net net, X509Certificate2 certificate)
    {
        using var time = new CancellationTokenSource(longest);
        using var cut = time.Token.Register(socket.Dispose);
        try
        {
            if (socket.LocalEndPoint is not IPEndPoint local || socket.RemoteEndPoint is not IPEndPoint peer || !RemoteGuard.OnNetwork(net, local.Address.GetAddressBytes(), peer.Address.GetAddressBytes())) return;
            socket.NoDelay = true;
            using var wire = new SslStream(new NetworkStream(socket, false));
            await wire.AuthenticateAsServerAsync(new SslServerAuthenticationOptions { ServerCertificate = certificate, EnabledSslProtocols = SslProtocols.Tls12 | SslProtocols.Tls13, AllowRenegotiation = false }, time.Token).ConfigureAwait(false);
            await Talk(wire, $"{net.Text}:{local.Port}", time.Token).ConfigureAwait(false);
        }
        catch (Exception gone) when (gone is IOException or SocketException or ObjectDisposedException or OperationCanceledException or AuthenticationException or InvalidOperationException or System.ComponentModel.Win32Exception) { /* the other end left, does not trust the certificate, spoke plain http, or its time was up */ }
        finally { socket.Dispose(); lock (gate) open.Remove(socket); }
    }

    async Task Talk(SslStream wire, string host, CancellationToken time)
    {
        var had = new List<byte>(); var buffer = new byte[8192]; Answer answer; bool refused = true;
        async Task More() { int n = await wire.ReadAsync(buffer, time).ConfigureAwait(false); if (n == 0) throw new IOException("ended"); had.AddRange(buffer.AsSpan(0, n).ToArray()); }
        try
        {
            int end, from = 0;
            while ((end = End(had, from)) < 0)
            {
                if (had.Count > RemoteGuard.HeadMost) throw new RemoteGuard.Refusal(431, "too much");
                from = Math.Max(0, had.Count - 3); await More().ConfigureAwait(false);
            }
            if (end > RemoteGuard.HeadMost) throw new RemoteGuard.Refusal(431, "too much");
            var request = RemoteGuard.Read(Encoding.UTF8.GetString(had.GetRange(0, end).ToArray()));
            RemoteGuard.Check(request, host, key());   // the key before the body: whoever has none is not listened to
            while (had.Count < end + 4 + request.Length) await More().ConfigureAwait(false);
            refused = false;
            answer = await Ask(request, Encoding.UTF8.GetString(had.GetRange(end + 4, request.Length).ToArray()), time).ConfigureAwait(false);
        }
        catch (RemoteGuard.Refusal no) { answer = Refused(no.Status, no.Message); }
        await Send(wire, answer, time).ConfigureAwait(false);
        if (refused) await Drain(wire, time).ConfigureAwait(false);
    }
    static int End(List<byte> had, int from) { for (int i = from; i + 3 < had.Count; i++) if (had[i] == 13 && had[i + 1] == 10 && had[i + 2] == 13 && had[i + 3] == 10) return i; return -1; }

    async Task<Answer> Ask(RemoteGuard.Request request, string body, CancellationToken time)
    {
        int number = Interlocked.Increment(ref numbers);
        var waits = asked[number] = new(TaskCreationOptions.RunContinuationsAsynchronously);
        try
        {
            page(number, request, body);
            // A little before the connection's own time is up, so that who asked is told.
            return await waits.Task.WaitAsync(longest * .95, time).ConfigureAwait(false);
        }
        catch (TimeoutException) { return IsLoading; }
        finally { asked.TryRemove(number, out _); }
    }

    static Answer Refused(int status, string words) => new(status, "application/json; charset=utf-8", JsonSerializer.SerializeToUtf8Bytes(new { ok = false, error = words }), status == 401 ? new Dictionary<string, string> { ["WWW-Authenticate"] = "Bearer" } : null);

    static async Task Send(SslStream wire, Answer answer, CancellationToken time)
    {
        var head = new StringBuilder($"HTTP/1.1 {answer.Status} {(Enum.IsDefined((HttpStatusCode)answer.Status) ? ((HttpStatusCode)answer.Status).ToString() : "Status")}\r\n");
        void Line(string name, string value) { if (!(name + value).Any(c => c is '\r' or '\n')) head.Append(name).Append(": ").Append(value).Append("\r\n"); }
        Line("Content-Type", answer.Type); Line("Content-Length", answer.Body.Length.ToString()); Line("Cache-Control", "no-store"); Line("X-Content-Type-Options", "nosniff"); Line("Connection", "close");
        foreach (var (name, value) in answer.Headers ?? new Dictionary<string, string>()) Line(name, value);
        await wire.WriteAsync(Encoding.UTF8.GetBytes(head.Append("\r\n").ToString()).Concat(answer.Body).ToArray(), time).ConfigureAwait(false);
        await wire.ShutdownAsync().ConfigureAwait(false);
    }

    /// Closed with something unread, the refusal itself would be lost on its way: what is still coming is thrown away, for a second at most.
    static async Task Drain(SslStream wire, CancellationToken time)
    {
        using var second = CancellationTokenSource.CreateLinkedTokenSource(time); second.CancelAfter(1000); var nowhere = new byte[4096];
        for (int had = 0, n; had <= RemoteGuard.BodyMost && (n = await wire.ReadAsync(nowhere, second.Token).ConfigureAwait(false)) > 0;) had += n;
    }
}
