import AppKit
import PomodoroCore
import SwiftUI

private let versionLabel = (Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String)
    .map { "Pomodoro \($0)" } ?? "Pomodoro"

private enum PanelPage: String, CaseIterable { case focus, tasks, activity, settings }
private enum PomodoroColor {
    static let accent = Color(red: 0.71, green: 0.65, blue: 0.89)
    static func background(_ scheme: ColorScheme) -> Color { scheme == .dark ? Color(red: 0.083, green: 0.087, blue: 0.098) : Color(red: 0.985, green: 0.985, blue: 0.99) }
    static func surface(_ scheme: ColorScheme) -> Color { scheme == .dark ? Color.white.opacity(0.045) : Color.black.opacity(0.035) }
    static func line(_ scheme: ColorScheme) -> Color { scheme == .dark ? Color.white.opacity(0.10) : Color.black.opacity(0.10) }
}

struct PomodoroPanel: View {
    private static let appIcon = Bundle.main.url(forResource: "AppIcon", withExtension: "icns")
        .flatMap { NSImage(contentsOf: $0) }
    @ObservedObject var store: PomodoroStore
    @Environment(\.colorScheme) private var scheme
    @State private var page: PanelPage = .focus

    private var selectedScheme: ColorScheme? {
        store.state.preferences.appearance == "system" ? nil : store.state.preferences.appearance == "light" ? .light : .dark
    }
    var body: some View {
        VStack(spacing: 0) {
            header
            Rectangle().fill(PomodoroColor.line(scheme)).frame(height: 1)
            Group {
                switch page {
                case .focus: focus
                case .tasks: TasksPanel(store: store)
                case .activity: ActivityPanel(store: store)
                case .settings: PreferencesPanel(store: store)
                }
            }.frame(maxWidth: .infinity, maxHeight: .infinity)
            Rectangle().fill(PomodoroColor.line(scheme)).frame(height: 1)
            footer
        }
        .frame(width: 360, height: 528)
        .background(PomodoroColor.background(scheme))
        .foregroundStyle(.primary)
        .tint(PomodoroColor.accent)
        .preferredColorScheme(selectedScheme)
        .overlay(alignment: .bottom) {
            if let message = store.message {
                HStack(alignment: .top, spacing: 10) {
                    Text(message).font(.system(size: 11)).fixedSize(horizontal: false, vertical: true)
                    Button { store.message = nil } label: { Image(systemName: "xmark").font(.system(size: 10, weight: .medium)) }.buttonStyle(.plain).accessibilityLabel("Dismiss message")
                }
                .padding(12).background(.regularMaterial, in: RoundedRectangle(cornerRadius: 9))
                .overlay(RoundedRectangle(cornerRadius: 9).strokeBorder(PomodoroColor.line(scheme)))
                .padding(12).padding(.bottom, 40)
            }
        }
    }

    private var header: some View {
        HStack(spacing: 9) {
            if let icon = Self.appIcon {
                Image(nsImage: icon).resizable().frame(width: 26, height: 26).accessibilityHidden(true)
            } else {
                Image(systemName: "timer").font(.system(size: 19, weight: .regular))
            }
            Text("Pomodoro").font(.system(size: 21, weight: .semibold)).tracking(-0.6)
            Spacer()
            if page != .focus {
                Button { page = .focus } label: { Image(systemName: "arrow.left").font(.system(size: 12, weight: .medium)) }
                    .buttonStyle(.plain).help("Back to focus").accessibilityLabel("Back to focus")
                    .padding(.trailing, 8)
            }
            Menu {
                Button("Tasks…") { page = .tasks }
                Button("Activity…") { page = .activity }
                Button("Settings…") { page = .settings }
                Divider()
                Button("About Pomodoro") { store.message = "\(versionLabel) · Your tasks and sessions stay on this Mac." }
                Button("Source on GitHub") { NSWorkspace.shared.open(URL(string: "https://github.com/bhnsadhu/pomodoro")!) }
                Divider()
                Button("Quit Pomodoro") { NSApp.terminate(nil) }.keyboardShortcut("q")
            } label: { Image(systemName: "ellipsis").font(.system(size: 16, weight: .medium)) }
            .menuStyle(.borderlessButton).menuIndicator(.hidden).frame(width: 22).help("More options").accessibilityLabel("More options")
        }.padding(.horizontal, 22).frame(height: 54)
    }

