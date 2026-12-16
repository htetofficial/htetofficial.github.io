import SwiftUI
import AppKit

enum WordBlockStyle: String, CaseIterable, Identifiable {
    case normal = "Normal"
    case h1 = "H1 Title"
    case h2 = "H2 Section"
    case h3 = "H3 Subhead"
    case h4 = "H4 Small"
    case quote = "Quote"

    var id: String { rawValue }
}

@MainActor
final class WordEditorController: ObservableObject {
    weak var activeTextView: NSTextView?

    @Published var currentFontName: String = "Pyidaungsu"
    @Published var currentFontSize: CGFloat = 15
    @Published var isBold: Bool = false
    @Published var isItalic: Bool = false
    @Published var isUnderline: Bool = false
    @Published var isStrike: Bool = false
    @Published var currentAlignment: NSTextAlignment = .left
    @Published var currentStyle: WordBlockStyle = .normal
    @Published var rulerVisible: Bool = false

    func refreshStateFromCursor() {
        guard let tv = activeTextView else { return }
        let attrs = tv.typingAttributes
        if let f = attrs[.font] as? NSFont {
            currentFontName = f.familyName ?? f.fontName
            currentFontSize = f.pointSize
            let traits = NSFontManager.shared.traits(of: f)
            isBold = traits.contains(.boldFontMask)
            isItalic = traits.contains(.italicFontMask)
            if currentFontSize >= 26 { currentStyle = .h1 }
            else if currentFontSize >= 21 { currentStyle = .h2 }
            else if currentFontSize >= 17.5 { currentStyle = .h3 }
            else { currentStyle = .normal }
        }
        isUnderline = ((attrs[.underlineStyle] as? Int) ?? 0) != 0
        isStrike = ((attrs[.strikethroughStyle] as? Int) ?? 0) != 0
        if let p = attrs[.paragraphStyle] as? NSParagraphStyle {
            currentAlignment = p.alignment
        }
    }

    func undoAction() {
        activeTextView?.undoManager?.undo()
    }

    func redoAction() {
        activeTextView?.undoManager?.redo()
    }

    func insertCalloutBox() {
        guard let tv = activeTextView, let storage = tv.textStorage else { return }
        let p = NSMutableParagraphStyle()
        p.headIndent = 18
        p.firstLineHeadIndent = 18
        p.paragraphSpacing = 10
        let msg = NSAttributedString(string: "\n💡 Editorial Note / Callout — အရေးကြီးသော မှတ်ချက်ကို ဤနေရာတွင် ရေးသားပါ။\n", attributes: [
            .font: NSFont(name: "Pyidaungsu", size: 14.5) ?? NSFont.systemFont(ofSize: 14.5),
            .foregroundColor: NSColor(red: 0.52, green: 0.10, blue: 0.28, alpha: 1),
            .backgroundColor: NSColor(red: 0.99, green: 0.92, blue: 0.95, alpha: 1),
            .paragraphStyle: p
        ])
        storage.insert(msg, at: tv.selectedRange().location)
        tv.didChangeText()
    }

    func insertSectionDivider() {
        guard let tv = activeTextView, let storage = tv.textStorage else { return }
        let p = NSMutableParagraphStyle()
        p.alignment = .center
        p.paragraphSpacingBefore = 12
        p.paragraphSpacing = 12
        let div = NSAttributedString(string: "\n✦  ✦  ✦\n", attributes: [
            .font: NSFont.systemFont(ofSize: 14, weight: .bold),
            .foregroundColor: NSColor(red: 0.85, green: 0.16, blue: 0.42, alpha: 0.8),
            .paragraphStyle: p
        ])
        storage.insert(div, at: tv.selectedRange().location)
        tv.didChangeText()
    }

    func insertHyperlink(title: String, urlString: String) {
        guard let tv = activeTextView, let storage = tv.textStorage, let url = URL(string: urlString) else { return }
        let linkAttr = NSAttributedString(string: title, attributes: [
            .link: url,
            .font: NSFont(name: currentFontName, size: currentFontSize) ?? NSFont.systemFont(ofSize: currentFontSize),
            .foregroundColor: NSColor(red: 0.82, green: 0.12, blue: 0.36, alpha: 1),
            .underlineStyle: NSUnderlineStyle.single.rawValue
        ])
        storage.insert(linkAttr, at: tv.selectedRange().location)
        tv.didChangeText()
    }

    func toggleBold() {
        applyFontTrait(.boldFontMask)
    }

