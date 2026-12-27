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
        // The camera and the microphone: the person is asked (MediaConsent.cs), and only then does either open. WebView2 keeps no answer of its own: it would keep a
        // 「不允許」 where nobody can take it back, and what an earlier version kept is put back to 「ask」.
        var consent = new MediaConsent(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Yoga2", "consent"),
            args.Contains("--self-test") ? _ => Task.FromResult(false) /* a self-test never asks, and opens neither */ : AskFor);
        foreach (var kind in new[] { CoreWebView2PermissionKind.Camera, CoreWebView2PermissionKind.Microphone })
            await core.Profile.SetPermissionStateAsync(kind, $"https://{Host}", CoreWebView2PermissionState.Default);
        core.PermissionRequested += async (_, e) =>
        {
            string? what = e.PermissionKind switch { CoreWebView2PermissionKind.Camera => MediaConsent.Camera, CoreWebView2PermissionKind.Microphone => MediaConsent.Microphone, _ => null };
            e.SavesInProfile = false; e.State = CoreWebView2PermissionState.Deny;
            if (what == null || new Uri(e.Uri).Host != Host) return;
            var wait = e.GetDeferral();
            try { if (await consent.May(what)) e.State = CoreWebView2PermissionState.Allow; } finally { wait.Complete(); }
        };
        core.NewWindowRequested += (_, e) => { e.Handled = true; OpenOutside(e.Uri); };
        core.NavigationStarting += (_, e) => { if (new Uri(e.Uri).Host != Host) { e.Cancel = true; OpenOutside(e.Uri); } };

        // The page's process ended (a crash, no memory): WebView2 would stay on its own error page, in a window without a frame.
        // Loaded again, as the iPhone app does (learn.microsoft.com, CoreWebView2ProcessFailedKind.RenderProcessExited).
        core.ProcessFailed += (_, e) => { if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited) core.Reload(); };

        speech = new SpeechBridge(core, this, consent);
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
                       $"window.__yoga2Languages={JsonSerializer.Serialize(global::Windows.System.UserProfile.GlobalizationPreferences.Languages)};" /* the person's languages in Windows, in their order: for the page's first visit */ +
                       (args.Contains("--self-test") ? "try{localStorage.getItem('yoga2.language')||localStorage.setItem('yoga2.language','zh')}catch(e){};" /* its checks read and speak Chinese, whatever language Windows is in */ : "") +
                       "window.Yoga2SpeechNative={post:s=>window.chrome.webview.postMessage(s)};";
        await core.AddScriptToExecuteOnDocumentCreatedAsync(flags + $"window.__yoga2LocalModels={localModels};" + EmbeddedText("speech-shim.js") + RemoteBridge.PageScript + NativeLLM.PageScript(EmbeddedText("llm-shim.js")));

        int i = Array.IndexOf(args, "--self-test");
        if (i >= 0 && i + 1 < args.Length) _ = new SelfTest(core, args[i + 1], this).RunAsync();
        core.Navigate($"https://{Host}/index.html");
    }

    /// The question itself, in the app's window. Not from inside WebView2's own call: a window of ours may not wait there. Closed without an answer: a no.
    Task<bool> AskFor(string what)
    {
        var said = new TaskCompletionSource<bool>();
        BeginInvoke(async () =>
        {
            try
            {
                // In the page's language (docs/MODULES.md 「語言」).
                bool english = await web.CoreWebView2.ExecuteScriptAsync("document.documentElement.lang") == "\"en\""; string Say(string en, string zh) => english ? en : zh;
                var allow = new TaskDialogButton(Say("Allow", "允許")); var refuse = new TaskDialogButton(Say("Don’t allow", "不允許")); bool camera = what == MediaConsent.Camera;
                var page = new TaskDialogPage
                {
                    Caption = "Yoga 3D City", AllowCancel = true, Buttons = { allow, refuse }, DefaultButton = refuse,
                    Heading = camera ? Say("Let Yoga 3D City use the camera?", "要讓 Yoga 3D City 使用相機嗎？") : Say("Let Yoga 3D City use the microphone?", "要讓 Yoga 3D City 使用麥克風嗎？"),
                    Text = camera
                        ? Say("It watches your pose with the camera and gives you hints. The picture is processed on this computer. It goes to an AI you connect only after you turn on “Let an AI operate the app” yourself and agree.", "用相機看你的姿勢、給提示；畫面在這台電腦上處理。只有你自己打開「讓 AI 操作」並同意後，才會給你連上的 AI。")
                        : Say("It listens with the microphone, so you can control it by voice from across the room. Windows speech recognition turns the sound into text. The recognized words go to an AI you connect only after you turn on “Let an AI operate the app” yourself and agree.", "用麥克風聽你說話，讓你站在遠處用說的操作；聲音由 Windows 的語音辨識轉成文字。只有你自己打開「讓 AI 操作」並同意後，辨識出來的字才會給你連上的 AI。"),
                    Footnote = new TaskDialogFootnote(Say("You can take classes without it. To change this later, press the camera or microphone button at the top of the screen.", "不允許也能上課。之後要改，按畫面上方的相機或麥克風按鈕。")),
                };
                said.SetResult(TaskDialog.ShowDialog(this, page) == allow);
            }
            catch (Exception no) { said.TrySetException(no); }
        });
        return said.Task;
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
