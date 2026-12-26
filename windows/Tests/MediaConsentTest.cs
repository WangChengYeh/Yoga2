using System;
using System.Collections.Generic;
using System.IO;
using System.Threading.Tasks;
using Yoga2;

// The camera and the microphone are asked for before they open, one question at a time; a yes is kept, a no is asked again only when the page comes back.
static class MediaConsentTest
{
    public static async Task Run()
    {
        string folder = Path.Combine(Path.GetTempPath(), "yoga2-consent-" + Guid.NewGuid().ToString("N"));
        try
        {
            var asked = new List<string>(); var answers = new Queue<TaskCompletionSource<bool>>();
            MediaConsent New() => new(folder, what => { var one = new TaskCompletionSource<bool>(); lock (asked) { asked.Add(what); answers.Enqueue(one); } return one.Task; });
            async Task Until(int n) { for (int i = 0; i < 400; i++) { lock (asked) if (asked.Count >= n) return; await Task.Delay(5); } throw new Exception($"FAIL: question {n} never came"); }
            void Say(bool yes) { TaskCompletionSource<bool> one; lock (asked) one = answers.Dequeue(); one.SetResult(yes); }

            var consent = New();
            RoundGateTest.Check(!consent.Allowed(MediaConsent.Camera) && !consent.Allowed(MediaConsent.Microphone), "nothing is allowed before the person says so");
            var camera = consent.May(MediaConsent.Camera); var microphone = consent.May(MediaConsent.Microphone); var twice = consent.May(MediaConsent.Camera);
            await Until(1); await Task.Delay(60);
            RoundGateTest.Check(asked.Count == 1 && asked[0] == MediaConsent.Camera && !camera.IsCompleted && !microphone.IsCompleted, "both asked for at once: one question on the screen, nothing opens meanwhile");
            Say(false); RoundGateTest.Check(!await camera && !await twice, "no: refused, to both who asked");
            await Until(2); RoundGateTest.Check(asked[1] == MediaConsent.Microphone, "then the microphone, on its own");
            Say(true); RoundGateTest.Check(await microphone && consent.Allowed(MediaConsent.Microphone) && !consent.Allowed(MediaConsent.Camera), "yes to one is no yes to the other");
            RoundGateTest.Check(await consent.May(MediaConsent.Microphone) && asked.Count == 2, "a yes is not asked for again");
            var again = consent.May(MediaConsent.Camera); await Until(3); Say(true);
            RoundGateTest.Check(await again, "a no is asked once more when the page comes back for it");
            var next = New();
            RoundGateTest.Check(next.Allowed(MediaConsent.Camera) && await next.May(MediaConsent.Microphone) && asked.Count == 3, "the app opened again: what was allowed still is");
            var broken = new MediaConsent(Path.Combine(folder, "other"), _ => throw new InvalidOperationException());
            RoundGateTest.Check(!await broken.May(MediaConsent.Camera) && !broken.Allowed(MediaConsent.Camera), "a question that cannot be shown is a no");
        }
        finally { try { Directory.Delete(folder, true); } catch (DirectoryNotFoundException) { } }
    }
}
