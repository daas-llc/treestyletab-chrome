/*
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
*/
'use strict';

export const TOMBSTONES_KEY = '__closed_tab_tombstones__';
export const RESTART_SNAPSHOT_KEY = '__tst_restart_snapshot__';
export const MAX_TOMBSTONES = 50;
export const RESTART_SNAPSHOT_DEBOUNCE_MS = 1000;

// Keys persisted across full browser restarts (matches common/constants.js).
export const RESTART_PERSISTENT_TAB_KEYS = new Set([
  'extension:treestyletab@piro.sakura.ne.jp:data-persistent-id',
  'extension:treestyletab@piro.sakura.ne.jp:ancestors',
  'extension:treestyletab@piro.sakura.ne.jp:children',
  'extension:treestyletab@piro.sakura.ne.jp:special-tab-states',
  'extension:treestyletab@piro.sakura.ne.jp:insert-before',
  'extension:treestyletab@piro.sakura.ne.jp:insert-after',
  'extension:treestyletab@piro.sakura.ne.jp:subtree-collapsed',
  'extension:treestyletab@piro.sakura.ne.jp:data-original-opener-tab-id',
  'extension:treestyletab@piro.sakura.ne.jp:data-already-grouped-for-pinned-opener',
  'data-persistent-id',
  'ancestors',
  'children',
  'special-tab-states',
  'states', // legacy alias kept for older snapshots
  'insert-before',
  'insert-after',
  'subtree-collapsed',
  'data-original-opener-tab-id',
  'data-already-grouped-for-pinned-opener',
]);

export const RESTART_PERSISTENT_WINDOW_KEYS = new Set([
  'extension:treestyletab@piro.sakura.ne.jp:tree-structure',
  'extension:treestyletab@piro.sakura.ne.jp:scroll-position',
  'tree-structure',
  'scroll-position',
  'subpanel-provider-id',
  'subpanel-height',
  'subpanel-effective-height',
  'pinned-container-fixed-height',
  'uniqueId',
]);

function tabStorageKey(tabId, key) {
  return `t:${tabId}:${key}`;
}

function windowStorageKey(windowId, key) {
  return `w:${windowId}:${key}`;
}

function isServiceWorkerContext() {
  return typeof ServiceWorkerGlobalScope !== 'undefined' &&
         globalThis instanceof ServiceWorkerGlobalScope;
}

