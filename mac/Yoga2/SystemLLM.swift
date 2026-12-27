import Foundation
#if canImport(FoundationModels)
import FoundationModels
#endif

/// The Mac's or iPhone's own AI: Apple Intelligence through Foundation Models (macOS/iOS 26 and later,
/// on devices with Apple Intelligence turned on). Nothing to download: the system keeps the model.
/// NativeLLM offers it to the page as the candidate {file: "system", backend: "system"} (src/devices/ai/choice.js),
/// and falls back to Gemma 4 when it is not there. The framework is weak-linked (mac/build.sh, the iPhone
/// project), so the app still starts on older systems.
/// scripts/system-llm-tool.swift compiles this same file for the voice tests on the Mac.
enum SystemLLM {
    static let name = "Apple 內建 AI"
    /// The page is in English: then English is what the system's AI must know.
    static var english = false

    /// {available, name, status, reason} for the page's probe. status: available, off (Apple Intelligence
    /// is turned off), notReady (the system is still downloading its model), noDevice, noChinese, old (system too old).
    static func status() -> [String: Any] {
        var facts: [String: Any] = ["available": false, "name": name, "status": "old", "reason": "needs iOS / macOS 26"]
        #if canImport(FoundationModels)
        if #available(iOS 26.0, macOS 26.0, *) {
            let model = SystemLanguageModel.default
            switch model.availability {
            case .available:
                if model.supportsLocale(Locale(identifier: english ? "en_US" : "zh_TW")) { facts["available"] = true; facts["status"] = "available"; facts["reason"] = "" }
                else { facts["status"] = "noChinese"; facts["reason"] = english ? "English not supported" : "Traditional Chinese not supported" }
            case .unavailable(.appleIntelligenceNotEnabled): facts["status"] = "off"; facts["reason"] = "Apple Intelligence is turned off"
            case .unavailable(.modelNotReady): facts["status"] = "notReady"; facts["reason"] = "the system is still getting its model ready"
            case .unavailable(.deviceNotEligible): facts["status"] = "noDevice"; facts["reason"] = "this device has no Apple Intelligence"
            case .unavailable(let other): facts["status"] = "unavailable"; facts["reason"] = "\(other)"
            }
        }
        #endif
        return facts
    }

    static var isAvailable: Bool { status()["available"] as? Bool == true }

    /// Loads the model ahead of the first question.
    static func prewarm() {
        #if canImport(FoundationModels)
        if #available(iOS 26.0, macOS 26.0, *) { LanguageModelSession().prewarm() }
        #endif
    }

    /// The page's chat messages ({role: system|user|assistant, content}); the last one is the question.
    /// temperature 0 means always the same answer (voice commands).
    static func respond(_ messages: [[String: Any]], maxTokens: Int, temperature: Double) async throws -> String {
        #if canImport(FoundationModels)
        if #available(iOS 26.0, macOS 26.0, *) {
            var entries: [Transcript.Entry] = [], last = ""
            let text = { (s: String) in [Transcript.Segment.text(Transcript.TextSegment(content: s))] }
            for (i, m) in messages.enumerated() {
                let content = m["content"] as? String ?? "", role = m["role"] as? String
                if i == messages.count - 1 { last = content }
                else if role == "system" { entries.append(.instructions(Transcript.Instructions(segments: text(content), toolDefinitions: []))) }
                else if role == "assistant" { entries.append(.response(Transcript.Response(assetIDs: [], segments: text(content)))) }
                else { entries.append(.prompt(Transcript.Prompt(segments: text(content)))) }
            }
            let session = LanguageModelSession(transcript: Transcript(entries: entries))
            let options = temperature <= 0
                ? GenerationOptions(sampling: .greedy, maximumResponseTokens: maxTokens)
                : GenerationOptions(temperature: temperature, maximumResponseTokens: maxTokens)
            return try await session.respond(to: last, options: options).content.trimmingCharacters(in: .whitespacesAndNewlines)
        }
        #endif
        throw NSError(domain: "SystemLLM", code: 1, userInfo: [NSLocalizedDescriptionKey: "Apple Intelligence is not available"])
    }
}
