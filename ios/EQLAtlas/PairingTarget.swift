import Foundation

/// Direct Connect advertises an HTTP URL with a private IPv4 address and port.
struct PairingTarget: Equatable {
    let origin: String
    let code: String

    static func parse(_ text: String) -> PairingTarget? {
        let parts = text.split(whereSeparator: \.isWhitespace).map(String.init)
        guard parts.count == 1 || parts.count == 2 else { return nil }
        let input = parts[0].contains("://") ? parts[0] : "http://\(parts[0])"
        guard let url = URLComponents(string: input), url.scheme?.lowercased() == "http", url.user == nil,
              url.password == nil, url.query == nil, url.path.isEmpty || url.path == "/",
              let host = url.host, privateIPv4(host), let port = url.port, (1...65535).contains(port) else { return nil }
        if parts.count == 2 && url.fragment != nil { return nil }
        let token = (parts.count == 2 ? parts[1] : url.fragment ?? "").lowercased()
        guard token.range(of: "^[0-9a-f]{10}$", options: .regularExpression) != nil else { return nil }
        return PairingTarget(origin: "http://\(host):\(port)", code: token)
    }

    private static func privateIPv4(_ host: String) -> Bool {
        let pieces = host.split(separator: ".", omittingEmptySubsequences: false)
        let octets = pieces.compactMap { UInt8($0) }
        guard pieces.count == 4, octets.count == 4, zip(pieces, octets).allSatisfy({ $0.0 == String($0.1) }) else { return false }
        return octets[0] == 10 || (octets[0] == 192 && octets[1] == 168) || (octets[0] == 172 && (16...31).contains(octets[1]))
    }
}
