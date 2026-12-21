/*
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
*/
'use strict';

import { createSessionsStore } from './sessions-store.js';

export const IS_CHROME = typeof globalThis.chrome !== 'undefined' &&
  typeof globalThis.chrome.runtime !== 'undefined' &&
  !(globalThis.browser?.runtime?.getBrowserInfo);

const CHROME_SUPPORTED_CONTEXTS = new Set([
  'all',
  'page',
  'frame',
  'selection',
  'link',
  'editable',
  'image',
  'video',
  'audio',
  'launcher',
  'browser_action',
  'page_action',
  'action',
]);

const MENU_DISALLOWED_PROPS = [
  'icons',
  'viewTypes',
  'command',
  'tabId',
];

const TABS_CREATE_DISALLOWED_PROPS = [
  'cookieStoreId',
  'discarded',
  'title',
  'muted',
  'openInReaderMode',
];

const TABS_UPDATE_DISALLOWED_PROPS = [
  'successorTabId',
  'loadReplace',
];

const TABS_QUERY_DISALLOWED_PROPS = [
  'cookieStoreId',
  'hidden',
  'attention',
  'successorTabId',
];

const TABS_HIGHLIGHT_DISALLOWED_PROPS = [
  'populate',
];

const WINDOWS_CREATE_DISALLOWED_PROPS = [
  'cookieStoreId',
  'allowScriptsToClose',
  'titlePreface',
];

const ICON_FRAGMENT_PNG_MAP = {
  '16': {
    default: 'resources/icons/chrome/16.png',
    toolbar: 'resources/icons/chrome/toolbar-16.png',
    dark:    'resources/icons/chrome/toolbar-dark-16.png',
  },
  '20': {
    default: 'resources/icons/chrome/32.png',
    toolbar: 'resources/icons/chrome/toolbar-32.png',
    dark:    'resources/icons/chrome/toolbar-dark-32.png',
  },
  '24': {
    default: 'resources/icons/chrome/32.png',
    toolbar: 'resources/icons/chrome/toolbar-32.png',
    dark:    'resources/icons/chrome/toolbar-dark-32.png',
  },
  '32': {
    default: 'resources/icons/chrome/32.png',
    toolbar: 'resources/icons/chrome/toolbar-32.png',
    dark:    'resources/icons/chrome/toolbar-dark-32.png',
  },
  '48': {
    default: 'resources/icons/chrome/48.png',
    toolbar: 'resources/icons/chrome/48.png',
    dark:    'resources/icons/chrome/48.png',
  },
  '64': {
    default: 'resources/icons/chrome/128.png',
    toolbar: 'resources/icons/chrome/128.png',
    dark:    'resources/icons/chrome/128.png',
  },
  '128': {
    default: 'resources/icons/chrome/128.png',
    toolbar: 'resources/icons/chrome/128.png',
    dark:    'resources/icons/chrome/128.png',
  },
};

function stripProps(obj, disallowed) {
  if (!obj || typeof obj !== 'object')
    return obj;
  const copy = { ...obj };
  for (const prop of disallowed) {
    delete copy[prop];
  }
  return copy;
}

function mapSvgIconPath(svgPath, sizeHint) {
  if (typeof svgPath !== 'string' || !svgPath.includes('.svg'))
    return svgPath;
  const size = String(sizeHint || '32');
  const bucket = ICON_FRAGMENT_PNG_MAP[size] || ICON_FRAGMENT_PNG_MAP['32'];
  if (svgPath.includes('dark') || svgPath.includes('inverted'))
    return bucket.dark;
  if (svgPath.includes('toolbar'))
    return bucket.toolbar;
  return bucket.default;
}

function normalizeIconDetails(details) {
  if (!details || typeof details !== 'object')
    return details;
  const copy = { ...details };
  if (typeof copy.path === 'string') {
    copy.path = mapSvgIconPath(copy.path, '32');
  }
  else if (copy.path && typeof copy.path === 'object') {
    const mapped = {};
    for (const [size, p] of Object.entries(copy.path)) {
      if (size === '16' || size === '32') {
        mapped[size] = mapSvgIconPath(p, size);
      }
    }
    copy.path = Object.keys(mapped).length > 0 ? mapped : {
      16: 'resources/icons/chrome/toolbar-16.png',
      32: 'resources/icons/chrome/toolbar-32.png',
    };
  }
  return copy;
}

