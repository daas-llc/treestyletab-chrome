# Tree Style Tab for Chrome (MV3)

A maintainable **Google Chrome Manifest V3** port of [Tree Style Tab (TST)](https://github.com/piroor/treestyletab) v4.5.1, keeping core modules structurally aligned with upstream TST while isolating Chrome MV3 API adapters and Service Worker persistence inside `webextensions/compat/`.

> **Upstream Credit & Gratitude:** This project is a Chrome MV3 port created with deep gratitude for [piroor/treestyletab](https://github.com/piroor/treestyletab) and its author **YUKI "Piro" Hiroshi**. All credit for the original design, UX, and core tree-tab architecture belongs to upstream Tree Style Tab.
>
> **AI-Assisted Development:** This Chrome MV3 port (including the compatibility layer, Service Worker migration, icon/SVG build tooling, automated tests, and documentation) was developed with AI assistance.

## Documentation

- [CONTRIBUTING.md](./CONTRIBUTING.md) — Engineering best practices, human & AI agent guidelines, and commit/PR format
- [SECURITY.md](./SECURITY.md) — Vulnerability reporting policy and report template
- [PRIVACY.md](./PRIVACY.md) — Local-only data handling, Chrome Sync, and Incognito protections
- [CHROMEWEBSTORE.md](./CHROMEWEBSTORE.md) — Store listing metadata, permission justifications, and pre-publish tracker

## License

- This repository's original Chrome MV3 port contributions are licensed under the **MIT License** — see [LICENSE](./LICENSE).
- Files copied or derived from upstream [Tree Style Tab](https://github.com/piroor/treestyletab) and third-party submodules retain their original per-file licenses (MPL 2.0 by default; some files MPL 1.1, MIT, or PSFL) — see [COPYING.txt](./COPYING.txt) and `licenses/`.

## Features Preserved

- Full tree tab hierarchy (child, sibling, next-sibling, independent tab creation, automatic opener tracking)
- Collapse/expand subtrees, twisty arrows, descendant counters, drag-and-drop reparenting/reordering/detaching to new windows
- Built-in in-DOM `MenuUI` tab & new-tab-button context menu (Reload/Mute/Pin/Duplicate/Unload/Bookmark/Close Tree, Undo Close Tab, Share QR Code, Add to Reading List, Native Tab Group actions)
- **Website Favicons** via Chrome's native MV3 Favicon API (`"favicon"` permission, `/_favicon/`) with zero CORS errors
- **Chrome Native Tab Groups** (`chrome.tabGroups`) synchronization
- **Successor Tab Emulation** on active tab close (`background/successor-tab.js`)
- **Service Worker & Browser Restart Tree Recovery** via `compat/sessions-store.js` (`chrome.storage.session` + undo-close tombstone cache + debounced `chrome.storage.local` restart snapshot; Incognito tabs are never persisted)
- **Opt-in Tab Preview Tooltips** via LRU `captureVisibleTab` cache (`background/tab-preview-cache.js`; disabled by default, skips Incognito tabs)
- Default **Proton** theme matching Firefox TST, plus `nova`, `photon`, `sidebar`, `highcontrast`, dark mode, and custom CSS rules (CodeMirror)
- Options page, bookmark tree, group tabs, send-tab sync, and external extension API

## Screenshots

Store-ready screenshots (1280×800 PNG) are kept in `store-assets/` (excluded from release zips):

- `store-assets/01-side-panel-tree.png` — Vertical tab tree with Chrome Native Tab Groups
- `store-assets/02-context-menu.png` — In-DOM tab context menu with tree actions
- `store-assets/03-dark-mode.png` — Dark mode integration
- `store-assets/04-options-page.png` — Options and customization page

## Build

Requirements: `git`, `node` (>= 26), `npm`, `jq`, `zip`, `make`.

```bash
# Build both unpacked directory (dist/chrome/) and Chrome Web Store package (treestyletab-chrome.zip)
make

# Individual targets
make chrome      # Unpacked extension in dist/chrome/
make zip         # Packaged treestyletab-chrome.zip
make lint        # ESLint + JSONLint
make knip        # Unused export/dependency analysis
make test-unit   # Node.js unit tests (no browser required)
```

## Install Unpacked in Google Chrome

1. Run `make chrome` (or `make`).
2. Open `chrome://extensions`.
3. Enable **Developer mode** (top right).
4. Click **Load unpacked** and select `dist/chrome/`.

## Side Panel Position & Width

- **Move to the left side:** Open `chrome://settings/appearance` → **Side panel** → choose **Show on left**.
- **Minimum width:** Google Chrome enforces a browser-level minimum width (~320–360px) on its native Side Panel that extensions cannot override via CSS or any Chrome API.

## Keyboard Shortcuts

Chrome caps extension `manifest.json` `suggested_key` defaults at **4 shortcuts** (and disallows bare `F1`). All **59** TST commands remain registered and can be bound manually at `chrome://extensions/shortcuts` (also linked directly from the Options page).

Default shortcuts configured at the top of `webextensions/manifest.json` (`commands`):

| Command                               | Default (Win/Linux) | Default (macOS)      |
| ------------------------------------- | ------------------- | -------------------- |
| `_execute_action` (Toggle Side Panel) | `Ctrl+Shift+Y`      | `Command+Shift+Y`    |
| `toggleTreeCollapsed`                 | `Alt+Shift+C`       | `Alt+Shift+C`        |
| `simulateUpOnTree`                    | `Alt+Shift+Up`      | `MacCtrl+Shift+Up`   |
| `simulateDownOnTree`                  | `Alt+Shift+Down`    | `MacCtrl+Shift+Down` |

To swap which 4 commands have defaults, edit the `suggested_key` blocks in `webextensions/manifest.json` (documented in `webextensions/compat/shortcuts-config.js`) and rebuild with `make`.

## Local MCP Setup (`.mcp.json`)

This repo includes a [`.mcp.json`](./.mcp.json) configured for the official Chrome DevTools MCP server with extension tooling enabled (`--categoryExtensions`):

```json
{
  "mcpServers": {
    "chrome-devtools": {
      "command": "npx",
      "args": ["chrome-devtools-mcp@latest", "--categoryExtensions"]
    }
  }
}
```

Restart your AI client or MCP server after loading `.mcp.json` so extension tools (`install_extension`, `list_extensions`, `trigger_extension_action`, and `evaluate_script` with `serviceWorkerId`) become available.

## Publishing to the Chrome Web Store

All listing copy, asset tracking, permission justifications, and privacy disclosures live in [CHROMEWEBSTORE.md](./CHROMEWEBSTORE.md) and [PRIVACY.md](./PRIVACY.md).

1. **Build and verify the release package:**

   ```bash
   make lint && make knip && make test-unit && make all
   ```

   This produces `treestyletab-chrome.zip` at the repository root (contains only runtime extension files — no `node_modules`, tests, docs, `store-assets/`, or dotfiles).
2. **Automated release via GitHub Actions (`.github/workflows/ci.yml`):**
   - Develop on feature branches and merge PRs into `main` to accumulate changes without cutting a release. Every PR runs the `CI` job and uploads an immutable snapshot artifact (`treestyletab-chrome-<version>-snapshot-<sha>` with `SHA256SUMS.txt` and `build-metadata.json`).
   - Pushes to `main` without a version bump skip building and publishing (since the `v<version>` git tag already exists).
   - When ready to release, bump the version via `make set-version VERSION=x.y.z`, add a row to `CHROMEWEBSTORE.md` Version History, and merge to `main`. The unified `CI/CD` pipeline builds the immutable release artifact once, verifies its SHA-256 checksum at every stage, creates the `v<version>` GitHub Release, checks Chrome Web Store API v2 `:fetchStatus` (skipping cleanly with success if that version is already published or submitted), and uploads/publishes the package.
3. **Permissions summary:**
   - Required: `activeTab`, `contextMenus`, `favicon`, `notifications`, `readingList`, `scripting`, `search`, `sessions`, `sidePanel`, `storage`, `tabGroups`, `tabs`.
   - Optional: `bookmarks`, `clipboardRead`, and host permission `<all_urls>` (never requested at install time).
   - Full reviewer-ready justifications are maintained in [CHROMEWEBSTORE.md](./CHROMEWEBSTORE.md#permissions-justification).

## Useful Developer References

- **Upstream Tree Style Tab:** https://github.com/piroor/treestyletab
- **Upstream TST Helper Extension API:** https://github.com/piroor/treestyletab/wiki/API-for-other-addons
- **Chrome Extensions Manifest V3 Docs:** https://developer.chrome.com/docs/extensions/develop
- **Chrome Side Panel API:** https://developer.chrome.com/docs/extensions/reference/api/sidePanel
- **Chrome MV3 Favicon API:** https://developer.chrome.com/docs/extensions/how-to/ui/favicons
- **Chrome Extensions with AI:** https://developer.chrome.com/docs/extensions/ai/build-with-ai
- **Chrome DevTools MCP:** https://github.com/ChromeDevTools/chrome-devtools-mcp
- **Chrome Web Store Publishing Guide:** https://developer.chrome.com/docs/webstore/publish

## Known Chrome Platform Differences

- **Firefox Containers (`contextualIdentities`):** Not available in Chrome; container UI is automatically hidden. Use Chrome Native Tab Groups instead.
- **Hiding Chrome's native top tab bar:** Chrome provides no extension API to hide the horizontal tab strip. The Side Panel runs alongside it.
- **Native Side Panel minimum width:** Chrome enforces a browser-level minimum width (~320–360px) on its Side Panel.
- **Firefox dynamic themes (`browser.theme`):** Not available in Chrome; uses `prefers-color-scheme`, CSS system colors, all 5 TST themes (`proton` default), and custom CSS rules.
- **Right-click native tab context menu override (`menus.overrideContext`):** Not available in Chrome; TST's built-in in-DOM `MenuUI` tab context menu is enabled by default.
- **Background tab live capture (`tabs.captureTab`):** Chrome only supports `tabs.captureVisibleTab()` on the active tab; thumbnails are cached as you visit tabs (only when Tab Preview Tooltips are enabled).
- **`ext+treestyletab:` protocol handler:** Not supported in Chrome MV3; group tabs use `chrome-extension://<id>/resources/group-tab.html` directly.
