/*
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
*/
'use strict';

/**
 * Chrome Keyboard Shortcuts Reference
 *
 * Chrome limits `commands` in `manifest.json` to AT MOST 4 `suggested_key`
 * default bindings (and disallows bare function keys such as `F1`).
 *
 * To change which 4 commands have default bindings:
 *   1. Edit the top 4 entries in `webextensions/manifest.json` under "commands".
 *   2. Keep `CHROME_MAX_SUGGESTED_KEYS` (4) or fewer `suggested_key` blocks.
 *   3. Rebuild with `make` and reload the extension in chrome://extensions.
 *
 * All other commands remain registered and can be bound individually by the
 * user at `chrome://extensions/shortcuts`.
 */
export const CHROME_MAX_SUGGESTED_KEYS = 4;

export const DEFAULT_CHROME_SHORTCUTS = {
  _execute_action: {
    default: 'Ctrl+Shift+Y',
    mac:     'Command+Shift+Y',
  },
  toggleTreeCollapsed: {
    default: 'Alt+Shift+C',
  },
  simulateUpOnTree: {
    default: 'Alt+Shift+Up',
    mac:     'MacCtrl+Shift+Up',
  },
  simulateDownOnTree: {
    default: 'Alt+Shift+Down',
    mac:     'MacCtrl+Shift+Down',
  },
};

export const CHROME_SHORTCUTS_URL = 'chrome://extensions/shortcuts';

// Commands from upstream Firefox TST that have suggested keys in Firefox
// but cannot be pre-bound in Chrome due to the 4-shortcut manifest limit.
export const UNBOUND_FIREFOX_SUGGESTED_SHORTCUTS = {
  simulateLeftOnTree:  { default: 'Alt+Shift+Left', mac: 'MacCtrl+Shift+Left' },
  simulateRightOnTree: { default: 'Alt+Shift+Right', mac: 'MacCtrl+Shift+Right' },
  tabbarUp:            { default: 'Alt+Up' },
  tabbarPageUp:        { default: 'Alt+PageUp' },
  tabbarHome:          { default: 'Alt+Shift+Home' },
  tabbarDown:          { default: 'Alt+Down' },
  tabbarPageDown:      { default: 'Alt+PageDown' },
  tabbarEnd:           { default: 'Alt+End' },
  toggleSubPanel:      { default: 'F2' },
};
