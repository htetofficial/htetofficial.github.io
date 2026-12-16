import SwiftUI

final class LibraryFilterModel: ObservableObject {
    @Published var selectedKind: LibraryKind = .articles
    @Published var searchText = ""
}

struct LibraryBrowserView: View {
    @EnvironmentObject var appState: AppState
    @StateObject private var ui = LibraryFilterModel()

    private var currentItems: [ContentItem] {
        let raw: [ContentItem] = {
            switch ui.selectedKind {
            case .articles: return appState.articles
            case .posts: return appState.posts
            case .publications: return appState.publications
            }
        }()
        let q = ui.searchText.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        guard !q.isEmpty else { return raw }
        return raw.filter {
            $0.displayTitle.lowercased().contains(q)
            || ($0.title_en ?? "").lowercased().contains(q)
            || ($0.displayCategory).lowercased().contains(q)
        }
    }

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 12) {
                Picker("Collection", selection: $ui.selectedKind) {
                    ForEach(LibraryKind.allCases) { k in
                        Text("\(k.label) (\(countFor(k)))").tag(k)
                    }
                }
                .pickerStyle(.segmented)
                .frame(maxWidth: 420)

                TextField("Search manuscripts...", text: $ui.searchText)
                    .textFieldStyle(.roundedBorder)
                    .frame(maxWidth: 260)

                Spacer()

                Button {
                    Task { await appState.refreshLibrary() }
                } label: {
                    Label("Refresh", systemImage: "arrow.clockwise")
                }
                .disabled(appState.isLoadingLibrary)
            }
            .padding(14)
            .background(.bar)

            Divider()

            if currentItems.isEmpty {
                VStack(spacing: 10) {
                    Image(systemName: "books.vertical")
                        .font(.system(size: 38))
                        .foregroundStyle(StudioTheme.rosePrimary.opacity(0.6))
                    Text(appState.isAuthenticated && !appState.authMethod.contains("Offline") ? "No matching items in \(ui.selectedKind.label)." : "Sign in to load articles & posts from htet.uk.")
                        .foregroundStyle(.secondary)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(StudioTheme.windowBackdrop)
            } else {
                List(currentItems) { item in
                    HStack(spacing: 12) {
                        VStack(alignment: .leading, spacing: 4) {
                            Text(item.displayTitle)
                                .font(.headline)
                            HStack(spacing: 8) {
                                Text(item.normalizedStatus.uppercased())
                                    .font(.caption2.bold())
                                    .padding(.horizontal, 6)
                                    .padding(.vertical, 2)
                                    .background(item.normalizedStatus == "published" ? Color.green.opacity(0.18) : StudioTheme.rosePrimary.opacity(0.14), in: Capsule())
                                Text(item.displayCategory)
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                                if let d = item.date, !d.isEmpty {
                                    Text("· \(d)").font(.caption).foregroundStyle(.secondary)
                                }
                            }
                        }
                        Spacer()
                        Button("Design Cover 🎨") {
                            appState.loadItem(item, kind: ui.selectedKind)
                            appState.selectedSection = .design
                        }
                        .buttonStyle(RibbonChipStyle())

                        Button("Open in Word") {
                            appState.loadItem(item, kind: ui.selectedKind)
                        }
                        .buttonStyle(.borderedProminent)
                        .tint(StudioTheme.rosePrimary)
                    }
                    .padding(.vertical, 4)
                }
            }
        }
    }

    private func countFor(_ k: LibraryKind) -> Int {
        switch k {
        case .articles: return appState.articles.count
        case .posts: return appState.posts.count
        case .publications: return appState.publications.count
        }
    }
}
