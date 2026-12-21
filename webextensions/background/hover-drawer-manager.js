/*
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
*/
'use strict';

import { IS_CHROME } from '/compat/chrome-compat.js';
import {
  configs,
} from '/common/common.js';
import * as Permissions from '/common/permissions.js';
import * as SidebarConnection from '/common/sidebar-connection.js';

const CONTENT_SCRIPT_ID = 'tst-hover-drawer';
const CONTENT_SCRIPT_FILE = 'compat/hover-drawer.js';

let mCachedSide = 'right';

async function getCurrentSide() {
  if (!IS_CHROME || typeof chrome?.sidePanel?.getLayout !== 'function')
    return mCachedSide;
  try {
    const layout = await chrome.sidePanel.getLayout();
    if (layout?.side === 'left' || layout?.side === 'right')
      mCachedSide = layout.side;
  }
  catch(_error) {
  }
  return mCachedSide;
}

function buildStateForWindow(windowId) {
  return {
    enabled:           !!configs.autoCollapseSidebarOnLeave,
    side:              mCachedSide,
    nativeSidebarOpen: windowId != null ? SidebarConnection.isSidebarOpen(windowId) : false,
  };
}

async function broadcastStateToTabs(windowId = null) {
  if (!IS_CHROME || typeof chrome?.tabs?.query !== 'function')
    return;
  await getCurrentSide();
  const query = windowId != null ? { windowId } : {};
  const tabs = await chrome.tabs.query(query).catch(() => []);
  for (const tab of tabs) {
    if (!tab?.id || !/^https?:\/\//.test(tab.url || ''))
      continue;
    chrome.tabs.sendMessage(tab.id, {
      type:  'treestyletab:hover-drawer-state-changed',
      state: buildStateForWindow(tab.windowId),
    }).catch(() => {});
  }
}

async function injectIntoExistingTabs() {
  if (!IS_CHROME || typeof chrome?.scripting?.executeScript !== 'function')
    return;
  const tabs = await chrome.tabs.query({}).catch(() => []);
  for (const tab of tabs) {
    if (!tab?.id || tab.discarded || !/^https?:\/\//.test(tab.url || ''))
      continue;
    chrome.scripting.executeScript({
      target: { tabId: tab.id },
      world:  'ISOLATED',
      files:  [CONTENT_SCRIPT_FILE],
    }).catch(() => {});
  }
}

export async function syncHoverDrawerRegistration() {
  if (!IS_CHROME || typeof chrome?.scripting?.registerContentScripts !== 'function')
    return;

  await getCurrentSide();
  const enabled = !!configs.autoCollapseSidebarOnLeave;
  const hasHostPermission = await Permissions.isGranted(Permissions.ALL_URLS).catch(() => false);

  const existing = await chrome.scripting.getRegisteredContentScripts({
    ids: [CONTENT_SCRIPT_ID],
  }).catch(() => []);

  if (enabled && hasHostPermission) {
    if (existing.length === 0) {
      await chrome.scripting.registerContentScripts([{
        id:        CONTENT_SCRIPT_ID,
        matches:   ['http://*/*', 'https://*/*'],
        js:        [CONTENT_SCRIPT_FILE],
        runAt:     'document_idle',
        allFrames: false,
      }]).catch(() => {});
    }
    await injectIntoExistingTabs();
  }
  else if (existing.length > 0) {
    await chrome.scripting.unregisterContentScripts({
      ids: [CONTENT_SCRIPT_ID],
    }).catch(() => {});
  }

  await broadcastStateToTabs();
}

if (IS_CHROME) {
  configs.$loaded.then(() => {
    syncHoverDrawerRegistration().catch(() => {});
  });

  configs.$addObserver(key => {
    if (key === 'autoCollapseSidebarOnLeave') {
      syncHoverDrawerRegistration().catch(() => {});
    }
  });

  browser.permissions?.onAdded?.addListener?.(() => {
    syncHoverDrawerRegistration().catch(() => {});
  });
  browser.permissions?.onRemoved?.addListener?.(() => {
    syncHoverDrawerRegistration().catch(() => {});
  });

  SidebarConnection.onConnected.addListener(windowId => {
    broadcastStateToTabs(windowId).catch(() => {});
  });
  SidebarConnection.onDisconnected.addListener(windowId => {
    broadcastStateToTabs(windowId).catch(() => {});
  });

  chrome.runtime?.onMessage?.addListener?.((message, sender, sendResponse) => {
    if (!message || typeof message.type !== 'string' || sender?.id !== chrome.runtime.id)
      return;

    if (message.type === 'treestyletab:hover-drawer-get-state') {
      getCurrentSide().then(() => {
        sendResponse(buildStateForWindow(sender.tab?.windowId ?? null));
      });
      return true;
    }

    if (message.type === 'treestyletab:open-native-side-panel') {
      const windowId = message.windowId ?? sender.tab?.windowId;
      if (message.pin) {
        configs.autoCollapseSidebarOnLeave = false;
      }
      if (windowId != null && typeof chrome.sidePanel?.open === 'function') {
        // Call synchronously without awaiting so Chrome preserves the user gesture.
        chrome.sidePanel.open({ windowId }).catch(() => {});
      }
      return;
    }

    if (message.type === 'treestyletab:hover-drawer-sync') {
      syncHoverDrawerRegistration().catch(() => {});
      return;
    }

    if (message.type === 'treestyletab:hover-drawer-command') {
      const extRoot = chrome.runtime.getURL('');
      const staticSidebarPrefix = `${extRoot.endsWith('/') ? extRoot : `${extRoot}/`}sidebar/sidebar.html`;
      const dynamicSidebarPrefix = chrome.runtime.getURL('sidebar/sidebar.html');
      if (typeof sender.url !== 'string' ||
          (!sender.url.startsWith(staticSidebarPrefix) &&
           !sender.url.startsWith(dynamicSidebarPrefix)) ||
          sender.tab?.id == null)
        return;
      const command = message.command;
      if (command !== 'close' && command !== 'busy' && command !== 'idle')
        return;
      chrome.tabs.sendMessage(sender.tab.id, {
        type: 'treestyletab:hover-drawer-command',
        command,
      }).catch(() => {});
      return;
    }
  });
}
