/*
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
*/
'use strict';

import EventListenerManager from '/extlib/EventListenerManager.js';

import {
  log as internalLogger,
  mapAndFilterUniq,
  configs,
  wait,
} from './common.js';
import * as Constants from './constants.js';
import * as TabsStore from './tabs-store.js';

function log(...args) {
  internalLogger('common/sidebar-connection', ...args);
}

export const onMessage = new EventListenerManager();
export const onConnected = new EventListenerManager();
export const onDisconnected = new EventListenerManager();

const mConnections = new Map();
const mReceivers = new Map();
const mFocusState = new Map();
let mIsListening = false;

export function isInitialized() {
  return mIsListening;
}

export function isSidebarOpen(windowId) {
  if (!mIsListening ||
      Constants.IS_SIDEBAR)
    return false;

  // for automated tests
  if (configs.sidebarVirtuallyOpenedWindows.length > 0 &&
      configs.sidebarVirtuallyOpenedWindows.includes(windowId))
    return true;
  if (configs.sidebarVirtuallyClosedWindows.length > 0 &&
      configs.sidebarVirtuallyClosedWindows.includes(windowId))
    return false;

  if (windowId in configs.sidebarWidthInWindow &&
      configs.sidebarWidthInWindow[windowId] == 0)
    return false;

  const connections = mConnections.get(windowId);
  if (!connections)
    return false;
  for (const connection of connections) {
    if (connection.type == 'sidebar')
      return true;
  }
  return false;
}

export function isOpen(windowId) {
  if (!mIsListening ||
      Constants.IS_SIDEBAR)
    return false;

  // for automated tests
  if (configs.sidebarVirtuallyOpenedWindows.length > 0 &&
      configs.sidebarVirtuallyOpenedWindows.includes(windowId))
    return true;
  if (configs.sidebarVirtuallyClosedWindows.length > 0 &&
      configs.sidebarVirtuallyClosedWindows.includes(windowId))
    return false;

  if (windowId in configs.sidebarWidthInWindow &&
      configs.sidebarWidthInWindow[windowId] == 0)
    return false;

  const connections = mConnections.get(windowId);
  return connections && connections.size > 0;
}

/*
export function hasFocus(windowId) {
  return mFocusState.has(windowId)
}
*/

const counts = {
  broadcast: {}
};

export function sendMessage(message) {
  if (!mIsListening ||
      Constants.IS_SIDEBAR)
    return false;

  if (Array.isArray(message))
    log('Sending ', message.length, ' messages');

  if (message.windowId) {
    if (configs.loggingConnectionMessages) {
      counts[message.windowId] = counts[message.windowId] || {};
      const localCounts = counts[message.windowId];
      localCounts[message.type] = localCounts[message.type] || 0;
      localCounts[message.type]++;
    }
    const connections = mConnections.get(message.windowId);
    if (!connections || connections.size == 0)
      return false;
    for (const connection of connections) {
      sendMessageToPort(connection.port, message);
    }
    //port.postMessage(message);
    return true;
  }

  // broadcast
  counts.broadcast[message.type] = counts.broadcast[message.type] || 0;
  counts.broadcast[message.type]++;
  for (const connections of mConnections.values()) {
    if (!connections || connections.size == 0)
      continue;
    for (const connection of connections) {
      sendMessageToPort(connection.port, message);
    }
    //port.postMessage(message);
  }
  return true;
}

const mReservedTasks = new WeakMap();

