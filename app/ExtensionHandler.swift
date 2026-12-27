import SafariServices

// Safari wants a principal class here. The extension itself is all JavaScript.
final class ExtensionHandler: NSObject, NSExtensionRequestHandling {
    func beginRequest(with context: NSExtensionContext) {
        context.completeRequest(returningItems: nil)
    }
}
