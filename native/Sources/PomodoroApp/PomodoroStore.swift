import AppKit
import Combine
import Foundation
import PomodoroCore
import ServiceManagement
import UniformTypeIdentifiers
import UserNotifications

@MainActor
final class PomodoroStore: ObservableObject {
    @Published private(set) var state: FocusState
    @Published private(set) var now = Date()
    @Published var message: String?
    @Published private(set) var loginEnabled = false
    private let defaults: UserDefaults
    private let preview: Bool
    private var clock: Timer?
    // Keep saved workspaces and pending reminders compatible across app renames.
    private static let storageKey = "pomo.native.workspace.v1"
    private static let reminderID = "pomo-completion"

    init(preview: Bool = false, defaults: UserDefaults = .standard) {
        self.preview = preview
        self.defaults = defaults
        self.state = preview ? FocusState() : FocusState.restore(from: defaults.data(forKey: Self.storageKey), at: Date())
        guard !preview else { return }
        loginEnabled = SMAppService.mainApp.status == .enabled
        tick()
        clock = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in
            Task { @MainActor [weak self] in self?.tick() }
        }
        if let clock { clock.tolerance = 0.2; RunLoop.main.add(clock, forMode: .common) }
        NSWorkspace.shared.notificationCenter.addObserver(self, selector: #selector(wokeUp), name: NSWorkspace.didWakeNotification, object: nil)
        scheduleNotification()
    }

    var remaining: TimeInterval { state.remaining(at: now) }
    var formattedTime: String { Self.format(remaining) }
    var sessionLabel: String { state.mode == .focus ? "Focus session" : state.mode == .shortBreak ? "Short break" : "Long break" }
    var activeTitle: String? {
        if state.mode == .focus && state.status != .idle { return state.sessionTaskTitle }
        return state.tasks.first(where: { $0.id == state.activeTaskID && !$0.completed })?.title
    }
    var today: (sessions: Int, minutes: Int) { state.todayStats(at: now) }
    var openTasks: [FocusTask] { state.tasks.filter { !$0.completed } }
    var progress: Double { state.total > 0 ? min(1, max(0, remaining / state.total)) : 1 }

    static func format(_ seconds: TimeInterval) -> String {
        let value = max(0, Int(ceil(seconds)))
        return String(format: "%02d:%02d", value / 60, value % 60)
    }

    func toggleTimer() { change { value in
        if value.status == .running { value.pause(at: Date()) } else { value.start(at: Date()) }
    } }
    func reset() { change { $0.reset() } }
    func skip() { change { $0.skip() } }
    func mode(_ mode: FocusMode) { change { $0.setMode(mode) } }
    func addTask(_ title: String) { change { $0.addTask(title, at: Date()) } }
    func toggleTask(_ id: UUID) { change { $0.toggleTask(id) } }
    func deleteTask(_ id: UUID) { change { $0.deleteTask(id) } }
    func selectTask(_ id: UUID?) { change { $0.selectTask(id) } }
    func clearHistory() { change { $0.clearHistory() } }
    func preferences(_ edit: (inout Preferences) -> Void) {
        var updated = state.preferences
        edit(&updated)
        change { $0.updatePreferences(updated) }
    }

    private func change(_ edit: (inout FocusState) -> Void) {
        tick()
        var updated = state
        edit(&updated)
        state = updated
        now = Date()
        persist()
        scheduleNotification()
    }

    private func tick() {
        let date = Date()
        if state.status == .running || !Calendar.current.isDate(now, inSameDayAs: date) { now = date }
        var updated = state
        let previousMode = updated.mode
        guard updated.reconcile(at: date) else { return }
        state = updated
        persist()
        message = previousMode == .focus ? "Session complete. Time for a break." : "Break complete. Ready to focus."
        if !preview && updated.preferences.sound { NSSound(named: "Glass")?.play() }
        scheduleNotification()
    }

    @objc private func wokeUp() { tick(); scheduleNotification() }

    private func persist() {
        guard !preview else { return }
        do { defaults.set(try JSONEncoder().encode(state), forKey: Self.storageKey) }
        catch { message = "Couldn’t save your workspace. Try restarting Pomodoro." }
    }

    func requestNotifications(_ enabled: Bool) {
        guard enabled else { preferences { $0.notifications = false }; return }
        guard !preview else { return }
        Task { @MainActor in
            do {
                let allowed = try await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound])
                preferences { $0.notifications = allowed }
                if !allowed { message = "Allow Pomodoro in System Settings → Notifications to receive alerts." }
            } catch { message = "Notifications couldn’t be enabled. Check System Settings." }
        }
    }

    private func scheduleNotification() {
        guard !preview else { return }
        let center = UNUserNotificationCenter.current()
        center.removePendingNotificationRequests(withIdentifiers: [Self.reminderID])
        guard state.status == .running, state.preferences.notifications, let deadline = state.endsAt else { return }
        let content = UNMutableNotificationContent()
        content.title = state.mode == .focus ? "Focus complete" : "Break complete"
        content.body = state.mode == .focus ? "Your focus interval is complete. Take a moment to recharge." : "Ready for your next focus session?"
        let trigger = UNTimeIntervalNotificationTrigger(timeInterval: max(1, deadline.timeIntervalSinceNow), repeats: false)
        let request = UNNotificationRequest(identifier: Self.reminderID, content: content, trigger: trigger)
        center.add(request) { _ in }
    }

    func setLogin(_ enabled: Bool) {
        do {
            if enabled { try SMAppService.mainApp.register() } else { try SMAppService.mainApp.unregister() }
            loginEnabled = SMAppService.mainApp.status == .enabled
            if enabled && !loginEnabled { message = "Allow Pomodoro in System Settings → Login Items to finish enabling it." }
        } catch { message = "Couldn’t update launch at login. Keep Pomodoro in Applications and try again." }
    }

    func exportData() {
        let panel = NSSavePanel()
        panel.allowedContentTypes = [.json]
        panel.nameFieldStringValue = "pomodoro-workspace.json"
        panel.title = "Export Pomodoro workspace"
        panel.begin { [weak self] result in
            guard result == .OK, let url = panel.url, let self else { return }
            do {
                let encoder = JSONEncoder(); encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
                try encoder.encode(self.state).write(to: url, options: .atomic)
                self.message = "Workspace exported."
            } catch { self.message = "Couldn’t export your workspace. Choose another location." }
        }
    }

    func shutdown() { persist(); clock?.invalidate(); clock = nil }
}
