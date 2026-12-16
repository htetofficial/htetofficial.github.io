import Foundation
import AppKit
import SwiftUI
import CoreGraphics

extension Color {
    var nsColor: NSColor {
        NSColor(self).usingColorSpace(.sRGB) ?? NSColor.labelColor
    }
}

final class DesignCanvasRenderer {
    static let editorialTemplates: [DesignTemplate] = [
        DesignTemplate(
            id: "sakura-pearl",
            name: "🌸 Sakura Pearl Glass",
            gradientStart: Color(red: 1.0, green: 0.91, blue: 0.95),
            gradientEnd: Color(red: 0.97, green: 0.88, blue: 0.98),
            angleDegrees: 135
        ) { w, h, title, subtitle, cat in
            [
                DesignLayer(kind: .circle, x: w - 420, y: -60, width: 460, height: 460, fillColor: Color(red: 0.96, green: 0.45, blue: 0.68), opacity: 0.22),
                DesignLayer(kind: .circle, x: -90, y: h - 320, width: 380, height: 380, fillColor: Color(red: 0.78, green: 0.52, blue: 0.96), opacity: 0.18),
                DesignLayer(kind: .rect, x: 76, y: 76, width: w - 152, height: h - 152, fillColor: .white, opacity: 0.78, cornerRadius: 34, hasShadow: true, borderWidth: 2, borderColor: Color(red: 0.98, green: 0.78, blue: 0.86)),
                DesignLayer(kind: .badge, x: 132, y: 128, width: 410, height: 48, text: "✦ \(cat)", fontName: "Plus Jakarta Sans", fontSize: 22, bold: true, textAlignment: .center, primaryColor: .white, fillColor: Color(red: 0.86, green: 0.15, blue: 0.42), cornerRadius: 24),
                DesignLayer(kind: .text, x: 132, y: 215, width: w - 264, height: 290, text: title, fontName: "Pyidaungsu", fontSize: 54, bold: true, textAlignment: .left, primaryColor: Color(red: 0.25, green: 0.06, blue: 0.14)),
                DesignLayer(kind: .text, x: 132, y: h - 255, width: w - 380, height: 105, text: subtitle, fontName: "Plus Jakarta Sans", fontSize: 25, bold: false, textAlignment: .left, primaryColor: Color(red: 0.48, green: 0.22, blue: 0.34)),
                DesignLayer(kind: .text, x: 132, y: h - 134, width: 650, height: 44, text: "ထက် (Htet) · htet.uk · Feminist Essay Archive", fontName: "Plus Jakarta Sans", fontSize: 22, bold: true, textAlignment: .left, primaryColor: Color(red: 0.82, green: 0.14, blue: 0.38)),
                DesignLayer(kind: .seal, x: w - 220, y: h - 210, width: 104, height: 104, opacity: 0.92)
            ]
        },
        DesignTemplate(
            id: "wabisabi",
            name: "🏮 Wabi-Sabi Vermilion",
            gradientStart: Color(red: 0.98, green: 0.97, blue: 0.95),
            gradientEnd: Color(red: 0.93, green: 0.89, blue: 0.84),
            angleDegrees: 135
        ) { w, h, title, subtitle, cat in
            [
                DesignLayer(kind: .rect, x: 70, y: 70, width: w - 140, height: h - 140, fillColor: .white, opacity: 0.82, cornerRadius: 28, hasShadow: true, borderWidth: 1.5, borderColor: Color(red: 0.85, green: 0.80, blue: 0.74)),
                DesignLayer(kind: .rect, x: 118, y: 120, width: 10, height: 96, fillColor: Color(red: 0.72, green: 0.23, blue: 0.18), opacity: 1.0, cornerRadius: 5),
                DesignLayer(kind: .badge, x: 150, y: 128, width: 380, height: 46, text: cat, fontName: "Plus Jakarta Sans", fontSize: 22, bold: true, textAlignment: .center, primaryColor: .white, fillColor: Color(red: 0.72, green: 0.23, blue: 0.18), cornerRadius: 23),
                DesignLayer(kind: .text, x: 150, y: 218, width: w - 300, height: 270, text: title, fontName: "Pyidaungsu", fontSize: 54, bold: true, textAlignment: .left, primaryColor: Color(red: 0.12, green: 0.11, blue: 0.10)),
                DesignLayer(kind: .text, x: 150, y: h - 265, width: w - 420, height: 110, text: subtitle, fontName: "Plus Jakarta Sans", fontSize: 26, bold: false, textAlignment: .left, primaryColor: Color(red: 0.39, green: 0.36, blue: 0.32)),
                DesignLayer(kind: .text, x: 150, y: h - 135, width: 650, height: 48, text: "ထက် (Htet) · htet.uk", fontName: "Plus Jakarta Sans", fontSize: 24, bold: true, textAlignment: .left, primaryColor: Color(red: 0.72, green: 0.23, blue: 0.18)),
                DesignLayer(kind: .seal, x: w - 220, y: h - 210, width: 110, height: 110, opacity: 0.92)
            ]
        },
        DesignTemplate(
            id: "lavender-dream",
            name: "💜 Lavender Magazine",
            gradientStart: Color(red: 0.93, green: 0.91, blue: 1.0),
            gradientEnd: Color(red: 0.99, green: 0.92, blue: 0.97),
            angleDegrees: 145
        ) { w, h, title, subtitle, cat in
            [
                DesignLayer(kind: .circle, x: w - 340, y: h - 340, width: 400, height: 400, fillColor: Color.purple, opacity: 0.15),
                DesignLayer(kind: .rect, x: 84, y: 84, width: w - 168, height: h - 168, fillColor: .white, opacity: 0.85, cornerRadius: 30, hasShadow: true),
                DesignLayer(kind: .badge, x: 140, y: 140, width: 390, height: 46, text: cat, fontName: "Plus Jakarta Sans", fontSize: 21, bold: true, textAlignment: .center, primaryColor: .white, fillColor: Color(red: 0.49, green: 0.23, blue: 0.93), cornerRadius: 23),
                DesignLayer(kind: .text, x: 140, y: 226, width: w - 280, height: 280, text: title, fontName: "Pyidaungsu", fontSize: 52, bold: true, primaryColor: Color(red: 0.19, green: 0.10, blue: 0.36)),
                DesignLayer(kind: .text, x: 140, y: h - 255, width: w - 360, height: 100, text: subtitle, fontName: "Georgia", fontSize: 25, bold: false, primaryColor: Color(red: 0.38, green: 0.28, blue: 0.54)),
                DesignLayer(kind: .text, x: 140, y: h - 132, width: 680, height: 46, text: "Htet Official · Editorial Edition", fontName: "Plus Jakarta Sans", fontSize: 22, bold: true, primaryColor: Color(red: 0.49, green: 0.23, blue: 0.93)),
                DesignLayer(kind: .seal, x: w - 220, y: h - 210, width: 102, height: 102, opacity: 0.92)
            ]
        },
        DesignTemplate(
            id: "midnight",
            name: "✨ Midnight Velvet Gold",
            gradientStart: Color(red: 0.08, green: 0.07, blue: 0.15),
            gradientEnd: Color(red: 0.22, green: 0.08, blue: 0.16),
            angleDegrees: 145
        ) { w, h, title, subtitle, cat in
            [
                DesignLayer(kind: .circle, x: w - 360, y: -100, width: 460, height: 460, fillColor: Color.pink, opacity: 0.18),
                DesignLayer(kind: .rect, x: 64, y: 64, width: w - 128, height: h - 128, fillColor: Color.white.opacity(0.04), opacity: 1, cornerRadius: 24, borderWidth: 1.5, borderColor: Color.orange.opacity(0.65)),
                DesignLayer(kind: .badge, x: 116, y: 116, width: 390, height: 48, text: cat, fontName: "Plus Jakarta Sans", fontSize: 22, bold: true, textAlignment: .center, primaryColor: Color(red: 0.08, green: 0.07, blue: 0.15), fillColor: Color.orange, cornerRadius: 24),
                DesignLayer(kind: .text, x: 116, y: 210, width: w - 232, height: 290, text: title, fontName: "Pyidaungsu", fontSize: 56, bold: true, primaryColor: .white, hasShadow: true),
                DesignLayer(kind: .text, x: 116, y: h - 255, width: w - 360, height: 105, text: subtitle, fontName: "Georgia", fontSize: 27, bold: false, primaryColor: Color(white: 0.84)),
                DesignLayer(kind: .text, x: 116, y: h - 124, width: 700, height: 48, text: "HTET OFFICIAL · EDITORIAL ARCHIVE", fontName: "Menlo", fontSize: 20, bold: true, primaryColor: Color.orange),
                DesignLayer(kind: .seal, x: w - 220, y: h - 210, width: 105, height: 105, opacity: 0.92)
            ]
        },
        DesignTemplate(
            id: "crimson",
            name: "🌹 Crimson Manifesto",
            gradientStart: Color(red: 0.55, green: 0.09, blue: 0.16),
            gradientEnd: Color(red: 0.28, green: 0.04, blue: 0.08),
            angleDegrees: 135
        ) { w, h, title, subtitle, cat in
            [
                DesignLayer(kind: .rect, x: 84, y: 108, width: 140, height: 10, fillColor: Color(red: 1.0, green: 0.72, blue: 0.78), cornerRadius: 5),
                DesignLayer(kind: .badge, x: 84, y: 144, width: 410, height: 46, text: cat.uppercased(), fontName: "Menlo", fontSize: 20, bold: true, textAlignment: .center, primaryColor: Color(red: 0.55, green: 0.09, blue: 0.16), fillColor: .white, cornerRadius: 10),
                DesignLayer(kind: .text, x: 84, y: 226, width: w - 168, height: 300, text: title, fontName: "Pyidaungsu", fontSize: 58, bold: true, primaryColor: .white, hasShadow: true),
                DesignLayer(kind: .text, x: 84, y: h - 245, width: w - 340, height: 105, text: subtitle, fontName: "Plus Jakarta Sans", fontSize: 26, bold: false, primaryColor: Color(red: 1.0, green: 0.85, blue: 0.88)),
                DesignLayer(kind: .seal, x: w - 205, y: h - 200, width: 105, height: 105, opacity: 0.95)
            ]
        },
        DesignTemplate(
            id: "peach-quote",
            name: "🍑 Peony Editorial Quote",
            gradientStart: Color(red: 1.0, green: 0.94, blue: 0.90),
            gradientEnd: Color(red: 1.0, green: 0.88, blue: 0.88),
            angleDegrees: 120
        ) { w, h, title, subtitle, cat in
            [
                DesignLayer(kind: .rect, x: 60, y: 60, width: w - 120, height: h - 120, fillColor: .white, opacity: 0.75, cornerRadius: 32, borderWidth: 2, borderColor: Color(red: 0.95, green: 0.65, blue: 0.62)),
                DesignLayer(kind: .badge, x: (w - 380) / 2, y: 120, width: 380, height: 46, text: "✿ \(cat)", fontName: "Plus Jakarta Sans", fontSize: 21, bold: true, textAlignment: .center, primaryColor: .white, fillColor: Color(red: 0.86, green: 0.24, blue: 0.34), cornerRadius: 23),
                DesignLayer(kind: .text, x: 130, y: 220, width: w - 260, height: 310, text: title, fontName: "Pyidaungsu", fontSize: 52, bold: true, textAlignment: .center, primaryColor: Color(red: 0.26, green: 0.08, blue: 0.12)),
                DesignLayer(kind: .text, x: 160, y: h - 240, width: w - 320, height: 90, text: subtitle, fontName: "Georgia", fontSize: 24, bold: false, textAlignment: .center, primaryColor: Color(red: 0.48, green: 0.24, blue: 0.28)),
                DesignLayer(kind: .text, x: (w - 500) / 2, y: h - 120, width: 500, height: 42, text: "ထက် (Htet) · htet.uk", fontName: "Plus Jakarta Sans", fontSize: 23, bold: true, textAlignment: .center, primaryColor: Color(red: 0.86, green: 0.24, blue: 0.34))
            ]
        }
    ]

