using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net.Http;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;

namespace Yoga2;

/// The local AI in native code (Google's LiteRT-LM C library, litert-lm.dll), for the page's
/// window.__yoga2NativeLLM (android/app/src/main/assets/llm-shim.js, the same file as Android).
/// The twins are NativeLLM.kt (Android) and NativeLLM.swift (Mac, iPhone).
/// The page decides the order to try (src/devices/ai/choice.js); this class carries it out: the model
/// folder (%LOCALAPPDATA%\Yoga2\models), the download (only with the person's OK), loading with a
/// crash guard, and answering. A .litertlm put in the folder by hand is used without downloading.
sealed class NativeLLM
{
    readonly CoreWebView2 core;
    readonly Control owner;
    readonly string folder;
    readonly string stateFile;
    readonly string version = Application.ProductVersion;
    readonly SemaphoreSlim queue = new(1, 1); // one job at a time, like the Android worker thread
    readonly object gate = new();
    readonly HashSet<int> cancelled = new();
    IntPtr engine;
    int activeId = -1;
    IntPtr activeConversation;
    /// Counts the page's loads and lettings-go. A load whose number is no longer the last one was left by its page (「回小鎮」 while
    /// 2.6 GB came down): it ends at its next step instead of holding the queue, and loads no model for a page that is gone.
    volatile int loads;
    /// The download under way: it goes on when its load is left, and the next load finds it.
    Task<(string, string)>? downloading;
    string downloadingFile = "";
    volatile int progressId;
    /// A self-test never downloads.
    public bool NeverDownload { get; set; }

    public NativeLLM(CoreWebView2 core, Control owner, string folder)
    {
        this.core = core; this.owner = owner; this.folder = folder;
        stateFile = Path.Combine(folder, "..", "llm-state.json");
        // A load that killed the app last time: the marker is still there, so never try that again.
        Change(state => { if (state["trying"] is JsonValue trying) { Failed(state).Add((string)trying!); state.Remove("trying"); } });
    }

    /// The person closes the app: if a model is loading just now, that is no crash, so the marker goes (twice, and there was no
    /// AI until the next version).
    public void Leaving() { try { Change(state => state.Remove("trying")); } catch (IOException) { } }

    /// llm-shim.js after a `post` that goes to this app (prefixed so it is not a speech message).
    public static string PageScript(string shim) => "window.Yoga2LLMNative={post:s=>window.chrome.webview.postMessage('llm:'+s)};" + shim;

    /// A self-test starts like a fresh install.
    public void ForgetFailures() => Save(new JsonObject());

    public void Receive(string json)
    {
        JsonNode msg;
        try { msg = JsonNode.Parse(json)!; } catch { return; }
        int id = (int?)msg["id"] ?? 0;
        switch ((string?)msg["cmd"])
        {
            case "probe": Reply(id, Probe()); break;
            case "load": { int mine = ++loads; _ = Run(() => Load(id, msg, mine)); break; }
            case "generate": _ = Run(() => Generate(id, msg)); break;
            case "cancel": Cancel((int?)msg["target"] ?? -1); break;
            // Issue 1189: the AI is on only during yoga; a load under way ends first, at its next step.
            case "unload": ++loads; _ = Run(() => { CloseEngine(); return Task.CompletedTask; }); break;
            case "forget": Change(state => { state.Remove("failed"); state.Remove("remembered"); }); break; // 「重試 AI 教練」: tried again from the best, as fresh (issue 1911)
        }
    }

    async Task Run(Func<Task> job)
    {
        await queue.WaitAsync();
        try { await Task.Run(job); } finally { queue.Release(); }
    }

