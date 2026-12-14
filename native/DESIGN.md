# Native design

Pomodoro is a menu-bar utility. Its primary screen contains a mode selector, one readable timer, and a Start/Pause action. Tasks and Activity live in the more menu. Settings is a labeled footer action. There is no onboarding or account step.

- The popover is 360 × 528 points, with a 54-point header and 42-point footer.
- Typography uses the macOS system family and SF Symbols. Timer digits are light, monospaced numerals; labels use 10–13-point system text.
- The dark surface is RGB 0.083, 0.087, 0.098. Subtle surfaces and dividers use white at 4.5% and 10% opacity. Light appearance uses the equivalent neutral surface steps.
- Lavender RGB 0.71, 0.65, 0.89 identifies focus and the primary action. Breaks use a muted green. Color never substitutes for the mode label.
- A thin ring, precise tick marks, and a moving endpoint show remaining time. There is no looping decoration or animated navigation.
- Press feedback uses opacity and a 0.98 scale, suppressed under Reduce Motion. A system chime marks completion when enabled.
- Icon actions expose names and help. Space starts or pauses from the timer view. macOS handles menu focus, dismissal, and native permission prompts.
- The status item uses a template image so it fits either menu-bar appearance. Its countdown uses monospaced system digits; it reads emitted state directly to avoid stale completion labels.

The offscreen capture uses the same SwiftUI view hosted in an unshown AppKit window. It checks presentation without interacting with the user's screen. Full VoiceOver, login-item approval, and notification delivery remain device-level checks.
