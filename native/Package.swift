// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "pomo",
    platforms: [.macOS(.v13)],
    products: [.executable(name: "pomo", targets: ["PomoApp"])],
    targets: [
        .target(name: "PomoCore"),
        .executableTarget(name: "PomoApp", dependencies: ["PomoCore"]),
        .testTarget(name: "PomoCoreTests", dependencies: ["PomoCore"]),
    ]
)