    private var focus: some View {
        VStack(spacing: 0) {
            HStack(spacing: 2) {
                modeButton(.focus, "Focus")
                modeButton(.shortBreak, "Short break")
                modeButton(.longBreak, "Long break")
            }.padding(3).background(PomodoroColor.surface(scheme), in: RoundedRectangle(cornerRadius: 7))
            Spacer(minLength: 10)
            NativeDial(store: store).frame(width: 230, height: 230)
            Spacer(minLength: 8)
            HStack(spacing: 19) {
                iconButton("arrow.counterclockwise", "Reset timer", action: { store.reset() })
                Button(action: { store.toggleTimer() }) {
                    HStack(spacing: 8) {
                        Image(systemName: store.state.status == .running ? "pause.fill" : "play.fill").font(.system(size: 11, weight: .semibold))
                        Text(store.state.status == .running ? "Pause" : store.state.status == .paused ? "Resume" : store.state.mode == .focus ? "Start focus" : "Start break")
                            .font(.system(size: 12, weight: .medium))
                    }
                    .frame(width: 152, height: 38)
                    .foregroundStyle(store.state.status == .running ? Color.primary : Color(red: 0.12, green: 0.10, blue: 0.16))
                    .background(store.state.status == .running ? PomodoroColor.surface(scheme) : PomodoroColor.accent, in: RoundedRectangle(cornerRadius: 8))
                    .overlay(RoundedRectangle(cornerRadius: 8).strokeBorder(PomodoroColor.line(scheme)))
                }.buttonStyle(PressStyle()).keyboardShortcut(.space, modifiers: [])
                iconButton("forward.end", "Skip session", action: { store.skip() })
            }
            if !store.openTasks.isEmpty || store.activeTitle != nil {
                Spacer(minLength: 16)
            Menu {
                Button("Open focus session") { store.selectTask(nil) }
                if !store.openTasks.isEmpty { Divider() }
                ForEach(store.openTasks) { task in
                    Button { store.selectTask(task.id) } label: {
                        if task.id == store.state.activeTaskID { Label(task.title, systemImage: "checkmark") } else { Text(task.title) }
                    }
                }
                Divider()
                Button("Manage tasks…") { page = .tasks }
            } label: {
                HStack(spacing: 9) {
                    Image(systemName: "circle.dashed").font(.system(size: 13)).foregroundStyle(.secondary)
                    Text(store.activeTitle ?? "Open focus session").font(.system(size: 12)).lineLimit(1).truncationMode(.tail)
                    Spacer(minLength: 5)
                    Image(systemName: "chevron.down").font(.system(size: 9, weight: .semibold)).foregroundStyle(.secondary)
                }.padding(.horizontal, 12).frame(height: 38)
                    .background(PomodoroColor.surface(scheme), in: RoundedRectangle(cornerRadius: 7))
                    .overlay(RoundedRectangle(cornerRadius: 7).strokeBorder(PomodoroColor.line(scheme)))
            }.menuStyle(.borderlessButton).menuIndicator(.hidden).help(store.activeTitle ?? "Choose a task for this session")
            }
        }.padding(.horizontal, 22).padding(.vertical, 18)
    }