    // ---- remembered state: failures (file|backend|version), the winner, the crash marker ----
    JsonObject State()
    {
        try { return JsonNode.Parse(File.ReadAllText(stateFile)) as JsonObject ?? new JsonObject(); } catch { return new JsonObject(); }
    }
    void Save(JsonObject state)
    {
        using var stream = new FileStream(stateFile, FileMode.Create, FileAccess.Write, FileShare.None);
        var bytes = System.Text.Encoding.UTF8.GetBytes(state.ToJsonString());
        stream.Write(bytes); stream.Flush(true); // on disk if the load kills the app
    }
    /// Read, changed and written in one go: the page's thread and the load both do it.
    void Change(Action<JsonObject> how) { lock (stateGate) { var state = State(); how(state); Save(state); } }
    readonly object stateGate = new();
    static JsonArray Failed(JsonObject state) => state["failed"] as JsonArray ?? (JsonArray)(state["failed"] = new JsonArray());

    // ---- device facts for llm-choice.js ----
    JsonObject Probe()
    {
        var state = State();
        var failed = new JsonArray(Failed(state).Select(n => (string?)n).Where(k => k != null && k.EndsWith("|" + version))
            .Select(k => (JsonNode)JsonValue.Create(k![..k.LastIndexOf('|')])!).ToArray());
        JsonNode? remembered = null;
        if ((string?)state["remembered"] is string r && r.Split('|') is { Length: 3 } p && p[2] == version)
            remembered = new JsonObject { ["file"] = p[0], ["backend"] = p[1] };
        long free = 0;
        try { free = new DriveInfo(Path.GetPathRoot(Path.GetFullPath(folder))!).AvailableFreeSpace; } catch { }
        return new JsonObject
        {
            ["soc"] = "", ["platform"] = "windows", ["backends"] = new JsonArray("gpu", "cpu"),
            ["ramMB"] = GC.GetGCMemoryInfo().TotalAvailableMemoryBytes / 1048576, ["freeBytes"] = free,
            // A model still coming down (.part) counts as here: its space is already taken, so the free-space rule would
            // otherwise rule it out when the app is opened again (issue 213, as on Android and the Mac).
            ["present"] = new JsonArray(Directory.GetFiles(folder).Select(f => Path.GetFileName(f)).Select(n => n.EndsWith(".part") ? n[..^5] : n)
                .Where(n => n.EndsWith(".litertlm")).Distinct().OrderBy(n => n).Select(n => (JsonNode)JsonValue.Create(n)!).ToArray()),
            ["failed"] = failed, ["remembered"] = remembered,
        };
    }

