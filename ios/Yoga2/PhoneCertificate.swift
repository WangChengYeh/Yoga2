import Foundation
import Security

/// The phone's own certificates, and a Mac's (issue 2783), for the server on its Wi-Fi (issue 2477, docs/REMOTE.md): no domain, no company, nothing paid. The phone makes a small
/// authority of its own once; the computer is told to trust it for this one connection. With it the phone signs a certificate for the address it has now,
/// and a new one when the Wi-Fi gives another address, so the computer trusts once. Nothing here writes to the keychain (RemoteCertificate does), so
/// the unit test builds and runs it as it is (tests/remote-certificate.test.js).
enum PhoneCertificate {
    // DER, as much of it as a certificate needs.
    static func der(_ tag: UInt8, _ body: [UInt8]) -> [UInt8] {
        if body.count < 128 { return [tag, UInt8(body.count)] + body }
        var size: [UInt8] = [], n = body.count; while n > 0 { size.insert(UInt8(n & 255), at: 0); n >>= 8 }
        return [tag, 0x80 | UInt8(size.count)] + size + body
    }
    static func list(_ parts: [UInt8]...) -> [UInt8] { der(0x30, parts.flatMap { $0 }) }
    static func number(_ bytes: [UInt8]) -> [UInt8] { der(2, (bytes.first ?? 0) & 0x80 != 0 ? [0] + bytes : bytes) }
    static func octets(_ bytes: [UInt8]) -> [UInt8] { der(4, bytes) }
    static func bits(_ bytes: [UInt8], unused: UInt8 = 0) -> [UInt8] { der(3, [unused] + bytes) }
    static func time(_ date: Date) -> [UInt8] {
        let f = DateFormatter(); f.locale = Locale(identifier: "en_US_POSIX"); f.timeZone = TimeZone(identifier: "UTC"); f.calendar = Calendar(identifier: .gregorian)
        f.dateFormat = "yyyyMMddHHmmss'Z'"; let whole = f.string(from: date)
        return date < Date(timeIntervalSince1970: 2_524_608_000) ? der(0x17, Array(whole.dropFirst(2).utf8)) : der(0x18, Array(whole.utf8)) // to 2049 with two digits, as the standard has it
    }
    static func name(_ text: String) -> [UInt8] { list(der(0x31, list([6, 3, 0x55, 4, 3], der(0x0C, Array(text.utf8))))) }
    static func more(_ id: UInt8, critical: Bool = false, _ value: [UInt8]) -> [UInt8] { list([6, 3, 0x55, 0x1D, id], critical ? [1, 1, 0xFF] : [], octets(value)) }

    private static let signedWith = list([6, 8, 0x2A, 0x86, 0x48, 0xCE, 0x3D, 4, 3, 2]) // ECDSA with SHA-256
    private static let day = 86400.0

    static func publicBytes(_ key: SecKey) -> [UInt8]? { SecKeyCopyPublicKey(key).flatMap { SecKeyCopyExternalRepresentation($0, nil) as Data? }.map { [UInt8]($0) } }
    /// Which key it is, for the certificate that names its maker: the first bytes of the public key's own point.
    private static func mark(_ point: [UInt8]) -> [UInt8] { Array(point.dropFirst().prefix(20)) }

    private static func certificate(serial: [UInt8], maker: String, owner: String, from: Date, to: Date, point: [UInt8], extras: [UInt8], by authority: SecKey) -> Data? {
        let key = list(list([6, 7, 0x2A, 0x86, 0x48, 0xCE, 0x3D, 2, 1], [6, 8, 0x2A, 0x86, 0x48, 0xCE, 0x3D, 3, 1, 7]), bits(point)) // a P-256 key
        let body = list(der(0xA0, number([2])), number(serial), signedWith, name(maker), list(time(from), time(to)), name(owner), key, der(0xA3, der(0x30, extras)))
        guard let signature = SecKeyCreateSignature(authority, .ecdsaSignatureMessageX962SHA256, Data(body) as CFData, nil) as Data? else { return nil }
        return Data(list(body, signedWith, bits([UInt8](signature))))
    }
    private static func serial() -> [UInt8] { var bytes = [UInt8](repeating: 0, count: 16); _ = SecRandomCopyBytes(kSecRandomDefault, 16, &bytes); bytes[0] = bytes[0] & 0x7F | 1; return bytes }

    /// The phone's own authority: it can vouch for addresses only, never for a name (example.com), so a computer that trusts it trusts it for nothing else.
    static func authority(_ key: SecKey, called: String, now: Date = Date()) -> Data? {
        guard let point = publicBytes(key) else { return nil }
        let extras = more(0x13, critical: true, list([1, 1, 0xFF], number([0]))) // an authority, for certificates only one step below
            + more(0x0F, critical: true, bits([0x04], unused: 2)) // it signs certificates and nothing else
            + more(0x1E, critical: true, list(der(0xA1, list(der(0x82, []))))) // no name at all: every DNS name is shut out
            + more(0x0E, octets(mark(point)))
        return certificate(serial: serial(), maker: called, owner: called, from: now - day, to: now + 3650 * day, point: point, extras: extras, by: key)
    }

    /// For the address the phone has now.
    static func server(_ key: SecKey, address: [UInt8], authority: SecKey, called: String, now: Date = Date()) -> Data? {
        guard address.count == 4, let point = publicBytes(key), let maker = publicBytes(authority) else { return nil }
        let extras = more(0x13, critical: true, list()) + more(0x0F, critical: true, bits([0x80], unused: 7))
            + more(0x25, list([6, 8, 0x2B, 6, 1, 5, 5, 7, 3, 1])) // a server
            + more(0x11, list(der(0x87, address)))
            + more(0x0E, octets(mark(point))) + more(0x23, list(der(0x80, mark(maker))))
        return certificate(serial: serial(), maker: called, owner: "Yoga 3D City on this device", from: now - day, to: now + lasts * day, point: point, extras: extras, by: authority)
    }
    static let lasts = 365.0, renewed = 30.0 // days; a new one is made that long before its end

    static func pem(_ certificate: Data) -> String {
        "-----BEGIN CERTIFICATE-----\n" + certificate.base64EncodedString(options: [.lineLength64Characters, .endLineWithLineFeed]) + "\n-----END CERTIFICATE-----\n"
    }
}