    private func modeButton(_ mode: FocusMode, _ title: String) -> some View {
        Button { store.mode(mode) } label: {
            Text(title).font(.system(size: 11, weight: .medium)).frame(maxWidth: .infinity).frame(height: 28)
                .foregroundStyle(store.state.mode == mode ? .primary : .secondary)
                .background(store.state.mode == mode ? PomodoroColor.background(scheme) : .clear, in: RoundedRectangle(cornerRadius: 5))
        }.buttonStyle(.plain).accessibilityAddTraits(store.state.mode == mode ? .isSelected : [])
    }
    private func iconButton(_ icon: String, _ label: String, action: @escaping () -> Void) -> some View {
        Button(action: action) { Image(systemName: icon).font(.system(size: 15)).frame(width: 28, height: 32).foregroundStyle(.secondary) }
            .buttonStyle(PressStyle()).help(label).accessibilityLabel(label)
    }
    private var footer: some View {
        HStack(spacing: 8) {
            Circle().fill(PomodoroColor.accent).frame(width: 4, height: 4)
            Text("\(store.today.sessions) / \(store.state.preferences.dailyGoal) today").font(.system(size: 10)).foregroundStyle(.secondary)
            Spacer()
            Button { page = page == .settings ? .focus : .settings } label: {
                HStack(spacing: 6) {
                    Image(systemName: "slider.horizontal.3").font(.system(size: 11))
                    Text(page == .settings ? "Back to timer" : "Settings").font(.system(size: 10))
                }.foregroundStyle(.secondary).padding(.vertical, 8)
            }.buttonStyle(.plain).accessibilityLabel(page == .settings ? "Back to timer" : "Settings")
        }.padding(.horizontal, 20).frame(height: 42)
    }

}

private struct PressStyle: ButtonStyle {
    @Environment(\.accessibilityReduceMotion) private var reducedMotion
    func makeBody(configuration: Configuration) -> some View {
        configuration.label.opacity(configuration.isPressed ? 0.8 : 1)
            .scaleEffect(configuration.isPressed && !reducedMotion ? 0.98 : 1)
    }
}

private struct NativeDial: View {
    @ObservedObject var store: PomodoroStore
    @Environment(\.colorScheme) private var scheme
    var body: some View {
        ZStack {
            Canvas { context, size in
                let center = CGPoint(x: size.width / 2, y: size.height / 2)
                for index in 0..<60 {
                    let angle = Double(index) / 60 * .pi * 2 - .pi / 2
                    let radius = size.width / 2 - 3
                    let length: Double = index % 5 == 0 ? 7 : 4
                    var path = Path()
                    path.move(to: CGPoint(x: center.x + cos(angle) * radius, y: center.y + sin(angle) * radius))
                    path.addLine(to: CGPoint(x: center.x + cos(angle) * (radius - length), y: center.y + sin(angle) * (radius - length)))
                    context.stroke(path, with: .color(.secondary.opacity(index % 5 == 0 ? 0.45 : 0.2)), lineWidth: 0.8)
                }
            }
            Circle().stroke(PomodoroColor.line(scheme), lineWidth: 1.5).padding(19)
            Circle().trim(from: 0, to: store.progress).stroke(store.state.mode == .focus ? PomodoroColor.accent : Color(red: 0.52, green: 0.69, blue: 0.63), style: StrokeStyle(lineWidth: 1.7, lineCap: .round)).rotationEffect(.degrees(-90)).padding(19)
            GeometryReader { geometry in
                let radius = geometry.size.width / 2 - 19
                let angle = store.progress * .pi * 2
                Circle().fill(store.state.mode == .focus ? PomodoroColor.accent : Color(red: 0.52, green: 0.69, blue: 0.63))
                    .frame(width: 5, height: 5)
                    .position(x: geometry.size.width / 2 + sin(angle) * radius, y: geometry.size.height / 2 - cos(angle) * radius)
            }.accessibilityHidden(true)
            VStack(spacing: 13) {
                Text(store.sessionLabel).font(.system(size: 11)).foregroundStyle(.secondary)
                Text(store.formattedTime).font(.system(size: store.remaining >= 6000 ? 48 : 56, weight: .light)).monospacedDigit().tracking(-1.5)
                    .contentTransition(.identity).accessibilityLabel("\(store.formattedTime) remaining")
                Text(store.state.status == .paused ? "Paused" : store.state.status == .running ? store.state.mode == .focus ? "One thing at a time" : "Time to step away" : "Ready when you are")
                    .font(.system(size: 10)).foregroundStyle(.secondary)
            }
        }.accessibilityElement(children: .combine)
    }
}

