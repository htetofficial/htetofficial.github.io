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
            id: "wabisabi",
            name: "Wabi-Sabi Vermilion",
            gradientStart: Color(red: 0.98, green: 0.97, blue: 0.95),
            gradientEnd: Color(red: 0.93, green: 0.89, blue: 0.84),
            angleDegrees: 135
        ) { w, h, title, subtitle, cat in
            [
                DesignLayer(kind: .rect, x: 70, y: 70, width: w - 140, height: h - 140, fillColor: .white, opacity: 0.78, cornerRadius: 28, hasShadow: true),
                DesignLayer(kind: .rect, x: 118, y: 120, width: 10, height: 96, fillColor: Color(red: 0.72, green: 0.23, blue: 0.18), opacity: 1.0, cornerRadius: 5),
                DesignLayer(kind: .badge, x: 150, y: 128, width: 380, height: 46, text: cat, fontName: "Plus Jakarta Sans", fontSize: 22, bold: true, textAlignment: .center, primaryColor: .white, fillColor: Color(red: 0.72, green: 0.23, blue: 0.18), cornerRadius: 23),
                DesignLayer(kind: .text, x: 150, y: 218, width: w - 300, height: 270, text: title, fontName: "Pyidaungsu", fontSize: 54, bold: true, textAlignment: .left, primaryColor: Color(red: 0.12, green: 0.11, blue: 0.10)),
                DesignLayer(kind: .text, x: 150, y: h - 270, width: w - 420, height: 110, text: subtitle, fontName: "Plus Jakarta Sans", fontSize: 26, bold: false, textAlignment: .left, primaryColor: Color(red: 0.39, green: 0.36, blue: 0.32)),
                DesignLayer(kind: .text, x: 150, y: h - 135, width: 650, height: 48, text: "ထက် (Htet) · htet.uk", fontName: "Plus Jakarta Sans", fontSize: 24, bold: true, textAlignment: .left, primaryColor: Color(red: 0.72, green: 0.23, blue: 0.18)),
                DesignLayer(kind: .seal, x: w - 220, y: h - 210, width: 110, height: 110, opacity: 0.92)
            ]
        },
        DesignTemplate(
            id: "midnight",
            name: "Midnight Scholar Gold",
            gradientStart: Color(red: 0.06, green: 0.09, blue: 0.16),
            gradientEnd: Color(red: 0.12, green: 0.10, blue: 0.18),
            angleDegrees: 145
        ) { w, h, title, subtitle, cat in
            [
                DesignLayer(kind: .circle, x: w - 360, y: -100, width: 460, height: 460, fillColor: Color.orange, opacity: 0.15),
                DesignLayer(kind: .circle, x: -110, y: h - 300, width: 400, height: 400, fillColor: Color.red, opacity: 0.16),
                DesignLayer(kind: .badge, x: 116, y: 116, width: 390, height: 48, text: cat, fontName: "Plus Jakarta Sans", fontSize: 22, bold: true, textAlignment: .center, primaryColor: Color(red: 0.06, green: 0.09, blue: 0.16), fillColor: Color.orange, cornerRadius: 24),
                DesignLayer(kind: .text, x: 116, y: 210, width: w - 232, height: 290, text: title, fontName: "Pyidaungsu", fontSize: 56, bold: true, primaryColor: .white, hasShadow: true),
                DesignLayer(kind: .text, x: 116, y: h - 255, width: w - 360, height: 105, text: subtitle, fontName: "Georgia", fontSize: 27, bold: false, primaryColor: Color(white: 0.82)),
                DesignLayer(kind: .text, x: 116, y: h - 124, width: 700, height: 48, text: "HTET OFFICIAL · EDITORIAL ARCHIVE", fontName: "Menlo", fontSize: 20, bold: true, primaryColor: Color.orange),
                DesignLayer(kind: .seal, x: w - 220, y: h - 210, width: 105, height: 105, opacity: 0.92)
            ]
        },
        DesignTemplate(
            id: "roseglass",
            name: "Rose Liquid Glass",
            gradientStart: Color(red: 1.0, green: 0.89, blue: 0.93),
            gradientEnd: Color(red: 0.99, green: 0.91, blue: 0.95),
            angleDegrees: 120
        ) { w, h, title, subtitle, cat in
            [
                DesignLayer(kind: .circle, x: w - 410, y: 60, width: 360, height: 360, fillColor: Color.pink, opacity: 0.24),
                DesignLayer(kind: .rect, x: 90, y: 88, width: w - 180, height: h - 176, fillColor: .white, opacity: 0.72, cornerRadius: 36, hasShadow: true),
                DesignLayer(kind: .badge, x: 140, y: 140, width: 390, height: 48, text: "✦ \(cat)", fontName: "Plus Jakarta Sans", fontSize: 22, bold: true, textAlignment: .center, primaryColor: .white, fillColor: Color(red: 0.75, green: 0.09, blue: 0.36), cornerRadius: 24),
                DesignLayer(kind: .text, x: 140, y: 228, width: w - 280, height: 280, text: title, fontName: "Pyidaungsu", fontSize: 54, bold: true, primaryColor: Color(red: 0.30, green: 0.02, blue: 0.10)),
                DesignLayer(kind: .text, x: 140, y: h - 258, width: w - 360, height: 100, text: subtitle, fontName: "Plus Jakarta Sans", fontSize: 25, bold: false, primaryColor: Color(red: 0.53, green: 0.07, blue: 0.22)),
                DesignLayer(kind: .seal, x: w - 235, y: h - 220, width: 100, height: 100, opacity: 0.9)
            ]
        },
        DesignTemplate(
            id: "crimson",
            name: "Crimson Manifesto",
            gradientStart: Color(red: 0.50, green: 0.11, blue: 0.11),
            gradientEnd: Color(red: 0.27, green: 0.04, blue: 0.04),
            angleDegrees: 135
        ) { w, h, title, subtitle, cat in
            [
                DesignLayer(kind: .rect, x: 84, y: 108, width: 140, height: 10, fillColor: Color(red: 0.99, green: 0.65, blue: 0.65), cornerRadius: 5),
                DesignLayer(kind: .badge, x: 84, y: 144, width: 410, height: 46, text: cat.uppercased(), fontName: "Menlo", fontSize: 20, bold: true, textAlignment: .center, primaryColor: Color(red: 0.50, green: 0.11, blue: 0.11), fillColor: .white, cornerRadius: 10),
                DesignLayer(kind: .text, x: 84, y: 226, width: w - 168, height: 300, text: title, fontName: "Pyidaungsu", fontSize: 58, bold: true, primaryColor: .white, hasShadow: true),
                DesignLayer(kind: .text, x: 84, y: h - 245, width: w - 340, height: 105, text: subtitle, fontName: "Plus Jakarta Sans", fontSize: 26, bold: false, primaryColor: Color(red: 0.99, green: 0.80, blue: 0.80)),
                DesignLayer(kind: .seal, x: w - 205, y: h - 200, width: 105, height: 105, opacity: 0.95)
            ]
        },
        DesignTemplate(
            id: "emerald",
            name: "Emerald Botanical",
            gradientStart: Color(red: 0.02, green: 0.31, blue: 0.23),
            gradientEnd: Color(red: 0.01, green: 0.17, blue: 0.13),
            angleDegrees: 160
        ) { w, h, title, subtitle, cat in
            [
                DesignLayer(kind: .circle, x: w - 320, y: h - 320, width: 420, height: 420, fillColor: Color.mint, opacity: 0.16),
                DesignLayer(kind: .badge, x: 120, y: 126, width: 380, height: 46, text: cat, fontName: "Plus Jakarta Sans", fontSize: 22, bold: true, textAlignment: .center, primaryColor: Color(red: 0.01, green: 0.17, blue: 0.13), fillColor: Color(red: 0.65, green: 0.95, blue: 0.82), cornerRadius: 23),
                DesignLayer(kind: .text, x: 120, y: 215, width: w - 240, height: 290, text: title, fontName: "Pyidaungsu", fontSize: 56, bold: true, primaryColor: .white),
                DesignLayer(kind: .text, x: 120, y: h - 240, width: w - 360, height: 100, text: subtitle, fontName: "Plus Jakarta Sans", fontSize: 26, bold: false, primaryColor: Color(red: 0.65, green: 0.95, blue: 0.82)),
                DesignLayer(kind: .seal, x: w - 210, y: h - 205, width: 100, height: 100, opacity: 0.9)
            ]
        }
    ]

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
        let rep = NSBitmapImageRep(
            bitmapDataPlanes: nil,
            pixelsWide: Int(size.width),
            pixelsHigh: Int(size.height),
            bitsPerSample: 8,
            samplesPerPixel: 4,
            hasAlpha: true,
            isPlanar: false,
            colorSpaceName: .deviceRGB,
            bytesPerRow: 0,
            bitsPerPixel: 0
        )!
        rep.size = size

        NSGraphicsContext.saveGraphicsState()
        let nsCtx = NSGraphicsContext(bitmapImageRep: rep)!
        NSGraphicsContext.current = nsCtx
        let cg = nsCtx.cgContext

        // Flip coordinates so y=0 is top-left (matching SwiftUI Canvas!)
        cg.translateBy(x: 0, y: size.height)
        cg.scaleBy(x: 1, y: -1)

        // 1. Background
        let rect = CGRect(origin: .zero, size: size)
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
            cg.fill(rect)
        }

        if let bgData = bgPhotoData, let bgImg = NSImage(data: bgData) {
            drawAspectFill(bgImg, in: rect, flippedCtx: cg)
            if bgScrimOpacity > 0 {
                cg.setFillColor(NSColor.black.withAlphaComponent(bgScrimOpacity).cgColor)
                cg.fill(rect)
            }
        }

        // 2. Layers
        for layer in layers {
            cg.saveGState()
            cg.setAlpha(layer.opacity)
            let box = CGRect(x: layer.x, y: layer.y, width: layer.width, height: layer.height)
            if layer.hasShadow {
                cg.setShadow(offset: CGSize(width: 0, height: -8), blur: 20, color: NSColor.black.withAlphaComponent(0.28).cgColor)
            }

            switch layer.kind {
            case .rect, .badge:
                let path = CGPath(roundedRect: box, cornerWidth: min(layer.cornerRadius, box.width / 2), cornerHeight: min(layer.cornerRadius, box.height / 2), transform: nil)
                cg.addPath(path)
                cg.setFillColor(layer.fillColor.nsColor.cgColor)
                cg.fillPath()
                if layer.kind == .badge && !layer.text.isEmpty {
                    cg.setShadow(offset: .zero, blur: 0)
                    drawText(layer.text, in: box.insetBy(dx: 12, dy: 6), fontName: layer.fontName, size: layer.fontSize, bold: layer.bold, color: layer.primaryColor.nsColor, align: .center, centerVertically: true)
                }
            case .circle:
                cg.setFillColor(layer.fillColor.nsColor.cgColor)
                cg.fillEllipse(in: box)
            case .text:
                drawText(layer.text, in: box, fontName: layer.fontName, size: layer.fontSize, bold: layer.bold, color: layer.primaryColor.nsColor, align: layer.textAlignment, centerVertically: false)
            case .image:
                if let imgData = layer.imageData, let nsImg = NSImage(data: imgData) {
                    let clipPath = CGPath(roundedRect: box, cornerWidth: min(layer.cornerRadius, box.width / 2), cornerHeight: min(layer.cornerRadius, box.height / 2), transform: nil)
                    cg.addPath(clipPath)
                    cg.clip()
                    drawAspectFill(nsImg, in: box, flippedCtx: cg)
                }
            case .seal:
                if let sealURL = Bundle.main.resourceURL?.appendingPathComponent("seal-stamp.svg"),
                   let sealImg = NSImage(contentsOf: sealURL) {
                    drawAspectFill(sealImg, in: box, flippedCtx: cg)
                } else {
                    cg.setFillColor(NSColor(red: 0.72, green: 0.23, blue: 0.18, alpha: 1).cgColor)
                    cg.addPath(CGPath(roundedRect: box, cornerWidth: 16, cornerHeight: 16, transform: nil))
                    cg.fillPath()
                    drawText("ထက်", in: box, fontName: "Pyidaungsu", size: layer.width * 0.36, bold: true, color: .white, align: .center, centerVertically: true)
                }
            }
            cg.restoreGState()
        }

        NSGraphicsContext.restoreGraphicsState()
        let finalImg = NSImage(size: size)
        finalImg.addRepresentation(rep)
        return finalImg
    }

    static func pngData(from img: NSImage) -> Data? {
        guard let tiff = img.tiffRepresentation, let rep = NSBitmapImageRep(data: tiff) else { return nil }
        return rep.representation(using: .png, properties: [:])
    }

    static func jpegData(from img: NSImage, quality: Double = 0.92) -> Data? {
        guard let tiff = img.tiffRepresentation, let rep = NSBitmapImageRep(data: tiff) else { return nil }
        return rep.representation(using: .jpeg, properties: [.compressionFactor: quality])
    }

    private static func drawAspectFill(_ img: NSImage, in box: CGRect, flippedCtx: CGContext) {
        guard img.size.width > 0, img.size.height > 0 else { return }
        let scale = max(box.width / img.size.width, box.height / img.size.height)
        let dw = img.size.width * scale
        let dh = img.size.height * scale
        let drawRect = CGRect(x: box.midX - dw / 2, y: box.midY - dh / 2, width: dw, height: dh)
        flippedCtx.saveGState()
        flippedCtx.translateBy(x: 0, y: drawRect.origin.y * 2 + drawRect.height)
        flippedCtx.scaleBy(x: 1, y: -1)
        img.draw(in: drawRect)
        flippedCtx.restoreGState()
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
