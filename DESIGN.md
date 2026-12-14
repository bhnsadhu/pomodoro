---
name: Pomodoro browser workspace
description: A compact timer workspace with graphite surfaces, precise typography, and a lavender dial.
colors:
  light-bg: "#fafafa"
  light-sidebar: "#f4f4f5"
  light-surface: "#ffffff"
  light-surface-soft: "#f4f4f6"
  light-text: "#242529"
  light-secondary: "#64666e"
  light-faint: "#6b6d76"
  light-line: "#e5e5e9"
  light-accent: "#6e5bb7"
  light-accent-bright: "#7966c7"
  light-accent-soft: "#f0ecfa"
  light-dial: "#9586c5"
  light-track: "#eae7f0"
  dark-bg: "#151619"
  dark-sidebar: "#111214"
  dark-surface: "#191a1e"
  dark-surface-soft: "#202126"
  dark-text: "#eeeff2"
  dark-secondary: "#a4a5af"
  dark-faint: "#92949f"
  dark-line: "#2c2d34"
  dark-accent: "#b3a6e9"
  dark-accent-bright: "#b9acf2"
  dark-accent-soft: "#2e293c"
  dark-dial: "#aa9bd7"
  dark-track: "#34303f"
  primary-light-bg: "#7460b7"
  primary-dark-bg: "#d6ccef"
  primary-dark-text: "#25202f"
  break-dial: "#85a89e"
typography:
  display:
    fontFamily: "Inter Variable, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "65px"
    fontWeight: 400
    lineHeight: 1
    letterSpacing: "-2.4px"
  headline:
    fontFamily: "Inter Variable, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "28px"
    fontWeight: 550
    lineHeight: 1.2
    letterSpacing: "-0.8px"
  title:
    fontFamily: "Inter Variable, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "18px"
    fontWeight: 550
    lineHeight: 1.35
    letterSpacing: "-0.4px"
  body:
    fontFamily: "Inter Variable, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "Inter Variable, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "11px"
    fontWeight: 450
rounded:
  small: "4px"
  control: "6px"
  button: "8px"
  panel: "12px"
spacing:
  tight: "4px"
  small: "8px"
  medium: "12px"
  group: "16px"
  gutter: "20px"
  panel: "24px"
  page: "36px"
components:
  button-primary-light:
    backgroundColor: "{colors.primary-light-bg}"
    textColor: "{colors.light-surface}"
    rounded: "{rounded.button}"
    padding: "0 24px"
    height: "40px"
  button-primary-dark:
    backgroundColor: "{colors.primary-dark-bg}"
    textColor: "{colors.primary-dark-text}"
    rounded: "{rounded.button}"
    padding: "0 24px"
    height: "40px"
  panel-light:
    backgroundColor: "{colors.light-surface}"
    rounded: "{rounded.panel}"
    padding: "24px 20px"
  panel-dark:
    backgroundColor: "{colors.dark-surface}"
    rounded: "{rounded.panel}"
    padding: "24px 20px"
---

# Design System: Pomodoro browser workspace

## Overview

This document records the browser extension and web preview in `src/App.tsx` and `src/styles.css`. The native macOS menu bar app has its own platform typography and layout; these browser measurements do not prescribe native controls.

The workspace uses the compact density and quiet hierarchy of a desktop utility. Graphite surfaces separate navigation, content, and controls. Lavender is reserved for the timer, the primary action, selection, and progress. The timer is the visual anchor; tasks and activity remain subordinate.

## Colors

The frontmatter records both themes. Runtime theme values are CSS custom properties, selected by `data-theme`. Light mode uses near-white surfaces and dark text. Dark mode uses closely spaced graphite tones and soft white text. Secondary and faint text remain separate hierarchy levels. Borders provide structure without competing with the timer.

The focus dial uses muted lavender; break mode changes only the dial to muted green. The primary button uses a deeper violet in light mode and pale lavender in dark mode. Prefer the semantic CSS variables when extending the interface.

## Typography

Inter Variable is bundled locally as WOFF2, with weights from 100–900 and automatic optical sizing. Font synthesis is disabled. The system stack is a fallback, not a second display voice.

The timer uses regular-weight tabular numerals, a tight line height, and restrained negative tracking. Its size becomes 62px on mobile and 60px in the popup; three-digit minutes use smaller variants. Page titles use weight 550, with body copy and labels mostly 400–450. Small operational metadata ranges from 9–11px; task and control text uses 11–13px. Preserve the clear distinction between the timer, page title, section title, and metadata.

## Layout

The desktop shell is at most 1280px wide, with 40px outer vertical margins, a 208px sidebar, and 36px content padding. The focus view has a 1.3:1 timer/task grid with a 20px gap. A horizontal progress strip sits beneath both panels.

At 1150px the sidebar, margins, and padding contract. At 920px the timer and tasks stack, progress wraps, and task actions remain visible. At 640px the shell fills the viewport, navigation moves to a fixed bottom bar, and content uses 20px horizontal padding. The layout supports a 320px minimum width with additional adjustments below 359px. Bottom padding keeps scrollable content clear of navigation.

The browser popup is a separate 380px-wide composition. It keeps the mode selector, 260px dial, timer controls, task selector, and workspace link in a compact vertical flow.

## Elevation & Depth

The workspace uses surface tones and one-pixel borders for depth. Main panels have no shadow. Selected segmented controls use a small `0 1px 2px #00000015` shadow. Temporary dialogs use `0 20px 80px #0005`; toasts use `0 12px 36px #0003`. These are transient layers rather than a treatment for every container.

## Shapes

The shell and primary focus panels use 12px corners. Smaller surfaces and the primary action use 8px corners, navigation and inputs use 6px, and small selection segments use 4px. The circular dial is functional timer geometry. Its 60 tick marks, thin progress arc, and leading dot provide the distinctive instrument-like detail.

## Components

The primary timer button names its current action: Start focus, Start break, Pause, or Resume. It is 40px tall on desktop and 42px on mobile. Reset and skip flank it as quieter icon buttons with accessible names and native title tooltips.

The mode selector contains three text buttons with `aria-pressed` state. Selected navigation uses a tonal fill and stronger text. Navigation has both icons and labels, including in the mobile bottom bar.

Task rows use dividing lines and a tonal fill for the focused task. Edit and delete controls appear on hover or keyboard focus on desktop and remain visible at narrower widths. Long task titles wrap in the list and truncate in the compact timer context.

Inputs use a restrained border with accent focus treatment. The selection highlight, caret, scrollbar, and keyboard focus ring are themed. Focus outlines are two pixels with an offset. Dialogs use the native dialog element; destructive history clearing has an explicit cancel action.

Motion is limited to control feedback: 140ms color changes, a 120ms press scale to 0.97, and 160ms switch/progress transitions. The authored easing is `cubic-bezier(0.23, 1, 0.32, 1)`. Reduced-motion mode removes transitions and animation. More-contrast mode strengthens secondary text and divider colors.

## Do's and Don'ts

- Do keep the timer and its current action immediately recognizable.
- Do use the existing theme variables, Inter typography, and tabular numerals.
- Do retain visible keyboard focus and accessible labels on icon controls.
- Do check popup, desktop, narrow layouts, and both themes when changing shared styles.
- Don't add gradients, ornamental imagery, or large marketing copy to this utility.
- Don't use the browser dimensions as specifications for native macOS controls.
- Don't add maker credits or attribution to product surfaces.