private struct TasksPanel: View {
    @ObservedObject var store: PomodoroStore
    @Environment(\.colorScheme) private var scheme
    @State private var title = ""
    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            Text("Tasks").font(.system(size: 23, weight: .semibold)).tracking(-0.5)
            Text("Choose what gets your attention next.").font(.system(size: 12)).foregroundStyle(.secondary)
            HStack(spacing: 10) {
                Image(systemName: "plus").font(.system(size: 12)).foregroundStyle(.secondary)
                TextField("Add a task…", text: $title).textFieldStyle(.plain).font(.system(size: 13)).onSubmit { add() }
                Button(action: { add() }) { Image(systemName: "arrow.up").font(.system(size: 11, weight: .semibold)) }.buttonStyle(.plain).disabled(title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty).accessibilityLabel("Add task")
            }.padding(12).background(PomodoroColor.surface(scheme), in: RoundedRectangle(cornerRadius: 7))
            if store.state.tasks.isEmpty {
                Spacer()
                VStack(spacing: 12) {
                    Image(systemName: "checklist").font(.system(size: 28, weight: .ultraLight)).foregroundStyle(.secondary)
                    Text("No open tasks").font(.system(size: 13, weight: .medium))
                    Text("Add a task above, or start an open focus session.").font(.system(size: 11)).foregroundStyle(.secondary).multilineTextAlignment(.center)
                }.frame(maxWidth: .infinity)
                Spacer()
            } else {
                ScrollView {
                    LazyVStack(spacing: 0) {
                        ForEach(store.openTasks) { task in
                            HStack(alignment: .top, spacing: 10) {
                                Button { store.toggleTask(task.id) } label: { Image(systemName: "circle").font(.system(size: 15)).foregroundStyle(.secondary).padding(.top, 2) }.buttonStyle(.plain).accessibilityLabel("Complete \(task.title)")
                                Button { store.selectTask(task.id) } label: {
                                    VStack(alignment: .leading, spacing: 5) {
                                        Text(task.title).font(.system(size: 12)).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                                        if task.id == store.state.activeTaskID { Text("Selected").font(.system(size: 10)).foregroundStyle(PomodoroColor.accent) }
                                    }.frame(maxWidth: .infinity, alignment: .leading)
                                }.buttonStyle(.plain)
                            }.padding(.vertical, 14).contextMenu {
                                Button("Focus on this task") { store.selectTask(task.id) }
                                Button("Mark complete") { store.toggleTask(task.id) }
                                Button("Delete task", role: .destructive) { store.deleteTask(task.id) }
                            }
                            Divider()
                        }
                        let completed = store.state.tasks.filter(\.completed)
                        if !completed.isEmpty {
                            DisclosureGroup("\(completed.count) completed") {
                                ForEach(completed) { task in
                                    Button { store.toggleTask(task.id) } label: {
                                        Label(task.title, systemImage: "checkmark.circle.fill").font(.system(size: 11)).foregroundStyle(.secondary).strikethrough().frame(maxWidth: .infinity, alignment: .leading).padding(.vertical, 6)
                                    }.buttonStyle(.plain).help("Mark incomplete").contextMenu {
                                        Button("Mark incomplete") { store.toggleTask(task.id) }
                                        Button("Delete task", role: .destructive) { store.deleteTask(task.id) }
                                    }
                                }
                            }.font(.system(size: 11)).foregroundStyle(.secondary).padding(.top, 18)
                        }
                    }
                }
            }
            Text("\(store.openTasks.count) open · \(store.state.tasks.filter(\.completed).count) completed")
                .font(.system(size: 10)).foregroundStyle(.secondary)
        }.padding(22)
    }
    private func add() {
        guard !title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return }
        if store.state.tasks.count >= 100 { store.message = "Your task list is full. Delete a completed task to make room."; return }
        store.addTask(title); title = ""
    }
}

