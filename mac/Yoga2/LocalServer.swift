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
        parameters.allowLocalEndpointReuse = true
        guard let listener = try? NWListener(using: parameters) else { return DispatchQueue.main.async { opened(false) } }
        var answered = false
        listener.newConnectionHandler = { [weak self] connection in self?.serve(connection) }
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
    func ensureRunning() {
        queue.async { [weak self] in
            guard let self, self.port != nil else { return }
            if case .ready? = self.listener?.state { return }
            self.note("not ready at foreground (\(String(describing: self.listener?.state)))")
            self.listener?.stateUpdateHandler = nil; self.listener?.cancel(); self.listener = nil
            self.restart(after: 0)
        }
    }

    private func serve(_ connection: NWConnection) {
        connection.start(queue: queue)
        receive(connection, buffer: Data())
    }

    private func receive(_ connection: NWConnection, buffer: Data) {
        connection.receive(minimumIncompleteLength: 1, maximumLength: 65536) { [weak self] data, _, done, error in
            guard let self else { return connection.cancel() }
            var buffer = buffer
            if let data { buffer.append(data) }
            if let end = buffer.range(of: Data("\r\n\r\n".utf8)) {
                let head = String(decoding: buffer[..<end.lowerBound], as: UTF8.self)
                self.respond(connection, head: head)
            } else if done || error != nil || buffer.count > 65536 { connection.cancel() }
            else { self.receive(connection, buffer: buffer) }
        }
    }

    /// Answers one GET or HEAD request, then closes the connection. Files are sent in
    /// 4 MB pieces, so a 2 GB model is never held in memory at once.
    private func respond(_ connection: NWConnection, head: String) {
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
        else if !file.path.hasPrefix(base.path + "/") { status = "403 Forbidden" }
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
