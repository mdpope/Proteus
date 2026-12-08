import SwiftUI
import UIKit
import UniformTypeIdentifiers

func nativeDraftHasText(_ text: String) -> Bool {
    let whitespace = CharacterSet.whitespacesAndNewlines
    return text.unicodeScalars.contains { !whitespace.contains($0) }
}

/// A plain-text editor with native Return, selection, and scrolling behavior.
final class NativeReplyTextView: UITextView {
    var windowHeightChanged: ((CGFloat) -> Void)?
    var pasteAttachments: (([NSItemProvider]) -> Void)?
    private var lastWindowHeight: CGFloat = 0
    private var lastBoundsHeight: CGFloat = 0
    private var lastContentHeight: CGFloat = 0
    private var caretRevealPending = false
    private var wrapMeasurement: (width: CGFloat, font: UIFont?, insets: UIEdgeInsets, height: CGFloat)?
    var delegateEdits: UInt = 0
    let placeholder = UILabel()

    func contentChanged() {
        wrapMeasurement = nil
        invalidateIntrinsicContentSize()
        placeholder.isHidden = !text.isEmpty
        guard !caretRevealPending else { return }
        caretRevealPending = true
        DispatchQueue.main.async { [weak self] in
            guard let self else { return }
            self.caretRevealPending = false
            if self.isFirstResponder { self.revealCaret() }
        }
    }

    func applyDraft(_ draft: String, selection: NSRange?) {
        guard text != draft else { return }
        text = draft
        if let selection, selection.location != NSNotFound {
            let length = draft.utf16.count
            let start = min(selection.location, length)
            selectedRange = NSRange(location: start, length: min(selection.length, length - start))
        }
        contentChanged()
    }

    func wrappedContentHeight(at width: CGFloat) -> CGFloat {
        let insets = textContainerInset
        if let cached = wrapMeasurement, cached.width == width, cached.font == font, cached.insets == insets {
            return cached.height
        }
        let height = sizeThatFits(CGSize(width: width, height: .greatestFiniteMagnitude)).height
        wrapMeasurement = (width, font, insets, height)
        return height
    }

    private func revealCaret() {
        guard let range = selectedTextRange else { return }
        if contentSize.height <= bounds.height + 0.5 {
            if contentOffset.y != 0 { setContentOffset(.zero, animated: false) }
            return
        }
        let caret = caretRect(for: range.end)
        guard caret.origin.y.isFinite, caret.height.isFinite else { return }
        scrollRectToVisible(caret.insetBy(dx: 0, dy: -textContainerInset.bottom), animated: false)
    }

    override func insertText(_ text: String) {
        #if DEBUG
        let measuredStart = ProcessInfo.processInfo.systemUptime
        defer { NativeTypingInputMeasurements.inputTook(measuredStart) }
        #endif
        let previousEdit = delegateEdits
        super.insertText(text)
        // UIKit command-driven insertions can omit the delegate edit callback.
        if delegateEdits == previousEdit { delegate?.textViewDidChange?(self) }
    }

    override func deleteBackward() {
        let previousEdit = delegateEdits
        super.deleteBackward()
        if delegateEdits == previousEdit { delegate?.textViewDidChange?(self) }
    }

    override func paste(_ sender: Any?) {
        let clipboard = UIPasteboard.general
        if clipboard.hasStrings, let value = clipboard.string { insertText(value); return }
        if let pasteAttachments {
            let providers = clipboard.itemProviders.filter(NativeAttachmentPaste.supports)
            if !providers.isEmpty { pasteAttachments(providers); return }
        }
        super.paste(sender)
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        placeholder.frame = CGRect(x: textContainerInset.left, y: textContainerInset.top,
            width: max(0, bounds.width - textContainerInset.left - textContainerInset.right), height: font?.lineHeight ?? 22)
        if bounds.height != lastBoundsHeight || contentSize.height != lastContentHeight {
            lastBoundsHeight = bounds.height; lastContentHeight = contentSize.height
            if isFirstResponder { revealCaret() }
        }
        if let height = window?.bounds.height, height != lastWindowHeight {
            lastWindowHeight = height
            DispatchQueue.main.async { [weak self] in self?.windowHeightChanged?(height) }
        }
    }
}

