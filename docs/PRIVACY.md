# pomo privacy

pomo is a local Pomodoro timer. It has no account system, backend, analytics, advertising, or tracking SDKs.

## Native macOS app

The app stores your timer state, tasks, preferences, and completed focus sessions in your macOS user preferences, under the `com.bhanusadhu.pomo` app domain. The saved workspace uses the key `pomo.native.workspace.v1`. A completed session includes its task title, duration, and start and completion times.

The app does not upload this data or sync it to other devices. It does not read your browsing history, inspect other apps, or request Accessibility or Screen Recording permission.

Optional notifications use macOS local notifications. Permission is requested only when you enable notifications in pomo. The operating system controls where alerts appear. Launch at login is also optional and changes only when you choose it in the app; building or copying the app does not register a login item.

Export opens a save dialog and writes a JSON copy to the location you choose. It does not upload the file. Clearing history removes completed sessions while keeping tasks and preferences. Removing the app bundle does not automatically erase its saved macOS preferences.

## Browser companion

The Chrome extension stores its own timer, tasks, preferences, and history in `chrome.storage.local`. The browser preview uses `localStorage` for its own origin. Both keep their data locally, without Chrome Sync or a server.

The extension does not read page contents, browsing history, or the URLs you visit. It does not inject scripts into websites.

Its permissions are:

- **Storage** to save the workspace locally.
- **Alarms** to schedule timer transitions and update the toolbar badge.
- **Notifications**, only if you allow them, to display completion alerts.

The browser version can export a JSON copy to your device. You can delete individual tasks, clear completed tasks, and clear session history. Removing the extension deletes its extension data. Clearing site data deletes the preview's local data.

## Separate workspaces

The macOS app, Chrome extension, and browser preview each have separate storage. They do not share or sync tasks, settings, or history. There is no server backup or import flow.

## External links

Opening the repository or another external link leaves pomo and is subject to the destination's privacy practices.
