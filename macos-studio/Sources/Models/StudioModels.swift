import Foundation
import SwiftUI

enum StudioSection: String, CaseIterable, Identifiable {
    case compose = "MS Word"
    case design = "Canva Studio"
    case speech = "Shoon Speech"
    case library = "Library"
    case media = "Media Gallery"
    case aiAssistant = "AI Copilot"
    case analytics = "Analytics"
    case security = "Security"

    var id: String { rawValue }

    var icon: String {
        switch self {
        case .compose: return "doc.richtext.fill"
        case .design: return "paintpalette.fill"
        case .speech: return "waveform.circle.fill"
        case .library: return "books.vertical.fill"
        case .media: return "photo.on.rectangle.angled"
        case .aiAssistant: return "sparkles"
        case .analytics: return "chart.xyaxis.line"
        case .security: return "touchid"
        }
    }

    var badgeText: String {
        switch self {
        case .compose: return "Ribbon"
        case .design: return "Cover"
        case .speech: return "ရွှန်း"
        case .aiAssistant: return "Local"
        default: return ""
        }
    }
}

enum LibraryKind: String, CaseIterable, Identifiable {
    case articles
    case posts
    case publications

    var id: String { rawValue }

    var label: String {
        switch self {
        case .articles: return "Articles"
        case .posts: return "Posts"
        case .publications: return "Publications"
        }
    }
}

struct ContentItem: Identifiable, Codable, Hashable {
    var id: String
    var slug: String?
    var title_mm: String?
    var title_en: String?
    var excerpt_mm: String?
    var excerpt_en: String?
    var content_mm: String?
    var content_en: String?
    var category_mm: String?
    var category_en: String?
    var category_key: String?
    var secondary_categories: [String]?
    var methodology_mm: String?
    var methodology_en: String?
    var references: [String]?
    var publication_history: String?
    var doi_issn: String?
    var seo_title: String?
    var seo_description: String?
    var date: String?
    var status: String?
    var image: String?
    var cover_image: String?
    var audio_url: String?
    var pdf_url: String?
    var tags: [String]?
    var read_time: Int?
    var author: String?

    var displayTitle: String {
        if let mm = title_mm, !mm.isEmpty { return mm }
        if let en = title_en, !en.isEmpty { return en }
        return id
    }

    var displayCategory: String {
        if let mm = category_mm, !mm.isEmpty { return mm }
        if let en = category_en, !en.isEmpty { return en }
        return "Essay / Research"
    }

    var normalizedStatus: String {
        (status ?? "draft").lowercased()
    }
}

struct AdminItemsResponse: Codable {
    var articles: [ContentItem]?
    var posts: [ContentItem]?
    var publications: [ContentItem]?
}

struct AuthSessionResponse: Codable {
    var authenticated: Bool
    var method: String?
    var passkeyCount: Int?
}

struct PasskeyRecord: Identifiable, Codable {
    var id: String
    var label: String?
    var created_at: Double?
    var last_used_at: Double?
    var sign_count: Int?
}

struct PasskeysResponse: Codable {
    var passkeys: [PasskeyRecord]?
}

struct SecurityAlertRecord: Identifiable, Codable {
    var id: String
    var severity: String?
    var event: String?
    var title: String?
    var details: String?
    var ip: String?
    var country: String?
    var created_at: Double?
}

struct AlertsResponse: Codable {
    var alerts: [SecurityAlertRecord]?
}

struct MediaRecord: Identifiable, Codable {
    var id: String?
    var key: String?
    var url: String
    var filename: String?
    var media_kind: String?
    var size_bytes: Int?
    var created_at: Double?

    var stableId: String { id ?? key ?? url }
}

struct MediaListResponse: Codable {
    var items: [MediaRecord]?
}

struct GenericOkResponse: Codable {
    var ok: Bool?
    var id: String?
    var status: String?
    var url: String?
    var method: String?
    var error: String?
}

enum NaraVoiceChoice: String, CaseIterable, Identifiable {
    case shoon = "shoon"
    case htetMyat = "htet-myat"
    case thazin = "thazin"
    case koBanyar = "ko-banyar"

    var id: String { rawValue }

    var displayName: String {
        switch self {
        case .shoon: return "🇲🇲 ရွှန်း (Shoon · Burmese Female · Built-in)"
        case .htetMyat: return "🇲🇲 ထက်မြတ် (Htet Myat · Burmese Female)"
        case .thazin: return "🇲🇲 သဇင် (Thazin · Burmese Female)"
        case .koBanyar: return "🇲🇲 ကိုဗညား (Ko Banyar · Burmese Male)"
        }
    }
}