function sanitizeMenuProperties(props) {
  if (!props || typeof props !== 'object')
    return { sanitized: props, emptyContexts: false };

  const sanitized = stripProps(props, MENU_DISALLOWED_PROPS);
  // Chrome rejects `parentId: null` (expects integer, string, or omitted).
  if (sanitized.parentId == null)
    delete sanitized.parentId;
  if (sanitized.title === undefined)
    delete sanitized.title;
  if (Array.isArray(props.contexts)) {
    const filtered = [];
    for (const ctx of props.contexts) {
      if (!CHROME_SUPPORTED_CONTEXTS.has(ctx))
        continue;
      const mapped = ctx === 'browser_action' ? 'action' : ctx;
      if (!filtered.includes(mapped))
        filtered.push(mapped);
    }
    if (filtered.length === 0)
      return { sanitized, emptyContexts: true };
    sanitized.contexts = filtered;
  }
  return { sanitized, emptyContexts: false };
}

function parseChromeVersion(userAgent = '') {
  const match = String(userAgent).match(/(?:Chrome|Chromium|Edg)\/([\d.]+)/);
  return match ? match[1] : '120.0.0.0';
}

function createNoopEvent() {
  return {
    addListener() {},
    removeListener() {},
    hasListener() { return false; },
  };
}

