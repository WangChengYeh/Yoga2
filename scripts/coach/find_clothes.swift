// The clothes in a photo, by macOS itself (Vision): nothing is downloaded, the photo stays on the computer.
//   xcrun swift scripts/coach/find_clothes.swift <photo> <folder>
// Writes photo.jpg (upright) and mask.png (white: what stands out from the background) and prints { person: { joint: [x, y, sure] } }, 0 to 1 from
// the top left; person is empty when nobody wears them.
import AppKit
import CoreImage
import Vision

let photo = URL(fileURLWithPath: CommandLine.arguments[1]), folder = URL(fileURLWithPath: CommandLine.arguments[2])
guard var picture = CIImage(contentsOf: photo, options: [.applyOrientationProperty: true]) else { print("{\"error\":\"not a picture\"}"); exit(1) }
let long = max(picture.extent.width, picture.extent.height); if long > 2000 { let k = 2000 / long; picture = picture.transformed(by: CGAffineTransform(scaleX: k, y: k)) }
picture = picture.transformed(by: CGAffineTransform(translationX: -picture.extent.minX, y: -picture.extent.minY))
let context = CIContext(); try context.writeJPEGRepresentation(of: picture, to: folder.appendingPathComponent("photo.jpg"), colorSpace: CGColorSpace(name: CGColorSpace.sRGB)!, options: [kCGImageDestinationLossyCompressionQuality as CIImageRepresentationOption: 0.95])
let pose = VNDetectHumanBodyPoseRequest(), cut = VNGenerateForegroundInstanceMaskRequest(), handler = VNImageRequestHandler(ciImage: picture)
try? handler.perform([pose]); try? handler.perform([cut])
var person: [String: [Double]] = [:]
// Of several people the tallest in the picture.
let tall = { (p: [String: [Double]]) -> Double in let y = p.values.filter { $0[2] > 0.3 }.map { $0[1] }; return (y.max() ?? 0) - (y.min() ?? 0) }
for r in pose.results ?? [] {
    var p: [String: [Double]] = [:]
    if let all = try? r.recognizedPoints(.all) { for (name, point) in all { p[name.rawValue.rawValue] = [Double(point.location.x), 1 - Double(point.location.y), Double(point.confidence)] } }
    if tall(p) > tall(person) { person = p }
}
if let found = cut.results?.first { let mask = try found.generateScaledMaskForImage(forInstances: found.allInstances, from: handler); try context.writePNGRepresentation(of: CIImage(cvPixelBuffer: mask), to: folder.appendingPathComponent("mask.png"), format: .L8, colorSpace: CGColorSpace(name: CGColorSpace.linearGray)!) }
print(String(data: try JSONSerialization.data(withJSONObject: ["person": person], options: [.sortedKeys]), encoding: .utf8)!)
