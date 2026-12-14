# Pomodoro privacy

[Pomodoro](https://pomodoro.bhanusadhu.com) keeps your tasks and focus history in your browser. There are no accounts, ads or analytics.

## What your browser saves

The timer uses local storage to remember your current session, tasks, completed sessions, settings, selected landscape and volume. Tabs in the same browser profile share the timer. There is no server backup or sync between devices.

Pomodoro keeps up to 100 tasks and the latest 2,000 completed focus sessions. Activity shows the 30 most recent sessions. Each record includes the task title if selected, the start and completion times and the focus duration.

## What goes over the network

Your browser requests the site, fonts, icons and landscapes from Vercel. The timer runs locally. Pomodoro never uploads your task list or session history, and sharing the website link does not include your personal data.

Soundscapes use Web Audio to create sounds on your device. If you turn on desktop notifications in Settings, your browser asks for permission to show completion alerts.

## Export or remove your data

* **Export data** in Settings downloads a JSON file containing your timer state, tasks, settings and history. Anyone with the file can read its contents. Pomodoro cannot import it yet.
* **Clear history** in Settings removes completed sessions after you confirm. Your tasks and settings stay in place.
* **Delete a task** in Tasks to remove it from the list. Completed sessions retain the task title until you clear history.
* **Clear site data** in your browser to erase all records and preferences for this site. Any files you already downloaded stay on your device.
