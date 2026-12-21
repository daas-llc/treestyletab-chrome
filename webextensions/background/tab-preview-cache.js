/*
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
*/
'use strict';

import {
  log as internalLogger,
  configs,
} from '/common/common.js';

function log(...args) {
  internalLogger('background/tab-preview-cache', ...args);
}

export const kCOMMAND_GET_TAB_PREVIEW = 'treestyletab:get-tab-preview';
const MAX_ENTRIES = 50;
const SESSION_CACHE_PREFIX = 'preview:';
const MIN_CAPTURE_INTERVAL_MS = 800;

const mCache = new Map(); // tabId -> { dataUrl, timestamp, windowId }
const mLastCaptureAtByWindow = new Map();
const mTabIdsByWindow = new Map(); // windowId -> Set<tabId>

function persistPreviewToSession(tabId, entry) {
  const session = typeof chrome !== 'undefined' ? chrome.storage?.session : null;
  if (!session?.set)
    return;
  session.set({ [`${SESSION_CACHE_PREFIX}${tabId}`]: entry }).catch(() => {
    // Ignore storage.session quota errors gracefully.
  });
}

function removePreviewFromSession(tabId) {
  const session = typeof chrome !== 'undefined' ? chrome.storage?.session : null;
  if (!session?.remove)
    return;
  session.remove(`${SESSION_CACHE_PREFIX}${tabId}`).catch(() => {});
}

function untrackTabFromWindow(tabId, windowId) {
  if (windowId == null)
    return;
  const set = mTabIdsByWindow.get(windowId);
  if (set) {
    set.delete(tabId);
    if (set.size === 0)
      mTabIdsByWindow.delete(windowId);
  }
}

function setCachedPreview(tabId, dataUrl, windowId = null) {
  if (tabId == null || !dataUrl)
    return;
  if (mCache.has(tabId)) {
    const prev = mCache.get(tabId);
    untrackTabFromWindow(tabId, prev?.windowId);
    mCache.delete(tabId);
  }
  const entry = {
    dataUrl,
    timestamp: Date.now(),
    windowId,
  };
  mCache.set(tabId, entry);
  if (windowId != null) {
    let set = mTabIdsByWindow.get(windowId);
    if (!set) {
      set = new Set();
      mTabIdsByWindow.set(windowId, set);
    }
    set.add(tabId);
  }
  while (mCache.size > MAX_ENTRIES) {
    const oldestKey = mCache.keys().next().value;
    const oldestEntry = mCache.get(oldestKey);
    untrackTabFromWindow(oldestKey, oldestEntry?.windowId);
    mCache.delete(oldestKey);
    removePreviewFromSession(oldestKey);
  }
  persistPreviewToSession(tabId, entry);
}

export async function getCachedPreviewAsync(tabId) {
  const cached = getCachedPreview(tabId);
  if (cached)
    return cached;
  const session = typeof chrome !== 'undefined' ? chrome.storage?.session : null;
  if (!session?.get)
    return null;
  try {
    const key = `${SESSION_CACHE_PREFIX}${tabId}`;
    const result = await session.get(key);
    const entry = result?.[key];
    if (entry?.dataUrl) {
      mCache.set(tabId, entry);
      return entry.dataUrl;
    }
  }
  catch(_error) {
  }
  return null;
}

export function getCachedPreview(tabId) {
  const entry = mCache.get(tabId);
  if (!entry)
    return null;
  // Refresh LRU position.
  mCache.delete(tabId);
  mCache.set(tabId, entry);
  return entry.dataUrl;
}

async function isIncognitoTab(tabId, incognitoHint) {
  if (typeof incognitoHint === 'boolean')
    return incognitoHint;
  if (tabId == null || typeof chrome === 'undefined' || typeof chrome.tabs?.get !== 'function')
    return false;
  try {
    const tab = await chrome.tabs.get(tabId);
    return !!tab?.incognito;
  }
  catch(_error) {
    return true; // fail closed if tab cannot be inspected
  }
}

export async function captureTabPreview(tabId, windowId, { force = false, incognito } = {}) {
  if (typeof chrome === 'undefined' || typeof chrome.tabs?.captureVisibleTab !== 'function')
    return null;

  // Never passively capture screenshots when tab previews are disabled.
  if (!force && !configs.tabPreviewTooltip)
    return null;

  // Never capture or persist screenshots of Incognito tabs.
  if (await isIncognitoTab(tabId, incognito))
    return null;

  const now = Date.now();
  const lastAt = mLastCaptureAtByWindow.get(windowId) || 0;
  if (!force && now - lastAt < MIN_CAPTURE_INTERVAL_MS)
    return getCachedPreview(tabId);

  mLastCaptureAtByWindow.set(windowId, now);
  try {
    const dataUrl = await chrome.tabs.captureVisibleTab(windowId, {
      format:  'jpeg',
      quality: 60,
    });
    if (dataUrl) {
      setCachedPreview(tabId, dataUrl, windowId);
      return dataUrl;
    }
  }
  catch(_error) {
    // Expected on chrome://, Chrome Web Store, or unfocused/minimized windows.
    log(`captureTabPreview skipped for tab ${tabId} in window ${windowId}`);
  }
  return getCachedPreview(tabId);
}

function initListeners() {
  if (typeof browser === 'undefined' || !browser.tabs)
    return;

  const EXTENSION_ORIGIN = browser.runtime.getURL('');

  browser.tabs.onActivated?.addListener?.(activeInfo => {
    if (!configs.tabPreviewTooltip)
      return;
    captureTabPreview(activeInfo.tabId, activeInfo.windowId).catch(() => {});
  });

  browser.tabs.onUpdated?.addListener?.((tabId, changeInfo, tab) => {
    if (!configs.tabPreviewTooltip || tab?.incognito)
      return;
    if (changeInfo?.status === 'complete' && tab?.active && tab.windowId != null) {
      captureTabPreview(tabId, tab.windowId, { incognito: false }).catch(() => {});
    }
  });

  browser.tabs.onRemoved?.addListener?.(tabId => {
    const prev = mCache.get(tabId);
    untrackTabFromWindow(tabId, prev?.windowId);
    mCache.delete(tabId);
    removePreviewFromSession(tabId);
  });

  browser.windows?.onRemoved?.addListener?.(windowId => {
    mLastCaptureAtByWindow.delete(windowId);
    const tabIds = mTabIdsByWindow.get(windowId);
    if (tabIds) {
      for (const tabId of tabIds) {
        mCache.delete(tabId);
        removePreviewFromSession(tabId);
      }
      mTabIdsByWindow.delete(windowId);
    }
  });

  browser.runtime?.onMessage?.addListener?.((message, sender) => {
    if (!message ||
        message.type !== kCOMMAND_GET_TAB_PREVIEW ||
        sender?.id !== browser.runtime.id ||
        typeof sender.url !== 'string' ||
        !sender.url.startsWith(EXTENSION_ORIGIN))
      return;
    const { tabId, windowId, active, incognito } = message;
    if (incognito)
      return Promise.resolve(null);
    if (active && windowId != null) {
      return captureTabPreview(tabId, windowId, { force: true, incognito });
    }
    return isIncognitoTab(tabId, incognito).then(isIncognito =>
      isIncognito ? null : getCachedPreviewAsync(tabId)
    );
  });
}

// Only register capture listeners in the background context (Service Worker)
// when native tabs.captureTab is absent (Chrome).
if (typeof browser !== 'undefined' &&
    typeof browser.tabs?.captureTab !== 'function') {
  initListeners();
}
