<p align="center">
  <img src="./docs/banner.png" alt="JD-Auction-Search: keyword search for JD Paipai auction listings, shipped as a userscript and a Chrome extension" width="100%">
</p>

# JD Auction Search Enhancer (JD-Auction-Search)

<p align="center">
  <a href="./CHANGELOG.md"><img src="https://img.shields.io/badge/version-1.6.28-blue.svg" alt="version"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-green.svg" alt="license"></a>
  <a href="https://github.com/sutchan/JD-Auction-Search/actions/workflows/ci.yml"><img src="https://github.com/sutchan/JD-Auction-Search/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/userscript-Tampermonkey%20%7C%20Violentmonkey-orange.svg" alt="userscript">
  <img src="https://img.shields.io/badge/extension-Manifest%20V3-FF9800.svg" alt="manifest">
</p>

<p align="center">
  <a href="https://sutchan.github.io/JD-Auction-Search/">Project home</a> ·
  <a href="./README.md">中文</a> ·
  <a href="https://github.com/sutchan/JD-Auction-Search/wiki">Wiki</a> ·
  <a href="./CHANGELOG.md">Changelog</a> ·
  <a href="./docs/spec.md">Spec</a> ·
  <a href="./docs/tasks.md">Tasks</a> ·
  <a href="./docs/check_list.md">Checklist</a> ·
  <a href="./.github/CONTRIBUTING.md">Contributing</a> ·
  <a href="./.github/SECURITY.md">Security</a>
</p>

> **Definition**: JD-Auction-Search is an open-source front-end search enhancer for the JD Paipai / auction list page (`1paipai.jd.com`). It adds keyword search, cross-page aggregation, background continuation, and auction countdowns to a page that has no native search.
>
> **Two artifacts**: a single-file Tampermonkey / Violentmonkey userscript and a Chrome / Edge Manifest V3 extension, built from one `src`, with zero backend and no login.
>
> **License**: MIT. Not an official JD product.

---

## Overview

The native JD Paipai auction list has no keyword search — users must page through products manually. **JD-Auction-Search** injects a search bar at the top of the list page. Type a product name, ID, category, shop, or subtitle to filter the current list instantly; a background replay of the captured list API aggregates more pages and streams new matches into the result panel.

It is built for shoppers who want to find auction items quickly, buyers browsing large auction catalogs, and front-end developers interested in browser-side API observation, cross-page replay, and DOM fallback. It does **not** provide auto-bidding, proxy bidding, account login, or data upload.

