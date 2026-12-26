using System;
using System.Collections.Generic;
using System.IO;
using System.Threading.Tasks;

namespace Yoga2;

/// May the page have the camera, may it listen (docs/REMOTE.md 「相機和麥克風」)? Windows asks nobody for a desktop program, so the app asks, each on its own, one question at a time.
/// 「允許」 is kept in the app's folder and not asked again. 「不允許」 is not kept here: the page keeps that wish off, crosses the button out and comes back only when the person
/// presses it, and then they are asked once more. Plain .NET, run by windows/Tests/MediaConsentTest.cs.
sealed class MediaConsent
{
    public const string Camera = "camera", Microphone = "microphone";
    readonly string folder;
    readonly Func<string, Task<bool>> ask;
    readonly object gate = new();
    readonly Dictionary<string, Task<bool>> asking = new();
    readonly HashSet<string> yes = new();
    Task last = Task.CompletedTask;

    /// ask: puts the question on the screen → the person's answer.
    public MediaConsent(string folder, Func<string, Task<bool>> ask) { this.folder = folder; this.ask = ask; }

    string Mark(string what) => Path.Combine(folder, "allowed." + what);

    /// The person has said yes to it, now or in an earlier run.
    public bool Allowed(string what) { lock (gate) return yes.Contains(what) || File.Exists(Mark(what)); }

    /// Asked for twice while the question is on the screen, it is one question.
    public Task<bool> May(string what)
    {
        lock (gate)
        {
            if (Allowed(what)) return Task.FromResult(true);
            if (asking.TryGetValue(what, out var now)) return now;
            var before = last; var mine = Task.Run(() => Turn(what, before));
            asking[what] = mine; last = mine;
            return mine;
        }
    }

    async Task<bool> Turn(string what, Task before)
    {
        try { await before.ConfigureAwait(false); } catch { /* the other question's trouble */ }
        bool said = false;
        try { said = await ask(what).ConfigureAwait(false); } catch { /* it could not be asked: no answer is a no */ }
        lock (gate)
        {
            asking.Remove(what);
            if (said) { yes.Add(what); try { Directory.CreateDirectory(folder); File.WriteAllBytes(Mark(what), Array.Empty<byte>()); } catch (Exception no) when (no is IOException or UnauthorizedAccessException) { /* asked again next time */ } }
        }
        return said;
    }
}
