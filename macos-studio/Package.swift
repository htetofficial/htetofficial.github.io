// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "HtetStudio",
    platforms: [.macOS(.v14)],
    products: [
        .executable(name: "HtetStudio", targets: ["HtetStudio"])
    ],
    targets: [
        .executableTarget(
            name: "HtetStudio",
            path: "Sources"
        )
    ]
)