func nativeTextAttachmentRequired(_ value: String) -> Bool {
    let bytes = value.utf8
    guard bytes.count >= 200 else { return false }
    if bytes.count > 256 * 1024 { return true }
    var breaks = 0, afterCR = false
    for byte in bytes {
        if byte == 13 || (byte == 10 && !afterCR) {
            breaks += 1
            if breaks >= 200 { return true }
        }
        afterCR = byte == 13
    }
    return false
}

struct NativeGrowingReplyEditor: UIViewRepresentable {
    @Binding var text: String
    let placeholder: String
    let isFocused: Bool
    var minimumHeight: CGFloat = 44
    let maximumHeight: CGFloat
    let focusChanged: (Bool) -> Void
    var windowHeightChanged: ((CGFloat) -> Void)? = nil
    var accessibilityID = "reply-text"
    var accessibilityName: String? = nil
    var selection: Binding<NSRange?>? = nil
    var attachLargeText: ((String) -> Bool)? = nil
    var pasteAttachments: (([NSItemProvider]) -> Void)? = nil
    @Environment(\.isEnabled) private var isEnabled

    func makeCoordinator() -> Coordinator { Coordinator(self) }
    func makeUIView(context: Context) -> NativeReplyTextView {
        #if DEBUG
        NativeTypingInputMeasurements.start()
        #endif
        let view = NativeReplyTextView()
        view.delegate = context.coordinator; view.backgroundColor = .clear
        view.spellCheckingType = .yes; view.autocorrectionType = .default
        view.font = .preferredFont(forTextStyle: .body); view.adjustsFontForContentSizeCategory = true
        view.textContainerInset = UIEdgeInsets(top: 8, left: 10, bottom: 8, right: 10)
        view.textContainer.lineFragmentPadding = 0
        view.isEditable = isEnabled
        view.isScrollEnabled = true; view.alwaysBounceVertical = false
        view.placeholder.isAccessibilityElement = false
        view.addSubview(view.placeholder)
        view.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
        return view
    }

    func updateUIView(_ view: NativeReplyTextView, context: Context) {
        context.coordinator.parent = self
        let draft = text
        context.coordinator.applyDraft(draft, to: view)
        view.textColor = UIColor(NativePalette.shared.color("text"))
        view.tintColor = UIColor(NativeTheme.accent)
        view.placeholder.textColor = UIColor(NativePalette.shared.color("muted"))
        view.placeholder.text = placeholder; view.placeholder.font = view.font; view.placeholder.isHidden = !draft.isEmpty
        view.accessibilityLabel = accessibilityName ?? placeholder; view.accessibilityIdentifier = accessibilityID
        view.windowHeightChanged = windowHeightChanged
        view.pasteAttachments = pasteAttachments
        let coordinator = context.coordinator
        if (view.pasteDelegate != nil) != (pasteAttachments != nil) {
            view.pasteDelegate = pasteAttachments == nil ? nil : coordinator
            view.pasteConfiguration = pasteAttachments == nil ? nil : UIPasteConfiguration(acceptableTypeIdentifiers: [
                UTType.plainText.identifier, UTType.image.identifier, UTType.fileURL.identifier,
            ])
        }
        let focusChanged = coordinator.requestedFocus != isFocused
        coordinator.requestedFocus = isFocused
        guard view.isEditable != isEnabled || focusChanged && isEnabled && isFocused != view.isFirstResponder else { return }
        // Disabling an active UITextView asks SwiftUI for its next responder.
        // A passive graph update can precede UIKit's queued focus report. Only
        // a changed focus request should override UIKit during that interval.
        DispatchQueue.main.async { [weak view, weak coordinator] in
            guard let view, let current = coordinator?.parent, view.window != nil else { return }
            if view.isEditable != current.isEnabled { view.isEditable = current.isEnabled }
            guard current.isEnabled, focusChanged, current.isFocused == isFocused, isFocused != view.isFirstResponder else { return }
            if isFocused { view.becomeFirstResponder() } else { view.resignFirstResponder() }
        }
    }

