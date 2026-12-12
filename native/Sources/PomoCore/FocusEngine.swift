import Foundation

public enum FocusMode: String, Codable, CaseIterable, Sendable {
    case focus, shortBreak, longBreak
}

public enum RunStatus: String, Codable, Sendable {
    case idle, running, paused
}

public struct Preferences: Codable, Equatable, Sendable {
    public var focusMinutes = 25
    public var shortBreakMinutes = 5
    public var longBreakMinutes = 15
    public var longBreakEvery = 4
    public var dailyGoal = 4
    public var autoStartBreaks = false
    public var autoStartFocus = false
    public var notifications = false
    public var sound = true
    public var showCountdown = true
    public var appearance = "dark"

    public init() {}

    public func normalized() -> Preferences {
        var value = self
        value.focusMinutes = focusMinutes.clamped(to: 1...120)
        value.shortBreakMinutes = shortBreakMinutes.clamped(to: 1...60)
        value.longBreakMinutes = longBreakMinutes.clamped(to: 1...60)
        value.longBreakEvery = longBreakEvery.clamped(to: 1...12)
        value.dailyGoal = dailyGoal.clamped(to: 1...12)
        if !["light", "dark", "system"].contains(appearance) { value.appearance = "dark" }
        return value
    }

    private enum CodingKeys: String, CodingKey {
        case focusMinutes, shortBreakMinutes, longBreakMinutes, longBreakEvery, dailyGoal
        case autoStartBreaks, autoStartFocus, notifications, sound, showCountdown, appearance
    }

    public init(from decoder: any Decoder) throws {
        self.init()
        let values = try decoder.container(keyedBy: CodingKeys.self)
        focusMinutes = (try? values.decode(Int.self, forKey: .focusMinutes)) ?? focusMinutes
        shortBreakMinutes = (try? values.decode(Int.self, forKey: .shortBreakMinutes)) ?? shortBreakMinutes
        longBreakMinutes = (try? values.decode(Int.self, forKey: .longBreakMinutes)) ?? longBreakMinutes
        longBreakEvery = (try? values.decode(Int.self, forKey: .longBreakEvery)) ?? longBreakEvery
        dailyGoal = (try? values.decode(Int.self, forKey: .dailyGoal)) ?? dailyGoal
        autoStartBreaks = (try? values.decode(Bool.self, forKey: .autoStartBreaks)) ?? autoStartBreaks
        autoStartFocus = (try? values.decode(Bool.self, forKey: .autoStartFocus)) ?? autoStartFocus
        notifications = (try? values.decode(Bool.self, forKey: .notifications)) ?? notifications
        sound = (try? values.decode(Bool.self, forKey: .sound)) ?? sound
        showCountdown = (try? values.decode(Bool.self, forKey: .showCountdown)) ?? showCountdown
        appearance = (try? values.decode(String.self, forKey: .appearance)) ?? appearance
        self = normalized()
    }
}

public struct FocusTask: Identifiable, Codable, Equatable, Sendable {
    public var id: UUID
    public var title: String
    public var completed: Bool
    public var createdAt: Date

    public init(id: UUID = UUID(), title: String, completed: Bool = false, createdAt: Date = Date()) {
        self.id = id
        self.title = title
        self.completed = completed
        self.createdAt = createdAt
    }
}

public struct FocusSession: Identifiable, Codable, Equatable, Sendable {
    public var id: UUID
    public var taskTitle: String
    public var startedAt: Date
    public var completedAt: Date
    public var durationSeconds: Double

    public init(id: UUID = UUID(), taskTitle: String = "", startedAt: Date, completedAt: Date, durationSeconds: Double) {
        self.id = id
        self.taskTitle = taskTitle
        self.startedAt = startedAt
        self.completedAt = completedAt
        self.durationSeconds = durationSeconds
    }
}

public struct FocusState: Codable, Equatable, Sendable {
    public var mode: FocusMode = .focus
    public var status: RunStatus = .idle
    public var remaining: TimeInterval = 25 * 60
    public var total: TimeInterval = 25 * 60
    public var endsAt: Date?
    public var startedAt: Date?
    public var cycleCount = 0
    public var activeTaskID: UUID?
    public var sessionTaskTitle: String?
    public var tasks: [FocusTask] = []
    public var sessions: [FocusSession] = []
    public var preferences = Preferences()

    public init() {}

    public func remaining(at date: Date) -> TimeInterval {
        guard status == .running, let endsAt else { return remaining }
        return min(total, max(0, endsAt.timeIntervalSince(date)))
    }

