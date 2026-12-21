/*
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
*/
'use strict';

import { IS_CHROME } from '/compat/chrome-compat.js';
import EventListenerManager from '/extlib/EventListenerManager.js';

import {
  log as internalLogger,
  mapAndFilterUniq,
  configs
} from '/common/common.js';
import * as Constants from '/common/constants.js';
import * as TabsStore from '/common/tabs-store.js';
import * as TSTAPI from '/common/tst-api.js';

function log(...args) {
  internalLogger('sidebar/background-connection', ...args);
}

export const onMessage = new EventListenerManager();
export const onReconnected = new EventListenerManager();

let mConnectionPort = null;
let mDisconnected = false;
let mHeartbeatTimer = null;
let mReconnectAttempted = false;

export function connect({ isReconnect = false } = {}) {
  if (mConnectionPort)
    return;
  const searchParams = new URLSearchParams(window.location.search);
  const type = searchParams.get('mode') === 'drawer' ?
    'drawer' :
    /windowId=([1-9][0-9]*)/i.test(window.location.search) ? 'unknown' : 'sidebar';
  mDisconnected = false;
  mConnectionPort = browser.runtime.connect({
    name: `${Constants.kCOMMAND_REQUEST_CONNECT_PREFIX}${TabsStore.getCurrentWindowId()}:${type}`
  });
  mConnectionPort.onMessage.addListener(message => {
    mReconnectAttempted = false;
    return onConnectionMessage(message);
  });
  if (isReconnect) {
    // Re-sync the tab list after a Chrome MV3 Service Worker restart.
    onReconnected.dispatch();
  }
  mConnectionPort.onDisconnect.addListener(() => {
    log(`Disconnected accidentally: try to reconnect.`);
    // Messages sent until reconnected/reloaded must be dropped, because
    // posting to a disconnected port throws an error.
    mDisconnected = true;
    mConnectionPort = null;
    if (mHeartbeatTimer)
      clearInterval(mHeartbeatTimer);
    mHeartbeatTimer = null;
    // On Chrome MV3 the Service Worker can restart; attempt one graceful
    // reconnect (with state resync) before falling back to a full page reload.
    if (!mReconnectAttempted && IS_CHROME) {
      mReconnectAttempted = true;
      setTimeout(() => {
        try {
          connect({ isReconnect: true });
        }
        catch(_error) {
          window.location.reload();
        }
      }, 250);
      return;
    }
    window.location.reload();
  });
  if (mHeartbeatTimer)
    clearInterval(mHeartbeatTimer);
  // Keep Chrome MV3 Service Worker warm while the Side Panel is open.
  const interval = IS_CHROME ?
    Math.min(configs.heartbeatInterval, 20000) :
    configs.heartbeatInterval;
  mHeartbeatTimer = setInterval(() => {
    sendMessage({
      type: Constants.kCONNECTION_HEARTBEAT
    });
  }, interval);
}

let mPromisedStartedResolver;
let mPromisedStarted = new Promise((resolve, _reject) => {
  mPromisedStartedResolver = resolve;
});

export function start() {
  if (!mPromisedStartedResolver)
    return;
  mPromisedStartedResolver();
  mPromisedStartedResolver = undefined;
  mPromisedStarted = undefined;
}

const counts = {};

let mReservedMessages = [];
let mOnFrame;

export function sendMessage(message) {
  if (configs.loggingConnectionMessages) {
    counts[message.type] = counts[message.type] || 0;
    counts[message.type]++;
  }
  // We should not send messages immediately, instead we should throttle
  // it and bulk-send multiple messages, for better user experience.
  // Sending too many messages in one event loop may block everything
  // and makes Firefox like frozen.
  //
  // Heartbeats, however, are the one exception. They run constantly, even
  // in an idle browser. Consequently, they should be computationally cheap.
  // Moreover, they run in a predictable pattern with plenty of time in between
  // so we can be fairly certain they won't cause the UI to freeze.
  //
  // Processing an individual heartbeat message in the general batch message
  // flow is inefficient, boxing the single message into an array and using
  // iterators to process the list unnecessarily.
  if (message.type == Constants.kCONNECTION_HEARTBEAT) {
    if (!mDisconnected)
      mConnectionPort.postMessage(message);
    return;
  }

  mReservedMessages.push(message);
  if (!mOnFrame) {
    mOnFrame = () => {
      mOnFrame = null;
      const messages = mReservedMessages;
      mReservedMessages = [];
      if (mDisconnected)
        return;
      mConnectionPort.postMessage(messages);
      if (configs.debug) {
        const types = mapAndFilterUniq(messages,
                                       message => message.type || undefined).join(', ');
        log(`${messages.length} messages sent (${types}):`, messages);
      }
    };
    // Because sidebar is always visible, we may not need to avoid using
    // window.requestAnimationFrame.
    window.requestAnimationFrame(mOnFrame);
  }
}

async function onConnectionMessage(message) {
  if (Array.isArray(message)) {
    for (const oneMessage of message) {
      onConnectionMessage(oneMessage);
    }
    return;
  }

  switch (message.type) {
    case 'echo': // for testing
      mConnectionPort.postMessage(message);
      break;

    case 'external':
      if (TSTAPI.isSafeAtCurrentWindow(message.sender.id))
        TSTAPI.onMessageExternal.dispatch(message.message, message.sender);
      break;

    default:
      if (mPromisedStarted)
        await mPromisedStarted;
      onMessage.dispatch(message);
      break;
  }
}


// Mechanism to apply only most recently notified message.
// See also: https://github.com/piroor/treestyletab/issues/2568#issuecomment-657188062

const mBufferedMessages = new Map();

export function handleBufferedMessage(message, key) {
  const bufferKey = `${message.type}:${key}`;
  const hasLastMessage = mBufferedMessages.has(bufferKey);
  mBufferedMessages.set(bufferKey, message);
  return hasLastMessage;
}

export function fetchBufferedMessage(type, key) {
  const bufferKey = `${type}:${key}`;
  const message = mBufferedMessages.get(bufferKey);
  mBufferedMessages.delete(bufferKey);
  return message;
}

export function clearBufferedMessagesForKey(key) {
  for (const bufferKey of mBufferedMessages.keys()) {
    if (bufferKey.endsWith(`:${key}`))
      mBufferedMessages.delete(bufferKey);
  }
}


//===================================================================
// Logging
//===================================================================

browser.runtime.onMessage.addListener((message, _sender) => {
  if (!message ||
      typeof message != 'object' ||
      message.type != Constants.kCOMMAND_REQUEST_CONNECTION_MESSAGE_LOGS)
    return;

  browser.runtime.sendMessage({
    type:     Constants.kCOMMAND_RESPONSE_CONNECTION_MESSAGE_LOGS,
    logs:     JSON.parse(JSON.stringify(counts)),
    windowId: TabsStore.getCurrentWindowId()
  });
});