    func sizeThatFits(_ proposal: ProposedViewSize, uiView: NativeReplyTextView, context: Context) -> CGSize? {
        #if DEBUG
        let measuredStart = ProcessInfo.processInfo.systemUptime
        defer { NativeTypingInputMeasurements.layoutTook(measuredStart) }
        #endif
        let width = max(1, proposal.width ?? 320)
        let height = ceil(uiView.wrappedContentHeight(at: width))
        return CGSize(width: width, height: min(max(minimumHeight, height), max(minimumHeight, maximumHeight)))
    }

    final class Coordinator: NSObject, UITextViewDelegate, UITextPasteDelegate {
        var parent: NativeGrowingReplyEditor
        var requestedFocus: Bool?
        private var applyingDraft = false
        private var currentText: String?
        init(_ parent: NativeGrowingReplyEditor) { self.parent = parent }

        func applyDraft(_ value: String, to view: NativeReplyTextView) {
            // Locally published edits already live in UIKit. Reuse the Swift
            // value so layout updates do not bridge another copy of the draft.
            guard currentText != value else { return }
            currentText = value
            applyingDraft = true
            defer { applyingDraft = false }
            view.applyDraft(value, selection: parent.selection?.wrappedValue ?? (view.isFirstResponder ? view.selectedRange : nil))
        }

        func textViewDidChange(_ view: UITextView) {
            let editor = view as? NativeReplyTextView
            editor?.delegateEdits &+= 1
            let text = view.text ?? ""
            guard currentText != text else { return }
            currentText = text
            parent.text = text
            editor?.contentChanged()
        }
        func textViewDidBeginEditing(_ textView: UITextView) { reportFocus(true, for: textView) }
        func textViewDidEndEditing(_ textView: UITextView) { reportFocus(false, for: textView) }

        func textPasteConfigurationSupporting(_ textPasteConfigurationSupporting: any UITextPasteConfigurationSupporting,
                                             transform item: any UITextPasteItem) {
            if let paste = parent.pasteAttachments, NativeAttachmentPaste.supports(item.itemProvider) {
                paste([item.itemProvider])
                item.setNoResult()
            } else {
                item.setDefaultResult()
            }
        }

        private func reportFocus(_ focused: Bool, for textView: UITextView) {
            guard parent.isFocused != focused else { return }
            // UIKit may end editing synchronously when SwiftUI disables the
            // editor during a send. Publish focus outside that view update.
            DispatchQueue.main.async { [weak self, weak textView] in
                guard let self, let textView, textView.isFirstResponder == focused,
                      self.parent.isFocused != focused else { return }
                self.parent.focusChanged(focused)
            }
        }

        func textViewDidChangeSelection(_ textView: UITextView) {
            if !applyingDraft && textView.isFirstResponder { parent.selection?.wrappedValue = textView.selectedRange }
        }
        func textView(_ textView: UITextView, shouldChangeTextIn range: NSRange, replacementText text: String) -> Bool {
            guard textView.markedTextRange == nil, let attach = parent.attachLargeText,
                  nativeTextAttachmentRequired(text), attach(text) else { return true }
            let insert = "[Attached: Pasted text.txt]"
            textView.text = (textView.text as NSString).replacingCharacters(in: range, with: insert)
            textView.selectedRange = NSRange(location: range.location + insert.utf16.count, length: 0)
            textViewDidChange(textView)
            return false
        }
    }
}