private struct ActivityPanel: View {
    @ObservedObject var store: PomodoroStore
    @Environment(\.colorScheme) private var scheme
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                Text("Activity").font(.system(size: 23, weight: .semibold)).tracking(-0.5)
                HStack {
                    metric("\(store.today.minutes)m", "Focused today")
                    Spacer()
                    metric("\(store.today.sessions) / \(store.state.preferences.dailyGoal)", "Sessions today")
                }
                Divider()
                VStack(alignment: .leading, spacing: 18) {
                    Text("Last seven days").font(.system(size: 12, weight: .medium))
                    HStack(alignment: .bottom, spacing: 15) {
                        let values = dayValues
                        let maximum = max(30, values.map(\.minutes).max() ?? 0)
                        ForEach(values, id: \.date) { value in
                            VStack(spacing: 9) {
                                Text(value.minutes == 0 ? "—" : "\(value.minutes)m").font(.system(size: 9)).foregroundStyle(.secondary)
                                ZStack(alignment: .bottom) {
                                    RoundedRectangle(cornerRadius: 3).fill(PomodoroColor.surface(scheme))
                                    RoundedRectangle(cornerRadius: 3).fill(Calendar.current.isDateInToday(value.date) ? PomodoroColor.accent : Color.secondary.opacity(0.55)).frame(height: max(2, 82 * Double(value.minutes) / Double(maximum)))
                                }.frame(height: 82)
                                Text(value.date, format: .dateTime.weekday(.narrow)).font(.system(size: 10)).foregroundStyle(.secondary)
                            }.frame(maxWidth: .infinity)
                        }
                    }.accessibilityElement(children: .combine)
                }
                Divider()
                Text("Recent sessions").font(.system(size: 12, weight: .medium))
                if store.state.sessions.isEmpty {
                    VStack(spacing: 9) {
                        Text("No sessions yet").font(.system(size: 13, weight: .medium))
                        Text("Complete a focus session to see your progress here.").font(.system(size: 11)).foregroundStyle(.secondary).multilineTextAlignment(.center)
                    }.frame(maxWidth: .infinity).padding(.vertical, 26)
                } else {
                    LazyVStack(spacing: 16) {
                        ForEach(Array(store.state.sessions.reversed().prefix(30))) { session in
                            HStack(alignment: .top) {
                                Image(systemName: "checkmark.circle").foregroundStyle(.secondary)
                                VStack(alignment: .leading, spacing: 5) {
                                    Text(session.taskTitle.isEmpty ? "Open focus session" : session.taskTitle).font(.system(size: 12)).fixedSize(horizontal: false, vertical: true)
                                    Text(session.completedAt, format: .dateTime.month(.abbreviated).day().hour().minute()).font(.system(size: 10)).foregroundStyle(.secondary)
                                }
                                Spacer(minLength: 8)
                                Text("\(Int(session.durationSeconds / 60))m").font(.system(size: 11)).foregroundStyle(.secondary)
                            }
                        }
                    }
                }
            }.padding(22)
        }
    }
    private func metric(_ number: String, _ label: String) -> some View {
        VStack(alignment: .leading, spacing: 7) { Text(number).font(.system(size: 28, weight: .regular)).monospacedDigit().tracking(-0.6); Text(label).font(.system(size: 11)).foregroundStyle(.secondary) }
    }
    private var dayValues: [(date: Date, minutes: Int)] {
        (-6...0).compactMap { offset in
            guard let date = Calendar.current.date(byAdding: .day, value: offset, to: Calendar.current.startOfDay(for: store.now)) else { return nil }
            return (date, store.state.todayStats(at: date).minutes)
        }
    }
}

