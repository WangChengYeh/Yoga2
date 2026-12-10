// swift-tools-version: 5.9
// LiteRT-LM (Google, Apache-2.0) for the iPhone app, as a local package: scripts/litertlm-apple.sh
// puts the prebuilt CLiteRTLM.xcframework and the Swift API (v0.20.1) here (not in git).
// Same files as google-ai-edge/LiteRT-LM's own Package.swift, without its git-lfs checkout.
import PackageDescription

let package = Package(
  name: "LiteRTLM",
  platforms: [.iOS(.v15)],
  products: [.library(name: "LiteRTLM", targets: ["LiteRTLM"])],
  targets: [
    .binaryTarget(name: "CLiteRTLM", path: "CLiteRTLM.xcframework"),
    .target(name: "LiteRTLM", dependencies: ["CLiteRTLM"], path: "Sources/LiteRTLM"),
  ]
)
