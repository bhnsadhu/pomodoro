import Foundation
import Testing
@testable import PomodoroCore

@Suite("Focus engine")
struct FocusEngineTests {
    private let now = Date(timeIntervalSince1970: 1_800_000_000)

    @Test("A new workspace has no invented tasks or sessions")
    func defaults() {
        let state = FocusState()
        #expect(state.mode == .focus)
        #expect(state.status == .idle)
        #expect(state.remaining == 25 * 60)
        #expect(state.total == 25 * 60)
        #expect(state.tasks.isEmpty)
        #expect(state.sessions.isEmpty)
        #expect(!state.preferences.notifications)
        #expect(!state.preferences.autoStartBreaks)
        #expect(!state.preferences.autoStartFocus)
        #expect(state.preferences.showCountdown)
    }

    @Test("Each mode starts with its configured duration", arguments: FocusMode.allCases)
    func modeDurations(_ mode: FocusMode) {
        var state = FocusState()
        state.setMode(mode)
        let minutes = switch mode { case .focus: 25; case .shortBreak: 5; case .longBreak: 15 }
        #expect(state.remaining == Double(minutes * 60))
        #expect(state.status == .idle)
    }

    @Test("A deadline remains accurate when rendering stops")
    func absoluteDeadline() {
        var state = FocusState()
        state.start(at: now)
        #expect(state.endsAt == now.addingTimeInterval(25 * 60))
        #expect(abs(state.remaining(at: now.addingTimeInterval(17 * 60 + 0.401)) - (8 * 60 - 0.401)) < 0.000_001)
        #expect(state.remaining(at: now.addingTimeInterval(30 * 60)) == 0)
    }

    @Test("Pause preserves remaining focus time across a long wait")
    func pauseAndResume() throws {
        var state = FocusState()
        state.start(at: now)
        state.pause(at: now.addingTimeInterval(7 * 60))
        #expect(state.status == .paused)
        #expect(state.remaining == 18 * 60)
        #expect(state.endsAt == nil)
        #expect(state.remaining(at: now.addingTimeInterval(100 * 60)) == 18 * 60)
        state.start(at: now.addingTimeInterval(100 * 60))
        #expect(state.endsAt == now.addingTimeInterval(118 * 60))
        let deadline = try #require(state.endsAt)
        let completed = state.reconcile(at: deadline)
        #expect(completed)
        let session = try #require(state.sessions.first)
        #expect(session.durationSeconds == 1_500.0)
        #expect(state.sessions.first?.startedAt == now)
    }

    @Test("A completed interval is recorded once")
    func completionExactlyOnce() {
        var state = FocusState()
        state.start(at: now)
        let firstCompletion = state.reconcile(at: now.addingTimeInterval(25 * 60))
        let repeatedCompletion = state.reconcile(at: now.addingTimeInterval(100 * 60))
        #expect(firstCompletion)
        #expect(!repeatedCompletion)
        #expect(state.sessions.count == 1)
        #expect(state.mode == .shortBreak)
        #expect(state.status == .idle)
        #expect(state.cycleCount == 1)
    }

    @Test("A late wake records the original deadline without manufacturing sessions")
    func lateWake() {
        var state = FocusState()
        var preferences = state.preferences
        preferences.autoStartBreaks = true
        preferences.autoStartFocus = true
        state.updatePreferences(preferences)
        state.start(at: now)
        let wake = now.addingTimeInterval(24 * 60 * 60)
        let completed = state.reconcile(at: wake)
        #expect(completed)
        #expect(state.sessions.count == 1)
        #expect(state.sessions.first?.completedAt == now.addingTimeInterval(25 * 60))
        #expect(state.mode == .shortBreak)
        #expect(state.status == .running)
        #expect(state.endsAt == wake.addingTimeInterval(5 * 60))
    }

    @Test("Finishing a break returns to focus without adding focused minutes")
    func breakCompletion() {
        var state = FocusState()
        state.setMode(.shortBreak)
        state.start(at: now)
        let completed = state.reconcile(at: now.addingTimeInterval(5 * 60))
        #expect(completed)
        #expect(state.mode == .focus)
        #expect(state.sessions.isEmpty)
    }

    @Test("Every fourth completed focus leads to a long break")
    func longBreakCadence() throws {
        var state = FocusState()
        for round in 1...8 {
            state.start(at: now.addingTimeInterval(Double(round) * 30 * 60))
            let deadline = try #require(state.endsAt)
            state.reconcile(at: deadline)
            #expect(state.mode == (round.isMultiple(of: 4) ? .longBreak : .shortBreak))
            state.skip()
        }
        #expect(state.sessions.count == 8)
    }

