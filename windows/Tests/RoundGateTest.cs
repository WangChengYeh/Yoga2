using System;
using System.Threading.Tasks;
using Yoga2;

// Issue 679, second review: the reused recognizer never runs two rounds at once, even when a cancel takes longer
// than the wait; a quick stop → start waits for the last one; many starts in a row: at most one running.
static class RoundGateTest
{
    internal static void Check(bool ok, string what) { if (!ok) throw new Exception("FAIL: " + what); Console.WriteLine("ok: " + what); }

    static async Task<int> Main()
    {
        var gate = new RoundGate();
        Check(await gate.Free(10), "nothing ran yet: free");

        var slow = gate.TryBegin()!;                       // a round whose cancel takes longer than the wait: it ends only after the check, however slow the machine
        Check(!await gate.Free(100), "the last round is still ending after the wait: not free (the new round is aborted)");
        Check(gate.Busy, "still busy");
        _ = Task.Delay(50).ContinueWith(_ => slow.TrySetResult());
        Check(await gate.Free(1000), "once it has ended: free");

        var quick = gate.TryBegin()!;                      // stop → start at once: the start waits for the end
        _ = Task.Delay(50).ContinueWith(_ => quick.TrySetResult());
        Check(await gate.Free(1000) && !gate.Busy, "a quick stop then start waits for the last round");

        int running = 0, most = 0, aborted = 0; var rnd = new Random(7);
        Check(gate.TryBegin() is { } one && gate.TryBegin() == null && one.TrySetResult(), "a second round cannot begin while one runs");
        async Task Round()
        {
            if (!await gate.Free(30)) { aborted++; return; }
            var done = gate.TryBegin(); if (done == null) { aborted++; return; }
            int now = System.Threading.Interlocked.Increment(ref running); lock (gate) most = Math.Max(most, now);
            await Task.Delay(rnd.Next(1, 60)); System.Threading.Interlocked.Decrement(ref running); done.TrySetResult();
        }
        // Rounds come in on any thread: the check and the start are one step.
        var all = new Task[40]; for (int i = 0; i < all.Length; i++) { all[i] = Task.Run(Round); await Task.Delay(rnd.Next(0, 20)); }
        await Task.WhenAll(all);
        Check(most == 1, $"at most one round at a time (saw {most}, {aborted} aborted)");
        Check(!gate.Busy, "every round ended");

        // No network is told to the person; only a round that heard nothing is listened to again without a word.
        Check(SpeechErrors.OfRound("NetworkFailure") == "network" && SpeechErrors.OfLanguage("NetworkFailure") == "network", "no network: told as that");
        Check(SpeechErrors.OfRound("MicrophoneUnavailable") == "audio-capture" && SpeechErrors.OfLanguage("TopicLanguageNotSupported") == "language-not-supported", "no microphone, no such language");
        Check(SpeechErrors.OfRound("TimeoutExceeded") == "no-speech" && SpeechErrors.OfRound("Success") == "no-speech", "nothing said");
        await RemoteTest.Run();
        await MediaConsentTest.Run();
        return 0;
    }
}
