/*
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
*/

import assert from 'assert';
import { createSessionsStore, RESTART_PERSISTENT_TAB_KEYS, RESTART_PERSISTENT_WINDOW_KEYS } from '../../../webextensions/compat/sessions-store.js';
import * as Constants from '../../../webextensions/common/constants.js';

function createMemoryStorage() {
  const data = new Map();
  return {
    raw: data,
    async get(keys) {
      if (keys == null)
        return Object.fromEntries(data.entries());
      const keyList = Array.isArray(keys) ? keys : [keys];
      const result = {};
      for (const key of keyList) {
        if (data.has(key))
          result[key] = data.get(key);
      }
      return result;
    },
    async set(items) {
      for (const [k, v] of Object.entries(items)) {
        data.set(k, structuredClone(v));
      }
    },
    async remove(keys) {
      const keyList = Array.isArray(keys) ? keys : [keys];
      for (const key of keyList) {
        data.delete(key);
      }
    },
  };
}

function createMockChrome(windows = []) {
  const session = createMemoryStorage();
  const local = createMemoryStorage();
  return {
    session,
    local,
    chrome: {
      storage: { session, local },
      windows: {
        getAll: async () => windows,
      },
    },
  };
}

export async function testTabAndWindowValuesCRUD() {
  const { chrome } = createMockChrome();
  const store = createSessionsStore(chrome, {
    autoInitListeners:      false,
    disableRestartSnapshot: true,
  });

  await store.setTabValue(10, 'data-persistent-id', { id: 'tab-10', tabId: 10 });
  assert.deepStrictEqual(
    await store.getTabValue(10, 'data-persistent-id'),
    { id: 'tab-10', tabId: 10 }
  );

  await store.removeTabValue(10, 'data-persistent-id');
  assert.strictEqual(await store.getTabValue(10, 'data-persistent-id'), undefined);

  await store.setWindowValue(1, 'tree-structure', [{ parent: -1 }, { parent: 0 }]);
  assert.deepStrictEqual(
    await store.getWindowValue(1, 'tree-structure'),
    [{ parent: -1 }, { parent: 0 }]
  );

  await store.removeWindowValue(1, 'tree-structure');
  assert.strictEqual(await store.getWindowValue(1, 'tree-structure'), undefined);
}

export async function testUndoCloseTombstoneRestore() {
  const { chrome } = createMockChrome();
  const store = createSessionsStore(chrome, {
    autoInitListeners:      false,
    disableRestartSnapshot: true,
  });

  store.rememberTabMeta({
    id:       42,
    url:      'https://example.org/page',
    title:    'Example',
    index:    2,
    windowId: 1,
  });
  await store.setTabValue(42, 'data-persistent-id', { id: 'uid-42', tabId: 42 });
  await store.setTabValue(42, 'ancestors', ['uid-root']);
  await store.setTabValue(42, 'states', ['subtree-collapsed']);

  await store.archiveAndCleanTab(42, { windowId: 1 });
  assert.strictEqual(await store.getTabValue(42, 'data-persistent-id'), undefined);

  const restored = await store.tryRestoreClosedTabValues({
    id:       99,
    url:      'https://example.org/page',
    index:    2,
    windowId: 1,
  });
  assert.strictEqual(restored, true);
  assert.deepStrictEqual(
    await store.getTabValue(99, 'data-persistent-id'),
    { id: 'uid-42', tabId: 42 }
  );
  assert.deepStrictEqual(await store.getTabValue(99, 'ancestors'), ['uid-root']);
  assert.deepStrictEqual(await store.getTabValue(99, 'states'), ['subtree-collapsed']);

  // Tombstone is consumed so a second unrelated tab doesn't steal it.
  const secondRestore = await store.tryRestoreClosedTabValues({
    id:       100,
    url:      'https://example.org/page',
    index:    2,
    windowId: 1,
  });
  assert.strictEqual(secondRestore, false);
}

