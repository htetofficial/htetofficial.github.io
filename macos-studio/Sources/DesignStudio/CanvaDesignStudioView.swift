import SwiftUI
import AppKit
import UniformTypeIdentifiers

@MainActor
final class DesignStudioViewModel: ObservableObject {
    @Published var preset: CanvasPreset = .cover16x9
    @Published var useGradient: Bool = true
    @Published var bgColorA: Color = Color(red: 0.98, green: 0.97, blue: 0.95)
    @Published var bgColorB: Color = Color(red: 0.93, green: 0.89, blue: 0.84)
    @Published var bgAngle: Double = 135
    @Published var bgPhotoData: Data?
    @Published var bgScrim: Double = 0.35
    @Published var layers: [DesignLayer] = []
    @Published var selectedLayerId: UUID?
    @Published var zoom: Double = 0.55
    @Published var uploadingR2: Bool = false

    var selectedIndex: Int? {
        layers.firstIndex(where: { $0.id == selectedLayerId })
    }

    init() {
        applyTemplate(DesignCanvasRenderer.editorialTemplates[0], title: "အာဏာရှင်စနစ်မှ လွတ်မြောက်ခြင်းနှင့် နေ့စဉ်ဘဝ", subtitle: "Feminist Political Philosophy & Social Inquiry", category: "Research Essay")
    }

    func applyTemplate(_ tpl: DesignTemplate, title: String, subtitle: String, category: String) {
        useGradient = true
        bgColorA = tpl.gradientStart
        bgColorB = tpl.gradientEnd
        bgAngle = tpl.angleDegrees
        let sz = preset.size
        layers = tpl.buildLayers(sz.width, sz.height, title.isEmpty ? "ခေါင်းစဉ်အသစ် ရေးပါ" : title, subtitle, category.isEmpty ? "Essay" : category)
        selectedLayerId = layers.first?.id
    }

    func renderPreviewImage() -> NSImage {
        DesignCanvasRenderer.renderImage(
            size: preset.size,
            useGradient: useGradient,
            colorA: bgColorA,
            colorB: bgColorB,
            angleDegrees: bgAngle,
            bgPhotoData: bgPhotoData,
            bgScrimOpacity: bgScrim,
            layers: layers
        )
    }
}

struct CanvaDesignStudioView: View {
    @EnvironmentObject var appState: AppState
    @StateObject private var vm = DesignStudioViewModel()

