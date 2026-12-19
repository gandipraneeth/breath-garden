<div align="center">

<img src="./assets/banner.svg" alt="Breath Garden — a 60-second breathing reset" width="100%" />

# 🌱 Breath Garden

### A 60-second breathing reset, right in your browser.

[![License: MIT](https://img.shields.io/badge/License-MIT-22D3EE?style=for-the-badge)](./LICENSE)
![No dependencies](https://img.shields.io/badge/Dependencies-0-818CF8?style=for-the-badge)
![Works offline](https://img.shields.io/badge/Works-Offline-34D399?style=for-the-badge)
![Vanilla JS](https://img.shields.io/badge/Built_with-Vanilla_JS-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)

</div>

---

## 🌿 What is Breath Garden?

Breath Garden is a tiny, calm web app that guides you through a short breathing session. Pick a pattern, press start, and follow the circle as it grows and softens. One quiet minute can be enough to reset a busy mind.

No sign-up. No tracking. No downloads. Just open the page and breathe.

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

## 🧠 How it works

The code is split so the breathing math can be tested on its own:

| File | Role |
| :--- | :--- |
| `core.js` | Pure logic: patterns, phase-at-time calculation, circle scaling, session progress, and streak helpers. Runs in the browser and in Node. |
| `app.js` | Browser UI: animation loop, controls, WebAudio tones, and `localStorage` stats. |
| `index.html` + `styles.css` | The page and its dark, glassy garden styling. System fonts only — no CDNs, no web fonts. |
| `test/core.test.js` | Unit tests for the core logic, using Node's built-in test runner. |

Each frame, the UI asks `core.phaseAt(pattern, elapsedSeconds)` which phase you're in, how long is left in it, and how large the circle should be. Inhale eases the circle open, exhale eases it closed, and holds keep it steady. When a session finishes, your streak is updated in `localStorage` — nothing ever leaves your device.

### Run the tests

```bash
node --test
```

## 📸 Screenshot

> _Screenshot placeholder: add a screenshot of the app here (for example `assets/screenshot.png`) once you deploy it, then replace this note with the image._

## 🛠️ Built with

HTML · CSS · Vanilla JavaScript · WebAudio · `localStorage` · Node's built-in test runner

## 📄 License

Released under the [MIT License](./LICENSE). Copyright © 2026 gandipraneeth.

You are free to use, copy, modify, and share this project — a link back is always appreciated. 🌱
