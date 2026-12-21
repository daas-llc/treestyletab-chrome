/*
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
*/
'use strict';

// Must be imported first so globalThis.browser and browser.sessions polyfills
// exist before any TST module evaluates top-level browser.* calls.
import '/compat/chrome-compat.js';
import CrossContextMessaging from '/extlib/cross-context-messaging-bg.js';

import {
  log,
  configs
} from '/common/common.js';
import * as SidebarConnection from '/common/sidebar-connection.js';
import * as TabsInternalOperation from '/common/tabs-internal-operation.js';
import * as TabsStore from '/common/tabs-store.js';
import * as TSTAPI from '/common/tst-api.js';

import MetricsData from '/common/MetricsData.js';
import { Tab } from '/common/TreeItem.js';

import * as Background from './background.js';
import './handle-misc.js';
import './handle-moved-tabs.js';
import './handle-new-tabs.js';
import './handle-removed-tabs.js';
import './handle-tab-bunches.js';
import './handle-tab-focus.js';
import './handle-tab-multiselect.js';
import './handle-tree-changes.js';
import './hover-drawer-manager.js';
import './sync-background.js';
import './tab-preview-cache.js';

log.context = 'BG';

MetricsData.add('service-worker: Loaded');

// Initialize immediately on Service Worker evaluation so waking events are
// captured synchronously before async initialization completes.
TSTAPI.registerCrossContextMessagingHandler(CrossContextMessaging);
TabsInternalOperation.registerCrossContextMessagingHandler(CrossContextMessaging);
Background.init();

globalThis.dumpMetricsData = () => {
  return MetricsData.toString();
};
globalThis.dumpLogs = () => {
  return log.logs.join('\n');
};

globalThis.log = log;
globalThis.gMetricsData = MetricsData;
globalThis.Tab = Tab;
globalThis.TabsStore = TabsStore;
globalThis.SidebarConnection = SidebarConnection;
globalThis.configs = configs;
