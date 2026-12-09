import Foundation
import Network

/// Serves the web files packed in the app (Resources/web) on 127.0.0.1, so the
/// app works offline. A fixed port keeps one page origin across launches; the
/// AI library keeps its model copy per origin, so it is copied only once.
final class LocalServer {
    let root: URL
    private var listener: NWListener?
    private let queue = DispatchQueue(label: "yoga2.local-server")
    private static let types = ["html": "text/html; charset=utf-8", "js": "text/javascript", "mjs": "text/javascript", "json": "application/json",
                                "css": "text/css", "wasm": "application/wasm", "glb": "model/gltf-binary", "png": "image/png", "svg": "image/svg+xml",
                                "txt": "text/plain; charset=utf-8", "md": "text/plain; charset=utf-8", "ico": "image/x-icon"]

    init(root: URL) { self.root = root.standardizedFileURL }

    /// Starts on the first free port from `ports`; calls back with the base URL or nil.
    func start(ports: [UInt16] = [47123, 47124, 47125, 47126], ready: @escaping (URL?) -> Void) {
        guard let port = ports.first, let nwPort = NWEndpoint.Port(rawValue: port) else { return ready(nil) }
        let parameters = NWParameters.tcp
        parameters.requiredLocalEndpoint = .hostPort(host: "127.0.0.1", port: nwPort)
        guard let listener = try? NWListener(using: parameters) else { return start(ports: Array(ports.dropFirst()), ready: ready) }
        listener.newConnectionHandler = { [weak self] connection in self?.serve(connection) }
        listener.stateUpdateHandler = { [weak self] state in
            switch state {
            case .ready: DispatchQueue.main.async { ready(URL(string: "http://127.0.0.1:\(port)/")) }
            case .failed: listener.cancel(); DispatchQueue.main.async { self?.start(ports: Array(ports.dropFirst()), ready: ready) }
            default: break
            }
        }
        self.listener = listener
        listener.start(queue: queue)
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

    /// Answers one GET or HEAD request, then closes the connection.
    private func respond(_ connection: NWConnection, head: String) {
        let parts = head.split(separator: "\r\n").first?.split(separator: " ") ?? []
        let method = parts.first.map(String.init) ?? ""
        var path = parts.count > 1 ? String(parts[1]) : "/"
        if let query = path.firstIndex(where: { $0 == "?" || $0 == "#" }) { path = String(path[..<query]) }
        path = path.removingPercentEncoding ?? path
        if path.hasSuffix("/") { path += "index.html" }
        let file = root.appendingPathComponent(String(path.drop(while: { $0 == "/" }))).standardizedFileURL
        var status = "200 OK", body = Data(), type = "application/octet-stream"
        if !["GET", "HEAD"].contains(method) { status = "405 Method Not Allowed" }
        else if !file.path.hasPrefix(root.path + "/") { status = "403 Forbidden" }
        else if let data = try? Data(contentsOf: file, options: .mappedIfSafe) { body = data; type = Self.types[file.pathExtension.lowercased()] ?? type }
        else { status = "404 Not Found" }
        let header = "HTTP/1.1 \(status)\r\nContent-Type: \(type)\r\nContent-Length: \(body.count)\r\nCache-Control: no-cache\r\nConnection: close\r\n\r\n"
        var reply = Data(header.utf8)
        if method == "GET" { reply.append(body) }
        connection.send(content: reply, completion: .contentProcessed { _ in connection.cancel() })
    }
}
