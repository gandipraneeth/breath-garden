# Google Play listing prep — Breath Garden

> Prepared for a Trusted Web Activity (TWA) release of the Breath Garden PWA.
> Live at https://gandipraneeth.github.io/breath-garden/ (GitHub Pages).

## App title (≤30 chars)

`Breath Garden: Breathing` (24 chars)

## Short description (≤80 chars)

`A calm 60-second breathing reset with Box, Calm & Sleep patterns.` (66 chars)

## Full description (≤4000 chars)

One quiet minute is enough to feel different.

Breath Garden is a tiny, calm breathing app. Pick a pattern, press start, and follow the circle as it grows and softens. No sign-up, no ads, no tracking — just open it and breathe.

**Three breathing patterns**
• Box (4-4-4-4) — even and steady, for focus
• Calm (4-2-6) — a longer exhale to unwind
• Sleep (4-7-8) — slow breathing to ease toward rest

**Made to be gentle**
• 1, 3, or 5 minute sessions with a progress ring and cycle counter
• An animated breathing circle with a live phase countdown
• Optional soft tones on each phase change, generated on your device
• Gentler animation when your system prefers reduced motion
• Keyboard and screen-reader friendly

**Private by design**
Your completed sessions and day streaks are saved only on your device. Nothing is uploaded, there are no accounts, and the app works fully offline after the first load.

Whether you need a reset between meetings, a calmer commute, or an easier slide into sleep, Breath Garden keeps it simple: breathe in, breathe out, begin again.

## Category & tags

- Category: **Health & Fitness**
- Tags: breathing, meditation, relaxation, mindfulness, sleep

## Content rating questionnaire (expected answers)

- Violence, sexual content, profanity, gambling, controlled substances: **None**
- User-generated content / user interaction: **None** (no accounts, no sharing)
- Shares location: **No**
- Digital purchases: **No**
- Expected rating: **Everyone**

## Data safety form (expected answers)

- Does your app collect or share any of the required user data types? **No**
- Data collected: **None** — session/streak stats are stored only in on-device `localStorage` and never transmitted
- Data shared: **None**
- Encryption in transit: N/A (no data leaves the device); the web app itself is served over HTTPS
- Users can request data deletion: **Yes, in-app by clearing site/app storage** (no server-side data exists)

## Target audience

- Target age group: **18+** (general audience; safe for all ages, no data collection)
- Appeals to children: **No** (not designed for children; no child-directed content or ads)

## Privacy policy URL

`https://gandipraneeth.github.io/breath-garden/privacy.html`

## TWA packaging notes

1. Deploy the PWA to GitHub Pages (HTTPS) and confirm the manifest + service worker pass Chrome's installability checks.
2. Generate the Android package with Bubblewrap (`bubblewrap init --manifest https://gandipraneeth.github.io/breath-garden/manifest.webmanifest`) or PWABuilder.
3. Publish the generated `assetlinks.json` at `https://<host>/.well-known/assetlinks.json` with the release signing key fingerprint (Digital Asset Links) so the TWA opens without a browser bar.
4. Assets in this folder: `icon-512.png` (store icon), `feature-graphic.png` (1024×500), `screenshots/` (phone screenshots).
5. A Google Play developer account ($25 one-time) is required to submit.
