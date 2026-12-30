# Chrome Web Store Listing — Tree Style Tab for Chrome

> Last Updated: 2026-12-22
> Note: Chrome Web Store API v2 only uploads extension packages — store listing text, screenshots, and privacy disclosures are updated manually in the Chrome Web Store Developer Dashboard. Keep the Detailed Description below version-agnostic so this doc stays in sync automatically across releases.

## Store Listing

**Extension Name** `[REQUIRED]`
<!-- Must match manifest.json "name" (via _locales/en/messages.json extensionName). Max 75 characters. -->
Tree Style Tab for Chrome

**Short Description** `[REQUIRED]`
<!-- Max 132 characters. Shown in search results and tiles. Be specific about function. -->
Organize and manage browser tabs as a vertical tree in Chrome's Side Panel. Inspired by Tree Style Tab for Firefox.

**Detailed Description** `[REQUIRED]`
<!-- Max 16,000 characters. Plain text only (CWS strips markdown). User-benefit focused — no API/library jargon. -->
Tree Style Tab for Chrome brings hierarchical, tree-style vertical tab management directly into Google Chrome's Side Panel.

Instead of losing track of dozens of flat tabs across the top bar, new tabs opened from a page automatically nest beneath their parent tab so you can keep related research, projects, and conversations grouped together.

KEY FEATURES
• Hierarchical tab trees — Automatically nests child tabs under their opener, with support for independent, sibling, and next-sibling tabs.
• Collapse and expand subtrees — Tuck away finished branches with one click, complete with descendant counts so you always know what is tucked inside.
• Drag-and-drop organization — Reorder tabs, reparent branches, or drag an entire tree into a new window.
• Chrome Tab Groups integration — View, create, rename, collapse, and move tabs between native Chrome Tab Groups right from the Side Panel.
• Rich tab context menu — Reload, mute, pin, duplicate, unload, bookmark, share via QR code, save to Reading List, or close an entire tree at once.
• Undo close with tree recovery — Restore recently closed tabs and keep your tree hierarchy intact across browser restarts.
• Themes and customization — Choose from 5 built-in themes (Proton default, Nova, Photon, Sidebar, and High Contrast), automatic dark mode, and custom CSS styling.
• Keyboard shortcuts — Includes 4 default shortcuts plus dozens of additional customizable commands at chrome://extensions/shortcuts.
• Optional tab previews — Preview pages on hover after opting in (disabled by default).

HOW TO USE

1. Click the Tree Style Tab toolbar icon (or press Ctrl+Shift+Y / Command+Shift+Y) to open the Side Panel.
2. Open links from any page to see them appear as nested child tabs.
3. Click the twisty arrow next to a parent tab to collapse or expand its branch.
4. Right-click any tab for tree actions, or open Options to customize themes, behavior, and shortcuts.
5. Tip: Move the Side Panel to the left side via chrome://settings/appearance → Side panel → Show on left.

PRIVACY
All tab organization happens locally on your device. Tree Style Tab for Chrome has no backend servers, no analytics, no ads, and never sells or shares your browsing data. Settings sync only through your own Google Chrome Sync account. Incognito tabs are never saved to disk or captured for previews.

