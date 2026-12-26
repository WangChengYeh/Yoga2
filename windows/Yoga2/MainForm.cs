using System;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Text.Json;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace Yoga2;

/// Yoga2 for Windows: the page, 3D coach and pose model come from the app folder (web\),
/// served by WebView2 on the secure origin https://app.yoga2.local; the AI runs natively
/// (NativeLLM.cs). Full screen, camera and voice on, every sentence to the AI.
/// Self-test: Yoga2.exe --self-test report.json
public sealed class MainForm : Form
{
    const string Host = "app.yoga2.local";
    readonly WebView2 web = new() { Dock = DockStyle.Fill };
    readonly string[] args;
    SpeechBridge? speech;
    NativeLLM? llm;
    RemoteBridge? remote;
    /// Model files: put there by hand, or downloaded by the native AI (NativeLLM.cs).
    public static readonly string ModelFolder = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Yoga2", "models");

    public MainForm(string[] args)
    {
        this.args = args;
        Text = "Yoga 3D City";
        Icon = new System.Drawing.Icon(Path.Combine(AppContext.BaseDirectory, "Yoga2.ico"));
        FormBorderStyle = FormBorderStyle.None;      // standard mode: full screen
        WindowState = FormWindowState.Maximized;
        KeyPreview = true;
        KeyDown += (_, e) => { if (e.KeyCode == Keys.F11) ToggleFullScreen(); };
        Controls.Add(web);
        // Minimised is the background, as in the browsers: the page is told (document.hidden), so the lesson waits and the camera closes. WebView2 leaves that
        // to the app (learn.microsoft.com, CoreWebView2Controller.IsVisible); the control's own Visible sets it.
        Resize += (_, _) => { bool seen = WindowState != FormWindowState.Minimized; if (web.CoreWebView2 != null && web.Visible != seen) { web.Visible = seen; if (seen) web.Focus(); } };
        Load += async (_, _) => await StartAsync();
    }

    void ToggleFullScreen()
    {
        bool full = FormBorderStyle == FormBorderStyle.None;
        FormBorderStyle = full ? FormBorderStyle.Sizable : FormBorderStyle.None;
        WindowState = FormWindowState.Normal; WindowState = FormWindowState.Maximized;
    }

    async Task StartAsync()
    {
        string root = Path.Combine(AppContext.BaseDirectory, "web");
        var env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Yoga2", "WebView2"),
            new CoreWebView2EnvironmentOptions("--enable-unsafe-webgpu --autoplay-policy=no-user-gesture-required"));
        await web.EnsureCoreWebView2Async(env);
        var core = web.CoreWebView2;
        core.SetVirtualHostNameToFolderMapping(Host, root, CoreWebView2HostResourceAccessKind.Allow);
        // A model file put in %LOCALAPPDATA%\Yoga2\models by hand is used before any download:
        // the page gets the list (window.__yoga2LocalModels) and reads it from /local-models/<name>.
        string models = ModelFolder;
        Directory.CreateDirectory(models);
        core.AddWebResourceRequestedFilter($"https://{Host}/local-models/*", CoreWebView2WebResourceContext.All);
        core.WebResourceRequested += (_, e) =>
        {
            string name = Uri.UnescapeDataString(new Uri(e.Request.Uri).AbsolutePath.Substring("/local-models/".Length));
            string file = Path.Combine(models, Path.GetFileName(name));
            e.Response = File.Exists(file) && name == Path.GetFileName(name)
                ? core.Environment.CreateWebResourceResponse(File.OpenRead(file), 200, "OK", $"Content-Type: application/octet-stream\r\nContent-Length: {new FileInfo(file).Length}")
                : core.Environment.CreateWebResourceResponse(null, 404, "Not Found", "");
        };
        string localModels = JsonSerializer.Serialize(Directory.GetFiles(models, "*.litertlm").Select(Path.GetFileName).OrderBy(n => n)
            .Select(n => new { file = n, url = "./local-models/" + Uri.EscapeDataString(n!) }));
        core.Settings.IsGeneralAutofillEnabled = false;
        core.Settings.IsPasswordAutosaveEnabled = false;
        core.Settings.IsReputationCheckingRequired = false; // the pages are the app's own files: none is asked about at Microsoft
        core.PermissionRequested += (_, e) =>
        {
            bool ours = new Uri(e.Uri).Host == Host;
            bool media = e.PermissionKind is CoreWebView2PermissionKind.Camera or CoreWebView2PermissionKind.Microphone;
            e.State = ours && media ? CoreWebView2PermissionState.Allow : CoreWebView2PermissionState.Deny;
        };
        core.NewWindowRequested += (_, e) => { e.Handled = true; OpenOutside(e.Uri); };
        core.NavigationStarting += (_, e) => { if (new Uri(e.Uri).Host != Host) { e.Cancel = true; OpenOutside(e.Uri); } };

        // The page's process ended (a crash, no memory): WebView2 would stay on its own error page, in a window without a frame.
        // Loaded again, as the iPhone app does (learn.microsoft.com, CoreWebView2ProcessFailedKind.RenderProcessExited).
        core.ProcessFailed += (_, e) => { if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited) core.Reload(); };

        speech = new SpeechBridge(core, this);
        // The AI runs natively (LiteRT-LM, litert-lm.dll) behind window.__yoga2NativeLLM; its
        // messages start with "llm:"; those with no name before them are speech recognition's.
        llm = new NativeLLM(core, this, models);
        int test = Array.IndexOf(args, "--self-test");
        if (test >= 0) { llm.NeverDownload = true; llm.ForgetFailures(); }
        // An AI works the app (issue 2783, docs/REMOTE.md); its messages start with "remote:".
        remote = new RemoteBridge(core, this, "https://" + Host, Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Yoga2", "remote"));
        FormClosing += (_, _) => llm.Leaving();
        FormClosed += (_, _) => remote.Close();
        core.WebMessageReceived += (_, e) =>
        {
            string message = e.TryGetWebMessageAsString();
            if (message.StartsWith("llm:")) llm.Receive(message[4..]); else if (message.StartsWith(RemoteBridge.Prefix)) remote.Receive(message[RemoteBridge.Prefix.Length..], e.Source); else speech.Receive(message);
        };
        string flags = "window.__yoga2AIControl=true;window.__yoga2App='windows';" +
                       "window.Yoga2SpeechNative={post:s=>window.chrome.webview.postMessage(s)};";
        await core.AddScriptToExecuteOnDocumentCreatedAsync(flags + $"window.__yoga2LocalModels={localModels};" + EmbeddedText("speech-shim.js") + RemoteBridge.PageScript + NativeLLM.PageScript(EmbeddedText("llm-shim.js")));

        int i = Array.IndexOf(args, "--self-test");
        if (i >= 0 && i + 1 < args.Length) _ = new SelfTest(core, args[i + 1], this).RunAsync();
        core.Navigate($"https://{Host}/index.html");
    }

    static string EmbeddedText(string name)
    {
        using var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream(name);
        return stream == null ? "" : new StreamReader(stream).ReadToEnd();
    }

    static void OpenOutside(string url)
    {
        if (url.StartsWith("https://") || url.StartsWith("http://"))
            System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(url) { UseShellExecute = true });
    }
}
