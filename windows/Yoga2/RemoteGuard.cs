using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Security.Cryptography;
using System.Text;

namespace Yoga2;

/// Who may work the app over the network (issue 2783, docs/REMOTE.md): one set of rules, asked for every request before the page hears of it, the same as
/// the iPhone's and the Mac's (ios/Yoga2/RemoteGuard.swift) and Android's (RemoteGuard.java). Plain .NET, run by windows/Tests/RemoteTest.cs.
static class RemoteGuard
{
    /// What the page sends once the person has read that everything goes to an outside AI and agreed (src/devices/platform/ai-consent.js).
    public const string Agreed = "agreed-2";
    public const int HeadMost = 16 << 10, BodyMost = 64 << 10;
    const string Letters = "abcdefghjkmnpqrstuvwxyz23456789";
    static readonly string[] Once = { "host", "authorization", "origin", "content-length" };

    public sealed record Request(string Method, string Path, Dictionary<string, string> Headers, int Length);

    /// Why a request is not let in.
    public sealed class Refusal : Exception { public readonly int Status; public Refusal(int status, string words) : base(words) => Status = status; }

    /// The request's first lines (up to the empty one) as a request, or why not.
    public static Request Read(string head)
    {
        string[] lines = head.Split("\r\n"), first = lines[0].Split(' ');
        if (first.Length != 3 || !first[2].StartsWith("HTTP/1.", StringComparison.Ordinal) || !first[1].StartsWith('/')) throw new Refusal(400, "bad request");
        var headers = new Dictionary<string, string>();
        foreach (string line in lines.Skip(1))
        {
            if (line.Length == 0) continue;
            int colon = line.IndexOf(':');
            if (colon < 1 || line[0] is ' ' or '\t') throw new Refusal(400, "bad header");
            string name = line[..colon].ToLowerInvariant();
            if (headers.ContainsKey(name) && Once.Contains(name)) throw new Refusal(400, "header given twice");
            headers[name] = line[(colon + 1)..].Trim();
        }
        if (headers.ContainsKey("transfer-encoding")) throw new Refusal(411, "send Content-Length");
        string length = headers.GetValueOrDefault("content-length", "0");
        if (length.Length == 0 || length.Any(c => c is < '0' or > '9')) throw new Refusal(400, "bad Content-Length");
        if (length.Length > 9 || int.Parse(length, CultureInfo.InvariantCulture) > BodyMost) throw new Refusal(413, "too much");
        return new Request(first[0], first[1], headers, int.Parse(length, CultureInfo.InvariantCulture));
    }

    /// Lets it in, or says why not. A page in a browser says where it comes from (Origin) and is refused; a name pointed at the computer's address says its
    /// own name in Host; then the key.
    public static void Check(Request request, string host, string key)
    {
        if (request.Headers.ContainsKey("origin")) throw new Refusal(403, "not from a web page");
        if (request.Headers.GetValueOrDefault("host", "").ToLowerInvariant() != host) throw new Refusal(403, "wrong Host");
        string given = request.Headers.GetValueOrDefault("authorization", "");
        // The whole of the key is looked at, however early they differ.
        if (key.Length == 0 || !given.StartsWith("bearer ", StringComparison.OrdinalIgnoreCase) || !CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(given[7..].Trim()), Encoding.UTF8.GetBytes(key)))
            throw new Refusal(401, "key needed: Authorization: Bearer <key>");
    }

    /// The computer's place on its network: its IPv4 address and the mask of the network.
    public sealed record Net(byte[] Address, byte[] Mask) { public string Text => string.Join('.', Address); }

    /// Came in on that address, from a machine of the same network, this one too. A VPN and another subnet do not.
    public static bool OnNetwork(Net? net, byte[] local, byte[] peer) =>
        net is { Address.Length: 4, Mask.Length: 4 } && peer.Length == 4 && local.SequenceEqual(net.Address) && Enumerable.Range(0, 4).All(i => (net.Address[i] & net.Mask[i]) == (peer[i] & net.Mask[i]));

    /// 26 letters and digits from the system's own random numbers, about 128 bits; none that look alike.
    public static string NewKey() => new(Enumerable.Range(0, 26).Select(_ => Letters[RandomNumberGenerator.GetInt32(Letters.Length)]).ToArray());
    public static bool IsKey(string? text) => text is { Length: 26 } && text.All(Letters.Contains);
}