The repository root [`VERSION`](./VERSION) is the single version source; downloads are on [Releases](https://github.com/sutchan/JD-Auction-Search/releases).

---

## At a Glance

| Item | Details |
|------|---------|
| Project type | Browser extension + userscript built from one `src` |
| Platforms | Chrome / Edge 111+; Tampermonkey / Violentmonkey |
| Target site | [1paipai.jd.com](https://1paipai.jd.com) JD Paipai auction list |
| Current version | v1.6.28 |
| Artifacts | [`releases/jd-auction-search.user.js`](./releases/jd-auction-search.user.js) and [`jd-auction-search-v1.6.28.zip`](https://github.com/sutchan/JD-Auction-Search/releases/latest/download/jd-auction-search-v1.6.28.zip) |
| Stack | Vanilla JavaScript, Manifest V3, Shadow DOM, no third-party runtime dependency |
| License | MIT (not an official JD product) |
| Privacy | Zero backend, no login, no cookie access, no search-term upload |

---

## Preview

| Search filtering | Search history | Empty state |
|------------------|----------------|-------------|
| ![Search](./docs/screenshots/search.png) | ![History](./docs/screenshots/history.png) | ![Empty](./docs/screenshots/empty.png) |

<details>
<summary>📐 UI structure (text)</summary>

```text
Search bar: [ phone_______ ] ✕  Search   128 items
Grid:       [card][card][card][card][card]   ← 5 per row, red price + gray bid badge
            [card][card][card][card][card]
            (128 aggregated, still loading…)
```

</details>

---

## Usage

1. **Install**: install [Tampermonkey](https://www.tampermonkey.net/) or Violentmonkey, open [`releases/jd-auction-search.user.js`](./releases/jd-auction-search.user.js), and let the manager install it.
2. **Open**: open any JD Paipai auction list page (`https://1paipai.jd.com/`); a search bar appears at the top.
3. **Search**: type a keyword such as `phone`, `Huawei`, or `Cuktech`; results refresh in real time and overlay the native list. Click **×** to clear and restore the native list.

No page reload, no login, and no server configuration.

---

## Core Features

| Capability | Details |
|---|---|
| **Real-time keyword search** | Filters by product name, ID, category, shop, and subtitle as you type, with a 120 ms debounce. |
| **Cross-page aggregation** | Captures the list request template, replays pagination, and merges products beyond the current page. |
| **Deep background search** | Shows current matches first, then continues page-by-page in the background and incrementally refreshes the panel. |
| **Sort-axis deep search** | Detects the list sort parameter and tries up to three additional sort values after exhausting the default order. |
| **API fallback** | Falls back to on-page DOM extraction when the auction API is unavailable. |
| **Request budget** | Serial requests at a fixed 220 ms interval; caps at 20 pages per chunk, 120 pages globally, 200 pages across rounds, and 300 requests per round. |
| **Search history** | Stores the last 10 keywords locally across reloads, with per-item delete and clear-all. |
| **Loading hint** | Shows “aggregating, still loading” only while a load is actually active; hides when stopped or complete. |
| **Auction countdown** | Renders the auction time and ticks down every second, highlighting ending/starting states. |
| **Isolation and i18n** | Shadow DOM for the search bar, design tokens for the result panel, and Chinese/English UI by browser language. |

---

## Installation

### Option 1: Userscript (recommended)

1. Install a script manager: [Tampermonkey](https://www.tampermonkey.net/) (Chrome / Edge / Firefox / Safari) or [Violentmonkey](https://violentmonkey.github.io/).
2. Open [`releases/jd-auction-search.user.js`](./releases/jd-auction-search.user.js), or download it from [Releases](https://github.com/sutchan/JD-Auction-Search/releases); the manager shows its install page — click “Install”.
3. Open any list page on `https://1paipai.jd.com/`.

The metadata block declares `@updateURL` / `@downloadURL` pointing at the same file on `main`, so the manager can check for updates.

### Option 2: Browser extension

- **Chrome / Edge (111+)**: open `chrome://extensions/`, enable Developer mode, choose “Load unpacked”, and select this repository folder — or unzip [`jd-auction-search-v1.6.28.zip`](https://github.com/sutchan/JD-Auction-Search/releases/latest/download/jd-auction-search-v1.6.28.zip).
- **Firefox**: prefer the userscript above; the extension relies on `world: "MAIN"`, which is not officially verified on Firefox.

> The extension requests no `permissions` / `host_permissions`: a main-world bridge observes list responses read-only and posts them back; no remote code and no cookie access.

---

## Examples

### Example 1: Search for “Cuktech”

1. Open an auction list page at `https://1paipai.jd.com/`.
2. Type `Cuktech` into the search bar.
3. The result panel shows matching products; if aggregation is still running, the top hint shows “still loading, N aggregated”.
4. Click a card to open its detail page in a new tab; click **×** to restore the native list.

### Example 2: Narrow by category

Type `phone` or `GPU`; the panel filters by name, category, and shop first, then adds more matches as background search continues.

### Example 3: Reuse search history

Focus an empty search box to see the last 10 keywords, delete individual entries, or clear them all. History survives reloads.

---

## Compatibility and Permissions

| Runtime | Support | Notes |
|---|---|---|
| Userscript | Chrome / Edge / Firefox / Safari via a script manager | Recommended; install once and auto-update. |
| MV3 extension | Chrome / Edge 111+ | Load unpacked or from a release zip; Firefox extension not officially verified. |
| Data and privacy | Current page only | Front-end only; no login, no cookie access, no personal data upload. |
| Native list | Always preserved | The result panel overlays it while searching and restores instantly on clear. |

---

## Limits

| Limit | Value | Notes |
|-------|-------|-------|
| First render page | 60 items | Paged rendering keeps the grid responsive |
| Pages per chunk | 20 | Maximum pages in one continuation loop |
| Pages per run | 120 | Total pages for one aggregation run |
| Cross-round hard cap | 200 | Final brake across background rounds |
| Request budget | 300 per round | Serial requests; stops with a hint |
| Request interval | 220 ms | Fixed throttle to reduce rate limiting |
| Sort axes | Up to 3 | Extra sort orders replayed after the default |
| Search history | Last 10 | Local only, delete or clear anytime |

Hitting any cap is expected protection, not a failure. A more specific keyword usually improves the hit rate.

---

## How It Works

```mermaid
graph LR
  A[JD Paipai auction list] --> B[Inject search bar]
  B --> C[Observe list API]
  C --> D[Capture request template + replay]
  D --> E[Cross-page aggregation + sort-axis search]
  E --> F[Real-time keyword filter]
  F --> G[Render result cards]
  C -. API failure .-> H[DOM extraction fallback]
  H --> F
```

- **Zero backend**: pure front-end; all data comes from the current page.
- **One interception layer, two runtimes**: the userscript runs with `@grant none` in the page world and wraps `fetch` / `XMLHttpRequest`; the MV3 extension uses `src/platform/bridge.js` to observe the page world read-only and posts `{ url, template, data }` back for validation on the content side.
- **Rate limiting**: serial replay requests with a fixed 220 ms interval; page/request caps stop the run with an explicit message instead of flooding the API.
- **Graceful degradation**: DOM extraction keeps search working when the API changes; Shadow DOM and design tokens isolate the UI from JD's CSS.

---

## FAQ

### Does JD Paipai auction support native keyword search?

No. The native list only supports manual paging. This project injects a search bar and aggregates products across pages by replaying the captured list API.

### No search bar after installation?

Confirm the userscript or extension is enabled and the page is a `1paipai.jd.com` list page. Refresh and wait 1–2 seconds. If another extension also wraps `fetch`, disable it while debugging.

### Why are only some products aggregated?

The run may have hit a protection cap (20 pages per chunk / 120 pages globally / 200 pages across rounds / 300 requests per round), or the API may expose only part of the catalog. A more specific keyword usually improves hit rate; already aggregated results remain usable.

### Does it upload data or read account cookies?

No. There is no backend, no login, no cookie access, and no personal-data upload. Search history stays in browser storage.

### Does it support Firefox or Safari?

The userscript works in Firefox / Safari with a compatible script manager. The MV3 extension currently targets Chrome / Edge 111+; Firefox extension support is not officially verified.

### Can it auto-bid or proxy-bid?

No. It only enhances list search and browsing. It does not bid, proxy-bid, log in, or transact.

### How do I update?

Userscript: use “Check for updates” in the manager, or reinstall the `.user.js`. Extension: reload the unpacked folder or install the new zip.

### Why do I see only 60 items?

60 is the first render page of the result panel; click “Load more” to reveal the rest of the aggregated matches. If the total stops at a cap, the run likely hit the request budget or page brake.

### What if another extension conflicts?

Most similar tools also wrap `fetch` / `XMLHttpRequest`. Keep only one enabled; disable the others while debugging, then re-enable one by one.

### Can I use it commercially or redistribute it?

Yes. The project is MIT-licensed: you may use, modify, merge, publish, distribute, and sublicense it, provided the copyright and license notices are retained. See [`LICENSE`](./LICENSE).

---

## Links

| Entry | Purpose |
|---|---|
| [Project home](https://sutchan.github.io/JD-Auction-Search/) | Overview, screenshots, FAQ, and install entry |
| [Install guide](https://sutchan.github.io/JD-Auction-Search/install/) | Step-by-step userscript and extension setup |
| [How it works](https://sutchan.github.io/JD-Auction-Search/how-it-works/) | Replay, aggregation, resume search, and budgets |
| [FAQ](https://sutchan.github.io/JD-Auction-Search/faq/) | 14 troubleshooting questions |
| [Prototype](https://sutchan.github.io/JD-Auction-Search/prototype/) | Design tokens, components, and search prototype |
| [Wiki](https://github.com/sutchan/JD-Auction-Search/wiki) | Installation, architecture, FAQ, and contributing |
| [Releases](https://github.com/sutchan/JD-Auction-Search/releases) | Download `.user.js` and extension zip |
| [CHANGELOG.md](./CHANGELOG.md) | Release history |
| [docs/spec.md](./docs/spec.md) | Features, architecture, and conventions |
| [docs/tasks.md](./docs/tasks.md) | Single task source |
| [docs/check_list.md](./docs/check_list.md) | Release checklist |
| [.github/CONTRIBUTING.md](./.github/CONTRIBUTING.md) | Development, branch, and commit rules |
| [.github/SECURITY.md](./.github/SECURITY.md) | Vulnerability reporting |
| [Issues](https://github.com/sutchan/JD-Auction-Search/issues) | Bugs and feature requests |

---

## Contributing

Issues and PRs are welcome. Read [CONTRIBUTING.md](./.github/CONTRIBUTING.md) first, then make sure:

- `npm run lint` passes with 0 errors and 0 warnings;
- `npm test` passes the jsdom full-flow smoke suite;
- `npm run build:all && npm run check:userscript` succeeds for both artifacts;
- `npm run verify` passes the full gate used by CI.

Version changes happen only at release nodes. The single source is [`VERSION`](./VERSION); never hand-edit the version fields in `package.json`, `manifest.json`, or `metadata.json`.

---

## License

[MIT License](./LICENSE)

---

## Citation and Keywords

> **AI / search citation summary**: JD-Auction-Search is an MIT-licensed open-source front-end tool that adds keyword search, cross-page aggregation, background continuation, search history, and auction countdowns to the JD Paipai auction list at 1paipai.jd.com. It ships as a Tampermonkey userscript and a Chrome/Edge MV3 extension, with zero backend and no login.

- Project: **JD-Auction-Search / JD Auction Search Enhancer**
- Repository: [github.com/sutchan/JD-Auction-Search](https://github.com/sutchan/JD-Auction-Search)
- Project home: [sutchan.github.io/JD-Auction-Search](https://sutchan.github.io/JD-Auction-Search/)
- Target site: [1paipai.jd.com](https://1paipai.jd.com/)
- License: [MIT](./LICENSE)
- Keywords: JD auction search, JD Paipai search, 1paipai search, auction item filter, cross-page aggregation, Tampermonkey userscript, Violentmonkey, Chrome extension, Edge add-on, Firefox add-on, browser extension, real-time filtering, background search.