    func toggleItalic() {
        applyFontTrait(.italicFontMask)
    }

    private func applyFontTrait(_ trait: NSFontTraitMask) {
        guard let tv = activeTextView, let storage = tv.textStorage else { return }
        let range = tv.selectedRange()
        let fm = NSFontManager.shared
        if range.length > 0 {
            storage.beginEditing()
            storage.enumerateAttribute(.font, in: range) { val, subRange, _ in
                let cur = (val as? NSFont) ?? NSFont(name: currentFontName, size: currentFontSize) ?? NSFont.systemFont(ofSize: currentFontSize)
                let has = fm.traits(of: cur).contains(trait)
                let next = has ? fm.convert(cur, toNotHaveTrait: trait) : fm.convert(cur, toHaveTrait: trait)
                storage.addAttribute(.font, value: next, range: subRange)
            }
            storage.endEditing()
            tv.didChangeText()
        } else {
            var attrs = tv.typingAttributes
            let cur = (attrs[.font] as? NSFont) ?? NSFont.systemFont(ofSize: currentFontSize)
            let has = fm.traits(of: cur).contains(trait)
            attrs[.font] = has ? fm.convert(cur, toNotHaveTrait: trait) : fm.convert(cur, toHaveTrait: trait)
            tv.typingAttributes = attrs
        }
        refreshStateFromCursor()
    }

    func toggleUnderline() {
        toggleAttribute(.underlineStyle, value: NSUnderlineStyle.single.rawValue)
    }

    func toggleStrikethrough() {
        toggleAttribute(.strikethroughStyle, value: NSUnderlineStyle.single.rawValue)
    }

    private func toggleAttribute(_ key: NSAttributedString.Key, value: Int) {
        guard let tv = activeTextView, let storage = tv.textStorage else { return }
        let range = tv.selectedRange()
        if range.length > 0 {
            let cur = storage.attribute(key, at: range.location, effectiveRange: nil) as? Int ?? 0
            storage.beginEditing()
            if cur != 0 {
                storage.removeAttribute(key, range: range)
            } else {
                storage.addAttribute(key, value: value, range: range)
            }
            storage.endEditing()
            tv.didChangeText()
        } else {
            var attrs = tv.typingAttributes
            let cur = attrs[key] as? Int ?? 0
            attrs[key] = cur != 0 ? nil : value
            tv.typingAttributes = attrs
        }
        refreshStateFromCursor()
    }

    func applyFontFamily(_ family: String) {
        guard let tv = activeTextView, let storage = tv.textStorage else { return }
        let range = tv.selectedRange()
        if range.length > 0 {
            storage.beginEditing()
            storage.enumerateAttribute(.font, in: range) { val, subRange, _ in
                let cur = (val as? NSFont) ?? NSFont.systemFont(ofSize: currentFontSize)
                let next = NSFontManager.shared.convert(cur, toFamily: family)
                storage.addAttribute(.font, value: next, range: subRange)
            }
            storage.endEditing()
            tv.didChangeText()
        } else {
            var attrs = tv.typingAttributes
            let cur = (attrs[.font] as? NSFont) ?? NSFont.systemFont(ofSize: currentFontSize)
            attrs[.font] = NSFontManager.shared.convert(cur, toFamily: family)
            tv.typingAttributes = attrs
        }
        currentFontName = family
    }

    func applyFontSize(_ size: CGFloat) {
        let clamped = max(9, min(72, size))
        guard let tv = activeTextView, let storage = tv.textStorage else { return }
        let range = tv.selectedRange()
        if range.length > 0 {
            storage.beginEditing()
            storage.enumerateAttribute(.font, in: range) { val, subRange, _ in
                let cur = (val as? NSFont) ?? NSFont.systemFont(ofSize: clamped)
                let next = NSFontManager.shared.convert(cur, toSize: clamped)
                storage.addAttribute(.font, value: next, range: subRange)
            }
            storage.endEditing()
            tv.didChangeText()
        } else {
            var attrs = tv.typingAttributes
            let cur = (attrs[.font] as? NSFont) ?? NSFont.systemFont(ofSize: clamped)
            attrs[.font] = NSFontManager.shared.convert(cur, toSize: clamped)
            tv.typingAttributes = attrs
        }
        currentFontSize = clamped
    }

    func applyTextColor(_ color: Color) {
        let ns = NSColor(color)
        guard let tv = activeTextView, let storage = tv.textStorage else { return }
        let range = tv.selectedRange()
        if range.length > 0 {
            storage.addAttribute(.foregroundColor, value: ns, range: range)
            tv.didChangeText()
        } else {
            tv.typingAttributes[.foregroundColor] = ns
        }
    }

