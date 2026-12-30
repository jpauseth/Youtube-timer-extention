
# YouSleep

YouSleep is a lightweight browser extension for Microsoft Edge
that allows users to fall asleep while watching YouTube videos
without having new videos continue to play.

The extension provides a configurable sleep timer with an optional
gradual volume reduction before playback is automatically paused.

## Features

- Countdown-based sleep timer.
- Clock-based sleep timer.
- Automatic video pause when the timer expires.
- Optional linear volume reduction during the final 10 minutes.
- Support for video navigation and playlist playback.
- Restoration of the original volume when the timer expires
  or is cancelled.
- Persistent countdown while the popup is closed.
- Automatic light and dark mode based on YouTube's appearance.

## Installation

### Manual installation

1. Download or clone this repository.
2. Open Microsoft Edge.
3. Navigate to `edge://extensions`.
4. Enable Developer mode.
5. Select Load unpacked.
6. Select the folder containing `manifest.json`.

## Usage

1. Open a YouTube video.
2. Open the YouSleep extension.
3. Select Countdown or Time.
4. Enter the desired duration or clock time.
5. Optionally enable volume fading.
6. Select Start timer.

The popup can be closed while the timer is running.
Reopening it displays the remaining time.

## Architecture

YouSleep uses Manifest V3 and separates user interaction,
timer scheduling and video manipulation into independent
components.

| File | Responsibility |
| --- | --- |
| manifest.json | Extension configuration and permissions |
| popup.html | User interface structure |
| popup.css | Styling and theme management |
| popup.js | User interaction and countdown display |
| background.js | Alarm scheduling and session state |
| content.js | Video control and volume fading |

The popup communicates with the background service worker
through the browser messaging API.

The background service worker uses the alarms API to schedule
timer expiration and session storage to preserve fade state
during navigation.

The content script interacts with YouTube's HTML video element
and applies gradual volume changes based on absolute timestamps.

## Technologies

- JavaScript
- HTML5
- CSS3
- WebExtensions API
- Manifest V3
- Browser Alarms API
- Browser Storage API

No external runtime dependencies are required.

## Privacy

YouSleep operates locally within the browser.

The extension does not transmit browsing history, account
information or video information to external servers.

Temporary timer and volume settings are stored using the
browser's session storage.

There are no analytics or tracking services.

## Testing

Automated tests verify timer scheduling, fade configuration,
timer cancellation and expiration handling using mocked
browser APIs.

Run the tests using Node.js:

```bash
node --test tests/background.test.mjs
```

## Known limitations

- The extension is designed specifically for YouTube.
- Timers are not guaranteed to survive a browser restart.
- Browser scheduling may delay timer execution.
- Changes to YouTube's video player may require future updates.

## Author

Developed by Philip Auseth as a personal software development
portfolio project.

## Disclaimer

YouSleep is an independent third-party browser extension.
It is not affiliated with, endorsed by or sponsored by
YouTube, Google or Microsoft.
