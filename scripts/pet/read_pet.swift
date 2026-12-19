// 寵物店 (issue 1220): one photo of a pet → what the town's kit needs to draw it: a cat or a dog, and its colours.
//   xcrun swift scripts/pet/read_pet.swift <photo>   → one line of JSON: {"kind":"cat"|"dog","fur":int,"dark":int,"light":int} or {"error":"…"}
// Vision on this Mac finds the animal (VNRecognizeAnimalsRequest) and cuts it from the background (VNGenerateForegroundInstanceMaskRequest);
// its colours are read from inside the cut only, within the animal's box: the middle of its brightness is its fur, the dark end its
// markings, the light end its chest and paws. Nothing is written; the caller deletes the photo.
import AppKit
import CoreImage
import Vision

func answer(_ o: [String: Any]) -> Never { print(String(data: try! JSONSerialization.data(withJSONObject: o, options: [.sortedKeys]), encoding: .utf8)!); exit(0) }
guard CommandLine.arguments.count > 1, var picture = CIImage(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1]), options: [.applyOrientationProperty: true]) else { answer(["error": "picture"]) }
let long = max(picture.extent.width, picture.extent.height); if long > 1200 { let k = 1200 / long; picture = picture.transformed(by: CGAffineTransform(scaleX: k, y: k)) }
picture = picture.transformed(by: CGAffineTransform(translationX: -picture.extent.minX, y: -picture.extent.minY))
let handler = VNImageRequestHandler(ciImage: picture), animals = VNRecognizeAnimalsRequest(), cut = VNGenerateForegroundInstanceMaskRequest()
try? handler.perform([animals]); try? handler.perform([cut])
// The animal Vision is surest of, and its box.
var best: (kind: String, sure: Float, box: CGRect)? = nil
for r in animals.results ?? [] { for l in r.labels where l.identifier == "Cat" || l.identifier == "Dog" { if l.confidence > (best?.sure ?? 0) { best = (l.identifier == "Cat" ? "cat" : "dog", l.confidence, r.boundingBox) } } }
guard let found = best, found.sure > 0.5 else { answer(["error": "animal"]) }
let w = Int(picture.extent.width), h = Int(picture.extent.height), context = CIContext()
var rgba = [UInt8](repeating: 0, count: w * h * 4)
context.render(picture, toBitmap: &rgba, rowBytes: w * 4, bounds: picture.extent, format: .RGBA8, colorSpace: CGColorSpace(name: CGColorSpace.sRGB)!)
var inside = [UInt8](repeating: 255, count: w * h) // without a cut: all of the box
if let c = cut.results?.first, let mask = try? c.generateScaledMaskForImage(forInstances: c.allInstances, from: handler) {
  var m = [Float](repeating: 0, count: w * h); context.render(CIImage(cvPixelBuffer: mask), toBitmap: &m, rowBytes: w * 4, bounds: picture.extent, format: .Rf, colorSpace: nil)
  for i in 0..<(w * h) { inside[i] = m[i] > 0.5 ? 255 : 0 }
}
// Vision's box is from the bottom left; the bitmap's rows from the top.
let box = found.box, x0 = Int(box.minX * Double(w)), x1 = Int(box.maxX * Double(w)), y0 = Int((1 - box.maxY) * Double(h)), y1 = Int((1 - box.minY) * Double(h))
var seen: [(l: Double, c: Int)] = []
for y in stride(from: max(0, y0), to: min(h, y1), by: 2) { for x in stride(from: max(0, x0), to: min(w, x1), by: 2) where inside[y * w + x] > 0 {
  let i = (y * w + x) * 4, r = Int(rgba[i]), g = Int(rgba[i + 1]), b = Int(rgba[i + 2]); seen.append((0.2126 * Double(r) + 0.7152 * Double(g) + 0.0722 * Double(b), (r << 16) | (g << 8) | b))
} }
guard seen.count > 200 else { answer(["error": "small"]) }
seen.sort { $0.l < $1.l }
// Each colour: the average of a band of brightness, so one stray pixel does not decide it.
func band(_ a: Double, _ b: Double) -> Int { let s = seen[Int(a * Double(seen.count))..<max(Int(a * Double(seen.count)) + 1, Int(b * Double(seen.count)))]; var r = 0, g = 0, bl = 0; for p in s { r += p.c >> 16; g += (p.c >> 8) & 255; bl += p.c & 255 }; let n = s.count; return ((r / n) << 16) | ((g / n) << 8) | (bl / n) }
answer(["kind": found.kind, "fur": band(0.4, 0.6), "dark": band(0.05, 0.2), "light": band(0.85, 0.97), "sure": Double(found.sure)])