    func applyHighlightColor(_ color: Color?) {
        guard let tv = activeTextView, let storage = tv.textStorage else { return }
        let range = tv.selectedRange()
        if range.length > 0 {
            if let c = color {
                storage.addAttribute(.backgroundColor, value: NSColor(c).withAlphaComponent(0.35), range: range)
            } else {
                storage.removeAttribute(.backgroundColor, range: range)
            }
            tv.didChangeText()
        } else {
            tv.typingAttributes[.backgroundColor] = color.map { NSColor($0).withAlphaComponent(0.35) }
        }
    }

    func applyBlockStyle(_ style: WordBlockStyle) {
        guard let tv = activeTextView, let storage = tv.textStorage else { return }
        let sel = tv.selectedRange()
        let lineRange = (tv.string as NSString).paragraphRange(for: sel)

        let targetSize: CGFloat
        let targetWeight: NSFont.Weight
        var fgColor: NSColor = NSColor.labelColor
        let pStyle = NSMutableParagraphStyle()
        pStyle.lineSpacing = 6

        switch style {
        case .normal:
            targetSize = 15; targetWeight = .regular; pStyle.paragraphSpacing = 8
        case .h1:
            targetSize = 28; targetWeight = .bold; pStyle.paragraphSpacingBefore = 14; pStyle.paragraphSpacing = 8
        case .h2:
            targetSize = 22; targetWeight = .bold; pStyle.paragraphSpacingBefore = 12; pStyle.paragraphSpacing = 6
        case .h3:
            targetSize = 18; targetWeight = .semibold; pStyle.paragraphSpacingBefore = 8; pStyle.paragraphSpacing = 4
        case .h4:
            targetSize = 16; targetWeight = .semibold; pStyle.paragraphSpacingBefore = 6
        case .quote:
            targetSize = 15.5; targetWeight = .regular
            pStyle.headIndent = 24; pStyle.firstLineHeadIndent = 24; pStyle.paragraphSpacing = 8
            fgColor = NSColor(red: 0.55, green: 0.16, blue: 0.28, alpha: 1)
        }

        let baseFont = NSFont(name: currentFontName, size: targetSize) ?? NSFont.systemFont(ofSize: targetSize, weight: targetWeight)
        let finalFont = targetWeight == .bold ? NSFontManager.shared.convert(baseFont, toHaveTrait: .boldFontMask) : baseFont

        storage.beginEditing()
        storage.addAttributes([
            .font: finalFont,
            .foregroundColor: fgColor,
            .paragraphStyle: pStyle
        ], range: lineRange)
        storage.endEditing()
        tv.didChangeText()
        currentStyle = style
        refreshStateFromCursor()
    }

    func applyAlignment(_ align: NSTextAlignment) {
        guard let tv = activeTextView, let storage = tv.textStorage else { return }
        let range = (tv.string as NSString).paragraphRange(for: tv.selectedRange())
        storage.beginEditing()
        storage.enumerateAttribute(.paragraphStyle, in: range) { val, sub, _ in
            let mp = ((val as? NSParagraphStyle)?.mutableCopy() as? NSMutableParagraphStyle) ?? NSMutableParagraphStyle()
            mp.alignment = align
            storage.addAttribute(.paragraphStyle, value: mp, range: sub)
        }
        storage.endEditing()
        tv.didChangeText()
        currentAlignment = align
    }

    func insertListPrefix(_ numbered: Bool) {
        guard let tv = activeTextView else { return }
        let prefix = numbered ? "\n1. " : "\n• "
        tv.insertText(prefix, replacementRange: tv.selectedRange())
    }

