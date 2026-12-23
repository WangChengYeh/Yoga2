namespace Yoga2;

/// How Windows' answer for a round (SpeechRecognitionResultStatus, by its name) is told to the page, in the browsers' own error
/// words. Only a round that heard nothing is 'no-speech': the page listens again at once after it, for ever; 'network' is said to
/// the person. No Windows types: tested alone (windows/Tests).
static class SpeechErrors
{
    /// A round that ended without words.
    public static string OfRound(string status) => status switch
    {
        "NetworkFailure" => "network",
        "MicrophoneUnavailable" => "audio-capture",
        _ => "no-speech",
    };
    /// The recognizer that could not be made ready for the language.
    public static string OfLanguage(string status) => status == "NetworkFailure" ? "network" : "language-not-supported";
}
