/*
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
*/
'use strict';

(() => {
  if (window !== window.top || window.tstHoverDrawerInitialized)
    return;
  window.tstHoverDrawerInitialized = true;

  const HOST_ID = 'tst-chrome-hover-drawer-host';
  const OPEN_DELAY_MS = 80;
  const CLOSE_DELAY_MS = 280;

  let state = {
    enabled:           false,
    side:              'right',
    nativeSidebarOpen: false,
  };
  let isDrawerOpen = false;
  let isDrawerBusy = false;
  let isTornDown = false;
  let openTimer = null;
  let closeTimer = null;
  let hostEl = null;
  let rootEl = null;
  let drawerEl = null;
  let handleEl = null;
  let sensorEl = null;
  let iframeEl = null;

  function isContextValid() {
    try {
      return !isTornDown && Boolean(chrome?.runtime?.id);
    }
    catch(_error) {
      return false;
    }
  }

  function removeStaleHosts() {
    const staleHost = document.getElementById(HOST_ID);
    if (staleHost && staleHost !== hostEl)
      staleHost.remove();
  }

  function clearTimers() {
    if (openTimer) {
      clearTimeout(openTimer);
      openTimer = null;
    }
    if (closeTimer) {
      clearTimeout(closeTimer);
      closeTimer = null;
    }
  }

  function teardown() {
    if (isTornDown)
      return;
    isTornDown = true;
    clearTimers();
    isDrawerOpen = false;
    isDrawerBusy = false;
    try {
      chrome.runtime.onMessage.removeListener(onRuntimeMessage);
    }
    catch(_error) {
    }
    if (iframeEl) {
      iframeEl.remove();
      iframeEl = null;
    }
    if (hostEl) {
      hostEl.remove();
      hostEl = null;
    }
    rootEl = null;
    drawerEl = null;
    handleEl = null;
    sensorEl = null;
  }

  function ensureUI() {
    if (!isContextValid()) {
      teardown();
      return false;
    }
    if (hostEl && document.documentElement.contains(hostEl))
      return true;
    removeStaleHosts();

    hostEl = document.createElement('div');
    hostEl.id = HOST_ID;
    hostEl.style.cssText = 'all: initial; position: fixed; top: 0; left: 0; width: 0; height: 0; z-index: 2147483647; pointer-events: none;';

    const shadow = hostEl.attachShadow({ mode: 'closed' });
    const style = document.createElement('style');
    style.textContent = `
      :host {
        all: initial;
      }
      .tst-root {
        --tst-handle-bg: rgba(32, 33, 36, 0.72);
        --tst-handle-bg-hover: rgba(26, 115, 232, 0.92);
        --tst-handle-border: rgba(255, 255, 255, 0.22);
        --tst-handle-fg: #ffffff;
        --tst-drawer-bg: #ffffff;
        --tst-drawer-border: rgba(0, 0, 0, 0.14);
        --tst-drawer-shadow: 0 12px 36px rgba(0, 0, 0, 0.26), 0 2px 8px rgba(0, 0, 0, 0.12);
        font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      }
      @media (prefers-color-scheme: dark) {
        .tst-root {
          --tst-handle-bg: rgba(232, 234, 237, 0.28);
          --tst-handle-bg-hover: rgba(138, 180, 248, 0.92);
          --tst-handle-border: rgba(255, 255, 255, 0.24);
          --tst-handle-fg: #1f1f1f;
          --tst-drawer-bg: #202124;
          --tst-drawer-border: rgba(255, 255, 255, 0.14);
          --tst-drawer-shadow: 0 12px 40px rgba(0, 0, 0, 0.55), 0 2px 10px rgba(0, 0, 0, 0.35);
        }
      }
      .tst-root.hidden {
        display: none;
      }
      .tst-sensor {
        position: fixed;
        top: 0;
        bottom: 0;
        width: 10px;
        pointer-events: auto;
        z-index: 1;
      }
      .tst-root.side-right .tst-sensor { right: 0; }
      .tst-root.side-left .tst-sensor { left: 0; }

      .tst-handle {
        position: fixed;
        top: 50%;
        transform: translateY(-50%);
        width: 8px;
        height: 88px;
        background: var(--tst-handle-bg);
        border: 1px solid var(--tst-handle-border);
        color: var(--tst-handle-fg);
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
        box-shadow: 0 2px 10px rgba(0, 0, 0, 0.18);
        cursor: pointer;
        pointer-events: auto;
        z-index: 2;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 0;
        transition: width 150ms ease, background-color 150ms ease, opacity 150ms ease;
        opacity: 0.82;
      }
      .tst-root.side-right .tst-handle {
        right: 0;
        border-right: none;
        border-radius: 8px 0 0 8px;
      }
      .tst-root.side-left .tst-handle {
        left: 0;
        border-left: none;
        border-radius: 0 8px 8px 0;
      }
      .tst-handle:hover,
      .tst-sensor:hover + .tst-handle {
        width: 18px;
        background: var(--tst-handle-bg-hover);
        opacity: 1;
      }
      .tst-handle svg {
        width: 12px;
        height: 12px;
        opacity: 0;
        transition: opacity 120ms ease;
        flex-shrink: 0;
      }
      .tst-handle:hover svg,
      .tst-sensor:hover + .tst-handle svg {
        opacity: 1;
      }
      .tst-root.side-left .tst-handle svg {
        transform: rotate(180deg);
      }
      .tst-root.open .tst-handle,
      .tst-root.open .tst-sensor {
        opacity: 0;
        pointer-events: none;
      }

      .tst-drawer {
        position: fixed;
        top: 8px;
        bottom: 8px;
        width: 312px;
        max-width: min(340px, 85vw);
        background: var(--tst-drawer-bg);
        border: 1px solid var(--tst-drawer-border);
        box-shadow: var(--tst-drawer-shadow);
        overflow: hidden;
        pointer-events: none;
        z-index: 3;
        opacity: 0;
        transition: transform 180ms cubic-bezier(0.2, 0.8, 0.2, 1), opacity 150ms ease;
        will-change: transform, opacity;
      }
      .tst-root.side-right .tst-drawer {
        right: 0;
        border-right: none;
        border-radius: 12px 0 0 12px;
        transform: translateX(calc(100% + 16px));
      }
      .tst-root.side-left .tst-drawer {
        left: 0;
        border-left: none;
        border-radius: 0 12px 12px 0;
        transform: translateX(calc(-100% - 16px));
      }
      .tst-root.open .tst-drawer {
        transform: translateX(0);
        opacity: 1;
        pointer-events: auto;
      }
      .tst-drawer iframe {
        display: block;
        width: 100%;
        height: 100%;
        border: none;
        background: transparent;
      }
    `;

    rootEl = document.createElement('div');
    rootEl.className = 'tst-root hidden side-right';

    sensorEl = document.createElement('div');
    sensorEl.className = 'tst-sensor';

    handleEl = document.createElement('button');
    handleEl.type = 'button';
    handleEl.className = 'tst-handle';
    handleEl.title = 'Hover to peek Tree Style Tab, click to dock Side Panel';
    handleEl.setAttribute('aria-label', 'Open Tree Style Tab sidebar');
    handleEl.innerHTML = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="10 3 5 8 10 13"/></svg>';

    drawerEl = document.createElement('div');
    drawerEl.className = 'tst-drawer';

    rootEl.appendChild(sensorEl);
    rootEl.appendChild(handleEl);
    rootEl.appendChild(drawerEl);
    shadow.appendChild(style);
    shadow.appendChild(rootEl);

    const scheduleOpen = () => {
      if (!isContextValid()) {
        teardown();
        return;
      }
      if (!state.enabled || state.nativeSidebarOpen)
        return;
      if (closeTimer) {
        clearTimeout(closeTimer);
        closeTimer = null;
      }
      if (isDrawerOpen)
        return;
      if (openTimer)
        clearTimeout(openTimer);
      openTimer = setTimeout(() => {
        openTimer = null;
        openDrawer();
      }, OPEN_DELAY_MS);
    };

    const scheduleClose = () => {
      if (!isContextValid()) {
        teardown();
        return;
      }
      if (openTimer) {
        clearTimeout(openTimer);
        openTimer = null;
      }
      if (!isDrawerOpen || isDrawerBusy)
        return;
      if (closeTimer)
        clearTimeout(closeTimer);
      closeTimer = setTimeout(() => {
        closeTimer = null;
        if (!isContextValid()) {
          teardown();
          return;
        }
        if (!isDrawerBusy)
          closeDrawer();
      }, CLOSE_DELAY_MS);
    };

    sensorEl.addEventListener('mouseenter', scheduleOpen);
    handleEl.addEventListener('mouseenter', scheduleOpen);
    drawerEl.addEventListener('mouseenter', () => {
      if (!isContextValid()) {
        teardown();
        return;
      }
      if (closeTimer) {
        clearTimeout(closeTimer);
        closeTimer = null;
      }
    });
    drawerEl.addEventListener('mouseleave', scheduleClose);

    handleEl.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      if (!isContextValid()) {
        teardown();
        return;
      }
      clearTimers();
      closeDrawer();
      // Send synchronously inside click handler to preserve Chrome's user gesture
      // for chrome.sidePanel.open().
      try {
        chrome.runtime.sendMessage({
          type: 'treestyletab:open-native-side-panel',
        }).catch(() => {});
      }
      catch(_error) {
        teardown();
      }
    });

    (document.documentElement || document.body).appendChild(hostEl);
    return true;
  }

  function ensureIframe() {
    if (!isContextValid()) {
      teardown();
      return false;
    }
    if (iframeEl)
      return true;
    iframeEl = document.createElement('iframe');
    iframeEl.src = chrome.runtime.getURL('sidebar/sidebar.html?mode=drawer');
    iframeEl.setAttribute('title', 'Tree Style Tab');
    drawerEl.appendChild(iframeEl);
    return true;
  }

  function openDrawer() {
    if (!isContextValid()) {
      teardown();
      return;
    }
    if (!state.enabled || state.nativeSidebarOpen)
      return;
    if (!ensureUI() || !ensureIframe())
      return;
    isDrawerOpen = true;
    rootEl.classList.add('open');
  }

  function closeDrawer() {
    isDrawerOpen = false;
    isDrawerBusy = false;
    if (rootEl)
      rootEl.classList.remove('open');
  }

  function applyState(nextState) {
    if (!isContextValid()) {
      teardown();
      return;
    }
    if (nextState && typeof nextState === 'object') {
      state = {
        enabled:           !!nextState.enabled,
        side:              nextState.side === 'left' ? 'left' : 'right',
        nativeSidebarOpen: !!nextState.nativeSidebarOpen,
      };
    }

    const shouldShowHandle = state.enabled && !state.nativeSidebarOpen;
    if (!shouldShowHandle) {
      clearTimers();
      closeDrawer();
      if (rootEl)
        rootEl.classList.add('hidden');
      return;
    }

    if (!ensureUI())
      return;
    rootEl.classList.remove('hidden');
    rootEl.classList.toggle('side-left', state.side === 'left');
    rootEl.classList.toggle('side-right', state.side !== 'left');
  }

  function onRuntimeMessage(message, sender) {
    if (!isContextValid()) {
      teardown();
      return;
    }
    if (!message || sender?.id !== chrome.runtime.id)
      return;
    if (message.type === 'treestyletab:hover-drawer-state-changed') {
      applyState(message.state);
      return;
    }
    if (message.type === 'treestyletab:hover-drawer-command') {
      switch (message.command) {
        case 'close':
          clearTimers();
          closeDrawer();
          break;
        case 'busy':
          isDrawerBusy = true;
          if (closeTimer) {
            clearTimeout(closeTimer);
            closeTimer = null;
          }
          break;
        case 'idle':
          isDrawerBusy = false;
          break;
      }
    }
  }

  // Clean up any stale host element left by a previous extension context (e.g., after reload).
  removeStaleHosts();
  chrome.runtime.onMessage.addListener(onRuntimeMessage);

  try {
    chrome.runtime.sendMessage({ type: 'treestyletab:hover-drawer-get-state' })
      .then(response => {
        if (response)
          applyState(response);
      })
      .catch(() => {
        if (!isContextValid())
          teardown();
      });
  }
  catch(_error) {
    teardown();
  }
})();