export async function testRestartSnapshotRecovery() {
  const oldWindows = [
    {
      id:   1,
      type: 'normal',
      tabs: [
        { id: 11, index: 0, url: 'https://a.example/', title: 'A' },
        { id: 12, index: 1, url: 'https://b.example/', title: 'B' },
      ],
    },
  ];
  const { chrome, session } = createMockChrome(oldWindows);
  const store = createSessionsStore(chrome, {
    autoInitListeners:      false,
    disableRestartSnapshot: true,
  });

  await store.setWindowValue(1, 'tree-structure', [{ parent: -1 }, { parent: 0 }]);
  await store.setTabValue(11, 'data-persistent-id', { id: 'uid-a', tabId: 11 });
  await store.setTabValue(12, 'data-persistent-id', { id: 'uid-b', tabId: 12 });
  await store.setTabValue(12, 'ancestors', ['uid-a']);
  await store.writeRestartSnapshot();

  // Simulate cold browser restart: session storage is wiped and IDs change.
  session.raw.clear();
  const restartedWindows = [
    {
      id:   500,
      type: 'normal',
      tabs: [
        { id: 501, index: 0, url: 'https://a.example/', title: 'A' },
        { id: 502, index: 1, url: 'https://b.example/', title: 'B' },
      ],
    },
  ];

  const restored = await store.restoreRestartSnapshotIfNeeded(restartedWindows);
  assert.strictEqual(restored, true);
  assert.deepStrictEqual(
    await store.getWindowValue(500, 'tree-structure'),
    [{ parent: -1 }, { parent: 0 }]
  );
  assert.deepStrictEqual(await store.getTabValue(502, 'ancestors'), ['uid-a']);
  assert.deepStrictEqual(
    await store.getTabValue(501, 'data-persistent-id'),
    { id: 'uid-a', tabId: 11 }
  );
}

export function testRestartPersistentKeysMatchConstants() {
  assert.ok(RESTART_PERSISTENT_TAB_KEYS.has(Constants.kPERSISTENT_ID));
  assert.ok(RESTART_PERSISTENT_TAB_KEYS.has(Constants.kPERSISTENT_ANCESTORS));
  assert.ok(RESTART_PERSISTENT_TAB_KEYS.has(Constants.kPERSISTENT_CHILDREN));
  assert.ok(RESTART_PERSISTENT_TAB_KEYS.has(Constants.kPERSISTENT_STATES));
  assert.ok(RESTART_PERSISTENT_TAB_KEYS.has(Constants.kPERSISTENT_INSERT_BEFORE));
  assert.ok(RESTART_PERSISTENT_TAB_KEYS.has(Constants.kPERSISTENT_INSERT_AFTER));
  assert.ok(RESTART_PERSISTENT_TAB_KEYS.has(Constants.kPERSISTENT_ORIGINAL_OPENER_TAB_ID));
  assert.ok(RESTART_PERSISTENT_TAB_KEYS.has(Constants.kPERSISTENT_ALREADY_GROUPED_FOR_PINNED_OPENER));
  assert.ok(RESTART_PERSISTENT_WINDOW_KEYS.has(Constants.kWINDOW_STATE_TREE_STRUCTURE));
  assert.ok(RESTART_PERSISTENT_WINDOW_KEYS.has(Constants.kWINDOW_STATE_SCROLL_POSITION));
  assert.ok(RESTART_PERSISTENT_WINDOW_KEYS.has(Constants.kWINDOW_STATE_SUBPANEL_PROVIDER_ID));
  assert.ok(RESTART_PERSISTENT_WINDOW_KEYS.has(Constants.kWINDOW_STATE_SUBPANEL_HEIGHT));
  assert.ok(RESTART_PERSISTENT_WINDOW_KEYS.has(Constants.kWINDOW_STATE_SUBPANEL_EFFECTIVE_HEIGHT));
}

export async function testRestartSnapshotPreservesCollapsedStates() {
  const oldWindows = [
    {
      id:   1,
      type: 'normal',
      tabs: [
        { id: 11, index: 0, url: 'https://parent.example/', title: 'Parent' },
        { id: 12, index: 1, url: 'https://child.example/', title: 'Child' },
      ],
    },
  ];
  const { chrome, session } = createMockChrome(oldWindows);
  const store = createSessionsStore(chrome, {
    autoInitListeners:      false,
    disableRestartSnapshot: true,
  });

  await store.setTabValue(11, Constants.kPERSISTENT_STATES, [Constants.kTAB_STATE_SUBTREE_COLLAPSED]);
  await store.writeRestartSnapshot();

  session.raw.clear();
  const restartedWindows = [
    {
      id:   200,
      type: 'normal',
      tabs: [
        { id: 201, index: 0, url: 'https://parent.example/', title: 'Parent' },
        { id: 202, index: 1, url: 'https://child.example/', title: 'Child' },
      ],
    },
  ];
  const restored = await store.restoreRestartSnapshotIfNeeded(restartedWindows);
  assert.strictEqual(restored, true);
  assert.deepStrictEqual(
    await store.getTabValue(201, Constants.kPERSISTENT_STATES),
    [Constants.kTAB_STATE_SUBTREE_COLLAPSED]
  );
}
