import XCTest

// Real Safari in the simulator, with the extension turned on by hand like a
// user would do. Needs tests/phone-server.mjs running on the Mac.
final class UITests: XCTestCase {
    private let settings = XCUIApplication(bundleIdentifier: "com.apple.Preferences")
    private let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
    private let site = "http://localhost:8000"
    private var shots = 0

    override func setUp() { continueAfterFailure = true }

    private func shot(_ name: String) {
        shots += 1
        let folder = URL(fileURLWithPath: "/tmp/pufik-shots")
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let image = XCUIScreen.main.screenshot().image.jpegData(compressionQuality: 0.5)
        try? image?.write(to: folder.appendingPathComponent(String(format: "%02d-%@.jpg", shots, name)))
    }

    private func get(_ path: String) -> String {
        let done = expectation(description: path)
        var text = ""
        URLSession.shared.dataTask(with: URL(string: site + path)!) { data, _, _ in
            text = data.flatMap { String(data: $0, encoding: .utf8) } ?? ""
            done.fulfill()
        }.resume()
        wait(for: [done], timeout: 20)
        return text
    }

    // Opens a page, taps the middle, returns everything Safari has asked for
    private func visit(_ path: String, tap: Bool = true, wait seconds: TimeInterval = 4) -> String {
        _ = get("/reset")
        safari.open(URL(string: site + path)!)
        sleep(5)
        if tap {
            safari.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.45)).tap()
        }
        Thread.sleep(forTimeInterval: seconds)
        let hits = get("/hits")
        shot(path.replacingOccurrences(of: "/", with: ""))
        print("PUFIK \(path): \(hits)")
        return hits
    }

    private func dismissSafariTips() {
        for name in ["Continue", "Not Now", "Close", "Done"] where safari.buttons[name].exists {
            safari.buttons[name].firstMatch.tap()
        }
    }

    private func turnOn() {
        let app = XCUIApplication()
        app.launch()
        sleep(2)
        shot("app")
        app.buttons["open-settings"].tap()
        XCTAssertTrue(settings.wait(for: .runningForeground, timeout: 20))
        sleep(4)
        shot("settings")
        let row = settings.staticTexts["Pufik Block"].firstMatch
        if settings.switches.count == 0, row.exists { row.tap(); sleep(3) }
        print("PUFIK settings before:\n\(settings.debugDescription)")
        let toggle = settings.switches.firstMatch
        if toggle.exists, (toggle.value as? String) != "1" {
            toggle.coordinate(withNormalizedOffset: CGVector(dx: 0.93, dy: 0.5)).tap()
            sleep(3)
        }
        shot("enabled")
        let all = settings.staticTexts["All Websites"].firstMatch
        if all.waitForExistence(timeout: 5) == false { settings.swipeUp(); sleep(1) }
        print("PUFIK settings after:\n\(settings.debugDescription)")
        if all.exists {
            all.tap()
            sleep(2)
            shot("all-websites")
            let allow = settings.staticTexts["Allow"].firstMatch
            if allow.exists { allow.tap() } else { settings.buttons["Allow"].firstMatch.tap() }
            sleep(2)
        }
        shot("allowed")
    }

    func testSafari() {
        safari.launch()
        sleep(5)
        dismissSafariTips()
        // Without the extension the trick must work, or the test means nothing
        XCTAssertTrue(visit("/layer").contains("127.0.0.1/ad?layer"), "the attack itself is broken")

        turnOn()
        safari.terminate()
        safari.launch()
        sleep(15) // Safari compiles the rules

        for path in ["/open", "/layer", "/script-layer", "/borrowed"] {
            let hits = visit(path)
            XCTAssertFalse(hits.contains("127.0.0.1/ad"), "\(path) has opened an ad")
            XCTAssertTrue(hits.contains("localhost/album"), "\(path) has not opened the link")
        }
        XCTAssertFalse(visit("/under").contains("127.0.0.1/ad"), "/under has opened an ad")
        XCTAssertFalse(visit("/button").contains("127.0.0.1/ad"), "/button has opened an ad")
        let lists = visit("/lists", tap: false, wait: 8)
        XCTAssertFalse(lists.contains("flyad.js"), "filter lists do not block requests")
        XCTAssertTrue(lists.contains("hidden=true"), "filter lists do not hide ads")

        XCUIApplication().activate()
        sleep(4)
        shot("app-enabled")
    }
}