    /// Uses a genuinely flipped CGContext + NSGraphicsContext(flipped: true) so every Burmese/English glyph & image renders 100% UPRIGHT.
    static func renderImage(
        size: CGSize,
        useGradient: Bool,
        colorA: Color,
        colorB: Color,
        angleDegrees: Double,
        bgPhotoData: Data?,
        bgScrimOpacity: Double,
        layers: [DesignLayer]
    ) -> NSImage {
        let pixelW = max(1, Int(size.width))
        let pixelH = max(1, Int(size.height))
        guard let cg = CGContext(
            data: nil,
            width: pixelW,
            height: pixelH,
            bitsPerComponent: 8,
            bytesPerRow: 0,
            space: CGColorSpaceCreateDeviceRGB(),
            bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
        ) else {
            return NSImage(size: size)
        }

        // Flip CGContext to top-left coordinate system and register as flipped NSGraphicsContext
        cg.translateBy(x: 0, y: size.height)
        cg.scaleBy(x: 1, y: -1)

        let flippedCtx = NSGraphicsContext(cgContext: cg, flipped: true)
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = flippedCtx

        let fullRect = CGRect(origin: .zero, size: size)

        // 1. Background Fill / Gradient
        if useGradient {
            let cs = CGColorSpaceCreateDeviceRGB()
            let colors = [colorA.nsColor.cgColor, colorB.nsColor.cgColor] as CFArray
            if let grad = CGGradient(colorsSpace: cs, colors: colors, locations: [0, 1]) {
                let rad = angleDegrees * .pi / 180.0
                let cx = size.width / 2, cy = size.height / 2
                let r = hypot(size.width, size.height) / 2
                cg.drawLinearGradient(
                    grad,
                    start: CGPoint(x: cx - cos(rad) * r, y: cy - sin(rad) * r),
                    end: CGPoint(x: cx + cos(rad) * r, y: cy + sin(rad) * r),
                    options: [.drawsBeforeStartLocation, .drawsAfterEndLocation]
                )
            }
        } else {
            cg.setFillColor(colorA.nsColor.cgColor)
            cg.fill(fullRect)
        }

        if let bgData = bgPhotoData, let bgImg = NSImage(data: bgData) {
            drawAspectFill(bgImg, in: fullRect)
            if bgScrimOpacity > 0 {
                cg.setFillColor(NSColor.black.withAlphaComponent(bgScrimOpacity).cgColor)
                cg.fill(fullRect)
            }
        }

        // 2. Layers
        for layer in layers {
            cg.saveGState()
            cg.setAlpha(layer.opacity)
            let box = CGRect(x: layer.x, y: layer.y, width: layer.width, height: layer.height)
            if layer.hasShadow {
                cg.setShadow(offset: CGSize(width: 0, height: 8), blur: 22, color: NSColor.black.withAlphaComponent(0.22).cgColor)
            }

            switch layer.kind {
            case .rect, .badge:
                let r = min(layer.cornerRadius, min(box.width, box.height) / 2)
                let path = CGPath(roundedRect: box, cornerWidth: r, cornerHeight: r, transform: nil)
                cg.addPath(path)
                cg.setFillColor(layer.fillColor.nsColor.cgColor)
                cg.fillPath()
                if layer.borderWidth > 0 {
                    cg.setShadow(offset: .zero, blur: 0)
                    cg.addPath(path)
                    cg.setStrokeColor(layer.borderColor.nsColor.cgColor)
                    cg.setLineWidth(layer.borderWidth)
                    cg.strokePath()
                }
                if layer.kind == .badge && !layer.text.isEmpty {
                    cg.setShadow(offset: .zero, blur: 0)
                    drawText(layer.text, in: box.insetBy(dx: 14, dy: 6), fontName: layer.fontName, size: layer.fontSize, bold: layer.bold, color: layer.primaryColor.nsColor, align: .center, centerVertically: true)
                }
            case .circle:
                cg.setFillColor(layer.fillColor.nsColor.cgColor)
                cg.fillEllipse(in: box)
            case .text:
                drawText(layer.text, in: box, fontName: layer.fontName, size: layer.fontSize, bold: layer.bold, color: layer.primaryColor.nsColor, align: layer.textAlignment, centerVertically: false)
            case .image:
                if let imgData = layer.imageData, let nsImg = NSImage(data: imgData) {
                    let r = min(layer.cornerRadius, min(box.width, box.height) / 2)
                    let clipPath = CGPath(roundedRect: box, cornerWidth: r, cornerHeight: r, transform: nil)
                    cg.addPath(clipPath)
                    cg.clip()
                    drawAspectFill(nsImg, in: box)
                }
            case .seal:
                if let sealURL = Bundle.main.resourceURL?.appendingPathComponent("seal-stamp.svg"),
                   let sealImg = NSImage(contentsOf: sealURL) {
                    drawAspectFill(sealImg, in: box)
                } else {
                    let path = CGPath(roundedRect: box, cornerWidth: 16, cornerHeight: 16, transform: nil)
                    cg.addPath(path)
                    cg.setFillColor(NSColor(red: 0.72, green: 0.23, blue: 0.18, alpha: 1).cgColor)
                    cg.fillPath()
                    drawText("ထက်", in: box, fontName: "Pyidaungsu", size: layer.width * 0.36, bold: true, color: .white, align: .center, centerVertically: true)
                }
            }
            cg.restoreGState()
        }

        NSGraphicsContext.restoreGraphicsState()
        guard let cgImg = cg.makeImage() else { return NSImage(size: size) }
        return NSImage(cgImage: cgImg, size: size)
    }

