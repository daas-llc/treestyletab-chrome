/*
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
*/

import assert from 'assert';
import fs from 'fs';
import path from 'path';
import {
  createSessionsStore,
  RESTART_SNAPSHOT_KEY,
  TOMBSTONES_KEY,
} from '../../../webextensions/compat/sessions-store.js';

const REPO_ROOT = path.resolve(import.meta.dirname, '../../..');
const WEBEXT_DIR = path.join(REPO_ROOT, 'webextensions');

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

export async function testManifestWebAccessibleResourcesAndCommands() {
  const manifest = JSON.parse(fs.readFileSync(path.join(WEBEXT_DIR, 'manifest.json'), 'utf8'));
  assert.strictEqual(manifest.manifest_version, 3);
  assert.ok(!('newContainerTab' in (manifest.commands || {})), 'Firefox-only newContainerTab command must be removed');

  assert.strictEqual(manifest.web_accessible_resources.length, 1);
  const war = manifest.web_accessible_resources[0];
  assert.deepStrictEqual(war.resources, ['sidebar/sidebar.html']);
  assert.deepStrictEqual(war.matches, ['http://*/*', 'https://*/*']);
  assert.strictEqual(war.use_dynamic_url, true);
}

export async function testNoColorpickerOrWildcardDependencies() {
  const pkg = JSON.parse(fs.readFileSync(path.join(WEBEXT_DIR, 'package.json'), 'utf8'));
  assert.ok(!('codemirror-colorpicker' in (pkg.dependencies || {})));
  assert.ok(!('codemirror-colorpicker' in (pkg.devDependencies || {})));

  for (const group of [pkg.dependencies || {}, pkg.devDependencies || {}]) {
    for (const [name, version] of Object.entries(group)) {
      assert.notStrictEqual(version, '*', `Dependency ${name} must not use wildcard "*"`);
      if (String(version).startsWith('github:'))
        assert.match(String(version), /#[0-9a-f]{40}$/i, `GitHub dependency ${name} must be pinned to a full 40-char commit SHA`);
    }
  }

  const optionsHtml = fs.readFileSync(path.join(WEBEXT_DIR, 'options/options.html'), 'utf8');
  assert.ok(!optionsHtml.includes('codemirror-colorpicker'));
  const optionsInit = fs.readFileSync(path.join(WEBEXT_DIR, 'options/init.js'), 'utf8');
  assert.ok(!optionsInit.includes('codemirror-colorpicker'));
}

export async function testSessionsStoreNeverPersistsIncognitoData() {
  const session = createMemoryStorage();
  const local = createMemoryStorage();
  const windows = [
    {
      id:        1,
      type:      'normal',
      incognito: false,
      tabs:      [
        { id: 101, windowId: 1, index: 0, url: 'https://public.example/', title: 'Public', incognito: false },
      ],
    },
    {
      id:        2,
      type:      'normal',
      incognito: true,
      tabs:      [
        { id: 201, windowId: 2, index: 0, url: 'https://secret-incognito.example/private', title: 'Secret Incognito', incognito: true },
      ],
    },
  ];

  const store = createSessionsStore({
    storage: { session, local },
    windows: { getAll: async () => windows },
  }, {
    autoInitListeners:      false,
    disableRestartSnapshot: true,
  });

  await store.setTabValue(101, 'data-persistent-id', { id: 'p-101', tabId: 101 });
  await store.setTabValue(201, 'data-persistent-id', { id: 'p-201', tabId: 201 });
  await store.writeRestartSnapshot();

  const snapshot = local.raw.get(RESTART_SNAPSHOT_KEY);
  assert.ok(snapshot, 'Restart snapshot should be written for normal windows');
  assert.strictEqual(snapshot.windows.length, 1, 'Incognito window must be excluded from restart snapshot');
  assert.strictEqual(snapshot.windows[0].tabs[0].url, 'https://public.example/');
  assert.ok(!JSON.stringify(snapshot).includes('secret-incognito.example'), 'Incognito URL must never appear in storage.local');

  // Verify closed incognito tab is never archived in shared tombstones.
  store.rememberTabMeta(windows[1].tabs[0]);
  await store.archiveAndCleanTab(201, { windowId: 2 });
  assert.strictEqual(session.raw.get('t:201:data-persistent-id'), undefined, 'Incognito session key must be cleaned on close');
  assert.strictEqual(session.raw.get(TOMBSTONES_KEY), undefined, 'Incognito tab must not be archived into tombstones');

  // Verify normal closed tab IS archived, but never restored into an incognito tab.
  store.rememberTabMeta(windows[0].tabs[0]);
  await store.archiveAndCleanTab(101, { windowId: 1 });
  const tombstones = session.raw.get(TOMBSTONES_KEY);
  assert.strictEqual(tombstones.length, 1);
  const restoredIntoIncognito = await store.tryRestoreClosedTabValues({
    id:        999,
    windowId:  2,
    index:     0,
    url:       'https://public.example/',
    incognito: true,
  });
  assert.strictEqual(restoredIntoIncognito, false, 'Normal tombstones must not be restored into incognito tabs');
}

export async function testExternalApiAndSanitizationGuards() {
  const tstApiFrontend = fs.readFileSync(path.join(WEBEXT_DIR, 'sidebar/tst-api-frontend.js'), 'utf8');
  assert.ok(tstApiFrontend.includes('ALLOWED_EXTRA_CONTENTS_PROPERTIES'), 'setExtraContentsProperties must allowlist DOM properties');
  assert.ok(tstApiFrontend.includes('CSS.escape(part)'), 'part selector must be escaped with CSS.escape');
  assert.ok(tstApiFrontend.includes('image-set'), 'sanitizeAddonCSS must neutralize image-set()');

  const tstApi = fs.readFileSync(path.join(WEBEXT_DIR, 'common/tst-api.js'), 'utf8');
  assert.ok(tstApi.includes('url.origin !== senderOrigin'), 'subPanel.url must enforce full origin equality');
  assert.ok(!tstApi.includes('type: kUNREGISTER_SELF,\n        sender'), 'onConnectExternal disconnect must pass sender as 2nd argument');

  const bookmarkDialog = fs.readFileSync(path.join(WEBEXT_DIR, 'resources/dialog/BookmarkTabsDialog.js'), 'utf8');
  assert.ok(bookmarkDialog.includes('!sender.url.startsWith(EXTENSION_ORIGIN)'), 'BookmarkTabsDialog message proxy must verify extension origin');

  const tabPreviewCache = fs.readFileSync(path.join(WEBEXT_DIR, 'background/tab-preview-cache.js'), 'utf8');
  assert.ok(tabPreviewCache.includes('configs.tabPreviewTooltip'), 'tab-preview-cache must gate passive capture on configs.tabPreviewTooltip');
  assert.ok(tabPreviewCache.includes('isIncognitoTab'), 'tab-preview-cache must skip incognito tabs');
  assert.ok(tabPreviewCache.includes('!sender.url.startsWith(EXTENSION_ORIGIN)'), 'tab-preview-cache must verify extension origin on messages');

  const sidebarJs = fs.readFileSync(path.join(WEBEXT_DIR, 'sidebar/sidebar.js'), 'utf8');
  assert.ok(!sidebarJs.includes("postMessage({ type: 'tst-drawer:"), 'sidebar.js must not use wildcard postMessage for hover drawer');

  const hoverDrawerJs = fs.readFileSync(path.join(WEBEXT_DIR, 'compat/hover-drawer.js'), 'utf8');
  assert.ok(!hoverDrawerJs.includes("window.addEventListener('message'"), 'hover-drawer.js must not listen to window postMessage');

  // With use_dynamic_url: true on sidebar/sidebar.html, Chrome rewrites
  // getURL('sidebar/sidebar.html') to a session GUID while the native Side Panel
  // uses the static extension ID URL. Verify all sidebar prefix checks handle both.
  const sidebarConnection = fs.readFileSync(path.join(WEBEXT_DIR, 'common/sidebar-connection.js'), 'utf8');
  assert.ok(sidebarConnection.includes('STATIC_SIDEBAR_PAGE_PREFIX'), 'SidebarConnection must match static sidebar URL prefix');
  assert.ok(sidebarConnection.includes('DYNAMIC_SIDEBAR_PAGE_PREFIX'), 'SidebarConnection must match dynamic sidebar URL prefix');

  const constantsJs = fs.readFileSync(path.join(WEBEXT_DIR, 'common/constants.js'), 'utf8');
  assert.ok(constantsJs.includes('kSTATIC_SIDEBAR_URI'), 'Constants.IS_SIDEBAR and tabbar URI must handle static sidebar URL under use_dynamic_url');

  const hoverDrawerManager = fs.readFileSync(path.join(WEBEXT_DIR, 'background/hover-drawer-manager.js'), 'utf8');
  assert.ok(hoverDrawerManager.includes('staticSidebarPrefix'), 'hover-drawer-manager must match static sidebar URL prefix');
  assert.ok(hoverDrawerManager.includes('dynamicSidebarPrefix'), 'hover-drawer-manager must match dynamic sidebar URL prefix');
}
