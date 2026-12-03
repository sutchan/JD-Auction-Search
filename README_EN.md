<p align="center">
  <img src="./docs/banner.png" alt="JD Auction Search Enhancer" width="100%">
</p>

# JD Auction Search Enhancer

<p align="center">
  <a href="./CHANGELOG.md"><img src="https://img.shields.io/badge/version-1.6.19-blue.svg" alt="version"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-green.svg" alt="license"></a>
  <a href="https://github.com/sutchan/JD-Auction-Search/actions/workflows/ci.yml"><img src="https://github.com/sutchan/JD-Auction-Search/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/userscript-Tampermonkey%20%7C%20Violentmonkey-orange.svg" alt="userscript">
  <img src="https://img.shields.io/badge/extension-Manifest%20V3-FF9800.svg" alt="manifest">
</p>

<p align="center">
  Keyword search for the JD auction (Paipai) list page · real-time filtering ·
  cross-page aggregation · automatic fallback · shipped as a userscript and a browser extension
</p>

<p align="center">
  <a href="./README.md">中文</a> · <a href="./CHANGELOG.md">Changelog</a> · <a href="./openspec/spec.md">Spec</a> · <a href="./openspec/tasks.md">Tasks</a> · <a href="./openspec/check_list.md">Checklist</a> · <a href="./.github/CONTRIBUTING.md">Contributing</a> · <a href="./.github/SECURITY.md">Security</a>
</p>

---

