import Foundation
import SystemConfiguration

/// Where the AI finds a Mac, for 「讓 AI 操作」 (issue 2783, docs/REMOTE.md): the Mac itself, for an AI on the same one, and its address on its own network. The server listens
/// at these two and nowhere else. Two, because the Mac's firewall holds whatever comes in at the network's address until the person has allowed the app, from the same Mac
/// too, and because that address changes with the network; 127.0.0.1 does neither.
/// Only Foundation and SystemConfiguration here, so the unit test builds and runs it as it is (tests/desktop-remote.test.js).
enum RemotePlace {
    /// One network card as macOS lists it.
    struct Card { let name: String, address: [UInt8], mask: [UInt8] }

    /// The Mac itself: nobody else can come in there.
    static let itself = RemoteGuard.Net(address: [127, 0, 0, 1], mask: [255, 0, 0, 0])

    /// macOS calls Ethernet and Wi-Fi cards en0, en1…; a VPN is utun or ppp, a virtual machine's network bridge, vmenet or vmnet, AirDrop's awdl. An address
    /// of 169.254 is one the card gave itself: there is no network behind it. Of two real ones, the one the Mac uses first.
    static func choose(_ cards: [Card], first: String?) -> RemoteGuard.Net? {
        let real = cards.filter { $0.name.hasPrefix("en") && $0.address.count == 4 && $0.mask.count == 4 && Array($0.address[..<2]) != [169, 254] && $0.address[0] != 127 }
        guard let card = real.first(where: { $0.name == first }) ?? real.min(by: { number($0.name) < number($1.name) }) else { return nil }
        return RemoteGuard.Net(address: card.address, mask: card.mask)
    }
    private static func number(_ name: String) -> Int { Int(name.drop { !$0.isNumber }) ?? .max }

    static func now() -> [RemoteGuard.Net] { [itself] + (choose(cards(), first: first()).map { [$0] } ?? []) }

    /// The card the Mac's way out goes by (with a VPN it is the VPN's, which is none of ours).
    private static func first() -> String? {
        (SCDynamicStoreCopyValue(nil, "State:/Network/Global/IPv4" as CFString) as? [String: Any])?["PrimaryInterface"] as? String
    }
    private static func cards() -> [Card] {
        var top: UnsafeMutablePointer<ifaddrs>?, found: [Card] = []
        guard getifaddrs(&top) == 0 else { return [] }
        defer { freeifaddrs(top) }
        let four = { (at: UnsafeMutablePointer<sockaddr>) in at.withMemoryRebound(to: sockaddr_in.self, capacity: 1) { withUnsafeBytes(of: $0.pointee.sin_addr) { [UInt8]($0) } } }
        let up = UInt32(IFF_UP | IFF_RUNNING)
        for one in sequence(first: top, next: { $0?.pointee.ifa_next }) {
            guard let it = one?.pointee, let address = it.ifa_addr, let mask = it.ifa_netmask, address.pointee.sa_family == UInt8(AF_INET), it.ifa_flags & up == up else { continue }
            found.append(Card(name: String(cString: it.ifa_name), address: four(address), mask: four(mask)))
        }
        return found
    }
}
