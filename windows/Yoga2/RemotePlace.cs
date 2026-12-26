using System;
using System.Collections.Generic;
using System.Linq;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;

namespace Yoga2;

/// Where the AI finds the computer, for 「讓 AI 操作」 (issue 2783, docs/REMOTE.md): the computer itself, for an AI on the same one, and its address on its own network. The
/// server listens at these two and nowhere else. Two, because Windows' firewall asks about the network's and that one changes with the network; 127.0.0.1 does neither.
/// The choice is plain .NET, run by windows/Tests/RemoteTest.cs.
static class RemotePlace
{
    /// One network card as Windows lists it. Way: it leads out of the network (it has a gateway).
    public sealed record Card(string Name, NetworkInterfaceType Type, byte[] Address, byte[] Mask, bool Way);

    /// The computer itself: nobody else can come in there.
    public static readonly RemoteGuard.Net Itself = new(new byte[] { 127, 0, 0, 1 }, new byte[] { 255, 0, 0, 0 });

    // VPNs and virtual machines have cards of their own that say they are Ethernet; what they call themselves tells.
    static readonly string[] Unreal = { "virtual", "vmware", "virtualbox", "tap-", "tunnel", "wintun", "vpn", "wireguard", "tailscale", "zerotier", "hyper-v", "loopback", "bluetooth", "pseudo", "npcap" };

    /// Ethernet or Wi-Fi with a way out first. Then Hyper-V's switch with a way out: where it holds the real card, only the switch has the address (its inner network for WSL has
    /// no way out). Then a real card on a network that leads nowhere. Among equals the one Windows itself uses (first). 169.254 is an address the card gave itself: no network.
    public static RemoteGuard.Net? Choose(IEnumerable<Card> cards, byte[]? first)
    {
        int Rank(Card c)
        {
            bool unreal = Unreal.Any(word => c.Name.Contains(word, StringComparison.OrdinalIgnoreCase));
            return !unreal ? (c.Way ? 0 : 2) : c.Way && c.Name.Contains("Hyper-V", StringComparison.OrdinalIgnoreCase) ? 1 : 3;
        }
        var best = cards.Where(c => c.Type is NetworkInterfaceType.Ethernet or NetworkInterfaceType.GigabitEthernet or NetworkInterfaceType.Wireless80211 && c.Address.Length == 4 && c.Mask.Length == 4 && !(c.Address[0] == 169 && c.Address[1] == 254) && c.Address[0] != 127 && Rank(c) < 3)
            .OrderBy(Rank).ThenBy(c => first != null && c.Address.SequenceEqual(first) ? 0 : 1).FirstOrDefault();
        return best == null ? null : new(best.Address, best.Mask);
    }

    public static RemoteGuard.Net[] Now()
    {
        try
        {
            var cards = new List<Card>();
            foreach (var card in NetworkInterface.GetAllNetworkInterfaces().Where(n => n.OperationalStatus == OperationalStatus.Up))
            {
                var has = card.GetIPProperties();
                bool way = has.GatewayAddresses.Any(g => g.Address.AddressFamily == AddressFamily.InterNetwork && !g.Address.Equals(IPAddress.Any));
                foreach (var one in has.UnicastAddresses.Where(a => a.Address.AddressFamily == AddressFamily.InterNetwork))
                    cards.Add(new(card.Name + " " + card.Description, card.NetworkInterfaceType, one.Address.GetAddressBytes(), one.IPv4Mask.GetAddressBytes(), way));
            }
            return Choose(cards, First()) is { } net ? new[] { Itself, net } : new[] { Itself };
        }
        catch (NetworkInformationException) { return new[] { Itself }; }
    }

    /// The address Windows would go out by. Nothing is sent: a UDP socket only chooses its way (192.0.2.1 is an address for examples).
    static byte[]? First()
    {
        try { using var way = new Socket(AddressFamily.InterNetwork, SocketType.Dgram, ProtocolType.Udp); way.Connect(new IPAddress(new byte[] { 192, 0, 2, 1 }), 9); return (way.LocalEndPoint as IPEndPoint)?.Address.GetAddressBytes(); }
        catch (SocketException) { return null; }
    }
}