    // ---- load: try the candidates in the page's order ----
    async Task Load(int id, JsonNode msg, int mine)
    {
        CloseEngine();
        var candidates = msg["candidates"] as JsonArray ?? new JsonArray();
        int contextWindow = Math.Clamp((int?)msg["contextWindow"] ?? 2048, 1024, 4096);
        // #1661: the page asks (「允許下載 AI 模型」, remembered there); the app never shows a dialog of its own.
        bool allowDownload = (bool?)msg["allowDownload"] ?? false;
        var errors = new List<string>();
        foreach (var c in candidates)
        {
            if (loads != mine) { Fail(id, "LEFT", "the page let go of the AI"); return; }
            string? name = (string?)c?["file"], backend = (string?)c?["backend"];
            if (c == null || name == null || backend == null || name != Path.GetFileName(name)) continue;
            string label = (string?)c["label"] ?? name, file = Path.Combine(folder, name);
            if (!File.Exists(file))
            {
                if (!allowDownload) { Send(new JsonObject { ["id"] = id, ["type"] = "error", ["code"] = "MODEL_NEEDS_OK", ["message"] = "the model download needs the person's OK", ["bytes"] = (long?)c["bytes"] ?? 0 }); return; }
                progressId = id;
                if (downloading == null || downloading.IsCompleted || downloadingFile != file) { downloadingFile = file; downloading = Task.Run(() => Download(c, file)); }
                while (!downloading.IsCompleted && loads == mine) await Task.WhenAny(downloading, Task.Delay(500));
                if (loads != mine) { Fail(id, "LEFT", "the page let go of the AI"); return; }
                var (result, why) = await downloading;
                if (result == "declined") { Fail(id, "DOWNLOAD_DECLINED", "沒有下載 AI 模型；固定的語音指令仍可使用。"); return; }
                if (result != "done") { errors.Add($"{name}: download failed ({why})"); continue; }
            }
            Progress(id, 1, $"載入 {label}（{backend.ToUpperInvariant()}）…");
            string key = $"{name}|{backend}|{version}";
            Change(state => state["trying"] = key);
            try
            {
                Check(Lrt.litert_lm_engine_settings_create(file, backend, null, null, out var settings));
                try
                {
                    Check(Lrt.litert_lm_engine_settings_set_max_num_tokens(settings, contextWindow));
                    Check(Lrt.litert_lm_engine_settings_set_cache_dir(settings, Path.GetTempPath()));
                    Check(Lrt.litert_lm_engine_create(settings, out engine));
                }
                finally { if (settings != IntPtr.Zero) Lrt.litert_lm_engine_settings_delete(settings); }
                Change(state => { state.Remove("trying"); state["remembered"] = key; });
                Reply(id, new JsonObject { ["file"] = name, ["backend"] = backend, ["contextWindow"] = contextWindow });
                return;
            }
            catch (Exception e)
            {
                engine = IntPtr.Zero;
                Change(state => { state.Remove("trying"); Failed(state).Add(key); });
                errors.Add($"{name} on {backend}: {e.Message}");
            }
        }
        Fail(id, "LOAD_FAILED", Truncate(errors.Count == 0 ? "no candidates" : string.Join("; ", errors), 400));
    }

