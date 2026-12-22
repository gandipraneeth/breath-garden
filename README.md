<div align="center">

<img src="./assets/banner.svg" alt="Breath Garden — a 60-second breathing reset" width="100%" />

# 🌱 Breath Garden

### A 60-second breathing reset, right in your browser.

[![License: MIT](https://img.shields.io/badge/License-MIT-22D3EE?style=for-the-badge)](./LICENSE)
![No dependencies](https://img.shields.io/badge/Dependencies-0-818CF8?style=for-the-badge)
![Works offline](https://img.shields.io/badge/Works-Offline-34D399?style=for-the-badge)
![Vanilla JS](https://img.shields.io/badge/Built_with-Vanilla_JS-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)

</div>

![Breath Garden preview](assets/preview.png)

---

## 🌿 What is Breath Garden?

Breath Garden is a tiny, calm web app that guides you through a short breathing session. Pick a pattern, press start, and follow the circle as it grows and softens. One quiet minute can be enough to reset a busy mind.

No sign-up. No tracking. No downloads. Just open the page and breathe.

**▶️ Try it live: [gandipraneeth.github.io/breath-garden](https://gandipraneeth.github.io/breath-garden/)**

## ✨ Features

- 🫁 **Three breathing patterns**
  - **Box** — 4-4-4-4, even and steady for focus
  - **Calm** — 4-2-6, a longer exhale to unwind
  - **Sleep** — 4-7-8, slow breathing to ease toward rest
- ⭕ **Animated breathing circle** that expands and contracts with each phase, with a live phase countdown
- ⏱️ **1, 3, or 5 minute sessions** with a progress ring, progress bar, and completed-cycles counter
- ▶️ **Start / Pause / Reset**, plus **spacebar** to start and pause
- 🔔 **Optional soft tones** on each phase change, generated live with WebAudio (no audio files)
- 📈 **Session streaks** — completed sessions and your current/longest day streak, saved privately in your browser
- ♿ **Accessible by design** — labelled controls, live phase announcements, keyboard support, and gentler animation when your system prefers reduced motion
- 📱 **Responsive glass-card UI** that works on phones and desktops

## 🚀 How to run

Breath Garden is a pure static site with zero dependencies:

1. Clone or download this repository.
2. Open `index.html` in any modern browser.

That's it — it works offline, straight from the file. You can also drop the folder on any static host (GitHub Pages, Netlify, a plain web server) to share it.

## 📲 Install as an app (PWA)

Breath Garden is a Progressive Web App. When it's served over HTTPS (for example from GitHub Pages):

- **Android / Chrome:** tap **Install app** in the session card (or the browser's install prompt) to add it to your home screen. It opens full-screen and works offline.
- **iPhone / Safari:** tap Share → **Add to Home Screen**.
- A service worker (`sw.js`) caches the app shell, so after the first visit the app loads instantly with no connection.

### Google Play (Trusted Web Activity)

The PWA is packaged for Google Play as a Trusted Web Activity (TWA). Store copy, icons, a feature graphic, and screenshots live in [`store/`](./store/listing.md). In short: deploy to GitHub Pages, generate the Android package with Bubblewrap or PWABuilder, publish `assetlinks.json` for Digital Asset Links, and submit with the listing in `store/listing.md`.

Privacy: see [privacy.html](./privacy.html) — no accounts, no tracking; stats stay on your device.

## 🌐 Compatibility

Breath Garden is built to work on any phone, tablet, or computer with a modern browser — no downloads, plugins, or external assets required.

- **Browsers:** current Chrome, Edge, Firefox, Safari (macOS and iOS), and Samsung Internet. The app uses only long-supported web standards, with fallbacks for older engines (for example `vh` units under `dvh`, a solid card color under the glass blur, and prefixed WebAudio on Safari).
- **Responsive range:** layouts are tested from 320 px wide phones (small Android phones, iPhone SE) through tablets to 1920 px desktops, including landscape phones. Tap targets are at least 44 px, text stays readable without pinch-zooming, and the layout respects notched-screen safe areas.
- **Motion & input:** if your system prefers reduced motion, the breathing circle moves much more gently. Everything works by touch, mouse, or keyboard (Tab to move, Space to start/pause).
- **Install on iPhone/iPad:** Safari doesn't show an automatic install prompt. Open the app, tap **Share**, then **Add to Home Screen** — the app shows this hint on iOS devices that haven't installed it yet.
- **Install on Android/desktop:** use the **Install app** button in the session card (Chrome/Edge/Samsung Internet), or your browser's install menu.

## 🧠 How it works

The code is split so the breathing math can be tested on its own:

| File | Role |
| :--- | :--- |
| `core.js` | Pure logic: patterns, phase-at-time calculation, circle scaling, session progress, and streak helpers. Runs in the browser and in Node. |
| `app.js` | Browser UI: animation loop, controls, WebAudio tones, and `localStorage` stats. |
| `index.html` + `styles.css` | The page and its dark, glassy garden styling. System fonts only — no CDNs, no web fonts. |
| `manifest.webmanifest` + `sw.js` + `icons/` | PWA install metadata, offline service worker (network-first pages, stale-while-revalidate assets), and app icons. |
| `scripts/stamp-sw.mjs` | Stamps the service-worker cache version from a content hash of the app files — run it after changing any app file so updates never get stuck behind a stale cache. |
| `privacy.html` | Privacy policy page (also used as the Play Store privacy URL). |
| `store/` | Google Play listing copy, feature graphic, store icon, and screenshots. |
| `test/core.test.js` | Unit tests for the core logic, using Node's built-in test runner. |

Each frame, the UI asks `core.phaseAt(pattern, elapsedSeconds)` which phase you're in, how long is left in it, and how large the circle should be. Inhale eases the circle open, exhale eases it closed, and holds keep it steady. When a session finishes, your streak is updated in `localStorage` — nothing ever leaves your device.

### Run the tests

```bash
node --test
```

## 📸 Screenshots

Phone screenshots of the app are in [`store/screenshots/`](./store/screenshots/).

## 🛠️ Built with

HTML · CSS · Vanilla JavaScript · WebAudio · `localStorage` · Node's built-in test runner

## 📄 License

Released under the [MIT License](./LICENSE). Copyright © 2026 Praneeth Gandi.

You are free to use, copy, modify, and share this project — a link back is always appreciated. 🌱

Built by [Praneeth Gandi](https://github.com/gandipraneeth).
