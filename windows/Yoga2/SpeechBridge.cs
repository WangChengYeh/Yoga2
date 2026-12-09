using System;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Threading.Tasks;
using Microsoft.Web.WebView2.Core;
using Windows.Globalization;
using Windows.Media.SpeechRecognition;

namespace Yoga2;

/// Supplies webkitSpeechRecognition to the page from Windows speech recognition
/// (one page session = one recognition of one sentence).
sealed class SpeechBridge
{
    readonly CoreWebView2 core;
    readonly System.Windows.Forms.Control owner;
    SpeechRecognizer? recognizer;
    int session;

    public SpeechBridge(CoreWebView2 core, System.Windows.Forms.Control owner) { this.core = core; this.owner = owner; }

    public void Receive(string json)
    {
        try
        {
            var body = JsonNode.Parse(json)!;
            string cmd = (string?)body["cmd"] ?? ""; int id = (int?)body["id"] ?? 0;
            if (cmd == "start") _ = StartAsync(id, (string?)body["lang"] ?? "zh-TW");
            else if ((cmd == "stop" || cmd == "abort") && id == session) _ = recognizer?.StopRecognitionAsync();
        }
        catch { }
    }

    async Task StartAsync(int id, string lang)
    {
        session = id;
        try
        {
            recognizer?.Dispose();
            var language = new Language(lang);
            recognizer = SpeechRecognizer.SupportedTopicLanguages.Count > 0 ? new SpeechRecognizer(language) : new SpeechRecognizer();
            recognizer.Constraints.Add(new SpeechRecognitionTopicConstraint(SpeechRecognitionScenario.Dictation, "dictation"));
            recognizer.Timeouts.EndSilenceTimeout = TimeSpan.FromSeconds(1.1);
            recognizer.HypothesisGenerated += (_, e) => Send("result", new() { ["transcript"] = e.Hypothesis.Text, ["isFinal"] = false, ["confidence"] = 0.9 }, id);
            var compiled = await recognizer.CompileConstraintsAsync();
            if (compiled.Status != SpeechRecognitionResultStatus.Success) { Fail("language-not-supported", id); return; }
            Send("start", new(), id); Send("audiostart", new(), id);
            var result = await recognizer.RecognizeAsync();
            if (id != session) return;
            if (result.Status == SpeechRecognitionResultStatus.Success && !string.IsNullOrWhiteSpace(result.Text))
                Send("result", new() { ["transcript"] = result.Text, ["isFinal"] = true, ["confidence"] = 0.9 }, id);
            else Send("error", new() { ["error"] = result.Status == SpeechRecognitionResultStatus.MicrophoneUnavailable ? "audio-capture" : "no-speech" }, id);
            Send("audioend", new(), id); Send("end", new(), id);
        }
        catch (UnauthorizedAccessException) { Fail("not-allowed", id); }
        catch (Exception) { Fail("service-not-allowed", id); }
    }

    void Fail(string code, int id) { Send("error", new() { ["error"] = code }, id); Send("end", new(), id); }

    void Send(string type, JsonObject payload, int id)
    {
        payload["type"] = type; payload["id"] = id;
        string js = $"window.__yoga2Speech && window.__yoga2Speech.receive({payload.ToJsonString()})";
        // WebView2 is used from the UI thread only.
        owner.BeginInvoke(() => _ = core.ExecuteScriptAsync(js));
    }
}
