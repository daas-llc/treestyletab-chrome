/*
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
*/

import assert from 'assert';
import { openWindow, closeAllWindows } from '../lib/tabs.js';

const noopEvent = () => ({
  addListener() {},
  removeListener() {},
  hasListener: () => false,
});

// Ensure the mock browser in tests/unit does not provide moveInSuccession
// and has the events required by background modules imported by successor-tab.js.
if (globalThis.browser?.tabs) {
  delete globalThis.browser.tabs.moveInSuccession;
  globalThis.browser.tabs.onHighlighted ||= noopEvent();
}
if (globalThis.browser?.runtime) {
  globalThis.browser.runtime.onMessageExternal ||= noopEvent();
  globalThis.browser.runtime.onConnectExternal ||= noopEvent();
  globalThis.browser.runtime.getBrowserInfo ||= async () => ({
    name:    'Chrome',
    vendor:  'Google',
    version: '120.0.0.0',
    buildID: '',
  });
}
if (globalThis.browser?.windows) {
  globalThis.browser.windows.onCreated ||= noopEvent();
  globalThis.browser.windows.onFocusChanged ||= noopEvent();
}
globalThis.browser.tabGroups ||= {
  onCreated: noopEvent(),
  onUpdated: noopEvent(),
  onRemoved: noopEvent(),
  onMoved:   noopEvent(),
};
globalThis.browser.permissions ||= {
  contains:  async () => false,
  onAdded:   noopEvent(),
  onRemoved: noopEvent(),
};
globalThis.browser.commands ||= {
  onCommand: noopEvent(),
};
globalThis.browser.menus ||= {
  onClicked: noopEvent(),
  onShown:   noopEvent(),
  onHidden:  noopEvent(),
};
globalThis.browser.contextMenus ||= globalThis.browser.menus;
globalThis.browser.theme ||= {
  getCurrent: async () => ({}),
  onUpdated:  noopEvent(),
};

// Track listeners registered by successor-tab.js on load.
const activatedListeners = [];
const prevOnActivated = globalThis.browser.tabs.onActivated;
globalThis.browser.tabs.onActivated = {
  addListener(fn) { activatedListeners.push(fn); },
  removeListener() {},
  hasListener() { return false; },
};

const {
  emulatedSuccessorTabIdFor,
  setEmulatedSuccessor,
  handleEmulatedActiveTabRemoved,
} = await import('../../../webextensions/background/successor-tab.js');

globalThis.browser.tabs.onActivated = prevOnActivated;

let w;

export function setUp() {
  w = openWindow(`
    A
    B
    C
  `);
}

export function tearDown() {
  closeAllWindows();
}

export async function testEmulatedSuccessorActivatesOnActiveTabClose() {
  const { A, B, C } = w.tabs;
  const updated = [];
  const tabsApi = {
    update(tabId, props) {
      updated.push({ tabId, props });
      return Promise.resolve({ id: tabId, ...props });
    },
  };

  setEmulatedSuccessor(B.id, A.id);
  assert.strictEqual(emulatedSuccessorTabIdFor(B.id), A.id);

  // Mark B as the active tab in the window.
  for (const fn of activatedListeners) {
    fn({ tabId: B.id, windowId: w.windowId });
  }

  // Closing an inactive tab (C) must not trigger activation.
  await handleEmulatedActiveTabRemoved(C.id, { windowId: w.windowId, isWindowClosing: false }, tabsApi);
  assert.strictEqual(updated.length, 0);

  // Closing active tab (B) activates its emulated successor (A).
  await handleEmulatedActiveTabRemoved(B.id, { windowId: w.windowId, isWindowClosing: false }, tabsApi);
  assert.deepStrictEqual(updated, [{ tabId: A.id, props: { active: true } }]);
  assert.strictEqual(emulatedSuccessorTabIdFor(B.id), -1);
}

export async function testEmulatedSuccessorSkipsWindowClosing() {
  const { A, B } = w.tabs;
  const updated = [];
  const tabsApi = {
    update(tabId, props) {
      updated.push({ tabId, props });
      return Promise.resolve();
    },
  };

  setEmulatedSuccessor(B.id, A.id);
  for (const fn of activatedListeners) {
    fn({ tabId: B.id, windowId: w.windowId });
  }

  await handleEmulatedActiveTabRemoved(B.id, { windowId: w.windowId, isWindowClosing: true }, tabsApi);
  assert.strictEqual(updated.length, 0);
}
