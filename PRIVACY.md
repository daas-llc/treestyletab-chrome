# Privacy Policy — Tree Style Tab for Chrome

**Last Updated:** 2026-12-21

**Tree Style Tab for Chrome** is designed to operate locally inside your browser. We do not operate any backend servers, collect analytics, serve advertisements, or transmit your browsing data to third parties.

## Data Processed by the Extension

To organize your browser tabs into a vertical tree inside Chrome's Side Panel, the extension processes the following data:

- **Open tab metadata (local only):** Tab titles, URLs, favicons (loaded through Chrome's built-in favicon endpoint), tab group assignments, and parent–child tree relationships.
- **Closed tab restoration metadata (local, temporary):** Recent closed-tab tree metadata stored in browser session memory (`chrome.storage.session`) to support restoring tabs and their tree positions via Undo Close Tab.
- **Tab preview thumbnails (local only, opt-in):** Only captured when you explicitly enable **Tab Preview Tooltips** (disabled by default). Thumbnails are stored temporarily in browser session memory and evicted automatically (LRU cache, max 50 entries, cleared when windows close).
- **Preferences and optional "Send Tab to Device" data:** User settings are stored locally (`chrome.storage.local`) or synced across your own Chrome profile using Google Chrome Sync (`chrome.storage.sync`). Synced data goes exclusively to your Google account's Chrome Sync storage and is governed by [Google's Privacy Policy](https://policies.google.com/privacy).
- **Optional permissions:**
  - **Bookmarks:** Accessed only when you explicitly run "Bookmark Tree" or "Open Bookmarks as Tree."
  - **Clipboard Read:** Accessed only when you enable middle-click paste on the new-tab button.
  - **Site access (`<all_urls>`):** Requested only if you explicitly enable optional page-integrated features such as the edge-hover sidebar drawer, in-page accelerator keys, or tab preview tooltips.

## Incognito Mode Protections

If you grant permission for the extension to run in Incognito mode:

- Incognito tab URLs, titles, and tree snapshots are **never** written to persistent disk storage (`chrome.storage.local`).
- Closed Incognito tabs are **never** recorded in shared session undo-close tombstones.
- Tab preview screenshots are **never** captured for Incognito tabs.

## Data Sharing & Transfers

- We do **not** collect, sell, rent, or share user data with any third party.
- We do **not** use user data for advertising, profiling, tracking, or creditworthiness determinations.
- No telemetry, crash reports, or usage analytics are transmitted anywhere.

## Data Retention & Deletion

- All local preferences and tree snapshots reside on your device inside Chrome's extension storage.
- You can remove all local data at any time by clearing extension data or uninstalling **Tree Style Tab for Chrome** from `chrome://extensions`.
- Synced preferences can be cleared via Chrome's sync settings.

## Changes to This Policy

If this extension's data handling changes in a future release, this document and the Chrome Web Store data disclosure will be updated before publication.

## Contact

For privacy questions or requests, email **[contact@daas.llc](mailto:contact@daas.llc)** or open an issue on the [GitHub repository](https://github.com/daas-llc/treestyletab-chrome/issues).
