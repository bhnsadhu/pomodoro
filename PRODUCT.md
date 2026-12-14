# Product

## Platform

Native macOS menu-bar application, with an optional Chromium browser companion and local web preview.

## Purpose

Pomodoro helps an individual focus on one task for a timed session, pause for breaks, and review completed sessions. No account or hosted backend is required.

## Scope

The primary deliverable is a native menu-bar Pomodoro utility, clarified by the user’s macOS menu-bar reference. The implementation includes a compact toolbar popup, full workspace, local tasks, daily goals, session history, configurable schedules, optional desktop notifications, and export. The stack was delegated: React, TypeScript, and Vite.

## Constraints

The user requested autonomous implementation, headless verification without screen control, and commits pushed to main at coherent checkpoints. The visual direction combines Linear’s graphite palette and hierarchy with Apple’s native system typography and controls. The product is named Pomodoro. The timer must survive popup closure and worker suspension. It requests no access to page contents or browsing history. Data stays in the current browser profile.

## Evidence

Timer and integration checks live alongside the source. Screenshots show the running product. No real-user adoption, retention, or productivity outcomes have been measured. The macOS app is locally signed and distributed as an app bundle. The companion is an unpacked browser build. Neither has a store listing.
