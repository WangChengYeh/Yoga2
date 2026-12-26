using System;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Threading.Tasks;
using Microsoft.Web.WebView2.Core;
using Windows.Globalization;
using Windows.Media.SpeechRecognition;

namespace Yoga2;

/// Supplies webkitSpeechRecognition to the page from Windows speech recognition
/// (one page session = one recognition of one sentence; speech-shim.js is the page side, the same file as Android).
/// As the browsers do (issue 658): stop() ends the sentence with what was heard so far as the final result;
/// abort() drops it, with error 'aborted' and no result. One recognizer per language is kept and reused, so a
/// sentence does not wait for the dictation grammar to be compiled again. Because it is reused (issue 679), each
/// round is its own: the next RecognizeAsync starts only after the last one has really finished (cancelled or
/// not; RoundGate). If it has not within LetGoMs, the new round does not start alongside it: it ends as
/// 'aborted', which the page takes as an empty round and listens again. The recognizer for another language is
/// made only once no round runs, so one in use is never disposed. A hypothesis goes only to the round that is
/// listening now (`listeningRound`), so words from a round being cancelled never reach the next one.
sealed class SpeechBridge
{
    readonly CoreWebView2 core;
    readonly System.Windows.Forms.Control owner;
    SpeechRecognizer? recognizer;
    string recognizerLang = "";
    Windows.Foundation.IAsyncOperation<SpeechRecognitionResult>? listening;
    int session;
    string heard = "";
    volatile bool ended;
    volatile int listeningRound;          // the round whose RecognizeAsync is running now; 0: none
    readonly RoundGate rounds = new();
    const int LetGoMs = 2000;

    readonly MediaConsent consent;
    public SpeechBridge(CoreWebView2 core, System.Windows.Forms.Control owner, MediaConsent consent) { this.core = core; this.owner = owner; this.consent = consent; }

    public void Receive(string json)
    {
        try
        {
            var body = JsonNode.Parse(json)!;
            string cmd = (string?)body["cmd"] ?? ""; int id = (int?)body["id"] ?? 0;
            if (cmd == "start") _ = StartAsync(id, (string?)body["lang"] ?? "zh-TW");
            else if (cmd == "stop" && id == session) Finish(id, aborted: false);
            else if (cmd == "abort" && id == session) Finish(id, aborted: true);
        }
        catch { }
    }

    /// Ends the sentence now: stop gives what was heard so far, abort gives 'aborted'. The recognition's own
    /// end (RecognizeAsync finishing after the cancel) is then ignored.
    void Finish(int id, bool aborted)
    {
        if (ended || id != session) return;
        ended = true;
        try { listening?.Cancel(); } catch { }
        if (aborted) Send("error", new() { ["error"] = "aborted" }, id);
        else if (!string.IsNullOrWhiteSpace(heard)) Send("result", new() { ["transcript"] = heard, ["isFinal"] = true, ["confidence"] = 0.9 }, id);
        Send("audioend", new(), id); Send("end", new(), id);
    }

    /// The recognizer for this language, or why there is none, in the page's words.
    async Task<(SpeechRecognizer? ready, string why)> RecognizerFor(string lang)
    {
        if (recognizer != null && recognizerLang == lang) return (recognizer, "");
        recognizer?.Dispose(); recognizer = null;
        var created = SpeechRecognizer.SupportedTopicLanguages.Count > 0 ? new SpeechRecognizer(new Language(lang)) : new SpeechRecognizer();
        created.Constraints.Add(new SpeechRecognitionTopicConstraint(SpeechRecognitionScenario.Dictation, "dictation"));
        created.Timeouts.EndSilenceTimeout = TimeSpan.FromSeconds(1.1);
        created.HypothesisGenerated += (_, e) =>
        {
            int round = listeningRound;
            if (round == 0 || round != session || ended) return;   // a round being cancelled, or none
            heard = e.Hypothesis.Text;
            Send("result", new() { ["transcript"] = heard, ["isFinal"] = false, ["confidence"] = 0.9 }, round);
        };
        var compiled = await created.CompileConstraintsAsync();
        if (compiled.Status != SpeechRecognitionResultStatus.Success) { created.Dispose(); return (null, SpeechErrors.OfLanguage(compiled.Status.ToString())); }
        recognizer = created; recognizerLang = lang;
        return (recognizer, "");
    }

    async Task StartAsync(int id, string lang)
    {
        if (!ended && session != 0) Finish(session, aborted: true);
        session = id; heard = ""; ended = false; bool begun = false;
        try
        {
            // Nothing is listened to before the person has allowed the microphone. While they are asked, the page sees the round started, as in the other apps: its 12 s check
            // must not end it. 'audiostart' comes only when it is really listening.
            if (!consent.Allowed(MediaConsent.Microphone))
            {
                begun = true; Send("start", new(), id);
                if (!await consent.May(MediaConsent.Microphone)) { if (id == session && !ended) Fail("not-allowed", id); return; }
                if (id != session || ended) return;
            }
            // The last round may still be finishing its cancel: the recognizer takes one round at a time, and is
            // changed for another language only when none runs.
            if (!await rounds.Free(LetGoMs)) { if (id == session && !ended) Fail("aborted", id); return; }
            if (id != session || ended) return;
            var (active, why) = await RecognizerFor(lang);
            if (id != session || ended) return;
            if (active == null) { Fail(why, id); return; }
            var done = rounds.TryBegin();   // never two at once, whatever came in between
            if (done == null) { Fail("aborted", id); return; }
            if (!begun) Send("start", new(), id); Send("audiostart", new(), id);
            listeningRound = id;
            try { listening = active.RecognizeAsync(); } catch { listeningRound = 0; done.TrySetResult(); throw; }
            SpeechRecognitionResult result;
            try { result = await listening; }
            catch (TaskCanceledException) { return; }
            catch (OperationCanceledException) { return; }
            finally { if (listeningRound == id) listeningRound = 0; done.TrySetResult(); }
            if (id != session || ended) return;
            ended = true;
            if (result.Status == SpeechRecognitionResultStatus.Success && !string.IsNullOrWhiteSpace(result.Text))
                Send("result", new() { ["transcript"] = result.Text, ["isFinal"] = true, ["confidence"] = 0.9 }, id);
            else Send("error", new() { ["error"] = SpeechErrors.OfRound(result.Status.ToString()) }, id);
            Send("audioend", new(), id); Send("end", new(), id);
        }
        catch (UnauthorizedAccessException) { Fail("not-allowed", id); }
        catch (Exception) { if (id == session && !ended) Fail("service-not-allowed", id); }
    }

    void Fail(string code, int id) { if (id != session) return; ended = true; Send("error", new() { ["error"] = code }, id); Send("end", new(), id); }

    void Send(string type, JsonObject payload, int id)
    {
        payload["type"] = type; payload["id"] = id;
        string js = $"window.__yoga2Speech && window.__yoga2Speech.receive({payload.ToJsonString()})";
        // WebView2 is used from the UI thread only.
        owner.BeginInvoke(() => _ = core.ExecuteScriptAsync(js));
    }
}