    // ---- download (with the person's OK; resumable; size and sha256 checked) ----
    async Task<(string, string)> Download(JsonNode c, string file)
    {
        // Only what the app's own list has, from where the list says, with its size and checksum, as in the other apps: not the page's word (issue 2411).
        if (!Packed.Value.TryGetValue(Path.GetFileName(file), out var model)) return ("failed", "not in the app's list");
        string? url = (string?)model["url"]; long bytes = (long?)model["bytes"] ?? 0; string label = (string?)c["label"] ?? Path.GetFileName(file);
        if (url == null || !url.StartsWith("https://")) return ("failed", "no url");
        if (NeverDownload) return ("declined", "");
        string part = file + ".part";
        try
        {
            using var http = new HttpClient { Timeout = Timeout.InfiniteTimeSpan };
            for (int tries = 0; Size(part) < bytes && tries < 5; tries++)
            {
                try
                {
                    var request = new HttpRequestMessage(HttpMethod.Get, url);
                    long have = Size(part);
                    if (have > 0) request.Headers.Range = new System.Net.Http.Headers.RangeHeaderValue(have, null);
                    using var response = await http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead);
                    bool resumed = response.StatusCode == System.Net.HttpStatusCode.PartialContent;
                    if (!resumed && !response.IsSuccessStatusCode) throw new IOException($"HTTP {(int)response.StatusCode}");
                    using var input = await response.Content.ReadAsStreamAsync();
                    using var output = new FileStream(part, resumed ? FileMode.Append : FileMode.Create, FileAccess.Write);
                    var buffer = new byte[1 << 20]; long done = resumed ? have : 0, told = 0; int n;
                    while ((n = await input.ReadAsync(buffer)) > 0)
                    {
                        await output.WriteAsync(buffer.AsMemory(0, n)); done += n;
                        // Once a second while bytes come: a slow line is not taken for a dead one (the page gives up after 3 minutes of silence).
                        if (Environment.TickCount64 - told >= 1000) { told = Environment.TickCount64; Progress(progressId, (double)done / bytes, $"下載 {label}：{done / 1_000_000} / {bytes / 1_000_000} MB"); }
                    }
                }
                catch (HttpRequestException) { }
                catch (IOException) when (Size(part) < bytes) { }
            }
            if (Size(part) != bytes) throw new IOException($"size {Size(part)} != {bytes}");
            Progress(progressId, 1, "檢查下載的檔案…");
            if ((string?)model["sha256"] is not { Length: > 0 } sha) throw new IOException("no checksum in the app's list");
            {
                using var stream = File.OpenRead(part);
                if (!Convert.ToHexString(SHA256.HashData(stream)).Equals(sha, StringComparison.OrdinalIgnoreCase)) { stream.Close(); File.Delete(part); throw new IOException("checksum mismatch"); }
            }
            File.Move(part, file);
            return ("done", "");
        }
        catch (Exception e) { return ("failed", e.Message); }
    }

    /// The files of the list packed in the app (src/devices/ai/llm-models.json), by name.
    static readonly Lazy<Dictionary<string, JsonNode>> Packed = new(() =>
    {
        using var stream = typeof(NativeLLM).Assembly.GetManifestResourceStream("llm-models.json")!;
        return JsonNode.Parse(stream)!["native"]!.AsArray().SelectMany(m => m!["files"]!.AsArray()).ToDictionary(f => (string)f!["file"]!, f => f!);
    });
    static long Size(string path) => File.Exists(path) ? new FileInfo(path).Length : 0;

    // ---- generate: the page's messages as a conversation with the model file's own chat template ----
    Task Generate(int id, JsonNode msg)
    {
        if (engine == IntPtr.Zero) { Fail(id, "NOT_LOADED", "AI is not loaded"); return Task.CompletedTask; }
        lock (gate) if (cancelled.Remove(id)) { Reply(id, new JsonObject { ["text"] = "" }); return Task.CompletedTask; }
        int maxTokens = (int?)msg["maxTokens"] ?? 160;
        float temperature = (float?)msg["temperature"] ?? 0.3f;
        var messages = msg["messages"] as JsonArray ?? new JsonArray();
        string? system = null; var history = new JsonArray(); string last = "";
        for (int i = 0; i < messages.Count; i++)
        {
            string text = (string?)messages[i]?["content"] ?? "", role = (string?)messages[i]?["role"] ?? "user";
            if (i == messages.Count - 1) last = text;
            else if (role == "system") system = Turn("system", text).ToJsonString();
            else history.Add(Turn(role == "assistant" ? "assistant" : "user", text));
        }
        IntPtr sampler = IntPtr.Zero, session = IntPtr.Zero, config = IntPtr.Zero, conversation = IntPtr.Zero, args = IntPtr.Zero, response = IntPtr.Zero;
        try
        {
            Check(Lrt.litert_lm_sampler_params_create(temperature <= 0 ? 3 /* greedy */ : 2 /* top-p */, out sampler));
            if (temperature > 0)
            {
                Check(Lrt.litert_lm_sampler_params_set_top_k(sampler, 40));
                Check(Lrt.litert_lm_sampler_params_set_top_p(sampler, 0.95f));
                Check(Lrt.litert_lm_sampler_params_set_temperature(sampler, temperature));
            }
            Check(Lrt.litert_lm_session_config_create(out session));
            Check(Lrt.litert_lm_session_config_set_sampler_params(session, sampler));
            Check(Lrt.litert_lm_conversation_config_create(out config));
            Check(Lrt.litert_lm_conversation_config_set_session_config(config, session));
            if (system != null) Check(Lrt.litert_lm_conversation_config_set_system_message(config, system));
            if (history.Count > 0) Check(Lrt.litert_lm_conversation_config_set_messages(config, history.ToJsonString()));
            Check(Lrt.litert_lm_conversation_create(engine, config, out conversation));
            Check(Lrt.litert_lm_conversation_optional_args_create(out args));
            Check(Lrt.litert_lm_conversation_optional_args_set_max_output_tokens(args, maxTokens));
            lock (gate) { activeId = id; activeConversation = conversation; }
            Check(Lrt.litert_lm_conversation_send_message(conversation, Turn("user", last).ToJsonString(), null, args, out response));
            Check(Lrt.litert_lm_json_response_get_string(response, out var json));
            lock (gate) if (cancelled.Remove(id)) { Reply(id, new JsonObject { ["text"] = "" }); return Task.CompletedTask; }
            Reply(id, new JsonObject { ["text"] = Text(Marshal.PtrToStringUTF8(json) ?? "").Trim() });
        }
        catch (Exception e)
        {
            lock (gate) if (cancelled.Remove(id)) { Reply(id, new JsonObject { ["text"] = "" }); return Task.CompletedTask; }
            Fail(id, "GENERATE_FAILED", e.Message);
        }
        finally
        {
            lock (gate) { activeId = -1; activeConversation = IntPtr.Zero; cancelled.Remove(id); }
            // Only what was made: a step that failed leaves the later handles empty.
            if (response != IntPtr.Zero) Lrt.litert_lm_json_response_delete(response);
            if (args != IntPtr.Zero) Lrt.litert_lm_conversation_optional_args_delete(args);
            if (conversation != IntPtr.Zero) Lrt.litert_lm_conversation_delete(conversation);
            if (config != IntPtr.Zero) Lrt.litert_lm_conversation_config_delete(config);
            if (session != IntPtr.Zero) Lrt.litert_lm_session_config_delete(session);
            if (sampler != IntPtr.Zero) Lrt.litert_lm_sampler_params_delete(sampler);
        }
        return Task.CompletedTask;
    }

    static JsonObject Turn(string role, string text) => new() { ["role"] = role, ["content"] = new JsonArray(new JsonObject { ["type"] = "text", ["text"] = text }) };

    /// The answer's text parts: {"role":"assistant","content":[{"type":"text","text":"…"}]}.
    static string Text(string json)
    {
        var content = JsonNode.Parse(json)?["content"];
        if (content is JsonValue single) return (string?)single ?? "";
        return string.Concat((content as JsonArray ?? new JsonArray()).Where(p => (string?)p?["type"] == "text").Select(p => (string?)p?["text"] ?? ""));
    }

    void Cancel(int target)
    {
        lock (gate)
        {
            cancelled.Add(target);
            if (activeId == target && activeConversation != IntPtr.Zero) Lrt.litert_lm_conversation_cancel_process(activeConversation);
        }
    }

    void CloseEngine() { if (engine != IntPtr.Zero) { Lrt.litert_lm_engine_delete(engine); engine = IntPtr.Zero; } }

    static void Check(int status)
    {
        if (status != 0) throw new InvalidOperationException($"LiteRT-LM status {status}: {Marshal.PtrToStringUTF8(Lrt.litert_lm_get_last_error_message()) ?? ""}");
    }
    static string Truncate(string s, int n) => s.Length <= n ? s : s[..n];

    // ---- messages to the page ----
    void Reply(int id, JsonNode data) => Send(new JsonObject { ["id"] = id, ["type"] = "result", ["data"] = data });
    void Fail(int id, string code, string message) => Send(new JsonObject { ["id"] = id, ["type"] = "error", ["code"] = code, ["message"] = message });
    void Progress(int id, double fraction, string text) => Send(new JsonObject { ["id"] = id, ["type"] = "progress", ["progress"] = fraction, ["text"] = text });
    void Send(JsonObject message)
    {
        // The message as a quoted JSON string, as Android sends it.
        string js = "window.__yoga2LLM&&window.__yoga2LLM.receive(" + JsonSerializer.Serialize(message.ToJsonString()) + ")";
        owner.BeginInvoke(() => _ = core.ExecuteScriptAsync(js));
    }
}