export function createSessionsStore(chromeApi, options = {}) {
  const sessionStorage = chromeApi?.storage?.session;
  const localStorageArea = chromeApi?.storage?.local;
  const debounceMs = options.debounceMs ?? RESTART_SNAPSHOT_DEBOUNCE_MS;
  const maxTombstones = options.maxTombstones ?? MAX_TOMBSTONES;
  const tabMetaCache = new Map(); // tabId -> { url, title, index, windowId }
  let snapshotTimer = null;
  let listenersInitialized = false;

  async function storageGet(area, keys) {
    if (!area)
      return {};
    return await area.get(keys);
  }

  async function storageSet(area, items) {
    if (!area)
      return;
    await area.set(items);
  }

  async function storageRemove(area, keys) {
    if (!area)
      return;
    await area.remove(keys);
  }

  function scheduleRestartSnapshot() {
    if (!localStorageArea || options.disableRestartSnapshot)
      return;
    if (snapshotTimer)
      clearTimeout(snapshotTimer);
    snapshotTimer = setTimeout(() => {
      snapshotTimer = null;
      writeRestartSnapshot().catch(() => {});
    }, debounceMs);
  }

  async function writeRestartSnapshot() {
    if (!sessionStorage || !localStorageArea || !chromeApi?.windows?.getAll)
      return;
    const [allSession, windows] = await Promise.all([
      storageGet(sessionStorage, null),
      chromeApi.windows.getAll({ populate: true, windowTypes: ['normal', 'panel', 'popup'] }),
    ]);

    const snapshotWindows = [];
    for (const win of windows || []) {
      if (win.incognito)
        continue;
      const winPrefix = `w:${win.id}:`;
      const windowValues = {};
      for (const [k, v] of Object.entries(allSession)) {
        if (!k.startsWith(winPrefix))
          continue;
        const shortKey = k.slice(winPrefix.length);
        if (RESTART_PERSISTENT_WINDOW_KEYS.has(shortKey))
          windowValues[shortKey] = v;
      }

      const tabs = [];
      for (const tab of win.tabs || []) {
        if (tab.incognito)
          continue;
        const tabPrefix = `t:${tab.id}:`;
        const values = {};
        for (const [k, v] of Object.entries(allSession)) {
          if (!k.startsWith(tabPrefix))
            continue;
          const shortKey = k.slice(tabPrefix.length);
          if (RESTART_PERSISTENT_TAB_KEYS.has(shortKey))
            values[shortKey] = v;
        }
        tabs.push({
          url:   tab.url || tab.pendingUrl || '',
          title: tab.title || '',
          index: tab.index,
          values,
        });
      }

      snapshotWindows.push({
        type: win.type,
        windowValues,
        tabs,
      });
    }

    await storageSet(localStorageArea, {
      [RESTART_SNAPSHOT_KEY]: {
        savedAt: Date.now(),
        windows: snapshotWindows,
      },
    });
  }

  async function restoreRestartSnapshotIfNeeded(windows) {
    if (!sessionStorage || !localStorageArea || !Array.isArray(windows) || windows.length === 0)
      return false;

    // If session storage already has live tab/window keys, this is a SW wake,
    // not a cold browser restart.
    const existing = await storageGet(sessionStorage, null);
    const hasLiveEntries = Object.keys(existing).some(k => k.startsWith('t:') || k.startsWith('w:'));
    if (hasLiveEntries)
      return false;

    const stored = await storageGet(localStorageArea, RESTART_SNAPSHOT_KEY);
    const snapshot = stored?.[RESTART_SNAPSHOT_KEY];
    if (!snapshot || !Array.isArray(snapshot.windows) || snapshot.windows.length === 0)
      return false;

    const usedSnapshots = new Set();
    const writes = {};
    let restoredAny = false;

    for (const win of windows) {
      const liveTabs = win.tabs || [];
      if (liveTabs.length === 0)
        continue;

      const liveUrlSet = new Set(liveTabs.map(t => t.url || t.pendingUrl || '').filter(Boolean));
      let bestIdx = -1;
      let bestScore = 0;

      for (let i = 0; i < snapshot.windows.length; i++) {
        if (usedSnapshots.has(i))
          continue;
        const cand = snapshot.windows[i];
        const candUrls = (cand.tabs || []).map(t => t.url).filter(Boolean);
        let overlap = 0;
        for (const u of candUrls) {
          if (liveUrlSet.has(u))
            overlap++;
        }
        const score = candUrls.length > 0 ? overlap / Math.max(candUrls.length, liveTabs.length) : 0;
        if (score > bestScore && overlap >= 1) {
          bestScore = score;
          bestIdx = i;
        }
      }

      if (bestIdx < 0 || bestScore < 0.3)
        continue;

      usedSnapshots.add(bestIdx);
      const matched = snapshot.windows[bestIdx];

      for (const [k, v] of Object.entries(matched.windowValues || {})) {
        writes[windowStorageKey(win.id, k)] = v;
        restoredAny = true;
      }

      // Match tabs in order by URL first, then fallback to exact index.
      const usedSnapTabs = new Set();
      for (const liveTab of liveTabs) {
        const url = liveTab.url || liveTab.pendingUrl || '';
        let snapTabIdx = -1;

        for (let j = 0; j < matched.tabs.length; j++) {
          if (usedSnapTabs.has(j))
            continue;
          if (matched.tabs[j].url === url && url !== '') {
            snapTabIdx = j;
            break;
          }
        }
        if (snapTabIdx < 0 &&
            matched.tabs[liveTab.index] &&
            !usedSnapTabs.has(liveTab.index) &&
            matched.tabs[liveTab.index].url === url) {
          snapTabIdx = liveTab.index;
        }
        if (snapTabIdx < 0)
          continue;

        usedSnapTabs.add(snapTabIdx);
        for (const [k, v] of Object.entries(matched.tabs[snapTabIdx].values || {})) {
          writes[tabStorageKey(liveTab.id, k)] = v;
          restoredAny = true;
        }
      }
    }

    if (restoredAny)
      await storageSet(sessionStorage, writes);
    return restoredAny;
  }

  async function getTabValue(tabId, key) {
    if (tabId == null || !key)
      return undefined;
    const storageKey = tabStorageKey(tabId, key);
    const result = await storageGet(sessionStorage, storageKey);
    return result[storageKey];
  }

  async function setTabValue(tabId, key, value) {
    if (tabId == null || !key)
      return;
    const storageKey = tabStorageKey(tabId, key);
    await storageSet(sessionStorage, { [storageKey]: value });
    if (RESTART_PERSISTENT_TAB_KEYS.has(key))
      scheduleRestartSnapshot();
  }

  async function removeTabValue(tabId, key) {
    if (tabId == null || !key)
      return;
    await storageRemove(sessionStorage, tabStorageKey(tabId, key));
    if (RESTART_PERSISTENT_TAB_KEYS.has(key))
      scheduleRestartSnapshot();
  }

  async function getWindowValue(windowId, key) {
    if (windowId == null || !key)
      return undefined;
    const storageKey = windowStorageKey(windowId, key);
    const result = await storageGet(sessionStorage, storageKey);
    return result[storageKey];
  }

  async function setWindowValue(windowId, key, value) {
    if (windowId == null || !key)
      return;
    const storageKey = windowStorageKey(windowId, key);
    await storageSet(sessionStorage, { [storageKey]: value });
    if (RESTART_PERSISTENT_WINDOW_KEYS.has(key))
      scheduleRestartSnapshot();
  }

  async function removeWindowValue(windowId, key) {
    if (windowId == null || !key)
      return;
    await storageRemove(sessionStorage, windowStorageKey(windowId, key));
    if (RESTART_PERSISTENT_WINDOW_KEYS.has(key))
      scheduleRestartSnapshot();
  }

  function rememberTabMeta(tab) {
    if (!tab || tab.id == null)
      return;
    tabMetaCache.set(tab.id, {
      url:       tab.url || tab.pendingUrl || '',
      title:     tab.title || '',
      index:     tab.index,
      windowId:  tab.windowId,
      incognito: !!tab.incognito,
    });
  }

  async function archiveAndCleanTab(tabId, removeInfo) {
    const prefix = `t:${tabId}:`;
    const all = await storageGet(sessionStorage, null);
    const keysToRemove = [];
    const values = {};
    for (const [k, v] of Object.entries(all)) {
      if (!k.startsWith(prefix))
        continue;
      keysToRemove.push(k);
      values[k.slice(prefix.length)] = v;
    }

    const meta = tabMetaCache.get(tabId);
    tabMetaCache.delete(tabId);

    if (keysToRemove.length > 0 && meta?.url && !meta.incognito) {
      const existing = await storageGet(sessionStorage, TOMBSTONES_KEY);
      const tombstones = Array.isArray(existing[TOMBSTONES_KEY]) ? existing[TOMBSTONES_KEY] : [];
      tombstones.unshift({
        url:      meta.url,
        title:    meta.title || '',
        index:    meta.index,
        windowId: removeInfo?.windowId ?? meta.windowId,
        closedAt: Date.now(),
        values,
      });
      if (tombstones.length > maxTombstones)
        tombstones.length = maxTombstones;
      await storageSet(sessionStorage, { [TOMBSTONES_KEY]: tombstones });
    }

    if (keysToRemove.length > 0)
      await storageRemove(sessionStorage, keysToRemove);

    scheduleRestartSnapshot();
  }

  async function cleanWindow(windowId) {
    const prefix = `w:${windowId}:`;
    const all = await storageGet(sessionStorage, null);
    const keysToRemove = Object.keys(all).filter(k => k.startsWith(prefix));
    if (keysToRemove.length > 0)
      await storageRemove(sessionStorage, keysToRemove);
    scheduleRestartSnapshot();
  }

  async function tryRestoreClosedTabValues(tab) {
    const url = tab?.url || tab?.pendingUrl || '';
    if (!tab || tab.id == null || !url || tab.incognito)
      return false;

    const existing = await storageGet(sessionStorage, TOMBSTONES_KEY);
    const tombstones = Array.isArray(existing[TOMBSTONES_KEY]) ? existing[TOMBSTONES_KEY] : [];
    if (tombstones.length === 0)
      return false;

    // Prefer exact URL + index + window match, then URL + window, then URL.
    let matchIdx = tombstones.findIndex(entry =>
      entry.url === url &&
      entry.windowId === tab.windowId &&
      entry.index === tab.index
    );
    if (matchIdx < 0) {
      matchIdx = tombstones.findIndex(entry =>
        entry.url === url &&
        entry.windowId === tab.windowId
      );
    }
    if (matchIdx < 0) {
      matchIdx = tombstones.findIndex(entry => entry.url === url);
    }
    if (matchIdx < 0)
      return false;

    const [entry] = tombstones.splice(matchIdx, 1);
    const writes = { [TOMBSTONES_KEY]: tombstones };
    for (const [k, v] of Object.entries(entry.values || {})) {
      writes[tabStorageKey(tab.id, k)] = v;
    }
    await storageSet(sessionStorage, writes);
    return true;
  }

  function initListeners() {
    if (listenersInitialized || !chromeApi?.tabs)
      return;
    listenersInitialized = true;

    chromeApi.tabs.onCreated?.addListener?.(tab => {
      rememberTabMeta(tab);
    });
    chromeApi.tabs.onUpdated?.addListener?.((_tabId, _changeInfo, tab) => {
      rememberTabMeta(tab);
    });
    chromeApi.tabs.onRemoved?.addListener?.((tabId, removeInfo) => {
      archiveAndCleanTab(tabId, removeInfo).catch(() => {});
    });
    chromeApi.windows?.onRemoved?.addListener?.(windowId => {
      cleanWindow(windowId).catch(() => {});
    });

    // Seed tabMetaCache after SW wake so closed tabs preserve incognito/URL flags.
    chromeApi.tabs.query?.({})?.then?.(tabs => {
      for (const tab of tabs || []) {
        rememberTabMeta(tab);
      }
    })?.catch?.(() => {});
  }

  // Only register cleanup listeners automatically in the Service Worker so
  // side panel / options pages don't race to write duplicate tombstones.
  if (options.autoInitListeners ?? isServiceWorkerContext()) {
    initListeners();
  }

  return {
    getTabValue,
    setTabValue,
    removeTabValue,
    getWindowValue,
    setWindowValue,
    removeWindowValue,
    rememberTabMeta,
    archiveAndCleanTab,
    cleanWindow,
    tryRestoreClosedTabValues,
    writeRestartSnapshot,
    restoreRestartSnapshotIfNeeded,
    initListeners,
  };
}