    @Test("Reset and skip never count unfinished focus", arguments: [true, false])
    func abandonUnfinished(_ skip: Bool) {
        var state = FocusState()
        state.start(at: now)
        if skip { state.skip() } else { state.reset() }
        #expect(state.sessions.isEmpty)
        #expect(state.cycleCount == 0)
        #expect(state.status == .idle)
        #expect(state.startedAt == nil)
        #expect(state.sessionTaskTitle == nil)
    }

    @Test("Selecting the current mode does not reset a running interval")
    func currentModeIsHarmless() {
        var state = FocusState()
        state.start(at: now)
        let original = state
        state.setMode(.focus)
        #expect(state == original)
    }

    @Test("Duration edits preserve a running or paused interval", arguments: [true, false])
    func preserveActiveDuration(_ paused: Bool) {
        var state = FocusState()
        state.start(at: now)
        if paused { state.pause(at: now.addingTimeInterval(60)) }
        let original = state
        var preferences = state.preferences
        preferences.focusMinutes = 50
        state.updatePreferences(preferences)
        #expect(state.total == 25 * 60)
        #expect(state.remaining == original.remaining)
        #expect(state.endsAt == original.endsAt)
        state.reset()
        #expect(state.total == 50 * 60)
    }

    @Test("Idle duration changes are visible immediately")
    func idleDurationChange() {
        var state = FocusState()
        var preferences = state.preferences
        preferences.focusMinutes = 40
        state.updatePreferences(preferences)
        #expect(state.total == 40 * 60)
        #expect(state.remaining == 40 * 60)
    }

    @Test("Preferences are bounded before use")
    func preferenceBounds() {
        var state = FocusState()
        var preferences = Preferences()
        preferences.focusMinutes = Int.max
        preferences.shortBreakMinutes = Int.min
        preferences.longBreakMinutes = 200
        preferences.longBreakEvery = 0
        preferences.dailyGoal = 500
        preferences.appearance = "unknown"
        state.updatePreferences(preferences)
        #expect(state.preferences.focusMinutes == 120)
        #expect(state.preferences.shortBreakMinutes == 1)
        #expect(state.preferences.longBreakMinutes == 60)
        #expect(state.preferences.longBreakEvery == 1)
        #expect(state.preferences.dailyGoal == 12)
        #expect(state.preferences.appearance == "dark")
    }

    @Test("Tasks are trimmed and Unicode characters remain intact")
    func taskTitles() {
        var state = FocusState()
        state.addTask("  Write   the\noutline  ", at: now)
        #expect(state.tasks.first?.title == "Write the outline")
        state.addTask(String(repeating: "👨‍👩‍👧‍👦", count: 121), at: now)
        #expect(state.tasks.last?.title.count == 120)
        #expect(state.tasks.last?.title.last == "👨‍👩‍👧‍👦")
        state.addTask(" \n\t ", at: now)
        #expect(state.tasks.count == 2)
    }

    @Test("Completing or deleting a task does not transfer its session", arguments: [true, false])
    func taskSnapshot(_ complete: Bool) throws {
        var state = FocusState()
        state.addTask("First", at: now)
        state.addTask("Second", at: now)
        let firstID = try #require(state.tasks.first?.id)
        state.start(at: now)
        if complete { state.toggleTask(firstID) } else { state.deleteTask(firstID) }
        #expect(state.activeTaskID != firstID)
        #expect(state.sessionTaskTitle == "First")
        state.reconcile(at: now.addingTimeInterval(25 * 60))
        #expect(state.sessions.first?.taskTitle == "First")
    }

