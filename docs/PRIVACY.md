# Still privacy

Still is a local Pomodoro timer. It does not require an account and has no backend, analytics, advertising, or tracking SDKs.

## What stays on your device

Your tasks, selected task, timer state, preferences, and completed focus sessions are stored in the browser. Completed sessions include the task title, session duration, and start and completion times. The extension uses `chrome.storage.local`. The browser preview uses `localStorage` for its own origin.

Nothing is uploaded or synced between devices. The extension does not read page contents, browsing history, or the URLs you visit. It does not inject scripts into websites.

## Permissions

- **Storage** saves your timer, tasks, settings, and session history locally.
- **Alarms** schedules the next timer transition and refreshes the toolbar badge while a timer runs.
- **Notifications**, if you choose to allow them, displays a notification when a session ends. The operating system may show these on its notification surfaces. You can turn them off in Still or browser settings.

## Your controls

You can download your tasks, settings, and history as a JSON file. Exports are saved to your device; Still does not upload them. You can delete individual tasks and clear completed tasks. Clearing session history removes the saved focus records and their task titles. Removing the extension deletes its local extension data. Clearing site data deletes the browser preview's separate local data.

The browser preview and the installed extension have separate storage. Reinstalling the extension or clearing browser data can erase your history. Still does not keep a backup on a server.

## External links

Opening the repository or another external link leaves Still and is subject to the destination's privacy practices.
