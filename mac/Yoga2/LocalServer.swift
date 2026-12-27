import Foundation
import Network

/// Serves the web files packed in the app (Resources/web) on 127.0.0.1, so the
/// app works offline. A fixed port keeps one page origin across launches; the
/// AI library keeps its model copy per origin, so it is copied only once.
final class LocalServer {
    let root: URL
    /// Folder of model files put in by hand, served at /local-models/<name> (see localModels).
    let models: URL?
    private var listener: NWListener?
    private let queue = DispatchQueue(label: "yoga2.local-server")
    private static let types = ["html": "text/html; charset=utf-8", "js": "text/javascript", "mjs": "text/javascript", "json": "application/json",
                                "css": "text/css", "wasm": "application/wasm", "glb": "model/gltf-binary", "png": "image/png", "svg": "image/svg+xml",
                                "txt": "text/plain; charset=utf-8", "md": "text/plain; charset=utf-8", "ico": "image/x-icon"]

    init(root: URL, models: URL? = nil) { self.root = root.standardizedFileURL; self.models = models?.standardizedFileURL }

    /// The .litertlm files in the models folder, for the page (window.__yoga2LocalModels).
    static func localModels(in folder: URL?) -> [[String: String]] {
        guard let folder, let names = try? FileManager.default.contentsOfDirectory(atPath: folder.path) else { return [] }
        return names.filter { $0.hasSuffix(".litertlm") }.sorted().map { ["file": $0, "url": "./local-models/" + ($0.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? $0)] }
    }

    /// A self-test without sound (--self-test … --mute): the person asked why the test cannot turn its own sound off (2026-12-25).
    static let muted = CommandLine.arguments.contains("--self-test") && CommandLine.arguments.contains("--mute")
    /// In the page, before anything of it runs: what goes to the loudspeaker goes through a gain of 0, media are muted, and WebKit's own voice
    /// speaks at volume 0. All of it still plays, starts and ends as with sound, so the checks see the same. (The iPhone's voice is the
    /// app's own: SpeechBridge.swift.)
    static let muteScript = """
    (() => {
      const connect = AudioNode.prototype.connect, quiet = new WeakMap();
      AudioNode.prototype.connect = function (to, ...rest) {
        if (!(to instanceof AudioDestinationNode) || quiet.get(to) === this) return connect.call(this, to, ...rest);
        if (!quiet.has(to)) { const zero = to.context.createGain(); zero.gain.value = 0; quiet.set(to, zero); connect.call(zero, to); }
        connect.call(this, quiet.get(to), ...rest); return to;
      };
      const play = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { this.muted = true; return play.call(this); };
      if (window.SpeechSynthesis) { const speak = SpeechSynthesis.prototype.speak; SpeechSynthesis.prototype.speak = function (u) { u.volume = 0; return speak.call(this, u); }; }
      window.__yoga2TestMuted = true;
    })();
    """

    /// In a self-test's page: Chinese, whatever language the Mac or the simulator is set to (index.html: a first visit follows the device). Its checks read and speak Chinese.
    static let testInChinese = "try{localStorage.getItem('yoga2.language')||localStorage.setItem('yoga2.language','zh')}catch(e){};"

    static func localModelsScript(in folder: URL?) -> String {
        let data = (try? JSONSerialization.data(withJSONObject: localModels(in: folder))) ?? Data("[]".utf8)
        return "window.__yoga2LocalModels=" + String(decoding: data, as: UTF8.self) + ";"
    }

    /// The port the page was given. Once the page is open the server must come back on this one:
    /// the page's origin never changes, so another port would leave every later file unreachable.
    private(set) var port: UInt16?
    private var restarting = false
    /// Last few things that happened to the listener, for the debug bundle (window.__yoga2LocalServer).
    private(set) var notes: [String] = []
    private func note(_ text: String) { notes.append("\(ISO8601DateFormatter().string(from: Date())) \(text)"); if notes.count > 20 { notes.removeFirst(notes.count - 20) } }

    /// Starts on the first free port from `ports`; calls back with the base URL or nil.
    func start(ports: [UInt16] = [47123, 47124, 47125, 47126], ready: @escaping (URL?) -> Void) {
        guard let port = ports.first else { return ready(nil) }
        listen(on: port, opened: { [weak self] ok in
            if ok { self?.port = port; ready(URL(string: "http://127.0.0.1:\(port)/")) } else { self?.start(ports: Array(ports.dropFirst()), ready: ready) }
        })
    }