export function createBrowserCompat(chromeApi, sessionsStore) {
  const skippedMenuIds = new Set();

  const runtimeCompat = new Proxy(chromeApi.runtime || {}, {
    get(target, prop) {
      if (prop === 'getBrowserInfo') {
        return () => Promise.resolve({
          name:    'Chrome',
          vendor:  'Google',
          version: parseChromeVersion(typeof navigator !== 'undefined' ? navigator.userAgent : ''),
          buildID: '',
        });
      }
      const value = target[prop];
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });

  const actionBase = chromeApi.action || chromeApi.browserAction || {};
  const actionCompat = new Proxy(actionBase, {
    get(target, prop) {
      if (prop === 'setIcon') {
        return details => {
          if (!target.setIcon)
            return Promise.resolve();
          return target.setIcon(normalizeIconDetails(details));
        };
      }
      const value = target[prop];
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });

  const contextMenusBase = chromeApi.contextMenus || {};
  const wrapMenuCallback = callback => () => {
    // Consume Chrome's lastError (e.g., duplicate menu IDs across SW restarts)
    // to prevent unchecked lastError noise in DevTools.
    void chromeApi.runtime?.lastError;
    if (typeof callback === 'function')
      callback();
  };
  const menusCompat = {
    create(props, callback) {
      const { sanitized, emptyContexts } = sanitizeMenuProperties(props);
      if (emptyContexts) {
        if (props?.id != null)
          skippedMenuIds.add(props.id);
        if (typeof callback === 'function')
          callback();
        return props?.id;
      }
      if (props?.id != null)
        skippedMenuIds.delete(props.id);
      if (typeof contextMenusBase.create !== 'function')
        return props?.id;
      return contextMenusBase.create(sanitized, wrapMenuCallback(callback));
    },
    update(id, props, callback) {
      if (skippedMenuIds.has(id)) {
        if (typeof callback === 'function')
          callback();
        return Promise.resolve();
      }
      const { sanitized, emptyContexts } = sanitizeMenuProperties(props);
      if (emptyContexts) {
        if (typeof callback === 'function')
          callback();
        return Promise.resolve();
      }
      if (typeof contextMenusBase.update !== 'function')
        return Promise.resolve();
      return new Promise(resolve => {
        contextMenusBase.update(id, sanitized, () => {
          void chromeApi.runtime?.lastError;
          if (typeof callback === 'function')
            callback();
          resolve();
        });
      });
    },
    remove(id, callback) {
      if (skippedMenuIds.has(id)) {
        skippedMenuIds.delete(id);
        if (typeof callback === 'function')
          callback();
        return Promise.resolve();
      }
      if (typeof contextMenusBase.remove !== 'function')
        return Promise.resolve();
      return new Promise(resolve => {
        contextMenusBase.remove(id, () => {
          void chromeApi.runtime?.lastError;
          if (typeof callback === 'function')
            callback();
          resolve();
        });
      });
    },
    removeAll(callback) {
      skippedMenuIds.clear();
      if (typeof contextMenusBase.removeAll !== 'function')
        return Promise.resolve();
      return new Promise(resolve => {
        contextMenusBase.removeAll(() => {
          void chromeApi.runtime?.lastError;
          if (typeof callback === 'function')
            callback();
          resolve();
        });
      });
    },
    onClicked:       contextMenusBase.onClicked || createNoopEvent(),
    onShown:         createNoopEvent(),
    onHidden:        createNoopEvent(),
    overrideContext: () => {},
    refresh:         () => Promise.resolve(),
  };

  const tabsBase = chromeApi.tabs || {};
  const onUpdatedBase = tabsBase.onUpdated || createNoopEvent();
  const onUpdatedCompat = new Proxy(onUpdatedBase, {
    get(target, prop) {
      if (prop === 'addListener') {
        // Firefox accepts a 2nd `filter` argument; Chrome throws if passed.
        return (listener, _filter) => target.addListener(listener);
      }
      const value = target[prop];
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });

  const tabsCompat = new Proxy(tabsBase, {
    get(target, prop) {
      if (prop === 'onUpdated')
        return onUpdatedCompat;
      if (prop === 'create') {
        return createProperties => {
          const wantDiscarded = !!createProperties?.discarded;
          const wantMuted = typeof createProperties?.muted === 'boolean' ? createProperties.muted : undefined;
          const cleaned = stripProps(createProperties, TABS_CREATE_DISALLOWED_PROPS);
          if (wantDiscarded && cleaned)
            cleaned.active = false;
          return target.create(cleaned).then(async tab => {
            if (!tab || tab.id == null)
              return tab;
            if (wantMuted !== undefined && typeof target.update === 'function') {
              await target.update(tab.id, { muted: wantMuted }).catch(() => {});
              tab.mutedInfo = { ...(tab.mutedInfo || {}), muted: wantMuted };
            }
            if (wantDiscarded && !tab.active && typeof target.discard === 'function') {
              const discardedTab = await target.discard(tab.id).catch(() => null);
              if (discardedTab)
                return discardedTab;
            }
            return tab;
          });
        };
      }
      if (prop === 'update') {
        return (tabId, updateProperties) => {
          const isSingleArg = typeof tabId === 'object' && updateProperties === undefined;
          const cleaned = stripProps(isSingleArg ? tabId : updateProperties, TABS_UPDATE_DISALLOWED_PROPS);
          // Chrome rejects openerTabId < 0 (Firefox uses TAB_ID_NONE === -1 to clear it).
          if (cleaned && typeof cleaned.openerTabId === 'number' && cleaned.openerTabId < 0)
            delete cleaned.openerTabId;
          if (cleaned && Object.keys(cleaned).length === 0) {
            if (!isSingleArg && typeof tabId === 'number')
              return target.get(tabId);
            return Promise.resolve();
          }
          if (isSingleArg)
            return target.update(cleaned);
          return target.update(tabId, cleaned);
        };
      }
      if (prop === 'query') {
        return queryInfo => target.query(stripProps(queryInfo, TABS_QUERY_DISALLOWED_PROPS));
      }
      if (prop === 'highlight') {
        return highlightInfo => target.highlight(stripProps(highlightInfo, TABS_HIGHLIGHT_DISALLOWED_PROPS));
      }
      if (prop === 'move') {
        return (tabIds, moveProperties) => target.move(tabIds, moveProperties).then(result => {
          // Firefox always returns an array when passed an array of tabIds;
          // Chrome returns a single Tab object for a 1-element array.
          if (Array.isArray(tabIds))
            return Array.isArray(result) ? result : (result ? [result] : []);
          return result;
        });
      }
      if (prop === 'group') {
        return options => {
          const clean = { ...(options || {}) };
          if (clean.groupId == null)
            delete clean.groupId;
          return target.group(clean);
        };
      }
      if (prop === 'executeScript') {
        return (tabId, details) => {
          const scripting = chromeApi.scripting;
          if (!scripting?.executeScript) {
            return Promise.reject(new Error('chrome.scripting.executeScript is unavailable'));
          }
          const targetObj = { tabId };
          if (details?.frameId != null)
            targetObj.frameIds = [details.frameId];
          if (details?.allFrames)
            targetObj.allFrames = true;
          if (details?.file) {
            return scripting.executeScript({
              target: targetObj,
              files:  [details.file],
            }).then(results => (results || []).map(r => r.result));
          }
          return Promise.reject(new Error('MV3 does not support executeScript with inline code strings'));
        };
      }
      const value = target[prop];
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });

  const windowsBase = chromeApi.windows || {};
  const windowsCompat = new Proxy(windowsBase, {
    get(target, prop) {
      if (prop === 'create') {
        return createData => target.create(stripProps(createData, WINDOWS_CREATE_DISALLOWED_PROPS));
      }
      const value = target[prop];
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });

  const searchBase = chromeApi.search || {};
  const searchCompat = {
    ...searchBase,
    search(options = {}) {
      if (typeof searchBase.query !== 'function')
        return Promise.reject(new Error('chrome.search.query is unavailable'));
      const queryInfo = {
        text: options.query ?? options.text ?? '',
      };
      if (options.tabId != null)
        queryInfo.tabId = options.tabId;
      if (options.disposition)
        queryInfo.disposition = options.disposition;
      return searchBase.query(queryInfo);
    },
    query: searchBase.query ? searchBase.query.bind(searchBase) : undefined,
  };

  const sidePanelBase = chromeApi.sidePanel || {};
  async function close(options) {
    if (typeof sidePanelBase.close !== 'function')
      return Promise.resolve();
    if (options?.tabId != null)
      return sidePanelBase.close({ tabId: options.tabId });
    if (options?.windowId != null)
      return sidePanelBase.close({ windowId: options.windowId });
    return chromeApi.windows.getLastFocused().then(win => sidePanelBase.close({ windowId: win.id }));
  }

  const sidebarActionCompat = {
    setPanel({ panel } = {}) {
      if (typeof sidePanelBase.setOptions !== 'function' || !panel)
        return Promise.resolve();
      let path = panel;
      try {
        const parsed = new URL(panel);
        path = parsed.pathname.replace(/^\//, '');
      }
      catch(_error) {
        path = String(panel).replace(/^\//, '');
      }
      return sidePanelBase.setOptions({ path });
    },
    setIcon() {
      return Promise.resolve();
    },
    open(options) {
      if (typeof sidePanelBase.open !== 'function')
        return Promise.resolve();
      if (options?.windowId != null)
        return sidePanelBase.open({ windowId: options.windowId });
      return chromeApi.windows.getLastFocused().then(win => sidePanelBase.open({ windowId: win.id }));
    },
    close,
    toggle(options) {
      if (options?.isOpen && typeof sidePanelBase.close === 'function')
        return close(options);
      return sidebarActionCompat.open(options);
    },
  };

  const sessionsBase = chromeApi.sessions || {};
  const sessionsCompat = new Proxy(sessionsBase, {
    get(target, prop) {
      if (sessionsStore && prop in sessionsStore && typeof sessionsStore[prop] === 'function') {
        return sessionsStore[prop];
      }
      const value = target[prop];
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });

  const themeCompat = chromeApi.theme || {
    getCurrent: () => Promise.resolve({}),
    onUpdated:  createNoopEvent(),
  };

  const contextualIdentitiesCompat = chromeApi.contextualIdentities;

  const overrides = {
    runtime:       runtimeCompat,
    action:        actionCompat,
    browserAction: actionCompat,
    menus:         menusCompat,
    contextMenus:  menusCompat,
    tabs:          tabsCompat,
    windows:       windowsCompat,
    search:        searchCompat,
    sidebarAction: sidebarActionCompat,
    sessions:      sessionsCompat,
    theme:         themeCompat,
  };
  if (contextualIdentitiesCompat) {
    overrides.contextualIdentities = contextualIdentitiesCompat;
  }

  return new Proxy(chromeApi, {
    get(target, prop) {
      if (prop in overrides)
        return overrides[prop];
      const value = target[prop];
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
}

export let sessionsStore = null;

// Chrome 145+/159+ exposes a partial native `globalThis.browser` object
// (without Firefox-only APIs like `menus`, `sessions.*TabValue`, `sidebarAction`,
// `theme`, `runtime.getBrowserInfo`, or `tabs.onUpdated` filter stripping).
// Always install our compatibility wrapper whenever `IS_CHROME` is true.
if (IS_CHROME) {
  const baseApi = globalThis.chrome;
  sessionsStore = createSessionsStore(baseApi);
  const compatBrowser = createBrowserCompat(baseApi, sessionsStore);
  try {
    globalThis.browser = compatBrowser;
  }
  catch(_error) {
    Object.defineProperty(globalThis, 'browser', {
      value:        compatBrowser,
      writable:     true,
      configurable: true,
    });
  }
  // If `globalThis.browser` was a non-configurable native accessor, verify our
  // override took effect; otherwise fall back to patching missing APIs in place.
  if (globalThis.browser !== compatBrowser && globalThis.browser) {
    for (const key of ['runtime', 'action', 'browserAction', 'menus', 'contextMenus', 'tabs', 'windows', 'search', 'sidebarAction', 'sessions', 'theme']) {
      try {
        Object.defineProperty(globalThis.browser, key, {
          value:        compatBrowser[key],
          writable:     true,
          configurable: true,
        });
      }
      catch(_err) {
        // Non-configurable property on native browser object.
      }
    }
  }
}
