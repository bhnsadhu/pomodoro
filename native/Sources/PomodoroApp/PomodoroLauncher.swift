import AppKit
import Combine
import Foundation
import PomodoroCore
import SwiftUI

@main
@MainActor
struct PomodoroLauncher {
    static func main() {
        let application = NSApplication.shared
        if let flag = CommandLine.arguments.firstIndex(of: "--render-preview"), CommandLine.arguments.count > flag + 1 {
            application.setActivationPolicy(.prohibited)
            let path = CommandLine.arguments[flag + 1]
            let store = PomodoroStore(preview: true)
            let view = NSHostingView(rootView: PomodoroPanel(store: store).environment(\.colorScheme, .dark))
            let window = NSWindow(contentRect: NSRect(x: -10000, y: -10000, width: 360, height: 528), styleMask: [.borderless], backing: .buffered, defer: false)
            window.isReleasedWhenClosed = false
            window.appearance = NSAppearance(named: .darkAqua)
            window.contentView = view
            view.frame = NSRect(x: 0, y: 0, width: 360, height: 528)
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
        if let identifier = Bundle.main.bundleIdentifier,
           let existing = NSRunningApplication.runningApplications(withBundleIdentifier: identifier)
            .min(by: { $0.processIdentifier < $1.processIdentifier }),
           existing.processIdentifier != ProcessInfo.processInfo.processIdentifier,
           let url = existing.bundleURL {
            NSWorkspace.shared.open(url)
            return
        }
        application.setActivationPolicy(.accessory)
        let delegate = PomodoroAppDelegate()
        application.delegate = delegate
        withExtendedLifetime(delegate) { application.run() }
    }
}

@MainActor
final class PomodoroAppDelegate: NSObject, NSApplicationDelegate {
    private let store = PomodoroStore()
    private var statusItem: NSStatusItem?
    private let popover = NSPopover()
    private var subscriptions = Set<AnyCancellable>()

    func applicationDidFinishLaunching(_ notification: Notification) {
        let autosaveName = "pomo.timer"
        let positionKey = "NSStatusItem Preferred Position \(autosaveName)"
        // Seed AppKit's saved position once so new installs start clear of the notch.
        // After that, preserve the position chosen by dragging the menu bar icon.
        if UserDefaults.standard.object(forKey: positionKey) == nil {
            UserDefaults.standard.set(0.0, forKey: positionKey)
        }
        let item = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        item.autosaveName = autosaveName
        statusItem = item
        if let button = item.button {
            let image = NSImage(systemSymbolName: "timer", accessibilityDescription: "Pomodoro")
            image?.isTemplate = true; image?.size = NSSize(width: 17, height: 17)
            button.image = image; button.imagePosition = .imageLeading
            button.target = self; button.action = #selector(togglePopover)
            button.sendAction(on: [.leftMouseUp, .rightMouseUp])
            button.setAccessibilityLabel("Pomodoro focus timer")
        }
        popover.behavior = .transient
        popover.animates = false
        popover.contentViewController = NSHostingController(rootView: PomodoroPanel(store: store))
        store.$now.combineLatest(store.$state).sink { [weak self] now, state in self?.updateStatus(state: state, now: now) }.store(in: &subscriptions)
        updateStatus()
        if let flag = CommandLine.arguments.firstIndex(of: "--diagnose-menu-bar"), CommandLine.arguments.count > flag + 1 {
            let path = CommandLine.arguments[flag + 1]
            DispatchQueue.main.asyncAfter(deadline: .now() + 2) { [weak self] in
                self?.writeMenuBarDiagnostics(to: path)
            }
        }
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        showPopover()
        return true
    }

    private func writeMenuBarDiagnostics(to path: String) {
        guard let item = statusItem, let window = item.button?.window else { return }
        let diagnostic: [String: Any] = [
            "pid": ProcessInfo.processInfo.processIdentifier,
            "autosaveName": item.autosaveName ?? "",
            "itemVisible": item.isVisible,
            "windowVisible": window.isVisible,
            "frame": NSStringFromRect(window.frame),
            "screens": NSScreen.screens.map { screen in [
                "frame": NSStringFromRect(screen.frame),
                "menuBarRightArea": screen.auxiliaryTopRightArea.map(NSStringFromRect) ?? "",
            ] },
        ]
        do {
            let data = try JSONSerialization.data(withJSONObject: diagnostic, options: [.prettyPrinted, .sortedKeys])
            try data.write(to: URL(fileURLWithPath: path), options: .atomic)
        } catch {
            NSLog("Could not write menu bar diagnostics: %@", error.localizedDescription)
        }
    }

    private func updateStatus(state: PomodoroCore.FocusState? = nil, now: Date? = nil) {
        let value = state ?? store.state
        let date = now ?? store.now
        let time = PomodoroStore.format(value.remaining(at: date))
        let label = value.mode == .focus ? "Focus" : value.mode == .shortBreak ? "Short break" : "Long break"
        guard let button = statusItem?.button else { return }
        let title = value.preferences.showCountdown && value.status != .idle ? " \(time)" : ""
        button.attributedTitle = NSAttributedString(string: title, attributes: [
            .font: NSFont.monospacedDigitSystemFont(ofSize: 12, weight: .medium),
            .foregroundColor: NSColor.labelColor,
        ])
        button.toolTip = "Pomodoro · \(label) · \(time)\(value.status == .paused ? " · Paused" : "")"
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
        if NSApp.currentEvent?.type == .rightMouseUp { showContextMenu(); return }
        if popover.isShown { popover.performClose(nil) }
        else { showPopover() }
    }

    private func showPopover() {
        guard let button = statusItem?.button, !popover.isShown else { return }
        popover.show(relativeTo: button.bounds, of: button, preferredEdge: .minY)
        if #available(macOS 14, *) { NSApp.activate() } else { NSApp.activate(ignoringOtherApps: true) }
        popover.contentViewController?.view.window?.makeKey()
    }

    private func showContextMenu() {
        let menu = NSMenu()
        let toggle = NSMenuItem(title: store.state.status == .running ? "Pause timer" : "Start timer", action: #selector(toggleTimer), keyEquivalent: "")
        toggle.target = self; menu.addItem(toggle)
        let reset = NSMenuItem(title: "Reset timer", action: #selector(resetTimer), keyEquivalent: "")
        reset.target = self; menu.addItem(reset)
        menu.addItem(.separator())
        menu.addItem(withTitle: "Quit Pomodoro", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        statusItem?.menu = menu
        statusItem?.button?.performClick(nil)
        statusItem?.menu = nil
    }
    @objc private func toggleTimer() { store.toggleTimer() }
    @objc private func resetTimer() { store.reset() }
    func applicationWillTerminate(_ notification: Notification) { store.shutdown() }
}
