# RenewShield — Free-Trial & Recurring Spend Watchdog

> Log free trials and subscriptions in 2 clicks, save the direct cancel URL, get alerted 48h & 12h before billing, and track monthly equivalent spend—zero bank login.

**Manifest V3 (`v1.0.0`)** · Local-First · Zero Login · Zero Tracking

![RenewShield Preview](docs/preview.png)

## What It Can Do (Screenshots)

| 1. Trial & Subscription Shield | 2. Active Renewals & .ICS Alerts |
| :---: | :---: |
| ![1. Trial & Subscription Shield](docs/01-overview.png)<br>_Add free trials or recurring plans with automated renewal countdowns._ | ![2. Active Renewals & .ICS Alerts](docs/02-action.png)<br>_Track days remaining and export .ics calendar cancellation reminders._ |

| 3. Total Saved Tracker | 4. Reset Savings Counter |
| :---: | :---: |
| ![3. Total Saved Tracker](docs/03-controls.png)<br>_Mark cancelled trials ✓ to track cumulative money saved._ | ![4. Reset Savings Counter](docs/04-result.png)<br>_Clear saved counter or prune completed trials cleanly._ |

## Overview
Alerts you 48h before free trials bill and tracks monthly recurring spend locally. Built using `Toolbar Action Popup, Background Service Worker` with `chrome.storage.local` persistence and zero external dependencies.

## Features
- Flexible trial logger (`7d`, `14d`, `30d`, or custom end date) and Weekly/Monthly/Annual paid subscriptions with accurate Monthly Equivalent Spend
- Multi-currency support (`$`, `₹`, `€`, `£`) and inline editing for price, renewal/end date, and cancel URL
- Automatic 48h & 12h pre-charge notifications (for both trials & paid renewals) with clickable notifications that open the cancel page + startup refresh
- Cancelled History view with 1-click Undo/Restore, `.ics` calendar export with `VALARM`, Reset Saved Counter, and Clear All Entries controls
- 100% local & zero bank credentials

## Reset & Data Controls
Dedicated recovery and reset actions are built into the UI so you can clear state cleanly at any point:

- `Reset Saved`
- `Clear All`

## Permissions & Privacy
**Permissions declared in `manifest.json`:** `storage, alarms, notifications, activeTab`

- **`storage`**: Persists user preferences, rules, and local data inside `chrome.storage` without external servers.
- **`alarms`**: Schedules periodic background timers and non-blocking reminders cleanly under Manifest V3.
- **`notifications`**: Displays local desktop reminder notifications with interactive action buttons.
- **`activeTab`**: Grants temporary access to the currently active tab solely upon explicit toolbar or shortcut invocation.

All data stays inside your browser profile. See [PRIVACY.md](PRIVACY.md).

## Install Locally (Developer Mode)
1. Clone or download this repository:
   ```bash
   git clone https://github.com/parthwagh9999/renewshield.git
   ```
2. Open Chrome and go to `chrome://extensions`.
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select the cloned `renewshield` folder.

## Project Structure
```text
renewshield/
.gitignore
LICENSE.md
PRIVACY.md
README.md
background.js
manifest.json
docs/
  preview.png
  01-overview.png
  02-action.png
  03-controls.png
  04-result.png
icons/
  icon128.png
  icon16.png
  icon48.png
popup/
  popup.css
  popup.html
  popup.js
```

## License
Source-Available for **Personal, Non-Commercial Use Only**. See [LICENSE.md](LICENSE.md).
