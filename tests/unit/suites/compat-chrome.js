/*
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
*/

import assert from 'assert';
import { createBrowserCompat } from '../../../webextensions/compat/chrome-compat.js';

function createMockEvent() {
  const listeners = [];
  return {
    addListener(...args) {
      listeners.push(args);
    },
    removeListener(fn) {
      const idx = listeners.findIndex(entry => entry[0] === fn);
      if (idx >= 0)
        listeners.splice(idx, 1);
    },
    hasListener(fn) {
      return listeners.some(entry => entry[0] === fn);
    },
    calls: listeners,
  };
}

function createMockChrome() {
  const calls = {
    tabsCreate:     [],
    tabsUpdate:     [],
    tabsQuery:      [],
    tabsHighlight:  [],
    tabsMove:       [],
    tabsGroup:      [],
    tabsDiscard:    [],
    menuCreate:     [],
    menuUpdate:     [],
    menuRemove:     [],
    searchQuery:    [],
    windowCreate:   [],
    actionIcon:     [],
    sidePanelOpen:  [],
    sidePanelClose: [],
  };
  const onUpdated = createMockEvent();
  return {
    calls,
    onUpdated,
    chrome: {
      runtime: {
        getURL: path => `chrome-extension://test/${path}`,
      },
      action: {
        setIcon: details => {
          calls.actionIcon.push(details);
          return Promise.resolve();
        },
      },
      contextMenus: {
        create: (props, cb) => {
          calls.menuCreate.push(props);
          if (cb)
            cb();
          return props.id;
        },
        update: (id, props, cb) => {
          calls.menuUpdate.push({ id, props });
          if (cb)
            cb();
          // Chrome returns undefined when a callback is supplied.
          return undefined;
        },
        remove: (id, cb) => {
          calls.menuRemove.push(id);
          if (cb)
            cb();
          return undefined;
        },
        removeAll: cb => {
          if (cb)
            cb();
          return undefined;
        },
        onClicked: createMockEvent(),
      },
      tabs: {
        onUpdated,
        create: props => {
          calls.tabsCreate.push(props);
          return Promise.resolve({ id: 1, ...props });
        },
        update: (tabId, props) => {
          calls.tabsUpdate.push({ tabId, props });
          return Promise.resolve({ id: tabId, ...props });
        },
        query: info => {
          calls.tabsQuery.push(info);
          return Promise.resolve([]);
        },
        highlight: info => {
          calls.tabsHighlight.push(info);
          return Promise.resolve({ id: 1 });
        },
        move: (tabIds, props) => {
          calls.tabsMove.push({ tabIds, props });
          // Simulate Chrome returning a single Tab object for a 1-element array.
          const id = Array.isArray(tabIds) ? tabIds[0] : tabIds;
          return Promise.resolve({ id, ...props });
        },
        group: options => {
          calls.tabsGroup.push(options);
          return Promise.resolve(99);
        },
        discard: tabId => {
          calls.tabsDiscard.push(tabId);
          return Promise.resolve({ id: tabId, discarded: true });
        },
      },
      sidePanel: {
        open: options => {
          calls.sidePanelOpen.push(options);
          return Promise.resolve();
        },
        close: options => {
          calls.sidePanelClose.push(options);
          return Promise.resolve();
        },
      },
      windows: {
        create: props => {
          calls.windowCreate.push(props);
          return Promise.resolve({ id: 10 });
        },
      },
      search: {
        query: info => {
          calls.searchQuery.push(info);
          return Promise.resolve();
        },
      },
    },
  };
}

export async function testGetBrowserInfo() {
  const { chrome } = createMockChrome();
  const browser = createBrowserCompat(chrome, null);
  const info = await browser.runtime.getBrowserInfo();
  assert.strictEqual(info.name, 'Chrome');
  assert.strictEqual(info.vendor, 'Google');
  assert.ok(typeof info.version === 'string' && info.version.length > 0);
}

export function testTabsOnUpdatedStripsFilterArg() {
  const { chrome, onUpdated } = createMockChrome();
  const browser = createBrowserCompat(chrome, null);
  const fn = () => {};
  browser.tabs.onUpdated.addListener(fn, { properties: ['title'] });
  assert.strictEqual(onUpdated.calls.length, 1);
  assert.strictEqual(onUpdated.calls[0].length, 1);
  assert.strictEqual(onUpdated.calls[0][0], fn);
  browser.tabs.onUpdated.removeListener(fn);
  assert.strictEqual(onUpdated.calls.length, 0);
}

export async function testTabsPropertySanitization() {
  const { chrome, calls } = createMockChrome();
  const browser = createBrowserCompat(chrome, null);

  const created = await browser.tabs.create({
    url:              'https://example.com',
    cookieStoreId:    'firefox-container-1',
    discarded:        true,
    title:            'Example',
    muted:            true,
    openInReaderMode: true,
    active:           true,
  });
  assert.deepStrictEqual(calls.tabsCreate[0], {
    url:    'https://example.com',
    active: false,
  });
  assert.deepStrictEqual(calls.tabsUpdate[0], {
    tabId: 1,
    props: { muted: true },
  });
  assert.deepStrictEqual(calls.tabsDiscard, [1]);
  assert.strictEqual(created.discarded, true);

  calls.tabsUpdate.length = 0;

  await browser.tabs.update(5, {
    active:         true,
    successorTabId: 7,
    loadReplace:    true,
  });
  assert.deepStrictEqual(calls.tabsUpdate[0], {
    tabId: 5,
    props: { active: true },
  });

  await browser.tabs.query({
    windowId:       1,
    cookieStoreId:  'firefox-default',
    hidden:         false,
    attention:      true,
    successorTabId: 2,
  });
  assert.deepStrictEqual(calls.tabsQuery[0], { windowId: 1 });

  await browser.tabs.highlight({
    windowId: 1,
    populate: false,
    tabs:     [0, 1],
  });
  assert.deepStrictEqual(calls.tabsHighlight[0], {
    windowId: 1,
    tabs:     [0, 1],
  });

  const movedArray = await browser.tabs.move([5], { index: 1 });
  assert.ok(Array.isArray(movedArray), 'tabs.move([singleId]) must normalize to array');
  assert.strictEqual(movedArray.length, 1);
  assert.strictEqual(movedArray[0].id, 5);

  await browser.windows.create({
    url:                 'https://example.com',
    cookieStoreId:       'firefox-container-1',
    allowScriptsToClose: true,
    titlePreface:        'TST',
  });
  assert.deepStrictEqual(calls.windowCreate[0], { url: 'https://example.com' });
}