    /// One listener on `port`. `opened` is called once, on the main queue: true when it is ready.
    /// After that, a listener that fails or is cancelled (iOS takes it away from an app left in the
    /// background: issue 574, every file "Load failed" after four hours, level 7 would not open)
    /// is started again on the same port.
    private func listen(on port: UInt16, opened: @escaping (Bool) -> Void) {
        guard let nwPort = NWEndpoint.Port(rawValue: port) else { return DispatchQueue.main.async { opened(false) } }
        let parameters = NWParameters.tcp
        parameters.requiredLocalEndpoint = .hostPort(host: "127.0.0.1", port: nwPort)
        // Kept (issue 2086): so the same port can be had again at once after iOS took the listener away (issues 574, 1417). It does not
        // let a second listener share the port: measured on a Mac in one program, it gets "Address already in use" with or without this.
        parameters.allowLocalEndpointReuse = true
        guard let listener = try? NWListener(using: parameters) else { return DispatchQueue.main.async { opened(false) } }
        var answered = false
        listener.newConnectionHandler = { [weak self] connection in self?.serve(connection, port) }
        listener.stateUpdateHandler = { [weak self, weak listener] state in
            guard let self, let listener, self.listener === listener else { return }
            switch state {
            case .ready:
                self.restarting = false
                if !answered { answered = true; DispatchQueue.main.async { opened(true) } } else { self.note("ready again on \(port)") }
            case .failed(let error), .waiting(let error):
                self.note("listener \(state) \(error)")
                listener.cancel(); self.listener = nil
                if !answered { answered = true; DispatchQueue.main.async { opened(false) } } else { self.restart(after: 0.5) }
            case .cancelled:
                self.note("listener cancelled"); self.listener = nil
                if answered { self.restart(after: 0.5) }
            default: break
            }
        }
        self.listener = listener
        listener.start(queue: queue)
    }

    private func restart(after seconds: Double) {
        guard let port, !restarting else { return }
        restarting = true
        queue.asyncAfter(deadline: .now() + seconds) { [weak self] in
            guard let self else { return }
            self.note("restart on \(port)")
            self.listen(on: port, opened: { [weak self] ok in
                guard let self else { return }
                self.queue.async { self.restarting = false; if !ok { self.restart(after: 2) } }
            })
        }
    }

    /// When the app comes back to the front: the listener may be gone without a word.
    func ensureRunning() { check() }

    /// Does the server answer? Asked the way the page asks: version.json over 127.0.0.1. A listener that says it is ready
    /// may answer nothing (issue 1417, iPhone: every file "Load failed" for minutes, in the front and after it, the
    /// listener "ready" all along and nothing noted). Not answering, it is started again on the same port.
    /// done(answers): on this server's queue, after a restart once it has been asked again.
    func check(_ done: ((Bool) -> Void)? = nil) {
        queue.async { [weak self] in
            guard let self, self.port != nil else { done?(false); return }
            let state = self.listener?.state
            let again = { (why: String) in
                self.note(why); self.listener?.stateUpdateHandler = nil; self.listener?.cancel(); self.listener = nil
                self.restart(after: 0)
                self.queue.asyncAfter(deadline: .now() + 1) { self.ask { ok in self.note(ok ? "answers again" : "still not answering"); done?(ok) } }
            }
            guard case .ready? = state else { return again("not ready (\(String(describing: state)))") }
            self.ask { ok in if ok { done?(true) } else { self.queue.async { again("ready but not answering") } } }
        }
    }