    func insertTable(rows: Int = 3, cols: Int = 3) {
        guard let tv = activeTextView, let storage = tv.textStorage else { return }
        let table = NSTextTable()
        table.numberOfColumns = cols
        table.collapsesBorders = true
        table.setContentWidth(100, type: .percentageValueType)

        let out = NSMutableAttributedString(string: "\n")
        for r in 0..<rows {
            for c in 0..<cols {
                let block = NSTextTableBlock(table: table, startingRow: r, rowSpan: 1, startingColumn: c, columnSpan: 1)
                block.setBorderColor(NSColor(red: 0.85, green: 0.68, blue: 0.75, alpha: 1))
                block.setWidth(1, type: .absoluteValueType, for: .border)
                block.setWidth(8, type: .absoluteValueType, for: .padding)
                if r == 0 {
                    block.backgroundColor = NSColor(red: 0.99, green: 0.93, blue: 0.95, alpha: 1)
                }
                let p = NSMutableParagraphStyle()
                p.textBlocks = [block]
                let cellTxt = r == 0 ? "Header \(c + 1)\n" : "Cell\n"
                let cellAttr = NSMutableAttributedString(string: cellTxt, attributes: [
                    .paragraphStyle: p,
                    .font: NSFont.systemFont(ofSize: 13.5, weight: r == 0 ? .bold : .regular),
                    .foregroundColor: NSColor.labelColor
                ])
                out.append(cellAttr)
            }
        }
        out.append(NSAttributedString(string: "\n"))
        let sel = tv.selectedRange()
        storage.insert(out, at: sel.location)
        tv.didChangeText()
    }

    func insertInlineImage(_ image: NSImage) {
        guard let tv = activeTextView else { return }
        let attachment = NSTextAttachment()
        let maxW: CGFloat = 580
        let ratio = image.size.width > maxW ? (maxW / image.size.width) : 1
        attachment.image = image
        attachment.bounds = CGRect(x: 0, y: 0, width: image.size.width * ratio, height: image.size.height * ratio)
        let attrStr = NSAttributedString(attachment: attachment)
        tv.textStorage?.insert(attrStr, at: tv.selectedRange().location)
        tv.didChangeText()
    }

    func insertPlainOrStyledText(_ str: String, fontSize: CGFloat? = nil, color: NSColor? = nil, bold: Bool = false) {
        guard let tv = activeTextView else { return }
        var attrs = tv.typingAttributes
        if let fs = fontSize {
            attrs[.font] = NSFont.systemFont(ofSize: fs, weight: bold ? .bold : .regular)
        }
        if let c = color {
            attrs[.foregroundColor] = c
        }
        let attrStr = NSAttributedString(string: str, attributes: attrs)
        tv.textStorage?.insert(attrStr, at: tv.selectedRange().location)
        tv.didChangeText()
    }

    func clearFormatting() {
        guard let tv = activeTextView, let storage = tv.textStorage else { return }
        let range = tv.selectedRange()
        guard range.length > 0 else { return }
        let p = NSMutableParagraphStyle()
        p.lineSpacing = 6
        p.paragraphSpacing = 8
        storage.setAttributes([
            .font: NSFont(name: "Pyidaungsu", size: 15) ?? NSFont.systemFont(ofSize: 15),
            .foregroundColor: NSColor.labelColor,
            .paragraphStyle: p
        ], range: range)
        tv.didChangeText()
        refreshStateFromCursor()
    }

    func toggleRuler() {
        guard let tv = activeTextView else { return }
        tv.usesRuler = true
        tv.isRulerVisible.toggle()
        rulerVisible = tv.isRulerVisible
    }

    func openFindBar() {
        guard let tv = activeTextView else { return }
        let item = NSMenuItem()
        item.tag = Int(NSTextFinder.Action.showFindInterface.rawValue)
        tv.performFindPanelAction(item)
    }

    // MARK: - Clean HTML Helpers
    nonisolated static func attributedString(fromHtml html: String) -> NSAttributedString {
        let trimmed = html.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return NSAttributedString(string: "") }
        let styledHtml = """
        <!doctype html><html><head><meta charset="utf-8"><style>
        body { font-family: 'Pyidaungsu', -apple-system, sans-serif; font-size: 15px; line-height: 1.7; color: #221d1b; }
        h1 { font-size: 26px; font-weight: bold; }
        h2 { font-size: 21px; font-weight: bold; }
        h3 { font-size: 17px; font-weight: bold; }
        blockquote { color: #8c2946; margin-left: 20px; font-style: italic; }
        table { border-collapse: collapse; width: 100%; }
        td, th { border: 1px solid #d9b8c4; padding: 6px 10px; }
        </style></head><body>\(trimmed)</body></html>
        """
        if let data = styledHtml.data(using: .utf8),
           let attr = try? NSAttributedString(
               data: data,
               options: [
                   .documentType: NSAttributedString.DocumentType.html,
                   .characterEncoding: String.Encoding.utf8.rawValue
               ],
               documentAttributes: nil
           ) {
            return attr
        }
        return NSAttributedString(string: trimmed)
    }

    nonisolated static func html(from attributedString: NSAttributedString) -> String {
        guard attributedString.length > 0 else { return "" }
        let range = NSRange(location: 0, length: attributedString.length)
        if let data = try? attributedString.data(from: range, documentAttributes: [.documentType: NSAttributedString.DocumentType.html]),
           let fullHtml = String(data: data, encoding: .utf8) {
            if let bodyStart = fullHtml.range(of: "<body>"), let bodyEnd = fullHtml.range(of: "</body>") {
                return String(fullHtml[bodyStart.upperBound..<bodyEnd.lowerBound]).trimmingCharacters(in: .whitespacesAndNewlines)
            }
            return fullHtml
        }
        return attributedString.string
    }
}