export async function testTabsGroupOmitsNullGroupId() {
  const { chrome, calls } = createMockChrome();
  const browser = createBrowserCompat(chrome, null);

  await browser.tabs.group({
    groupId:          null,
    tabIds:           [1, 2],
    createProperties: { windowId: 1 },
  });
  assert.strictEqual('groupId' in calls.tabsGroup[0], false);
  assert.deepStrictEqual(calls.tabsGroup[0], {
    tabIds:           [1, 2],
    createProperties: { windowId: 1 },
  });

  await browser.tabs.group({ groupId: 42, tabIds: [3] });
  assert.strictEqual(calls.tabsGroup[1].groupId, 42);
}

export async function testMenusFilteringAndNoops() {
  const { chrome, calls } = createMockChrome();
  const browser = createBrowserCompat(chrome, null);

  // Firefox-only context is skipped cleanly without throwing.
  const skippedId = browser.menus.create({
    id:       'tab-only',
    title:    'Tab Item',
    contexts: ['tab'],
    icons:    { 16: 'icon.svg' },
  });
  assert.strictEqual(skippedId, 'tab-only');
  assert.strictEqual(calls.menuCreate.length, 0);

  // Update/remove on skipped item are safe no-ops.
  browser.menus.update('tab-only', { title: 'Updated' });
  browser.menus.remove('tab-only');
  assert.strictEqual(calls.menuUpdate.length, 0);
  assert.strictEqual(calls.menuRemove.length, 0);

  // Mixed contexts keep supported ones and map browser_action -> action.
  browser.menus.create({
    id:        'mixed',
    title:     'Mixed',
    contexts:  ['browser_action', 'tab', 'page'],
    icons:     { 16: 'icon.svg' },
    viewTypes: ['sidebar'],
    command:   'reloadTree',
  });
  assert.strictEqual(calls.menuCreate.length, 1);
  assert.deepStrictEqual(calls.menuCreate[0], {
    id:       'mixed',
    title:    'Mixed',
    contexts: ['action', 'page'],
  });

  // No-op APIs do not throw.
  browser.menus.overrideContext({ context: 'tab' });
  browser.menus.refresh();
  browser.menus.onShown.addListener(() => {});
  browser.menus.onHidden.addListener(() => {});

  // Null parentId is stripped so Chrome does not throw.
  browser.menus.create({
    id:       'root-item',
    title:    'Root',
    contexts: ['action'],
    parentId: null,
  });
  assert.strictEqual('parentId' in calls.menuCreate[1], false);

  // Callback-style Chrome contextMenus methods must still return Promises.
  const updatePromise = browser.menus.update('mixed', { title: 'Renamed' });
  assert.strictEqual(typeof updatePromise?.then, 'function');
  await updatePromise;
  const removePromise = browser.menus.remove('mixed');
  assert.strictEqual(typeof removePromise?.then, 'function');
  await removePromise;
  const removeAllPromise = browser.menus.removeAll();
  assert.strictEqual(typeof removeAllPromise?.then, 'function');
  await removeAllPromise;
}

export async function testSearchAndActionIconAdapters() {
  const { chrome, calls } = createMockChrome();
  const browser = createBrowserCompat(chrome, null);

  await browser.search.search({ query: 'treestyletab', tabId: 3, disposition: 'NEW_TAB' });
  assert.deepStrictEqual(calls.searchQuery[0], {
    text:        'treestyletab',
    tabId:       3,
    disposition: 'NEW_TAB',
  });

  await browser.browserAction.setIcon({
    path: {
      16: '/resources/16x16.svg#toolbar-proton',
      32: '/resources/32x32.svg#toolbar-dark',
    },
  });
  assert.deepStrictEqual(calls.actionIcon[0], {
    path: {
      16: 'resources/icons/chrome/toolbar-16.png',
      32: 'resources/icons/chrome/toolbar-dark-32.png',
    },
  });
}

export async function testSidebarActionToggleAndClose() {
  const { chrome, calls } = createMockChrome();
  const browser = createBrowserCompat(chrome, null);

  await browser.sidebarAction.toggle({ windowId: 7, isOpen: false });
  assert.deepStrictEqual(calls.sidePanelOpen, [{ windowId: 7 }]);

  await browser.sidebarAction.toggle({ windowId: 7, isOpen: true });
  assert.deepStrictEqual(calls.sidePanelClose, [{ windowId: 7 }]);

  await browser.sidebarAction.close({ windowId: 8 });
  assert.deepStrictEqual(calls.sidePanelClose[1], { windowId: 8 });
}