    private let asking = DispatchQueue(label: "yoga2.local-server.ask")
    /// One HEAD /version.json to itself; answered(true) on a 200 within two seconds.
    private func ask(_ answered: @escaping (Bool) -> Void) {
        guard let port, let nwPort = NWEndpoint.Port(rawValue: port) else { return answered(false) }
        let connection = NWConnection(host: "127.0.0.1", port: nwPort, using: .tcp)
        var finished = false
        let finish = { (ok: Bool) in self.asking.async { if finished { return }; finished = true; connection.cancel(); answered(ok) } }
        connection.stateUpdateHandler = { state in if case .failed = state { finish(false) } }
        connection.start(queue: asking)
        connection.send(content: Data("HEAD /version.json HTTP/1.1\r\nHost: 127.0.0.1:\(port)\r\nConnection: close\r\n\r\n".utf8), completion: .contentProcessed { error in if error != nil { finish(false) } })
        connection.receive(minimumIncompleteLength: 12, maximumLength: 512) { data, _, _, _ in finish(data.map { String(decoding: $0, as: UTF8.self).hasPrefix("HTTP/1.1 200") } ?? false) }
        asking.asyncAfter(deadline: .now() + 2) { finish(false) }
    }

    private func serve(_ connection: NWConnection, _ port: UInt16) {
        connection.start(queue: queue)
        receive(connection, port, buffer: Data())
    }

    private func receive(_ connection: NWConnection, _ port: UInt16, buffer: Data) {
        connection.receive(minimumIncompleteLength: 1, maximumLength: 65536) { [weak self] data, _, done, error in
            guard let self else { return connection.cancel() }
            var buffer = buffer
            if let data { buffer.append(data) }
            if let end = buffer.range(of: Data("\r\n\r\n".utf8)) {
                let head = String(decoding: buffer[..<end.lowerBound], as: UTF8.self)
                self.respond(connection, port, head: head)
            } else if done || error != nil || buffer.count > 65536 { connection.cancel() }
            else { self.receive(connection, port, buffer: buffer) }
        }
    }

    /// Answers one GET or HEAD request, then closes the connection. Files are sent in
    /// 4 MB pieces, so a 2 GB model is never held in memory at once.
    private func respond(_ connection: NWConnection, _ port: UInt16, head: String) {
        let parts = head.split(separator: "\r\n").first?.split(separator: " ") ?? []
        let method = parts.first.map(String.init) ?? ""
        var path = parts.count > 1 ? String(parts[1]) : "/"
        if let query = path.firstIndex(where: { $0 == "?" || $0 == "#" }) { path = String(path[..<query]) }
        path = path.removingPercentEncoding ?? path
        if path.hasSuffix("/") { path += "index.html" }
        var base = root, relative = String(path.drop(while: { $0 == "/" }))
        if let models, relative.hasPrefix("local-models/") { base = models; relative = String(relative.dropFirst("local-models/".count)) }
        let file = base.appendingPathComponent(relative).standardizedFileURL
        var status = "200 OK", size: UInt64 = 0, type = "application/octet-stream", handle: FileHandle?
        if !["GET", "HEAD"].contains(method) { status = "405 Method Not Allowed" }
        else if !AppGuard.meant(forPort: port, head: head) || !file.path.hasPrefix(base.path + "/") { status = "403 Forbidden" }
        else if let attributes = try? FileManager.default.attributesOfItem(atPath: file.path), attributes[.type] as? FileAttributeType == .typeRegular,
                let opened = try? FileHandle(forReadingFrom: file) {
            handle = opened; size = (attributes[.size] as? NSNumber)?.uint64Value ?? 0; type = Self.types[file.pathExtension.lowercased()] ?? type
        } else { status = "404 Not Found" }
        let header = "HTTP/1.1 \(status)\r\nContent-Type: \(type)\r\nContent-Length: \(size)\r\nCache-Control: no-cache\r\nConnection: close\r\n\r\n"
        connection.send(content: Data(header.utf8), completion: .contentProcessed { [weak self] error in
            guard method == "GET", error == nil, let handle, let self else { try? handle?.close(); return connection.cancel() }
            self.sendBody(connection, handle)
        })
    }

    private func sendBody(_ connection: NWConnection, _ handle: FileHandle) {
        let piece = (try? handle.read(upToCount: 4 << 20)) ?? nil
        guard let piece, !piece.isEmpty else { try? handle.close(); return connection.send(content: nil, isComplete: true, completion: .contentProcessed { _ in connection.cancel() }) }
        connection.send(content: piece, completion: .contentProcessed { [weak self] error in
            if error != nil { try? handle.close(); return connection.cancel() }
            self?.queue.async { self?.sendBody(connection, handle) }
        })
    }
}
