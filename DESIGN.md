# Pomodoro

The clock is the focal point. A landscape fills the screen behind it. Keep the controls close to the time so starting or pausing a session takes one gesture.

## Identity

Use the full name Pomodoro. The Alpenglow mark combines a snowy ridge with a sun in `#ff9b6a`. On a light surface, give the mark a dark sky in `#182738`. Use the transparent mark over the scenery.

The [master drawing](src/peak.svg) supplies the header, icons and sharing artwork. After changing it, run `npm run art` with Chromium installed. Check that the sun remains distinct at 16 pixels and the timer and name both fit a square crop of the preview.

## Screen

* Set the clock in Inter with equal digit widths. Center the colon optically so the time stays still as it changes.
* Keep the main action in a solid white pill. Reset and Skip sit in quieter circles on either side.
* Keep the scene switcher and sound controls at opposite corners. The arrows stay put as the landscape name changes.
* Use dark shading over bright snow and forest mist. Light and dark themes change the panels while the landscape stays visible.
* On phones, use icons with accessible names for panel controls. Check that the full name and the longest duration fit at 320 pixels.

## Motion and access

When a session is running, fade secondary controls after a short pause. Keep Pause visible. Restore the controls on touch, keyboard input or pointer movement. Honor reduced motion preferences.

Dialogs keep keyboard focus inside until dismissed. Escape closes a dialog and returns focus to the control that opened it.