struct WordRichEditorView: NSViewRepresentable {
    @Binding var htmlText: String
    @ObservedObject var controller: WordEditorController
    var paperBgColor: NSColor = .textBackgroundColor
    var onWordStatsUpdate: ((Int, Int) -> Void)? = nil

    func makeCoordinator() -> Coordinator {
        Coordinator(self)
    }

    func makeNSView(context: Context) -> NSScrollView {
        let scroll = NSScrollView()
        scroll.hasVerticalScroller = true
        scroll.hasHorizontalScroller = false
        scroll.drawsBackground = false

        let textView = NSTextView()
        textView.isEditable = true
        textView.isSelectable = true
        textView.isRichText = true
        textView.importsGraphics = true
        textView.allowsImageEditing = true
        textView.allowsUndo = true
        textView.usesFindBar = true
        textView.usesRuler = true
        textView.isAutomaticSpellingCorrectionEnabled = true
        textView.isContinuousSpellCheckingEnabled = true
        textView.isAutomaticQuoteSubstitutionEnabled = false
        textView.backgroundColor = paperBgColor
        textView.textContainerInset = NSSize(width: 54, height: 44)
        textView.textContainer?.widthTracksTextView = true

        let defaultP = NSMutableParagraphStyle()
        defaultP.lineSpacing = 6
        defaultP.paragraphSpacing = 8
        textView.typingAttributes = [
            .font: NSFont(name: "Pyidaungsu", size: 15) ?? NSFont.systemFont(ofSize: 15),
            .foregroundColor: NSColor.labelColor,
            .paragraphStyle: defaultP
        ]

        textView.delegate = context.coordinator
        scroll.documentView = textView

        context.coordinator.textView = textView
        context.coordinator.loadHtmlIfChanged(htmlText)

        DispatchQueue.main.async {
            if controller.activeTextView == nil {
                controller.activeTextView = textView
            }
        }
        return scroll
    }

    func updateNSView(_ nsView: NSScrollView, context: Context) {
        guard let tv = context.coordinator.textView else { return }
        if tv.backgroundColor != paperBgColor {
            tv.backgroundColor = paperBgColor
        }
        if !context.coordinator.isEditingSelf && context.coordinator.lastSyncedHtml != htmlText {
            context.coordinator.loadHtmlIfChanged(htmlText)
        }
    }

    final class Coordinator: NSObject, NSTextViewDelegate {
        var parent: WordRichEditorView
        weak var textView: NSTextView?
        var lastSyncedHtml: String = ""
        var isEditingSelf = false

        init(_ parent: WordRichEditorView) {
            self.parent = parent
        }

        func loadHtmlIfChanged(_ html: String) {
            guard let tv = textView else { return }
            lastSyncedHtml = html
            let attr = WordEditorController.attributedString(fromHtml: html)
            tv.textStorage?.setAttributedString(attr)
            let s = attr.string
            let words = s.split { $0.isWhitespace || $0.isNewline }.count
            parent.onWordStatsUpdate?(words, s.count)
        }

        func textDidBeginEditing(_ notification: Notification) {
            if let tv = textView {
                Task { @MainActor in
                    parent.controller.activeTextView = tv
                    parent.controller.refreshStateFromCursor()
                }
            }
        }

        func textViewDidChangeSelection(_ notification: Notification) {
            if let tv = textView {
                Task { @MainActor in
                    parent.controller.activeTextView = tv
                    parent.controller.refreshStateFromCursor()
                }
            }
        }

        func textDidChange(_ notification: Notification) {
            guard let tv = textView else { return }
            isEditingSelf = true
            let attr = tv.attributedString()
            let newHtml = WordEditorController.html(from: attr)
            lastSyncedHtml = newHtml
            parent.htmlText = newHtml
            let s = attr.string
            let words = s.split { $0.isWhitespace || $0.isNewline }.count
            parent.onWordStatsUpdate?(words, s.count)
            isEditingSelf = false
        }
    }
}