    static func pngData(from img: NSImage) -> Data? {
        guard let cgImg = img.cgImage(forProposedRect: nil, context: nil, hints: nil) else { return nil }
        let rep = NSBitmapImageRep(cgImage: cgImg)
        return rep.representation(using: .png, properties: [:])
    }

    static func jpegData(from img: NSImage, quality: Double = 0.92) -> Data? {
        guard let cgImg = img.cgImage(forProposedRect: nil, context: nil, hints: nil) else { return nil }
        let rep = NSBitmapImageRep(cgImage: cgImg)
        return rep.representation(using: .jpeg, properties: [.compressionFactor: quality])
    }

    private static func drawAspectFill(_ img: NSImage, in box: CGRect) {
        guard img.size.width > 0, img.size.height > 0 else { return }
        let scale = max(box.width / img.size.width, box.height / img.size.height)
        let dw = img.size.width * scale
        let dh = img.size.height * scale
        let drawRect = CGRect(x: box.midX - dw / 2, y: box.midY - dh / 2, width: dw, height: dh)
        img.draw(in: drawRect, from: .zero, operation: .sourceOver, fraction: 1.0, respectFlipped: true, hints: nil)
    }

    private static func drawText(_ text: String, in rect: CGRect, fontName: String, size: CGFloat, bold: Bool, color: NSColor, align: NSTextAlignment, centerVertically: Bool) {
        let baseFont = NSFont(name: fontName, size: size) ?? NSFont.systemFont(ofSize: size, weight: bold ? .bold : .regular)
        let finalFont = bold ? NSFontManager.shared.convert(baseFont, toHaveTrait: .boldFontMask) : baseFont
        let pStyle = NSMutableParagraphStyle()
        pStyle.alignment = align
        pStyle.lineSpacing = size * 0.25

        let attrs: [NSAttributedString.Key: Any] = [
            .font: finalFont,
            .foregroundColor: color,
            .paragraphStyle: pStyle
        ]
        let attrStr = NSAttributedString(string: text, attributes: attrs)
        var target = rect
        if centerVertically {
            let measured = attrStr.boundingRect(with: rect.size, options: [.usesLineFragmentOrigin, .usesFontLeading])
            let dy = max(0, (rect.height - measured.height) / 2)
            target = rect.insetBy(dx: 0, dy: dy)
        }
        attrStr.draw(with: target, options: [.usesLineFragmentOrigin, .usesFontLeading])
    }
}
