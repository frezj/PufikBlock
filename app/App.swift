import SafariServices
import SwiftUI

@main
struct PufikBlockApp: App {
    var body: some Scene {
        WindowGroup { ContentView() }
    }
}

// The identifier changes when the app is signed with somebody's own Apple ID,
// so read it from the bundle.
private let extensionID: String = {
    let folder = Bundle.main.builtInPlugInsURL
    let items = (try? FileManager.default.contentsOfDirectory(
        at: folder ?? Bundle.main.bundleURL, includingPropertiesForKeys: nil)) ?? []
    return items.lazy
        .filter { $0.pathExtension == "appex" }
        .compactMap { Bundle(url: $0)?.bundleIdentifier }
        .first ?? ""
}()

struct Texts {
    let on, off, steps, button, failed: String

    static let current: Texts = {
        switch Bundle.preferredLocalizations(from: ["en", "ru", "sr"]).first {
        case "ru":
            return Texts(
                on: "Пуфик на посту",
                off: "Пуфика надо включить в Safari",
                steps: "1. Нажмите кнопку ниже.\n2. Включите Pufik Block.\n3. Ниже выберите «Все веб-сайты» и нажмите «Разрешить».",
                button: "Открыть настройки Safari",
                failed: "Не получилось открыть настройки. Зайдите сами: Настройки, Приложения, Safari, Расширения, Pufik Block.")
        case "sr":
            return Texts(
                on: "Pufik je na straži",
                off: "Uključite Pufika u Safariju",
                steps: "1. Pritisnite dugme ispod.\n2. Uključite Pufik Block.\n3. Ispod izaberite sve veb-sajtove i dozvolite pristup.",
                button: "Otvori podešavanja Safarija",
                failed: "Podešavanja se nisu otvorila. Otvorite ih ručno: Podešavanja, Aplikacije, Safari, Ekstenzije, Pufik Block.")
        default:
            return Texts(
                on: "Pufik is on guard",
                off: "Turn Pufik on in Safari",
                steps: "1. Press the button below.\n2. Turn on Pufik Block.\n3. Below it choose All Websites and press Allow.",
                button: "Open Safari settings",
                failed: "Could not open the settings. Go there yourself: Settings, Apps, Safari, Extensions, Pufik Block.")
        }
    }()
}

struct ContentView: View {
    @Environment(\.scenePhase) private var phase
    @State private var enabled = false
    @State private var failed = false
    private let texts = Texts.current

    var body: some View {
        ScrollView {
            VStack(spacing: 20) {
                Image("Pufik")
                    .resizable()
                    .scaledToFill()
                    .frame(width: 220, height: 220)
                    .clipShape(Circle())
                    .accessibilityHidden(true)
                Text(enabled ? texts.on : texts.off)
                    .font(.title.bold())
                    .multilineTextAlignment(.center)
                    .accessibilityIdentifier("state")
                Text(texts.steps)
                    .frame(maxWidth: .infinity, alignment: .leading)
                Button(action: openSettings) {
                    Text(texts.button).bold().frame(maxWidth: .infinity).padding(8)
                }
                .buttonStyle(.borderedProminent)
                .accessibilityIdentifier("open-settings")
                if failed {
                    Text(texts.failed).font(.footnote).foregroundStyle(.secondary)
                }
            }
            .padding(32)
        }
        .tint(Color(red: 0.78, green: 0.39, blue: 0.11))
        .task(id: phase) { await refresh() }
    }

    private func refresh() async {
        guard #available(iOS 26.2, *) else { return }
        let state = try? await SFSafariExtensionManager.stateOfExtension(withIdentifier: extensionID)
        enabled = state?.isEnabled ?? false
    }

    private func openSettings() {
        Task {
            guard #available(iOS 26.2, *) else { failed = true; return }
            do {
                try await SFSafariSettings.openExtensionsSettings(forIdentifiers: [extensionID])
            } catch {
                failed = true
            }
        }
    }
}