    var body: some View {
        HSplitView {
            // Left Panel: Presets, Templates, Add Elements & Backgrounds
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    GroupBox("Canvas Size") {
                        Picker("Preset", selection: $vm.preset) {
                            ForEach(CanvasPreset.allCases) { p in
                                Text(p.rawValue).tag(p)
                            }
                        }
                        .labelsHidden()
                        .onChange(of: vm.preset) { _, _ in
                            syncWithActiveArticle()
                        }
                    }

                    GroupBox("Editorial Templates") {
                        VStack(spacing: 6) {
                            Button("🪄 Sync From Current Article") {
                                syncWithActiveArticle()
                            }
                            .buttonStyle(.borderedProminent)
                            .frame(maxWidth: .infinity)

                            ForEach(DesignCanvasRenderer.editorialTemplates) { tpl in
                                Button {
                                    vm.applyTemplate(
                                        tpl,
                                        title: appState.draftTitleMm.isEmpty ? appState.draftTitleEn : appState.draftTitleMm,
                                        subtitle: appState.draftExcerptMm.isEmpty ? "Htet Official Editorial Archive" : appState.draftExcerptMm,
                                        category: appState.draftCategoryMm.isEmpty ? "Research" : appState.draftCategoryMm
                                    )
                                } label: {
                                    HStack(spacing: 8) {
                                        RoundedRectangle(cornerRadius: 6)
                                            .fill(LinearGradient(colors: [tpl.gradientStart, tpl.gradientEnd], startPoint: .topLeading, endPoint: .bottomTrailing))
                                            .frame(width: 24, height: 24)
                                            .overlay(RoundedRectangle(cornerRadius: 6).stroke(.secondary.opacity(0.25)))
                                        Text(tpl.name)
                                            .font(.caption.weight(.semibold))
                                        Spacer()
                                    }
                                    .padding(6)
                                    .background(Color.primary.opacity(0.04), in: RoundedRectangle(cornerRadius: 8))
                                }
                                .buttonStyle(.plain)
                            }
                        }
                    }

                    GroupBox("Elements") {
                        LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 6) {
                            Button("+ Text") {
                                let l = DesignLayer(kind: .text, x: 140, y: 180, width: 900, height: 150, text: "ခေါင်းစဉ်အသစ်", fontName: "Pyidaungsu", fontSize: 52, primaryColor: .primary)
                                vm.layers.append(l); vm.selectedLayerId = l.id
                            }
                            Button("+ Badge") {
                                let l = DesignLayer(kind: .badge, x: 140, y: 120, width: 320, height: 46, text: "NEW POST", fontSize: 22, textAlignment: .center, primaryColor: .white, cornerRadius: 23)
                                vm.layers.append(l); vm.selectedLayerId = l.id
                            }
                            Button("+ Card Box") {
                                let l = DesignLayer(kind: .rect, x: 180, y: 180, width: 420, height: 260, fillColor: .white, opacity: 0.85, cornerRadius: 24, hasShadow: true)
                                vm.layers.append(l); vm.selectedLayerId = l.id
                            }
                            Button("+ Circle") {
                                let l = DesignLayer(kind: .circle, x: 220, y: 220, width: 220, height: 220, opacity: 0.35)
                                vm.layers.append(l); vm.selectedLayerId = l.id
                            }
                            Button("+ Hanko Seal") {
                                let sz = vm.preset.size
                                let l = DesignLayer(kind: .seal, x: sz.width - 210, y: sz.height - 200, width: 110, height: 110, opacity: 0.92)
                                vm.layers.append(l); vm.selectedLayerId = l.id
                            }
                            Button("+ Photo") {
                                pickImage { data in
                                    let l = DesignLayer(kind: .image, x: 180, y: 180, width: 480, height: 340, cornerRadius: 20, imageData: data)
                                    vm.layers.append(l); vm.selectedLayerId = l.id
                                }
                            }
                        }
                    }

                    GroupBox("Background & Backdrop") {
                        VStack(alignment: .leading, spacing: 8) {
                            Toggle("Linear Gradient", isOn: $vm.useGradient)
                            HStack {
                                ColorPicker("Color A", selection: $vm.bgColorA)
                                ColorPicker("Color B", selection: $vm.bgColorB)
                            }
                            if vm.useGradient {
                                HStack {
                                    Text("Angle").font(.caption)
                                    Slider(value: $vm.bgAngle, in: 0...360)
                                }
                            }
                            HStack {
                                Button("Choose Bg Photo...") {
                                    pickImage { data in vm.bgPhotoData = data }
                                }
                                if vm.bgPhotoData != nil {
                                    Button("Clear") { vm.bgPhotoData = nil }
                                }
                            }
                            if vm.bgPhotoData != nil {
                                HStack {
                                    Text("Dim").font(.caption)
                                    Slider(value: $vm.bgScrim, in: 0...0.85)
                                }
                            }
                        }
                    }
                }
                .padding(12)
            }
            .frame(minWidth: 250, idealWidth: 270, maxWidth: 310)

            // Center Interactive Canvas Area
            VStack(spacing: 0) {
                HStack(spacing: 10) {
                    Text("\(Int(vm.preset.size.width)) × \(Int(vm.preset.size.height)) px")
                        .font(.caption.monospaced())
                        .foregroundStyle(.secondary)
                    Spacer()
                    HStack(spacing: 4) {
                        Image(systemName: "minus.magnifyingglass")
                        Slider(value: $vm.zoom, in: 0.25...1.0)
                            .frame(width: 110)
                        Image(systemName: "plus.magnifyingglass")
                    }
                    Button("Save PNG...") { exportFile(png: true) }
                    Button("Save JPG...") { exportFile(png: false) }
                    Button {
                        Task { await uploadAndSetAsCover() }
                    } label: {
                        Label(vm.uploadingR2 ? "Uploading..." : "Set as Article Cover", systemImage: "icloud.and.arrow.up.fill")
                    }
                    .buttonStyle(.borderedProminent)
                    .disabled(vm.uploadingR2)
                }
                .padding(.horizontal, 14)
                .padding(.vertical, 10)
                .background(.bar)

                Divider()

                GeometryReader { geo in
                    let canvasSz = vm.preset.size
                    let fitScale = min((geo.size.width - 48) / canvasSz.width, (geo.size.height - 48) / canvasSz.height)
                    let displayScale = max(0.15, fitScale * (vm.zoom / 0.55))

                    ScrollView([.horizontal, .vertical]) {
                        ZStack(alignment: .topLeading) {
                            Image(nsImage: vm.renderPreviewImage())
                                .resizable()
                                .frame(width: canvasSz.width * displayScale, height: canvasSz.height * displayScale)
                                .shadow(color: .black.opacity(0.22), radius: 18, y: 8)

                            // Interactive Transparent Hitboxes & Drag Handles
                            ForEach($vm.layers) { $layer in
                                let isSel = vm.selectedLayerId == layer.id
                                ZStack(alignment: .bottomTrailing) {
                                    Rectangle()
                                        .fill(Color.clear)
                                        .contentShape(Rectangle())
                                        .border(isSel ? Color.accentColor : Color.clear, width: 2)
                                        .gesture(
                                            DragGesture(minimumDistance: 1)
                                                .onChanged { val in
                                                    vm.selectedLayerId = layer.id
                                                    layer.x += val.translation.width / displayScale
                                                    layer.y += val.translation.height / displayScale
                                                }
                                        )
                                        .onTapGesture { vm.selectedLayerId = layer.id }

                                    if isSel {
                                        Circle()
                                            .fill(Color.white)
                                            .frame(width: 12, height: 12)
                                            .overlay(Circle().stroke(Color.accentColor, lineWidth: 2))
                                            .offset(x: 5, y: 5)
                                            .gesture(
                                                DragGesture(minimumDistance: 1)
                                                    .onChanged { val in
                                                        layer.width = max(40, layer.width + val.translation.width / displayScale)
                                                        layer.height = max(24, layer.height + val.translation.height / displayScale)
                                                    }
                                            )
                                    }
                                }
                                .frame(width: layer.width * displayScale, height: layer.height * displayScale)
                                .offset(x: layer.x * displayScale, y: layer.y * displayScale)
                            }
                        }
                        .padding(32)
                        .frame(minWidth: geo.size.width, minHeight: geo.size.height)
                    }
                    .background(Color(nsColor: .underPageBackgroundColor))
                }
            }
            .frame(minWidth: 460)

            // Right Panel: Selected Layer Properties & Stack
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    if let idx = vm.selectedIndex {
                        GroupBox("Layer Properties") {
                            VStack(alignment: .leading, spacing: 10) {
                                if vm.layers[idx].kind == .text || vm.layers[idx].kind == .badge {
                                    TextEditor(text: $vm.layers[idx].text)
                                        .font(.body)
                                        .frame(height: 80)
                                        .overlay(RoundedRectangle(cornerRadius: 6).stroke(.quaternary))

                                    Picker("Font", selection: $vm.layers[idx].fontName) {
                                        Text("Pyidaungsu (Myanmar)").tag("Pyidaungsu")
                                        Text("Plus Jakarta Sans").tag("Plus Jakarta Sans")
                                        Text("Georgia / Serif").tag("Georgia")
                                        Text("SF Pro Rounded").tag(".SFNSRounded")
                                        Text("Menlo Mono").tag("Menlo")
                                    }

                                    HStack {
                                        Text("Size \(Int(vm.layers[idx].fontSize))pt").font(.caption.monospaced())
                                        Slider(value: $vm.layers[idx].fontSize, in: 14...140)
                                    }

                                    Toggle("Bold Text", isOn: $vm.layers[idx].bold)
                                    ColorPicker("Text Color", selection: $vm.layers[idx].primaryColor)
                                }

                                if vm.layers[idx].kind == .rect || vm.layers[idx].kind == .circle || vm.layers[idx].kind == .badge {
                                    ColorPicker("Fill Color", selection: $vm.layers[idx].fillColor)
                                }

                                HStack {
                                    Text("Opacity").font(.caption)
                                    Slider(value: $vm.layers[idx].opacity, in: 0.05...1.0)
                                }

                                HStack {
                                    Text("Radius").font(.caption)
                                    Slider(value: $vm.layers[idx].cornerRadius, in: 0...120)
                                }

                                Toggle("Drop Shadow", isOn: $vm.layers[idx].hasShadow)

                                HStack(spacing: 6) {
                                    Button("↑") { moveLayer(idx: idx, by: 1) }
                                    Button("↓") { moveLayer(idx: idx, by: -1) }
                                    Button("Duplicate") {
                                        var copy = vm.layers[idx]
                                        copy.id = UUID(); copy.x += 28; copy.y += 28
                                        vm.layers.append(copy); vm.selectedLayerId = copy.id
                                    }
                                    Spacer()
                                    Button(role: .destructive) {
                                        let id = vm.layers[idx].id
                                        vm.layers.removeAll { $0.id == id }
                                        vm.selectedLayerId = vm.layers.last?.id
                                    } label: {
                                        Image(systemName: "trash")
                                    }
                                }
                            }
                        }
                    } else {
                        Text("Canvas ပေါ်မှ Layer တစ်ခုခုကို Click နှိပ်၍ ပြင်ဆင်ပါ")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                            .padding()
                    }

                    GroupBox("Layers Stack") {
                        VStack(spacing: 4) {
                            ForEach(vm.layers.reversed()) { layer in
                                Button {
                                    vm.selectedLayerId = layer.id
                                } label: {
                                    HStack {
                                        Text(layer.layerTitle).lineLimit(1).font(.caption)
                                        Spacer()
                                        Text(layer.kind.rawValue).font(.caption2.monospaced()).foregroundStyle(.secondary)
                                    }
                                    .padding(6)
                                    .background(vm.selectedLayerId == layer.id ? Color.accentColor.opacity(0.18) : Color.clear, in: RoundedRectangle(cornerRadius: 6))
                                }
                                .buttonStyle(.plain)
                            }
                        }
                    }
                }
                .padding(12)
            }
            .frame(minWidth: 240, idealWidth: 265, maxWidth: 300)
        }
    }

    private func syncWithActiveArticle() {
        vm.applyTemplate(
            DesignCanvasRenderer.editorialTemplates[0],
            title: appState.draftTitleMm.isEmpty ? appState.draftTitleEn : appState.draftTitleMm,
            subtitle: appState.draftExcerptMm.isEmpty ? "Htet Official Editorial Archive" : appState.draftExcerptMm,
            category: appState.draftCategoryMm.isEmpty ? "Research" : appState.draftCategoryMm
        )
    }

    private func moveLayer(idx: Int, by delta: Int) {
        let target = idx + delta
        guard target >= 0 && target < vm.layers.count else { return }
        vm.layers.swapAt(idx, target)
    }

    private func pickImage(completion: @escaping (Data) -> Void) {
        let panel = NSOpenPanel()
        panel.allowedContentTypes = [.image]
        panel.allowsMultipleSelection = false
        if panel.runModal() == .OK, let url = panel.url, let data = try? Data(contentsOf: url) {
            completion(data)
        }
    }

    private func exportFile(png: Bool) {
        let img = vm.renderPreviewImage()
        let data = png ? DesignCanvasRenderer.pngData(from: img) : DesignCanvasRenderer.jpegData(from: img)
        guard let bytes = data else { return }
        let panel = NSSavePanel()
        panel.nameFieldStringValue = png ? "htet-cover.png" : "htet-cover.jpg"
        panel.allowedContentTypes = [png ? .png : .jpeg]
        if panel.runModal() == .OK, let url = panel.url {
            try? bytes.write(to: url)
            appState.showToast("Saved cover graphic to \(url.lastPathComponent) ✓")
        }
    }

    private func uploadAndSetAsCover() async {
        guard appState.isAuthenticated else {
            appState.showToast("Cloud R2 Upload လုပ်ရန် Account ဝင်ထားရန် လိုအပ်ပါသည် (သို့) Save PNG ဖြင့် သိမ်းနိုင်ပါသည်")
            return
        }
        vm.uploadingR2 = true
        defer { vm.uploadingR2 = false }
        let img = vm.renderPreviewImage()
        guard let png = DesignCanvasRenderer.pngData(from: img) else { return }
        do {
            let slug = (appState.draftSlug.isEmpty ? "cover-design" : appState.draftSlug).replacingOccurrences(of: " ", with: "-")
            let uploadedUrl = try await StudioAPIClient.shared.uploadFileToR2(data: png, filename: "\(slug)-\(Int(Date().timeIntervalSince1970)).png", mimeType: "image/png", kind: "image")
            appState.draftCoverUrl = uploadedUrl
            appState.selectedSection = .compose
            appState.showToast("🎨 Cover Photo R2 သို့တင်ပြီး Article တွင် ချိတ်ဆက်ပြီးပါပြီ ✓")
        } catch {
            appState.showToast("Upload failed: \(error.localizedDescription)")
        }
    }
}
