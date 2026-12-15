using System.Threading.Tasks;

namespace Yoga2;

/// One recognition at a time on the reused recognizer (issue 679, second review). A round begins only when the
/// last one has really finished; waiting longer than the limit does not start it alongside (the caller ends it as
/// 'aborted' and the page listens again). No Windows types: tested alone (windows/Tests, run by the Check workflow).
sealed class RoundGate
{
    readonly object guard = new();
    Task last = Task.CompletedTask;

    /// True when the last round has finished, waiting up to waitMs for it.
    public async Task<bool> Free(int waitMs)
    {
        Task round; lock (guard) round = last;
        if (!round.IsCompleted) await Task.WhenAny(round, Task.Delay(waitMs));
        return round.IsCompleted;
    }

    /// The round starting now, or null if one still runs (checked and taken in one step). Set the result of what it
    /// returns when its recognition has ended (cancelled or not).
    public TaskCompletionSource? TryBegin()
    {
        lock (guard)
        {
            if (!last.IsCompleted) return null;
            var done = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
            last = done.Task;
            return done;
        }
    }

    public bool Busy { get { lock (guard) return !last.IsCompleted; } }
}
