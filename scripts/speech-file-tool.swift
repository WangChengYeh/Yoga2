import Foundation
import Speech
import AVFoundation

// Speech → text on this Mac, for the end-to-end test (scripts/run-e2e-video.mjs): the Mac says a
// sentence with `say -v Meijia`, this tool hears the audio file with Apple's on-device recognizer
// (SpeechAnalyzer, macOS 26; no permission prompt, the zh-TW model is part of the system) and the
// text goes to the app's voice input. The apps themselves listen with SFSpeechRecognizer, also on device.
//   usage: speech-file-tool <file.aiff>...   one JSON line per file: {"file":…, "text":…, "ms":…}
//   build: swiftc -parse-as-library -o .cache/speech-file-tool scripts/speech-file-tool.swift
@main struct SpeechFileTool {
    static func main() async {
        func write(_ object: [String: Any]) {
            if let data = try? JSONSerialization.data(withJSONObject: object), let line = String(data: data, encoding: .utf8) { print(line); fflush(stdout) }
        }
        let locale = Locale(identifier: "zh-TW")
        guard await SpeechTranscriber.installedLocales.contains(where: { $0.identifier(.bcp47) == "zh-TW" }) else {
            write(["error": "the zh-TW speech model is not installed on this Mac"]); exit(2)
        }
        for path in CommandLine.arguments.dropFirst() {
            let started = Date()
            do {
                let transcriber = SpeechTranscriber(locale: locale, transcriptionOptions: [], reportingOptions: [], attributeOptions: [])
                let analyzer = SpeechAnalyzer(modules: [transcriber])
                let file = try AVAudioFile(forReading: URL(fileURLWithPath: path))
                async let text: String = { var s = ""; for try await r in transcriber.results { s += String(r.text.characters) }; return s }()
                try await analyzer.start(inputAudioFile: file, finishAfterFile: true)
                write(["file": path, "text": try await text, "ms": Int(Date().timeIntervalSince(started) * 1000)])
            } catch { write(["file": path, "error": "\(error)"]) }
        }
    }
}