    public mutating func start(at date: Date) {
        _ = reconcile(at: date)
        guard status != .running else { return }
        begin(at: date)
    }

    public mutating func pause(at date: Date) {
        _ = reconcile(at: date)
        guard status == .running else { return }
        remaining = remaining(at: date)
        status = .paused
        endsAt = nil
    }

    public mutating func reset() {
        ready(mode)
    }

    public mutating func skip() {
        ready(nextMode)
    }

    public mutating func setMode(_ value: FocusMode) {
        guard value != mode else { return }
        ready(value)
    }

    /// Returns one completion at most, including after a long sleep or app restart.
    @discardableResult
    public mutating func reconcile(at date: Date) -> Bool {
        guard status == .running, let deadline = endsAt, date >= deadline else { return false }
        if mode == .focus {
            sessions.append(FocusSession(
                taskTitle: sessionTaskTitle ?? "",
                startedAt: min(startedAt ?? deadline.addingTimeInterval(-total), deadline),
                completedAt: deadline,
                durationSeconds: total
            ))
            if sessions.count > 2_000 { sessions.removeFirst(sessions.count - 2_000) }
            cycleCount = min(cycleCount, 999_999) + 1
        }
        ready(nextMode)
        if mode == .focus ? preferences.autoStartFocus : preferences.autoStartBreaks {
            begin(at: date)
        }
        return true
    }

    public mutating func updatePreferences(_ value: Preferences) {
        preferences = value.normalized()
        if status == .idle { ready(mode) }
    }

    public mutating func addTask(_ title: String, at date: Date = Date()) {
        let cleaned = Self.cleanTitle(title)
        guard !cleaned.isEmpty, tasks.count < 100 else { return }
        let task = FocusTask(title: cleaned, createdAt: date)
        tasks.append(task)
        if activeTaskID == nil {
            activeTaskID = task.id
            if mode == .focus, status != .idle, sessionTaskTitle == nil {
                sessionTaskTitle = task.title
            }
        }
    }

    public mutating func toggleTask(_ id: UUID) {
        guard let index = tasks.firstIndex(where: { $0.id == id }) else { return }
        tasks[index].completed.toggle()
        selectAvailableTask()
    }

    public mutating func deleteTask(_ id: UUID) {
        tasks.removeAll { $0.id == id }
        selectAvailableTask()
    }

    public mutating func selectTask(_ id: UUID?) {
        guard id == nil || tasks.contains(where: { $0.id == id && !$0.completed }) else { return }
        activeTaskID = id
        if mode == .focus, status != .idle { sessionTaskTitle = selectedTitle }
    }

    public mutating func clearHistory() {
        sessions.removeAll()
    }

    public func todayStats(at date: Date, calendar: Calendar = .current) -> (sessions: Int, minutes: Int) {
        let today = sessions.filter { calendar.isDate($0.completedAt, inSameDayAs: date) }
        let seconds = today.reduce(0.0) { $0 + $1.durationSeconds }
        return (today.count, Int((seconds / 60).rounded()))
    }

    /// Restore preserves an expired deadline so the caller can handle its completion once.
    public static func restore(from data: Data?, at date: Date = Date()) -> FocusState {
        guard let data, data.count <= 8_000_000,
              var state = try? JSONDecoder().decode(FocusState.self, from: data)
        else { return FocusState() }
        state.normalize(at: date)
        return state
    }

    private var selectedTitle: String? {
        tasks.first { $0.id == activeTaskID && !$0.completed }?.title
    }

    private var nextMode: FocusMode {
        guard mode == .focus else { return .focus }
        let cadence = preferences.longBreakEvery.clamped(to: 1...12)
        return cycleCount > 0 && cycleCount % cadence == 0 ? .longBreak : .shortBreak
    }

    private func duration(for mode: FocusMode) -> TimeInterval {
        let safe = preferences.normalized()
        let minutes = switch mode {
        case .focus: safe.focusMinutes
        case .shortBreak: safe.shortBreakMinutes
        case .longBreak: safe.longBreakMinutes
        }
        return TimeInterval(minutes * 60)
    }

    private mutating func ready(_ value: FocusMode) {
        mode = value
        status = .idle
        total = duration(for: value)
        remaining = total
        endsAt = nil
        startedAt = nil
        sessionTaskTitle = nil
    }

    private mutating func begin(at date: Date) {
        let wasPaused = status == .paused
        let duration = remaining > 0 ? remaining : total
        remaining = duration
        startedAt = startedAt ?? date
        endsAt = date.addingTimeInterval(duration)
        if mode != .focus { sessionTaskTitle = nil }
        else if !wasPaused { sessionTaskTitle = selectedTitle }
        status = .running
    }