    @Test("Explicit task selection updates a current session")
    func deliberateTaskChange() throws {
        var state = FocusState()
        state.addTask("First", at: now)
        state.addTask("Second", at: now)
        state.start(at: now)
        state.selectTask(try #require(state.tasks.last?.id))
        #expect(state.sessionTaskTitle == "Second")
        state.selectTask(nil)
        #expect(state.sessionTaskTitle == nil)
        state.reconcile(at: now.addingTimeInterval(25 * 60))
        #expect(state.sessions.first?.taskTitle == "")
    }

    @Test("An unselected session stays unselected after unrelated task changes")
    func preserveUnselectedTask() throws {
        var state = FocusState()
        state.addTask("First", at: now)
        state.addTask("Second", at: now)
        let firstID = try #require(state.tasks.first?.id)
        state.selectTask(nil)
        state.toggleTask(firstID)
        #expect(state.activeTaskID == nil)
    }

    @Test("Deleting then adding a task preserves the active session snapshot")
    func replacementTaskDoesNotTakeCredit() throws {
        var state = FocusState()
        state.addTask("Original", at: now)
        state.start(at: now)
        state.deleteTask(try #require(state.tasks.first?.id))
        state.addTask("Replacement", at: now)
        state.pause(at: now.addingTimeInterval(60))
        state.start(at: now.addingTimeInterval(120))
        #expect(state.sessionTaskTitle == "Original")
    }

    @Test("Clearing history keeps tasks, preferences, and the cycle")
    func clearHistory() {
        var state = FocusState()
        state.addTask("Keep", at: now)
        state.start(at: now)
        state.reconcile(at: now.addingTimeInterval(25 * 60))
        state.clearHistory()
        #expect(state.sessions.isEmpty)
        #expect(state.tasks.count == 1)
        #expect(state.cycleCount == 1)
    }

    @Test("Running and paused state survives a Codable round trip", arguments: [true, false])
    func roundTrip(_ paused: Bool) throws {
        var state = FocusState()
        state.addTask("Keep this task", at: now)
        state.start(at: now)
        if paused { state.pause(at: now.addingTimeInterval(60)) }
        let data = try JSONEncoder().encode(state)
        #expect(FocusState.restore(from: data, at: now.addingTimeInterval(120)) == state)
    }

    @Test("Corrupt storage falls back safely", arguments: ["null", "[]", "not json", "42", "\"text\""])
    func corruptStorage(_ raw: String) {
        #expect(FocusState.restore(from: Data(raw.utf8), at: now) == FocusState())
        #expect(FocusState.restore(from: nil, at: now) == FocusState())
    }

    @Test("Missing and mistyped preference fields use safe defaults")
    func malformedPreferences() {
        let raw = #"{"preferences":{"focusMinutes":900,"sound":"no","appearance":"invalid"}}"#
        let state = FocusState.restore(from: Data(raw.utf8), at: now)
        #expect(state.preferences.focusMinutes == 120)
        #expect(state.preferences.sound)
        #expect(state.preferences.appearance == "dark")
        #expect(state.total == 120 * 60)
    }

    @Test("Malformed records are dropped without losing valid neighbors")
    func lossyRecordRecovery() throws {
        var state = FocusState()
        state.addTask("Keep", at: now)
        let encoded = try JSONEncoder().encode(state)
        var raw = try #require(JSONSerialization.jsonObject(with: encoded) as? [String: Any])
        let tasks = try #require(raw["tasks"] as? [Any])
        raw["tasks"] = [NSNull(), "invalid", tasks[0], tasks[0], ["id": "broken"]]
        let restored = FocusState.restore(from: try JSONSerialization.data(withJSONObject: raw), at: now)
        #expect(restored.tasks == state.tasks)
    }

    @Test("A running timer with no deadline resets safely")
    func invalidDeadline() throws {
        var state = FocusState()
        state.start(at: now)
        state.endsAt = nil
        let restored = FocusState.restore(from: try JSONEncoder().encode(state), at: now)
        #expect(restored.status == .idle)
        #expect(restored.remaining == 25 * 60)
    }

    @Test("Restore leaves an expired deadline available for one completion")
    func restoreExpired() throws {
        var state = FocusState()
        state.start(at: now)
        var restored = FocusState.restore(from: try JSONEncoder().encode(state), at: now.addingTimeInterval(60 * 60))
        #expect(restored.status == .running)
        #expect(restored.sessions.isEmpty)
        let completed = restored.reconcile(at: now.addingTimeInterval(60 * 60))
        #expect(completed)
        #expect(restored.sessions.count == 1)
    }

    @Test("Task and session retention stay bounded")
    func retentionBounds() throws {
        var state = FocusState()
        for index in 0..<110 { state.addTask("Task \(index)", at: now) }
        #expect(state.tasks.count == 100)
        state.sessions = (0..<2_005).map { index in
            FocusSession(taskTitle: "Session \(index)", startedAt: now,
                         completedAt: now.addingTimeInterval(60), durationSeconds: 60)
        }
        let restored = FocusState.restore(from: try JSONEncoder().encode(state), at: now)
        #expect(restored.sessions.count == 2_000)
        #expect(restored.sessions.first?.taskTitle == "Session 5")
        state.start(at: now)
        state.reconcile(at: now.addingTimeInterval(25 * 60))
        #expect(state.sessions.count == 2_000)
    }

    @Test("Daily statistics use the requested local calendar at completion")
    func localDayStatistics() throws {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = try #require(TimeZone(secondsFromGMT: -6 * 3_600))
        let midnight = try #require(calendar.date(from: DateComponents(year: 2026, month: 12, day: 11, hour: 0, minute: 10)))
        var state = FocusState()
        state.start(at: midnight.addingTimeInterval(-25 * 60))
        state.reconcile(at: midnight)
        let today = state.todayStats(at: midnight, calendar: calendar)
        let yesterday = state.todayStats(at: midnight.addingTimeInterval(-60 * 60), calendar: calendar)
        #expect(today.sessions == 1)
        #expect(today.minutes == 25)
        #expect(yesterday.sessions == 0)
    }
}
