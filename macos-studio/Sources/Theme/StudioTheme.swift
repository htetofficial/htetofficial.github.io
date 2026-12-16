import SwiftUI

enum StudioTheme {
    static let rosePrimary = Color(red: 0.88, green: 0.14, blue: 0.40)      // Velvet Rose #E02466
    static let roseDeep = Color(red: 0.70, green: 0.11, blue: 0.31)
    static let blushBgLight = Color(red: 0.996, green: 0.957, blue: 0.973)
    static let petalBorder = Color(red: 0.96, green: 0.76, blue: 0.85)
    static let lavenderSoft = Color(red: 0.95, green: 0.92, blue: 0.995)
    static let champagneSoft = Color(red: 0.995, green: 0.96, blue: 0.92)
    static let plumInk = Color(red: 0.24, green: 0.08, blue: 0.15)

    static var windowBackdrop: some View {
        ZStack {
            LinearGradient(
                colors: [blushBgLight, lavenderSoft, champagneSoft],
                startPoint: .topLeading,
                endPoint: .bottomTrailing
            )
            Circle()
                .fill(rosePrimary.opacity(0.09))
                .frame(width: 520, height: 520)
                .blur(radius: 75)
                .offset(x: -260, y: -220)
            Circle()
                .fill(Color.purple.opacity(0.08))
                .frame(width: 460, height: 460)
                .blur(radius: 75)
                .offset(x: 320, y: 240)
        }
    }

    static var heroGradient: LinearGradient {
        LinearGradient(
            colors: [rosePrimary, Color(red: 0.84, green: 0.26, blue: 0.56)],
            startPoint: .topLeading,
            endPoint: .bottomTrailing
        )
    }

    static var specularBorderGradient: LinearGradient {
        LinearGradient(
            colors: [
                Color.white.opacity(0.85),
                petalBorder.opacity(0.55),
                Color.white.opacity(0.35)
            ],
            startPoint: .topLeading,
            endPoint: .bottomTrailing
        )
    }
}

struct LiquidGlassModifier: ViewModifier {
    var cornerRadius: CGFloat = 18
    var paddingAmount: CGFloat = 0

    func body(content: Content) -> some View {
        content
            .padding(paddingAmount)
            .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: cornerRadius, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
                    .stroke(StudioTheme.specularBorderGradient, lineWidth: 1.1)
            )
            .shadow(color: StudioTheme.rosePrimary.opacity(0.08), radius: 14, y: 6)
    }
}

struct FloatingPillGlassModifier: ViewModifier {
    func body(content: Content) -> some View {
        content
            .background(.ultraThinMaterial, in: Capsule())
            .overlay(
                Capsule()
                    .stroke(StudioTheme.specularBorderGradient, lineWidth: 1.1)
            )
            .shadow(color: StudioTheme.rosePrimary.opacity(0.14), radius: 16, y: 6)
    }
}

struct RibbonChipStyle: ButtonStyle {
    var active: Bool = false
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: 11.5, weight: active ? .bold : .medium))
            .lineLimit(1)
            .fixedSize(horizontal: true, vertical: false)
            .padding(.horizontal, 10)
            .padding(.vertical, 5.5)
            .foregroundStyle(active ? Color.white : Color.primary)
            .background(
                active
                ? AnyShapeStyle(StudioTheme.heroGradient)
                : AnyShapeStyle(Color.white.opacity(configuration.isPressed ? 0.85 : 0.55)),
                in: RoundedRectangle(cornerRadius: 9, style: .continuous)
            )
            .overlay(
                RoundedRectangle(cornerRadius: 9, style: .continuous)
                    .stroke(active ? Color.clear : StudioTheme.petalBorder.opacity(0.6), lineWidth: 0.8)
            )
            .shadow(color: active ? StudioTheme.rosePrimary.opacity(0.22) : Color.black.opacity(0.03), radius: 4, y: 2)
    }
}

extension View {
    func roseGlassCard(cornerRadius: CGFloat = 18) -> some View {
        modifier(LiquidGlassModifier(cornerRadius: cornerRadius))
    }

    func floatingLiquidPill() -> some View {
        modifier(FloatingPillGlassModifier())
    }
}
