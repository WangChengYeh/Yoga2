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

/// Yoga2 for Windows: the page, 3D coach, pose model and AI model all come from
/// the app folder (web\), served by WebView2 on the secure origin
/// https://app.yoga2.local. Full screen, camera and voice on, every sentence to the AI.
/// Self-test: Yoga2.exe --self-test report.json
public sealed class MainForm : Form
{
    const string Host = "app.yoga2.local";
    readonly WebView2 web = new() { Dock = DockStyle.Fill };
    readonly string[] args;
    SpeechBridge? speech;

    public MainForm(string[] args)
    {
        this.args = args;
        Text = "Yoga2";
        Icon = new System.Drawing.Icon(Path.Combine(AppContext.BaseDirectory, "Yoga2.ico"));
        FormBorderStyle = FormBorderStyle.None;      // standard mode: full screen
        WindowState = FormWindowState.Maximized;
        KeyPreview = true;
        KeyDown += (_, e) => { if (e.KeyCode == Keys.F11) ToggleFullScreen(); };
        Controls.Add(web);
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
        string model = ReadModel(root);
        // An app packed without a model (the default now) downloads Gemma 4 through the page.
        bool packed = File.Exists(Path.Combine(root, "ai", "manifest.json"));
        var env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Yoga2", "WebView2"),
            new CoreWebView2EnvironmentOptions("--enable-unsafe-webgpu --autoplay-policy=no-user-gesture-required"));
        await web.EnsureCoreWebView2Async(env);
        var core = web.CoreWebView2;
        core.SetVirtualHostNameToFolderMapping(Host, root, CoreWebView2HostResourceAccessKind.Allow);
        core.Settings.IsGeneralAutofillEnabled = false;
        core.Settings.IsPasswordAutosaveEnabled = false;
        core.PermissionRequested += (_, e) =>
        {
            bool ours = new Uri(e.Uri).Host == Host;
            bool media = e.PermissionKind is CoreWebView2PermissionKind.Camera or CoreWebView2PermissionKind.Microphone;
            e.State = ours && media ? CoreWebView2PermissionState.Allow : CoreWebView2PermissionState.Deny;
        };
        core.NewWindowRequested += (_, e) => { e.Handled = true; OpenOutside(e.Uri); };
        core.NavigationStarting += (_, e) => { if (new Uri(e.Uri).Host != Host) { e.Cancel = true; OpenOutside(e.Uri); } };

        speech = new SpeechBridge(core, this);
        core.WebMessageReceived += (_, e) => speech.Receive(e.TryGetWebMessageAsString());
        string flags = $"window.__yoga2AIControl=true;window.__yoga2AIModel='{model}';{(packed ? "window.__yoga2LocalAI='./ai/';" : "")}window.__yoga2App='windows';" +
                       "window.Yoga2SpeechNative={post:s=>window.chrome.webview.postMessage(s)};";
        await core.AddScriptToExecuteOnDocumentCreatedAsync(flags + EmbeddedText("speech-shim.js"));

        int i = Array.IndexOf(args, "--self-test");
        if (i >= 0 && i + 1 < args.Length) _ = new SelfTest(core, args[i + 1], model, this).RunAsync();
        core.Navigate($"https://{Host}/index.html");
    }

    static string ReadModel(string root)
    {
        try { return JsonDocument.Parse(File.ReadAllText(Path.Combine(root, "ai", "manifest.json"))).RootElement.GetProperty("size").GetString() ?? "1.5B"; }
        catch { return "1.5B"; }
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