    private mutating func selectAvailableTask() {
        guard let activeTaskID else { return }
        if !tasks.contains(where: { $0.id == activeTaskID && !$0.completed }) {
            self.activeTaskID = tasks.first { !$0.completed }?.id
        }
    }

    private static func cleanTitle(_ value: String) -> String {
        let normalized = value.split(whereSeparator: { $0.isWhitespace }).joined(separator: " ")
        return String(normalized.prefix(120)).trimmingCharacters(in: .whitespacesAndNewlines)
    }

    private static func validDate(_ date: Date) -> Bool {
        let seconds = date.timeIntervalSince1970
        return seconds.isFinite && (0...253_402_300_799).contains(seconds)
    }

    private mutating func normalize(at date: Date) {
        preferences = preferences.normalized()
        total = total.isFinite ? min(7_200, max(60, total)) : duration(for: mode)
        remaining = remaining.isFinite ? min(total, max(0, remaining)) : total
        cycleCount = cycleCount.clamped(to: 0...1_000_000)
        var taskIDs = Set<UUID>()
        tasks = tasks.prefix(100).compactMap { task in
            let title = Self.cleanTitle(task.title)
            guard !title.isEmpty, taskIDs.insert(task.id).inserted else { return nil }
            return FocusTask(id: task.id, title: title, completed: task.completed,
                             createdAt: Self.validDate(task.createdAt) ? task.createdAt : date)
        }
        var sessionIDs = Set<UUID>()
        sessions = sessions.suffix(2_000).compactMap { session in
            guard sessionIDs.insert(session.id).inserted,
                  Self.validDate(session.startedAt), Self.validDate(session.completedAt),
                  session.completedAt >= session.startedAt,
                  session.durationSeconds.isFinite,
                  session.durationSeconds > 0, session.durationSeconds <= 7_200
            else { return nil }
            var cleaned = session
            cleaned.taskTitle = Self.cleanTitle(session.taskTitle)
            return cleaned
        }
        if !tasks.contains(where: { $0.id == activeTaskID && !$0.completed }) { activeTaskID = nil }
        sessionTaskTitle = sessionTaskTitle.map(Self.cleanTitle).flatMap { $0.isEmpty ? nil : $0 }
        if let startedAt, !Self.validDate(startedAt) { self.startedAt = nil }
        if status == .running, let endsAt, Self.validDate(endsAt) {
            self.endsAt = min(endsAt, date.addingTimeInterval(total))
        } else {
            endsAt = nil
        }
        if status == .idle || (status == .running && endsAt == nil) { ready(mode) }
        if mode != .focus { sessionTaskTitle = nil }
    }

    private enum CodingKeys: String, CodingKey {
        case mode, status, remaining, total, endsAt, startedAt, cycleCount
        case activeTaskID, sessionTaskTitle, tasks, sessions, preferences
    }

    public init(from decoder: any Decoder) throws {
        self.init()
        let values = try decoder.container(keyedBy: CodingKeys.self)
        mode = (try? values.decode(FocusMode.self, forKey: .mode)) ?? mode
        status = (try? values.decode(RunStatus.self, forKey: .status)) ?? status
        preferences = (try? values.decode(Preferences.self, forKey: .preferences)) ?? preferences
        total = (try? values.decode(TimeInterval.self, forKey: .total)) ?? duration(for: mode)
        remaining = (try? values.decode(TimeInterval.self, forKey: .remaining)) ?? total
        endsAt = try? values.decode(Date.self, forKey: .endsAt)
        startedAt = try? values.decode(Date.self, forKey: .startedAt)
        cycleCount = (try? values.decode(Int.self, forKey: .cycleCount)) ?? cycleCount
        activeTaskID = try? values.decode(UUID.self, forKey: .activeTaskID)
        sessionTaskTitle = try? values.decode(String.self, forKey: .sessionTaskTitle)
        tasks = (try? values.decode([LossyValue<FocusTask>].self, forKey: .tasks))?.compactMap(\.value) ?? []
        sessions = (try? values.decode([LossyValue<FocusSession>].self, forKey: .sessions))?.compactMap(\.value) ?? []
    }
}

private struct LossyValue<Value: Decodable>: Decodable {
    let value: Value?
    init(from decoder: any Decoder) throws { value = try? Value(from: decoder) }
}

private extension Int {
    func clamped(to range: ClosedRange<Int>) -> Int { Swift.min(range.upperBound, Swift.max(range.lowerBound, self)) }
}
