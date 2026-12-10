import Foundation

// The Mac's own AI (mac/Yoga2/SystemLLM.swift, the same code the apps run) for the voice tests:
// one JSON request per line on stdin, one JSON answer per line on stdout.
//   in:  {"id": 1, "messages": [...], "maxTokens": 12, "temperature": 0}   or {"cmd": "status"}
//   out: {"id": 1, "text": "..."} | {"id": 1, "error": "..."} | the status object
// Built and run by scripts/run-voice-ai-qa.mjs --models system:
//   swiftc -parse-as-library -o .cache/system-llm-tool mac/Yoga2/SystemLLM.swift scripts/system-llm-tool.swift

@main struct SystemLLMTool {
    static func main() async {
        func write(_ object: [String: Any]) {
            if let data = try? JSONSerialization.data(withJSONObject: object), let line = String(data: data, encoding: .utf8) { print(line); fflush(stdout) }
        }
        while let line = readLine() {
            guard let data = line.data(using: .utf8), let msg = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { continue }
            if msg["cmd"] as? String == "status" { SystemLLM.prewarm(); write(SystemLLM.status()); continue }
            let id = msg["id"] as? Int ?? 0
            do {
                let text = try await SystemLLM.respond(msg["messages"] as? [[String: Any]] ?? [], maxTokens: msg["maxTokens"] as? Int ?? 160,
                                                       temperature: (msg["temperature"] as? NSNumber)?.doubleValue ?? 0.3)
                write(["id": id, "text": text])
            } catch { write(["id": id, "error": "\(error)"]) }
        }
    }
}
