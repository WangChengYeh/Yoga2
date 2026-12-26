using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net.NetworkInformation;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;

namespace Yoga2;

/// 「讓 AI 操作」 (issue 2783, docs/REMOTE.md) between the page and the server: the switch and the key for the menu, the requests to window.__yoga2Remote and its answers back.
/// Off until the person turns it on and agrees. On, it goes on answering while another window is in front (the AI's own); the app closed, it is gone.
/// The page sees the bridge Android's app has (window.Yoga2RemoteNative, src/devices/platform/remote-switch.js). Here it is made of messages, so every answer comes later, by its number.
sealed class RemoteBridge
{
    public const string Prefix = "remote:";
    /// Before the page's own scripts. The first thing a new page says is that it is new: what the one before was asked gets no answer from it.
    public const string PageScript = "(()=>{const post=m=>window.chrome.webview.postMessage('" + Prefix + "'+JSON.stringify(m));window.Yoga2RemoteNative={ask:(what,typed,number)=>{post({ask:what,typed,number});return '{\"later\":true}';},answer:(number,text)=>post({answer:number,text})};post({fresh:true});})();";

    readonly CoreWebView2 core;
    readonly Control owner;
    readonly string origin;
    readonly RemoteStore store;
    readonly RemoteServer server;
    // All on `work`, one after the other: a certificate takes a moment, and the window must not wait for it.
    Task work = Task.CompletedTask; readonly object line = new();
    readonly Dictionary<string, (X509Certificate2 Certificate, DateTime Until)> shown = new(); string? problem; bool closed;

    /// origin: the app's own page; only that may ask for the switch and the key.
    public RemoteBridge(CoreWebView2 core, Control owner, string origin, string folder)
    {
        this.core = core; this.owner = owner; this.origin = origin;
        byte[] what = Encoding.ASCII.GetBytes("yoga2.remote");
        store = new RemoteStore(folder, secret => ProtectedData.Protect(secret, what, DataProtectionScope.CurrentUser), sealedOne => ProtectedData.Unprotect(sealedOne, what, DataProtectionScope.CurrentUser));
        server = new RemoteServer(() => store.Key, AskPage, TimeSpan.FromSeconds(30));
        NetworkChange.NetworkAddressChanged += Moved;
        Then(Listen);
    }
    void Moved(object? sender, EventArgs e) => Then(Listen);

    public void Close() { closed = true; NetworkChange.NetworkAddressChanged -= Moved; server.Stop(); }

    void Then(Action act)
    {
        lock (line) work = work.ContinueWith(_ =>
        {
            try { act(); }
            catch (Exception no) when (no is IOException or UnauthorizedAccessException or CryptographicException) { problem = "打不開，請重新開啟 App 再試。"; }
        }, TaskScheduler.Default);
    }

    /// { ask, typed, number } from the menu, { answer, text } to a request, or { fresh }.
    public void Receive(string text, string source)
    {
        if (!source.StartsWith(origin + "/", StringComparison.Ordinal)) return;
        JsonNode? said; try { said = JsonNode.Parse(text); } catch (JsonException) { return; }
        if (said?["fresh"] != null) server.PageGone();
        else if (said?["answer"] is { } number) Answered((int)number, (string?)said["text"] ?? "");
        else if (said?["ask"] is { } what) { string asked = (string)what!, typed = (string?)said["typed"] ?? ""; int by = (int?)said["number"] ?? 0; Then(() => { JsonObject now; try { now = Menu(asked, typed); } catch (Exception no) when (no is IOException or UnauthorizedAccessException or CryptographicException) { now = new() { ["on"] = false, ["problem"] = "打不開，請重新開啟 App 再試。" }; } Run($"window.__yoga2Remote?.later?.({by},{now.ToJsonString()})"); }); }
    }

    /// look, on, off, new-key → { on, address, network, key, certificate, problem }.
    JsonObject Menu(string what, string typed)
    {
        if (what.StartsWith("cloud-", StringComparison.Ordinal)) return new() { ["offered"] = false }; // the line through the owner's host is the phones'
        switch (what)
        {
            case "on": if (typed == RemoteGuard.Agreed) store.On = true; break;
            case "off": store.On = false; problem = null; server.Stop(); break;
            case "new-key": store.ForgetKey(); break;
        }
        if (!store.On) return new() { ["on"] = false };
        Listen();
        string itself = RemotePlace.Itself.Text; int port = server.Port(itself);
        var now = new JsonObject { ["on"] = true, ["key"] = store.Key, ["address"] = port == 0 ? "" : $"https://{itself}:{port}" };
        if (port == 0) now["problem"] = problem ?? "還沒開好，等一下再看。"; else now["certificate"] = store.Authority.Certificate.ExportCertificatePem() + "\n";
        if (server.At.FirstOrDefault(at => at != itself) is { } other) now["network"] = $"https://{other}:{server.Port(other)}";
        return now;
    }

    /// Open at the addresses the computer has now. One that is open stays as it is, so an AI there is not cut because the network changed; opened again a month before its
    /// certificate ends.
    void Listen()
    {
        if (closed || !store.On) return;
        var places = RemotePlace.Now(); problem = null;
        foreach (string gone in server.At.Where(at => places.All(p => p.Text != at))) server.Leave(gone);
        foreach (var net in places)
        {
            if (server.Port(net.Text) != 0 && shown.TryGetValue(net.Text, out var had) && DateTime.UtcNow < had.Until) continue;
            var (authority, key) = store.Authority; var made = RemoteCertificate.Server(net.Address, authority, key);
            if (!server.Start(net, made, RemoteServer.Ports)) problem = "打不開，請重新開啟 App 再試。";
            if (shown.Remove(net.Text, out var before)) before.Certificate.Dispose();
            shown[net.Text] = (made, DateTime.UtcNow.AddDays(RemoteCertificate.Lasts - RemoteCertificate.Renewed));
        }
    }

    /// To the page, without the key. A page that loads or does not know it yet: 503, ask again.
    void AskPage(int number, RemoteGuard.Request request, string body)
    {
        var headers = new Dictionary<string, string>(request.Headers); headers.Remove("authorization");
        string asked = JsonSerializer.Serialize(new { method = request.Method, path = request.Path, headers, body });
        Run($"window.__yoga2Remote?.handleFor?(window.__yoga2Remote.handleFor({number},{asked}),true):false", done => { if (done != "true") server.Loading(number); });
    }

    /// The page's answer to request number: { status, type, body, base64?, headers? } as JSON.
    void Answered(int number, string text)
    {
        try
        {
            var said = JsonNode.Parse(text)!; string body = (string)said["body"]!; var headers = new Dictionary<string, string>();
            if (said["headers"] is JsonObject more) foreach (var (name, value) in more) headers[name] = (string?)value ?? "";
            server.Give(number, new((int)said["status"]!, (string?)said["type"] ?? "text/plain", (bool?)said["base64"] == true ? Convert.FromBase64String(body) : Encoding.UTF8.GetBytes(body), headers));
        }
        catch (Exception wrong) when (wrong is JsonException or FormatException or InvalidOperationException or ArgumentNullException or NullReferenceException) { server.Loading(number); }
    }

    /// WebView2 is used from the window's thread only.
    void Run(string script, Action<string>? done = null)
    {
        try
        {
            owner.BeginInvoke(async () =>
            {
                string said; try { said = await core.ExecuteScriptAsync(script); } catch (Exception) { said = "false"; } // the page's process ended
                done?.Invoke(said);
            });
        }
        catch (InvalidOperationException) { done?.Invoke("false"); } // the window is closing
    }
}
