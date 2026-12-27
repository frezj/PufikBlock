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
        // The simulator can be very slow, wait for the page itself
        for _ in 0..<40 where get("/hits").contains("localhost" + path) == false { sleep(1) }
        sleep(4)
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

    private func dump(_ name: String) {
        shot(name)
        let lines = settings.debugDescription.split(separator: "\n").filter {
            $0.contains("Switch,") || $0.contains("StaticText,") || $0.contains("Button,")
        }
        print("PUFIK-UI \(name):\n" + lines.joined(separator: "\n"))
    }

    // The bottom of the main settings page is covered by the search field
    private func press(_ name: String, swipes: Int = 15, margin: CGFloat = 110) -> Bool {
        for _ in 0...swipes {
            for item in [settings.buttons[name].firstMatch, settings.staticTexts[name].firstMatch]
            where item.exists && item.isHittable && item.frame.maxY < settings.frame.height - margin {
                item.tap()
                sleep(4)
                return true
            }
            settings.swipeUp(velocity: .slow)
            sleep(1)
        }
        dump("no-\(name)")
        return false
    }

    private func openExtensionPage() {
        let app = XCUIApplication()
        for _ in 0..<2 {
            app.launch()
            sleep(3)
            shot("app")
            app.buttons["open-settings"].tap()
            _ = settings.wait(for: .runningForeground, timeout: 30)
            if settings.switches.firstMatch.waitForExistence(timeout: 30) { return }
            if settings.staticTexts["Pufik Block"].firstMatch.exists, press("Pufik Block", swipes: 0) { return }
        }
        settings.terminate()
        settings.launch()
        sleep(5)
        _ = press("Apps") && press("Safari") && press("Extensions") && press("Pufik Block")
    }

    private func turnOn() {
        openExtensionPage()
        dump("extension")
        let toggle = settings.switches.firstMatch
        XCTAssertTrue(toggle.waitForExistence(timeout: 10), "no extension page")
        if toggle.exists, (toggle.value as? String) != "1" {
            toggle.coordinate(withNormalizedOffset: CGVector(dx: 0.93, dy: 0.5)).tap()
            sleep(4)
        }
        dump("enabled")
        let row = settings.staticTexts["All Websites"].exists ? "All Websites" : "Other Websites"
        if press(row, swipes: 3, margin: 30) {
            dump("all-websites")
            XCTAssertTrue(press("Allow", swipes: 0, margin: 30), "no Allow option")
            dump("allowed")
            let alert = settings.alerts.firstMatch
            if alert.exists { alert.buttons.element(boundBy: alert.buttons.count - 1).tap(); sleep(3); dump("confirmed") }
        } else {
            XCTFail("no website permission")
        }
    }

    func testSafari() {
        safari.launch()
        sleep(5)
        dismissSafariTips()
        // Without the extension the trick must work, or the test means nothing.
        // Safari may show a tip on the first page, and the tap goes to it.
        let works = (1...3).contains { _ in visit("/layer").contains("127.0.0.1/ad?layer") }
        XCTAssertTrue(works, "the attack itself is broken")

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
