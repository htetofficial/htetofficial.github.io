import SwiftUI

enum StudioTheme {
    static let rosePrimary = Color(red: 0.88, green: 0.11, blue: 0.36)      // Rose Berry #E11D48
    static let roseDeep = Color(red: 0.72, green: 0.14, blue: 0.28)         // Editorial Vermilion-Rose
    static let blushBgLight = Color(red: 0.996, green: 0.965, blue: 0.976)  // Soft Pearl Blush #FEF6F9
    static let creamSilk = Color(red: 0.992, green: 0.945, blue: 0.960)     // Warm Rose Cream #FDF1F6
    static let petalBorder = Color(red: 0.96, green: 0.78, blue: 0.85)      // Delicate Rose Hairline
    static let lavenderSoft = Color(red: 0.96, green: 0.94, blue: 0.99)     // Soft Lavender Accent
    static let plumInk = Color(red: 0.24, green: 0.08, blue: 0.15)          // Warm Plum-Charcoal Text

    static var windowBackdrop: LinearGradient {
        LinearGradient(
            colors: [
                Color(nsColor: .windowBackgroundColor),
                blushBgLight.opacity(0.65),
                lavenderSoft.opacity(0.45)
            ],
            startPoint: .topLeading,
            endPoint: .bottomTrailing
        )
    }

    static var heroGradient: LinearGradient {
        LinearGradient(
            colors: [rosePrimary, Color(red: 0.82, green: 0.24, blue: 0.45)],
            startPoint: .topLeading,
            endPoint: .bottomTrailing
        )
    }
}

struct RoseGlassCardModifier: ViewModifier {
    var cornerRadius: CGFloat = 16
    func body(content: Content) -> some View {
        content
            .background(.regularMaterial, in: RoundedRectangle(cornerRadius: cornerRadius))
            .overlay(
                RoundedRectangle(cornerRadius: cornerRadius)
                    .stroke(StudioTheme.petalBorder.opacity(0.45), lineWidth: 1)
            )
            .shadow(color: StudioTheme.rosePrimary.opacity(0.06), radius: 10, y: 4)
    }
}

struct RibbonChipStyle: ButtonStyle {
    var active: Bool = false
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: 12, weight: active ? .bold : .medium))
            .padding(.horizontal, 9)
            .padding(.vertical, 5)
            .foregroundStyle(active ? .white : .primary)
            .background(
                active
                ? AnyShapeStyle(StudioTheme.heroGradient)
                : AnyShapeStyle(Color.primary.opacity(configuration.isPressed ? 0.12 : 0.05)),
                in: RoundedRectangle(cornerRadius: 8)
            )
            .overlay(
                RoundedRectangle(cornerRadius: 8)
                    .stroke(active ? Color.clear : StudioTheme.petalBorder.opacity(0.45), lineWidth: 0.8)
            )
    }
}

extension View {
    func roseGlassCard(cornerRadius: CGFloat = 16) -> some View {
        modifier(RoseGlassCardModifier(cornerRadius: cornerRadius))
    }
}