// We should not send messages immediately, instead we should throttle
// it and bulk-send multiple messages, for better user experience.
// Sending too many messages in one event loop may block everything
// and makes Firefox like frozen.
function sendMessageToPort(port, message) {
  const task = mReservedTasks.get(port) || { messages: [] };
  task.messages.push(message);
  mReservedTasks.set(port, task);
  if (!task.onFrame) {
    task.onFrame = () => {
      delete task.onFrame;
      const messages = task.messages;
      task.messages = [];
      try {
        port.postMessage(messages);
      }
      catch(_error) {
        // Port disconnected between scheduling and flushing.
      }
      if (configs.debug) {
        const types = mapAndFilterUniq(messages,
                                       message => message.type || undefined).join(', ');
        log(`${messages.length} messages sent (${types}):`, messages);
      }
    };
    // We should not use window.requestAnimationFrame for throttling,
    // because it is quite lagged on some environment. Firefox may
    // decelerate the method for an invisible document (the background
    // page).
    //window.requestAnimationFrame(task.onFrame);
    setTimeout(task.onFrame, 0);
  }
}

const mPendingPorts = [];
let mFlushPendingPorts = null;

if (Constants.IS_BACKGROUND) {
  const matcher = new RegExp(`^${Constants.kCOMMAND_REQUEST_CONNECT_PREFIX}([0-9]+):(.+)$`);
  const extRoot = browser.runtime.getURL('');
  // With web_accessible_resources `use_dynamic_url: true` on sidebar/sidebar.html,
  // Chrome rewrites getURL('sidebar/sidebar.html') to a session GUID, while the
  // native Side Panel loads the static extension ID URL. Match both strictly.
  const STATIC_SIDEBAR_PAGE_PREFIX = `${extRoot.endsWith('/') ? extRoot : `${extRoot}/`}sidebar/sidebar.html`;
  const DYNAMIC_SIDEBAR_PAGE_PREFIX = browser.runtime.getURL('sidebar/sidebar.html');
  const isSidebarPageUrl = url =>
    typeof url === 'string' &&
    (url.startsWith(STATIC_SIDEBAR_PAGE_PREFIX) ||
     url.startsWith(DYNAMIC_SIDEBAR_PAGE_PREFIX));
  const acceptPort = port => {
    const sender = port.sender;
    const match = port.name.match(matcher);
    if (!match ||
        sender?.id !== browser.runtime.id ||
        !isSidebarPageUrl(sender.url)) {
      console.warn('SidebarConnection: rejected unexpected port', {
        name:   port.name,
        id:     sender?.id,
        url:    sender?.url,
        hasTab: !!sender?.tab,
      });
      port.disconnect();
      return;
    }

    const windowId   = parseInt(match[1], 10);
    const type       = match[2];
    if (!Number.isInteger(windowId) || (type !== 'sidebar' && type !== 'unknown' && type !== 'drawer')) {
      port.disconnect();
      return;
    }
    const connection = { port, type };
    const connections = mConnections.get(windowId) || new Set();
    connections.add(connection);
    mConnections.set(windowId, connections);
    let connectionTimeoutTimer = null;
    const updateTimeoutTimer = () => {
      if (connectionTimeoutTimer) {
        clearTimeout(connectionTimeoutTimer);
        connectionTimeoutTimer = null;
      }
      // On slow situation (like having too many tabs - 5000 or more)
      // we should wait more for the pong. Otherwise the vital check
      // may produce needless reloadings even if the sidebar is still alive.
      // See also https://github.com/piroor/treestyletab/issues/3130
      const timeout = configs.heartbeatInterval + Math.max(configs.connectionTimeoutDelay, TabsStore.tabs.size);
      connectionTimeoutTimer = setTimeout(async () => {
        log(`Missing heartbeat from window ${windowId}. Maybe disconnected or resumed.`);
        try {
          const pong = await browser.runtime.sendMessage({
            type: Constants.kCOMMAND_PING_TO_SIDEBAR,
            windowId
          });
          if (pong) {
            log(`Sidebar for the window ${windowId} responded. Keep connected.`);
            return;
          }
        }
        catch(_error) {
        }
        log(`Sidebar for the window ${windowId} did not respond. Disconnect now.`);
        cleanup(); // eslint-disable-line no-use-before-define
        port.disconnect();
      }, timeout);
    };
    const cleanup = _diconnectedPort => {
      if (!port.onMessage.hasListener(receiver)) // eslint-disable-line no-use-before-define
        return;
      if (connectionTimeoutTimer) {
        clearTimeout(connectionTimeoutTimer);
        connectionTimeoutTimer = null;
      }
      connections.delete(connection);
      if (connections.size == 0) {
        mConnections.delete(windowId);
        const sidebarWidthInWindow = { ...configs.sidebarWidthInWindow };
        delete sidebarWidthInWindow[windowId];
        configs.sidebarWidthInWindow = sidebarWidthInWindow;
      }
      port.onMessage.removeListener(receiver); // eslint-disable-line no-use-before-define
      mReceivers.delete(windowId);
      mFocusState.delete(windowId);
      onDisconnected.dispatch(windowId, connections.size);

      // We need to notify this to some content scripts, to destroy themselves.
      /*
      browser.runtime.sendMessage({
        type: Constants.kCOMMAND_NOTIFY_SIDEBAR_CLOSED,
        windowId,
      });
      */
      browser.windows.get(windowId, { populate: true }).then(async win => {
        let count = 0;
        for (const tab of win.tabs) {
          count++;
          if (count >= 20) {
            // We should not block too long seconds on too much tabs case.
            await wait(10);
            count = 0;
          }
          try {
            browser.tabs.sendMessage(tab.id, {
              type: Constants.kCOMMAND_NOTIFY_SIDEBAR_CLOSED,
            }).catch(_error => {});
          }
          catch(_error) {
          }
        }
      }).catch(_error => {});
    };
    const receiver = message => {
      if (Array.isArray(message))
        return message.forEach(receiver);
      if (!message || typeof message !== 'object' || typeof message.type !== 'string')
        return;
      if (message.type == Constants.kCONNECTION_HEARTBEAT)
        updateTimeoutTimer();
      else
        onMessage.dispatch(windowId, message);
    };
    port.onMessage.addListener(receiver);
    mReceivers.set(windowId, receiver);
    onConnected.dispatch(windowId, connections.size);
    port.onDisconnect.addListener(cleanup);
  };

  browser.runtime.onConnect.addListener(port => {
    if (!matcher.test(port.name))
      return;
    if (!mIsListening) {
      // Queue connections arriving before Background.init() completes instead
      // of silently dropping them (common during Chrome MV3 Service Worker wakes).
      mPendingPorts.push(port);
      return;
    }
    acceptPort(port);
  });

  onMessage.addListener(async (windowId, message) => {
    switch (message.type) {
      case Constants.kNOTIFY_SIDEBAR_FOCUS:
        mFocusState.set(windowId, true);
        break;

      case Constants.kNOTIFY_SIDEBAR_BLUR:
        mFocusState.delete(windowId);
        break;
    }
  });
  acceptPort.flush = () => {
    while (mPendingPorts.length > 0) {
      const pending = mPendingPorts.shift();
      try {
        acceptPort(pending);
      }
      catch(_error) {
        // Ignore ports that already disconnected while waiting.
      }
    }
  };
  mFlushPendingPorts = acceptPort.flush;
}

export function init() {
  if (mIsListening)
    return;

  mIsListening = true;
  if (typeof mFlushPendingPorts === 'function') {
    mFlushPendingPorts();
  }
}


//===================================================================
// Logging
//===================================================================

browser.runtime.onMessage.addListener((message, _sender) => {
  if (!mIsListening ||
      !message ||
      typeof message != 'object' ||
      message.type != Constants.kCOMMAND_REQUEST_CONNECTION_MESSAGE_LOGS ||
      !Constants.IS_BACKGROUND)
    return;

  browser.runtime.sendMessage({
    type: Constants.kCOMMAND_RESPONSE_CONNECTION_MESSAGE_LOGS,
    logs: JSON.parse(JSON.stringify(counts))
  });
});