CREDITS & ATTRIBUTION
Ported with gratitude from the original Tree Style Tab for Firefox created by YUKI "Piro" Hiroshi (https://github.com/piroor/treestyletab). Original Chrome port contributions are MIT licensed; upstream-derived files retain their original licenses (MPL 2.0 by default).

SUPPORT
Questions, bug reports, or feature requests: https://github.com/daas-llc/treestyletab-chrome/issues
Security reports: contact@daas.llc

RELEASE NOTES
View full release history and changelogs: https://github.com/daas-llc/treestyletab-chrome/releases

**Category** `[REQUIRED]`
Productivity

**Single Purpose** `[REQUIRED]`
Organizes and manages browser tabs as a hierarchical vertical tree inside Chrome's Side Panel.

**Primary Language** `[REQUIRED]`
English

## Graphics & Assets

| Asset                            | Dimensions   | Status      | Filename                                       |
| -------------------------------- | ------------ | ----------- | ---------------------------------------------- |
| Store Icon `[REQUIRED]`          | 128×128 PNG  | ✅ Ready    | `webextensions/resources/icons/chrome/128.png` |
| Screenshot 1 `[REQUIRED]`        | 1280×800 PNG | ✅ Ready    | `store-assets/01-side-panel-tree.png`          |
| Screenshot 2 `[RECOMMENDED]`     | 1280×800 PNG | ✅ Ready    | `store-assets/02-context-menu.png`             |
| Screenshot 3 `[RECOMMENDED]`     | 1280×800 PNG | ✅ Ready    | `store-assets/03-dark-mode.png`                |
| Screenshot 4 `[RECOMMENDED]`     | 1280×800 PNG | ✅ Ready    | `store-assets/04-options-page.png`             |
| Small Promo Tile `[RECOMMENDED]` | 440×280 PNG  | ⬜ Optional | `store-assets/promo-small-440x280.png`         |

### Screenshot Notes

- **01-side-panel-tree.png:** Multi-level nested tab tree in Chrome's Side Panel with website favicons, twisty collapse/expand arrows, descendant count badge, and a Chrome Native Tab Group.
- **02-context-menu.png:** Right-click in-DOM tab context menu open on a parent tab showing tree actions (Reload/Mute/Pin/Bookmark/Close Tree, Undo Close Tab, Share QR Code, Tab Groups).
- **03-dark-mode.png:** Dark mode theme matching Chrome's dark appearance with nested tabs and clean typography.
- **04-options-page.png:** Extension Options page displaying appearance themes, tree behavior settings, and keyboard shortcut link.

## Permissions Justification

| Permission      | Type                      | Justification                                                                                                                                                                                                                                                         |
| --------------- | ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tabs`          | permissions               | Core functionality: required to read open tabs' titles, URLs, favicons, opener relationships, and active/pinned/muted states so the extension can organize, display, collapse, move, and manage tabs as a vertical tree in Chrome's Side Panel.                       |
| `sidePanel`     | permissions               | Core functionality: hosts the vertical tab tree interface inside Chrome's native Side Panel (`sidebar/sidebar.html`) and allows opening or toggling the panel from the toolbar icon or keyboard shortcut.                                                             |
| `tabGroups`     | permissions               | Synchronizes and displays Chrome's native Tab Groups inside the vertical tab tree, and lets users create, rename, collapse, and move tabs between native tab groups from the sidebar.                                                                                 |
| `storage`       | permissions               | Stores user preferences (`storage.sync` / `storage.local`), persists tab tree hierarchy across Service Worker restarts (`storage.session`) and browser restarts (`storage.local`), and supports optional "Send Tab to Device" via the user's own Chrome Sync storage. |
| `sessions`      | permissions               | Powers the "Undo Close Tab" context menu action (`sessions.getRecentlyClosed` and `sessions.restore`) directly from the tab tree context menu.                                                                                                                        |
| `contextMenus`  | permissions               | Registers tree-management actions on the extension toolbar icon and sidebar context menus.                                                                                                                                                                            |
| `favicon`       | permissions               | Displays cached website favicons for open tabs inside the vertical tab tree via Chrome's built-in `/_favicon/` endpoint without making external network requests.                                                                                                     |
| `notifications` | permissions               | Displays local desktop notifications when tabs are received from another synced device, when an external helper extension requests API permissions, or when optional permissions are required for an action.                                                          |
| `search`        | permissions               | Lets users drag or paste plain text onto the tab tree or new-tab button to open a search using Chrome's default search engine (`chrome.search.query`).                                                                                                                |
| `readingList`   | permissions               | Powers the "Add Tab to Reading List" context menu action so users can save tabs directly to Chrome's Reading List (`chrome.readingList.query` / `addEntry`).                                                                                                          |
| `scripting`     | permissions               | Dynamically registers the opt-in edge-hover sidebar drawer and accelerator-key listener only after the user enables those features and grants optional `<all_urls>` host access, and updates group-tab URL state cleanly.                                             |
| `activeTab`     | permissions               | Allows capturing a preview thumbnail of the currently active tab on explicit user interaction without requesting broad host permissions at install time.                                                                                                              |
| `bookmarks`     | optional_permissions      | Requested only when the user invokes "Bookmark Tree" or "Open Bookmarks as Tree" so tab hierarchies can be saved to and restored from Chrome Bookmarks.                                                                                                               |
| `clipboardRead` | optional_permissions      | Requested only when the user enables middle-click paste on the new-tab button to open a URL or search query from the clipboard.                                                                                                                                       |
| `<all_urls>`    | optional_host_permissions | Requested only when the user explicitly opts into page-integrated features: the edge-hover sidebar drawer, in-page accelerator-key detection for tree gestures, or live tab preview tooltips (`captureVisibleTab`). Never requested at install time.                  |

## Privacy & Data Use

### Data Collection

**Does the extension collect user data to developer servers?** **No.** All browsing/tab data is processed locally on the user's device; preferences sync solely via Google Chrome Sync (`chrome.storage.sync`).

| Data Type                                       | Processed Locally?                               | Transmitted to Developer / 3rd Parties?                               | Purpose                                                              | Shared with Third Parties? |
| ----------------------------------------------- | ------------------------------------------------ | --------------------------------------------------------------------- | -------------------------------------------------------------------- | -------------------------- |
| Personally identifiable info                    | No                                               | No                                                                    | —                                                                    | No                         |
| Health info                                     | No                                               | No                                                                    | —                                                                    | No                         |
| Financial info                                  | No                                               | No                                                                    | —                                                                    | No                         |
| Authentication info                             | No                                               | No                                                                    | —                                                                    | No                         |
| Personal communications                         | No                                               | No                                                                    | —                                                                    | No                         |
| Location                                        | No                                               | No                                                                    | —                                                                    | No                         |
| Web history (open tab URLs/titles)              | Yes (local only; never persisted for Incognito)  | No                                                                    | Display vertical tab tree and restore tree hierarchy across restarts | No                         |
| User activity (preferences / optional Send Tab) | Yes                                              | Chrome Sync only (`chrome.storage.sync` to user's own Google account) | Sync user preferences and optional device-to-device tab sending      | No                         |
| Website content (opt-in tab previews)           | Yes (local session memory only; never Incognito) | No                                                                    | Render tab preview tooltips when explicitly enabled (off by default) | No                         |

### Data Use Certification

- [x] Data is NOT sold to third parties
- [x] Data is NOT used for purposes unrelated to the extension's core functionality
- [x] Data is NOT used for creditworthiness or lending purposes

## Privacy Policy

**Privacy Policy URL** `[REQUIRED]`
https://daas-llc.github.io/treestyletab-chrome/PRIVACY.html _(or GitHub Pages URL once enabled; fallback: https://github.com/daas-llc/treestyletab-chrome/blob/main/PRIVACY.md)_

## Distribution

**Visibility:** Public  
**Regions:** All regions

## Developer Info

**Publisher Name** `[REQUIRED]`
Derek Lause (daas.llc)

**Contact Email** `[REQUIRED]`
contact@daas.llc

**Support URL** `[RECOMMENDED]`
https://github.com/daas-llc/treestyletab-chrome/issues

**Homepage URL** `[RECOMMENDED]`
https://github.com/daas-llc/treestyletab-chrome

## Version History

| Version | Date       | Changes                                                                                                                                                                                                                                    | Status |
| ------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------ |
| 0.1.2   | 2026-12-21 | Dependency and CI/CD maintenance: upgraded @eslint/compat to 2.1.1, knip to 6.x, and GitHub Actions (checkout v7, setup-node v7, upload-artifact v7, download-artifact v8); pinned @babel/core to 7.x in Dependabot for peer compatibility | Draft  |
| 0.1.1   | 2026-12-21 | Security fixes (CodeQL findings resolved), dependency updates (including DOMPurify 3.5.2), and automated Chrome Web Store API v2 release pipeline                                                                                          | Draft  |
| 0.1.0   | 2026-12-21 | Initial Chrome Web Store release (MV3 port based on upstream Tree Style Tab v4.5.1)                                                                                                                                                        | Draft  |

## Review Notes

### Known Issues / Limitations

- Chrome does not provide an API to hide the native top horizontal tab bar; the Side Panel operates alongside it.
- Chrome enforces a browser-level minimum width (~320–360px) on its native Side Panel.
- Chrome caps extension `suggested_key` defaults at 4 shortcuts; all 59 commands remain configurable at `chrome://extensions/shortcuts`.
- Contextual Identities (Firefox Containers) do not exist in Chrome and are automatically hidden; Chrome Native Tab Groups are supported instead.
- No remote code, analytics, or obfuscated scripts are bundled. `web_accessible_resources` is restricted strictly to `sidebar/sidebar.html` with `use_dynamic_url: true`.

### Rejection History

None yet.
