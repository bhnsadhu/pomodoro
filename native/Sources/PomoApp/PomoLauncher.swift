import AppKit
import Combine
import Foundation
import PomoCore
import SwiftUI

@main
@MainActor
struct PomoLauncher {
    static func main() {
        let application = NSApplication.shared
        if let flag = CommandLine.arguments.firstIndex(of: "--render-preview"), CommandLine.arguments.count > flag + 1 {
            application.setActivationPolicy(.prohibited)
            let path = CommandLine.arguments[flag + 1]
            let store = PomoStore(preview: true)
            let view = NSHostingView(rootView: PomoPanel(store: store).environment(\.colorScheme, .dark))
            let window = NSWindow(contentRect: NSRect(x: -10000, y: -10000, width: 360, height: 636), styleMask: [.borderless], backing: .buffered, defer: false)
            window.isReleasedWhenClosed = false
            window.appearance = NSAppearance(named: .darkAqua)
            window.contentView = view
            view.frame = NSRect(x: 0, y: 0, width: 360, height: 636)
            view.layoutSubtreeIfNeeded()
            RunLoop.main.run(until: Date().addingTimeInterval(0.2))
            guard let bitmap = view.bitmapImageRepForCachingDisplay(in: view.bounds) else {
                fputs("Preview rendering failed.\n", stderr); exit(1)
            }
            view.cacheDisplay(in: view.bounds, to: bitmap)
            guard let png = bitmap.representation(using: .png, properties: [:]) else {
                fputs("Preview encoding failed.\n", stderr); exit(1)
            }
            do { try png.write(to: URL(fileURLWithPath: path)); print("Rendered preview: \(path)") }
            catch { fputs("Could not save preview.\n", stderr); exit(1) }
            return
        }
        application.setActivationPolicy(.accessory)
        let delegate = PomoAppDelegate()
        application.delegate = delegate
        withExtendedLifetime(delegate) { application.run() }
    }
}

@MainActor
final class PomoAppDelegate: NSObject, NSApplicationDelegate {
    private let store = PomoStore()
    private var statusItem: NSStatusItem?
    private let popover = NSPopover()
    private var subscriptions = Set<AnyCancellable>()

    func applicationDidFinishLaunching(_ notification: Notification) {
        let item = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        statusItem = item
        if let button = item.button {
            let image = NSImage(systemSymbolName: "timer", accessibilityDescription: "pomo")
            image?.isTemplate = true; image?.size = NSSize(width: 17, height: 17)
            button.image = image; button.imagePosition = .imageLeading
            button.target = self; button.action = #selector(togglePopover)
            button.sendAction(on: [.leftMouseUp, .rightMouseUp])
            button.setAccessibilityLabel("pomo focus timer")
        }
        popover.behavior = .transient
        popover.animates = false
        popover.contentViewController = NSHostingController(rootView: PomoPanel(store: store))
        store.$now.combineLatest(store.$state).sink { [weak self] now, state in self?.updateStatus(state: state, now: now) }.store(in: &subscriptions)
        updateStatus()
    }

    private func updateStatus(state: PomoCore.FocusState? = nil, now: Date? = nil) {
        let value = state ?? store.state
        let date = now ?? store.now
        let time = PomoStore.format(value.remaining(at: date))
        let label = value.mode == .focus ? "Focus" : value.mode == .shortBreak ? "Short break" : "Long break"
        guard let button = statusItem?.button else { return }
        let title = value.preferences.showCountdown && value.status != .idle ? " \(time)" : ""
        button.attributedTitle = NSAttributedString(string: title, attributes: [
            .font: NSFont.monospacedDigitSystemFont(ofSize: 12, weight: .medium),
            .foregroundColor: NSColor.labelColor,
        ])
        button.toolTip = "pomo · \(label) · \(time)\(value.status == .paused ? " · Paused" : "")"
        if let scheme = appearance(value.preferences.appearance) { popover.appearance = NSAppearance(named: scheme) } else { popover.appearance = nil }
    }

    private func appearance(_ value: String) -> NSAppearance.Name? {
        switch value {
        case "dark": .darkAqua
        case "light": .aqua
        default: nil
        }
    }

    @objc private func togglePopover() {
        guard let button = statusItem?.button else { return }
        if NSApp.currentEvent?.type == .rightMouseUp { showContextMenu(); return }
        if popover.isShown { popover.performClose(nil) }
        else {
            popover.show(relativeTo: button.bounds, of: button, preferredEdge: .minY)
            if #available(macOS 14, *) { NSApp.activate() } else { NSApp.activate(ignoringOtherApps: true) }
            popover.contentViewController?.view.window?.makeKey()
        }
    }

    private func showContextMenu() {
        let menu = NSMenu()
        let toggle = NSMenuItem(title: store.state.status == .running ? "Pause timer" : "Start timer", action: #selector(toggleTimer), keyEquivalent: "")
        toggle.target = self; menu.addItem(toggle)
        let reset = NSMenuItem(title: "Reset timer", action: #selector(resetTimer), keyEquivalent: "")
        reset.target = self; menu.addItem(reset)
        menu.addItem(.separator())
        menu.addItem(withTitle: "Quit pomo", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        statusItem?.menu = menu
        statusItem?.button?.performClick(nil)
        statusItem?.menu = nil
    }
    @objc private func toggleTimer() { store.toggleTimer() }
    @objc private func resetTimer() { store.reset() }
    func applicationWillTerminate(_ notification: Notification) { store.shutdown() }
}