private struct PreferencesPanel: View {
    @ObservedObject var store: PomodoroStore
    @State private var confirmClear = false
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                Text("Settings").font(.system(size: 23, weight: .semibold)).tracking(-0.5)
                sectionTitle("Schedule", detail: "Duration changes apply to the next session.")
                duration("Focus", key: \.focusMinutes, range: 1...120)
                duration("Short break", key: \.shortBreakMinutes, range: 1...60)
                duration("Long break", key: \.longBreakMinutes, range: 1...60)
                duration("Long break after", key: \.longBreakEvery, range: 1...12, unit: "sessions")
                duration("Daily goal", key: \.dailyGoal, range: 1...12, unit: "sessions")
                Divider()
                sectionTitle("Preferences")
                flag("Auto-start breaks", key: \.autoStartBreaks)
                flag("Auto-start focus", key: \.autoStartFocus)
                flag("Show countdown in menu bar", key: \.showCountdown)
                flag("Completion sound", key: \.sound)
                Toggle("Desktop notifications", isOn: Binding(get: { store.state.preferences.notifications }, set: { store.requestNotifications($0) })).toggleStyle(.switch).controlSize(.mini).font(.system(size: 12))
                Toggle("Launch at login", isOn: Binding(get: { store.loginEnabled }, set: { store.setLogin($0) })).toggleStyle(.switch).controlSize(.mini).font(.system(size: 12))
                HStack {
                    Text("Appearance").font(.system(size: 12))
                    Spacer()
                    Picker("Appearance", selection: Binding(get: { store.state.preferences.appearance }, set: { value in store.preferences { $0.appearance = value } })) {
                        Text("System").tag("system"); Text("Light").tag("light"); Text("Dark").tag("dark")
                    }.labelsHidden().frame(width: 118).controlSize(.small)
                }
                Divider()
                sectionTitle("Your data", detail: "Stored on this Mac. No account or analytics.")
                HStack {
                    Button("Export workspace…", action: { store.exportData() }).controlSize(.small)
                    Spacer()
                    Button("Clear history", role: .destructive) { confirmClear = true }.buttonStyle(.plain).font(.system(size: 11)).disabled(store.state.sessions.isEmpty)
                }
                Text(versionLabel).font(.system(size: 10)).foregroundStyle(.secondary).padding(.top, 5)
            }.padding(22)
        }.alert("Clear session history?", isPresented: $confirmClear) {
            Button("Keep history", role: .cancel) { }
            Button("Clear history", role: .destructive, action: { store.clearHistory() })
        } message: { Text("Your completed sessions will be removed. Your tasks and settings will stay. Export a copy first if you need one.") }
    }
    private func sectionTitle(_ title: String, detail: String? = nil) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(title).font(.system(size: 12, weight: .semibold))
            if let detail { Text(detail).font(.system(size: 11)).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true) }
        }
    }
    private func duration(_ title: String, key: WritableKeyPath<Preferences, Int>, range: ClosedRange<Int>, unit: String = "min") -> some View {
        HStack {
            Text(title).font(.system(size: 12))
            Spacer()
            Text("\(store.state.preferences[keyPath: key]) \(unit)").font(.system(size: 12)).monospacedDigit().foregroundStyle(.secondary)
            Stepper(title, value: Binding(get: { store.state.preferences[keyPath: key] }, set: { value in store.preferences { $0[keyPath: key] = value } }), in: range).labelsHidden().controlSize(.mini).fixedSize()
        }
    }
    private func flag(_ title: String, key: WritableKeyPath<Preferences, Bool>) -> some View {
        Toggle(title, isOn: Binding(get: { store.state.preferences[keyPath: key] }, set: { value in store.preferences { $0[keyPath: key] = value } }))
            .toggleStyle(.switch).controlSize(.mini).font(.system(size: 12))
    }
}