**How do I search JD auction items?** The native JD Paipai auction list
([1paipai.jd.com](https://1paipai.jd.com)) has no keyword search — you must flip through pages manually.
This project injects a search bar into the list page: type a keyword and it
**aggregates across pages and filters in real time** — phones, Huawei, GPUs,
whatever you need, found instantly without paging.

One source of truth, two artifacts: a **single-file userscript** (recommended — install once, auto-updates)
and an **MV3 browser extension** (offline-friendly, store-ready).

---

## 📑 Table of Contents

- [Preview](#preview)
- [Get Started in 3 Steps](#get-started-in-3-steps-30-seconds)
- [Core Features](#core-features)
- [Usage](#usage)
- [Installation](#installation)
- [How It Works](#how-it-works)
- [FAQ](#faq)
- [Contributing](#contributing)
- [License](#license)

---

## Preview

| Search filtering | Search history | Empty state |
|------------------|----------------|-------------|
| ![Search](./docs/screenshots/search.png) | ![History](./docs/screenshots/history.png) | ![Empty](./docs/screenshots/empty.png) |

<details>
<summary>📐 UI structure (text)</summary>

**Search filtering**

```
Search bar: [ phone_______ ] ✕  Search   128 items
Grid:       [card][card][card][card][card]   ← 5 per row, red price + gray bid badge
            [card][card][card][card][card]
            (128 aggregated, still loading…)
```

**Search history**

```
Search bar: [ __________ ] ✕  Search
Dropdown:   Search history              Clear
            • phone
            • huawei
            • gpu                ×
            • digital            ×
```

**Empty state**

```
        🔍
    No matching products
  Try another keyword, or clear search to view all
        [ Clear search ]
```

</details>

---

## Get Started in 3 Steps (30 seconds)

1. **Install**: install Tampermonkey (or Violentmonkey), then open [`releases/jd-auction-search.user.js`](./releases/jd-auction-search.user.js) so the manager takes over the install (see [Installation](#installation)).
2. **Open**: open any JD auction list page; a search bar appears at the top automatically.
3. **Search**: type a keyword (e.g. `phone`, `Huawei`); results refresh **in real time** and overlay the page; click **×** to clear and restore the original list.

That's it — no page reload, no login required.

---

## Core Features

This project fills the native gap of "search" on the JD auction (Paipai) list page, making huge catalogs instantly queryable:

- **🎯 Real-time keyword search**: filter instantly by product name, ID, category, shop, or subtitle — results appear as you type.
- **📚 Cross-page aggregation**: auto-pages through every auction page; results cover **all paginated items** — no manual paging.
- **🔍 Deep background search**: shows current results while continuing to search more pages in the background — each page is merged and the panel refreshes incrementally (hit count grows live); 20 pages per chunk, continuingly replayed until the last page (capped at 120 pages).
- **🧭 Sort-axis deep search**: auto-detects the list's sort parameter, replays the **default sort** first, then other sort values (up to 3), aggregating items only exposed under certain sort orders.
- **🛡 API fallback**: when the auction API is unavailable, automatically degrades to on-page DOM extraction so search never breaks.
- **🚦 Request budget**: replayed requests are serialized with a fixed 220 ms interval; one search is capped at 300 requests and stops with an explicit hint — no flooding the API, no risk-control blocks.
- **🕘 Search history**: persists the last 10 keywords locally, kept across reloads; supports per-item delete and clear-all.
- **➕ Loading hint**: while aggregation is incomplete, a "(N aggregated, still loading)" hint appears after the toolbar count.
- **🌐 Multi-language**: Simplified Chinese / English UI, auto-switched by browser language.
- **🕒 Auction countdown**: the auction time shows at the top of each card; a client-side singleton timer ticks down every second, with red/yellow highlights for ending/starting countdowns and "Ended"/"Started" at zero.
- **🔒 Style isolation**: the search bar uses a Shadow DOM and the result panel uses design tokens, immune to JD's page CSS.

---

## Usage

Once the JD auction list page is open, the search bar takes over with zero configuration:

| Step | Action | Effect |
|------|--------|--------|
| ① Search bar appears | Enter the auction list page, wait ~1–2 s | A search bar is injected at the top automatically |
| ② Type a keyword | Enter a product name / ID / category / shop | Results filter **in real time**, aggregated across all pages |
| ③ View results | Result panel overlays the native list | Click a card to open detail in a **new tab**; more hits stream in live as background search continues |
| ④ Search history | Focus the empty search box | Shows a **history dropdown** (per-item delete / clear-all), kept across reloads |
| ⑤ Clear search | Click **×** on the right of the search box | Native auction list restores automatically, no reload |
| ⑥ No match | Nothing matches | Panel shows a "No matching products" empty state |

> While searching, the result panel (a fixed overlay) covers the native list — the native list stays alive, so it restores instantly on clear;
> the whole flow needs **no page reload and no login**.
> Keywords match multiple fields (name / ID / category / shop) — the more specific, the more precise.

---

## Installation

### Option 1: Userscript (recommended)

1. Install a script manager: [Tampermonkey](https://www.tampermonkey.net/) (Chrome / Edge / Firefox / Safari) or Violentmonkey.
2. Open [`releases/jd-auction-search.user.js`](./releases/jd-auction-search.user.js) (or download it from a Release); the manager shows its install page — click "Install".
3. Open any `https://1paipai.jd.com/` list page and it just works.

The metadata block already declares `@updateURL` / `@downloadURL` pointing at the same file on this repository's `main` branch, so the manager can auto-update; you can always reinstall manually.

> The script runs with `@grant none` in the page context, so it can see the page's own API calls — the very prerequisite for cross-page aggregation — with no extra permissions.

### Option 2: Browser extension

- **Chrome / Edge (111+)**: open `chrome://extensions/` → enable "Developer mode" → "Load unpacked" → select this project folder (or unzip `releases/jd-auction-search-v1.6.19.zip`).
- **Firefox**: prefer the userscript above; the extension relies on `world: "MAIN"` in `content_scripts`, which is only fully honored by browsers supporting that field.

> The extension requests no `permissions` / `host_permissions`: API capture is done by a main-world bridge that observes (never rewrites) responses and posts them back — no remote code injection, no cookie access.

---

## How It Works

```mermaid
graph LR
  A[JD auction list page] --> B[Inject search bar]
  B --> C[Observe auction list API]
  C --> D[Capture request template + replay paging]
  D --> E[Aggregate pages + sort-axis deep search]
  E --> F[Real-time keyword filter]
  F --> G[Result panel renders cards]
  C -. API fails .-> H[DOM extraction fallback]
  H --> F
```

- **Zero backend**: pure front-end — no server; all data comes from the current page.
- **One interception layer, two runtimes**:
  - Userscript: `@grant none` runs in the page's main world and wraps the page's own `fetch` / `XMLHttpRequest` directly to capture a real list request as the template;
  - MV3 extension: the content script lives in an isolated world and cannot touch the page's `fetch`, so `src/platform/bridge.js` observes traffic in the main world (read-only, response untouched) and posts `{ url, template, data }` back; the content side re-validates the URL and response shape before trusting it.
- **Rate limiting & budget**: every replayed request is serialized with a fixed 220 ms interval; 20 pages per chunk, 120 pages globally, at most 300 requests per search — whichever limit hits first stops the run with a hint.
- **Graceful degradation**: automatically falls back to on-page DOM extraction when the API fails.
- **Style isolation**: the search bar uses a closed Shadow DOM; the result panel uses light DOM + design tokens to avoid JD's page CSS interference.

---

## FAQ

| Situation | Action |
|-----------|--------|
| No search bar after page load | Check the script is enabled (manager badge), confirm the host is `1paipai.jd.com`; refresh and wait 1–2 s |
| No results / API failure | Auto-degrades to on-page extraction (current page items only) |
| Only part of the catalog aggregated | You hit the budget/page cap (300 requests / 120 pages) — expected protection; a more specific keyword raises hit rate |
| Updating | Userscript: "Check for updates" in the manager, or reinstall the `.user.js`; extension: reload the folder |
| Conflicts with similar add-ons | Both wrap `fetch`; keep only one enabled when debugging |

---

## Contributing

Issues and PRs are welcome. Development conventions:

- Code style follows ESLint (`.eslintrc.json`); run `npm run lint` before committing (0 errors, 0 warnings).
- Tests: `npm test` (`node scripts/smoke.js`, a jsdom full-flow smoke test with 156 assertions covering the platform layer / interception / bridge / request budget / i18n / price / security / DOM / deep search / countdown / persistence).
- Artifact check: `npm run build:all && npm run check:userscript` (executes the built `.user.js` as a real script inside jsdom and asserts metadata, single namespace, interception hook and UI mount).
- One-shot pipeline: `npm run verify` (lint → test → build → check). CI runs exactly these commands.
- Layout: `src/platform/` is the only environment-difference layer (`adapter.js` for storage / style injection / bridge subscription, `bridge.js` for the extension only); every other module talks to `window.__JDS__` and nothing else. New modules must be registered in `manifest.json` `content_scripts` — `build.js` fails the build otherwise.

---

## License

[MIT License](./LICENSE)

---

### Keywords

JD auction search · Paipai search · JD auction item filter · userscript ·
Tampermonkey script · browser extension · Chrome extension · Edge add-on ·
Firefox add-on · cross-page aggregation search · real-time filtering ·
deep background search
