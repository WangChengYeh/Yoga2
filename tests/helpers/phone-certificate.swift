import Foundation
import Security
func fresh() -> SecKey { SecKeyCreateRandomKey([kSecAttrKeyType: kSecAttrKeyTypeECSECPrimeRandom, kSecAttrKeySizeInBits: 256] as CFDictionary, nil)! }
let ca = fresh(), leaf = fresh(), at = CommandLine.arguments[1].split(separator: ".").map { UInt8($0)! }
let raw = [UInt8](SecKeyCopyExternalRepresentation(leaf, nil)! as Data) // 04 X Y K
print(String(decoding: try! JSONSerialization.data(withJSONObject: ["ca": PhoneCertificate.pem(PhoneCertificate.authority(ca, called: "Yoga 3D City phone")!), "cert": PhoneCertificate.pem(PhoneCertificate.server(leaf, address: at, authority: ca, called: "Yoga 3D City phone")!), "point": Data(raw[0..<65]).base64EncodedString(), "d": Data(raw[65...]).base64EncodedString()]), as: UTF8.self))