/// The LiteRT-LM C API (include/engine.h, conversation.h, error_reporter.h of litert_lm_c_api).
static class Lrt
{
    const string Dll = "litert-lm";
    [DllImport(Dll)] public static extern int litert_lm_engine_settings_create([MarshalAs(UnmanagedType.LPUTF8Str)] string modelPath, [MarshalAs(UnmanagedType.LPUTF8Str)] string backend, [MarshalAs(UnmanagedType.LPUTF8Str)] string? vision, [MarshalAs(UnmanagedType.LPUTF8Str)] string? audio, out IntPtr settings);
    [DllImport(Dll)] public static extern int litert_lm_engine_settings_set_max_num_tokens(IntPtr settings, int maxNumTokens);
    [DllImport(Dll)] public static extern int litert_lm_engine_settings_set_cache_dir(IntPtr settings, [MarshalAs(UnmanagedType.LPUTF8Str)] string dir);
    [DllImport(Dll)] public static extern void litert_lm_engine_settings_delete(IntPtr settings);
    [DllImport(Dll)] public static extern int litert_lm_engine_create(IntPtr settings, out IntPtr engine);
    [DllImport(Dll)] public static extern void litert_lm_engine_delete(IntPtr engine);
    [DllImport(Dll)] public static extern int litert_lm_sampler_params_create(int type, out IntPtr parameters);
    [DllImport(Dll)] public static extern int litert_lm_sampler_params_set_top_k(IntPtr parameters, int topK);
    [DllImport(Dll)] public static extern int litert_lm_sampler_params_set_top_p(IntPtr parameters, float topP);
    [DllImport(Dll)] public static extern int litert_lm_sampler_params_set_temperature(IntPtr parameters, float temperature);
    [DllImport(Dll)] public static extern void litert_lm_sampler_params_delete(IntPtr parameters);
    [DllImport(Dll)] public static extern int litert_lm_session_config_create(out IntPtr config);
    [DllImport(Dll)] public static extern int litert_lm_session_config_set_sampler_params(IntPtr config, IntPtr parameters);
    [DllImport(Dll)] public static extern void litert_lm_session_config_delete(IntPtr config);
    [DllImport(Dll)] public static extern int litert_lm_conversation_config_create(out IntPtr config);
    [DllImport(Dll)] public static extern int litert_lm_conversation_config_set_session_config(IntPtr config, IntPtr session);
    [DllImport(Dll)] public static extern int litert_lm_conversation_config_set_system_message(IntPtr config, [MarshalAs(UnmanagedType.LPUTF8Str)] string json);
    [DllImport(Dll)] public static extern int litert_lm_conversation_config_set_messages(IntPtr config, [MarshalAs(UnmanagedType.LPUTF8Str)] string json);
    [DllImport(Dll)] public static extern void litert_lm_conversation_config_delete(IntPtr config);
    [DllImport(Dll)] public static extern int litert_lm_conversation_create(IntPtr engine, IntPtr config, out IntPtr conversation);
    [DllImport(Dll)] public static extern void litert_lm_conversation_delete(IntPtr conversation);
    [DllImport(Dll)] public static extern int litert_lm_conversation_optional_args_create(out IntPtr args);
    [DllImport(Dll)] public static extern int litert_lm_conversation_optional_args_set_max_output_tokens(IntPtr args, int maxOutputTokens);
    [DllImport(Dll)] public static extern void litert_lm_conversation_optional_args_delete(IntPtr args);
    [DllImport(Dll)] public static extern int litert_lm_conversation_send_message(IntPtr conversation, [MarshalAs(UnmanagedType.LPUTF8Str)] string messageJson, [MarshalAs(UnmanagedType.LPUTF8Str)] string? extraContext, IntPtr args, out IntPtr response);
    [DllImport(Dll)] public static extern int litert_lm_json_response_get_string(IntPtr response, out IntPtr json);
    [DllImport(Dll)] public static extern void litert_lm_json_response_delete(IntPtr response);
    [DllImport(Dll)] public static extern int litert_lm_conversation_cancel_process(IntPtr conversation);
    [DllImport(Dll)] public static extern IntPtr litert_lm_get_last_error_message();
}