enum SpeechEngineMode: String, CaseIterable, Identifiable {
    case autoHybrid = "✨ Auto (MM Shoon + Apple EN/World)"
    case naraShoon = "🇲🇲 Nara Mini v1 (Shoon / Burmese)"
    case appleBuiltIn = "🍎 Apple Built-in (English & World)"

    var id: String { rawValue }

    var shortLabel: String {
        switch self {
        case .autoHybrid: return "✨ Auto Bilingual"
        case .naraShoon: return "🇲🇲 Shoon Neural"
        case .appleBuiltIn: return "🍎 Apple Voice"
        }
    }
}

enum ProsodyPausePreset: String, CaseIterable, Identifiable {
    case storytelling = "🌸 Storytelling"
    case academic = "📖 Academic"
    case poetry = "🐢 Calm Poetry"
    case podcast = "🎙️ Crisp Podcast"

    var id: String { rawValue }

    var commaPause: Double {
        switch self {
        case .storytelling: return 0.22
        case .academic: return 0.24
        case .poetry: return 0.34
        case .podcast: return 0.16
        }
    }

    var sentencePause: Double {
        switch self {
        case .storytelling: return 0.42
        case .academic: return 0.46
        case .poetry: return 0.65
        case .podcast: return 0.32
        }
    }

    var paragraphPause: Double {
        switch self {
        case .storytelling: return 0.68
        case .academic: return 0.72
        case .poetry: return 0.95
        case .podcast: return 0.50
        }
    }

    var recommendedRate: Double {
        switch self {
        case .storytelling: return 0.96
        case .academic: return 0.98
        case .poetry: return 0.86
        case .podcast: return 1.05
        }
    }
}

struct AppleVoiceOption: Identifiable, Hashable {
    var id: String
    var name: String
    var language: String
    var isEnhanced: Bool
    var flag: String
    var groupLabel: String

    var displayLabel: String {
        let tier = isEnhanced ? " ★" : ""
        return "\(flag) \(name) (\(language))\(tier)"
    }
}

// MARK: - Canva Design Studio Models
enum CanvasPreset: String, CaseIterable, Identifiable {
    case cover16x9 = "Article Cover (1600×900)"
    case ogCard = "Social Link OG (1200×630)"
    case square = "Instagram / Square (1080×1080)"
    case story = "Story / Reels (1080×1920)"
    case bookCover = "Book / Monograph (1200×1600)"

    var id: String { rawValue }

    var size: CGSize {
        switch self {
        case .cover16x9: return CGSize(width: 1600, height: 900)
        case .ogCard: return CGSize(width: 1200, height: 630)
        case .square: return CGSize(width: 1080, height: 1080)
        case .story: return CGSize(width: 1080, height: 1920)
        case .bookCover: return CGSize(width: 1200, height: 1600)
        }
    }
}

enum DesignLayerKind: String, Codable {
    case text
    case badge
    case rect
    case circle
    case image
    case seal
}

struct DesignLayer: Identifiable {
    var id = UUID()
    var kind: DesignLayerKind
    var x: CGFloat
    var y: CGFloat
    var width: CGFloat
    var height: CGFloat
    var text: String = ""
    var fontName: String = "Pyidaungsu"
    var fontSize: CGFloat = 48
    var bold: Bool = true
    var textAlignment: NSTextAlignment = .left
    var primaryColor: Color = .primary
    var fillColor: Color = Color(red: 0.88, green: 0.11, blue: 0.36)
    var opacity: Double = 1.0
    var cornerRadius: CGFloat = 16
    var hasShadow: Bool = false
    var borderWidth: CGFloat = 0
    var borderColor: Color = .white
    var imageData: Data? = nil

    var layerTitle: String {
        switch kind {
        case .text: return text.isEmpty ? "Text" : String(text.prefix(26))
        case .badge: return text.isEmpty ? "Pill Badge" : "Badge: \(text.prefix(18))"
        case .rect: return "Card Frame"
        case .circle: return "Glow Orb / Circle"
        case .image: return "Uploaded Photo"
        case .seal: return "Htet Hanko Seal"
        }
    }
}

struct DesignTemplate: Identifiable {
    var id: String
    var name: String
    var gradientStart: Color
    var gradientEnd: Color
    var angleDegrees: Double
    var buildLayers: (_ w: CGFloat, _ h: CGFloat, _ title: String, _ subtitle: String, _ category: String) -> [DesignLayer]
}
