// Where a pet's eyes, nose and ears are in a photo, by macOS itself (Vision): nothing is downloaded, the photo stays on the computer.
//   xcrun swift scripts/coach/find_pet.swift <photo> <folder>
// Writes photo.jpg (upright) and mask.png (white: the animal) into the folder and prints { animal, points: { name: [x, y, sure] } }, 0 to 1 from the top left.
import AppKit
import CoreImage
import Vision

let photo = URL(fileURLWithPath: CommandLine.arguments[1]), folder = URL(fileURLWithPath: CommandLine.arguments[2])
guard var picture = CIImage(contentsOf: photo, options: [.applyOrientationProperty: true]) else { print("{\"error\":\"not a picture\"}"); exit(1) }
let long = max(picture.extent.width, picture.extent.height); if long > 2000 { let k = 2000 / long; picture = picture.transformed(by: CGAffineTransform(scaleX: k, y: k)) }
picture = picture.transformed(by: CGAffineTransform(translationX: -picture.extent.minX, y: -picture.extent.minY))
let context = CIContext(), srgb = CGColorSpace(name: CGColorSpace.sRGB)!
try context.writeJPEGRepresentation(of: picture, to: folder.appendingPathComponent("photo.jpg"), colorSpace: srgb, options: [kCGImageDestinationLossyCompressionQuality as CIImageRepresentationOption: 0.95])
let pose = VNDetectAnimalBodyPoseRequest(), kind = VNRecognizeAnimalsRequest(), cut = VNGenerateForegroundInstanceMaskRequest(), handler = VNImageRequestHandler(ciImage: picture)
try handler.perform([pose, kind]); try? handler.perform([cut])
var out: [String: Any] = [:]; let best = kind.results?.max { $0.confidence < $1.confidence }; out["animal"] = best?.labels.first?.identifier.lowercased() ?? ""
// Of several animals the one whose eyes are farthest apart: the nearest.
let all = try (pose.results ?? []).map { r in try r.recognizedPoints(.all).reduce(into: [String: [Double]]()) { $0[$1.key.rawValue.rawValue.replacingOccurrences(of: "animal_joint_", with: "")] = [$1.value.location.x, 1 - $1.value.location.y, Double($1.value.confidence)] } }
let apart = { (p: [String: [Double]]) -> Double in guard let a = p["left_eye"], let b = p["right_eye"] else { return 0 }; return hypot(a[0] - b[0], a[1] - b[1]) * min(a[2], b[2]) }
out["points"] = all.max { apart($0) < apart($1) } ?? [:]
if let found = cut.results?.first, let points = out["points"] as? [String: [Double]], let nose = points["nose"] {
    // The instance under the nose, else all that stands out.
    let map = found.instanceMask; CVPixelBufferLockBaseAddress(map, .readOnly); let w = CVPixelBufferGetWidth(map), h = CVPixelBufferGetHeight(map), row = CVPixelBufferGetBytesPerRow(map)
    let at = CVPixelBufferGetBaseAddress(map)!.assumingMemoryBound(to: UInt8.self)[min(h - 1, Int(nose[1] * Double(h))) * row + min(w - 1, Int(nose[0] * Double(w)))]; CVPixelBufferUnlockBaseAddress(map, .readOnly)
    let mask = try found.generateScaledMaskForImage(forInstances: at > 0 ? IndexSet(integer: Int(at)) : found.allInstances, from: handler)
    try context.writePNGRepresentation(of: CIImage(cvPixelBuffer: mask), to: folder.appendingPathComponent("mask.png"), format: .L8, colorSpace: CGColorSpace(name: CGColorSpace.linearGray)!)
}
print(String(data: try JSONSerialization.data(withJSONObject: out, options: [.sortedKeys]), encoding: .utf8)!)
