/*
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
*/
'use strict';

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extlibDir = path.resolve(__dirname, '../extlib');

// Patch TabFavIconHelper.js so it can be imported safely inside a Chrome MV3
// Service Worker (where `document` and `window` are unavailable).
const favIconPath = path.join(extlibDir, 'TabFavIconHelper.js');
if (fs.existsSync(favIconPath)) {
  let code = fs.readFileSync(favIconPath, 'utf8');

  const initBlock = `    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvas.height = this.FAVICON_SIZE;
    this.canvas.setAttribute('style', \`
      visibility: hidden;
      pointer-events: none;
      position: fixed
    \`);
    document.body.appendChild(this.canvas);

    window.addEventListener('unload', () => {
      browser.tabs.onUpdated.removeListener(this._onTabUpdated);
    }, { once: true });`;

  const initReplacement = `    if (typeof document !== 'undefined' && document.body) {
      this.canvas = document.createElement('canvas');
      this.canvas.width = this.canvas.height = this.FAVICON_SIZE;
      this.canvas.setAttribute('style', \`
        visibility: hidden;
        pointer-events: none;
        position: fixed
      \`);
      document.body.appendChild(this.canvas);
    }
    else {
      this.canvas = null;
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('unload', () => {
        browser.tabs.onUpdated.removeListener(this._onTabUpdated);
      }, { once: true });
    }`;

  if (!code.includes(initBlock)) {
    throw new Error('Could not find expected _init DOM block in TabFavIconHelper.js');
  }
  code = code.replace(initBlock, initReplacement);

  const rafTarget = 'window.requestAnimationFrame(processOneTask);';
  if (!code.includes(rafTarget)) {
    throw new Error('Could not find requestAnimationFrame call in TabFavIconHelper.js');
  }
  code = code.replace(
    rafTarget,
    '(typeof requestAnimationFrame === \'function\' ? requestAnimationFrame : setTimeout)(processOneTask);'
  );

  const canvasTarget = 'if (this.DRAWABLE_FAVICON_PATTERN.test(favIconUrl)) {';
  if (!code.includes(canvasTarget)) {
    throw new Error('Could not find DRAWABLE_FAVICON_PATTERN guard in TabFavIconHelper.js');
  }
  code = code.replace(
    canvasTarget,
    'if (this.canvas && loader && this.DRAWABLE_FAVICON_PATTERN.test(favIconUrl)) {'
  );

  const imageTarget = '      loader = new Image();';
  if (!code.includes(imageTarget)) {
    throw new Error('Could not find new Image() in TabFavIconHelper.js');
  }
  code = code.replace(
    imageTarget,
    `      if (typeof Image === 'undefined') {
        onError(new Error('Image is unavailable in Service Worker'));
        return;
      }
      loader = new Image();`
  );

  const corsTarget = "      if (/^https?:/.test(favIconUrl))\n        loader.crossOrigin = 'anonymous';";
  if (code.includes(corsTarget)) {
    code = code.replace(
      corsTarget,
      `      if (/^https?:/.test(favIconUrl) && !(typeof chrome !== 'undefined' && typeof chrome.scripting !== 'undefined'))
        loader.crossOrigin = 'anonymous';`
    );
  }

  fs.writeFileSync(favIconPath, code, 'utf8');
  console.log('Patched extlib/TabFavIconHelper.js for MV3 Service Worker compatibility');
}

// Patch RichConfirmDialog.js so it can be imported safely inside a Chrome MV3
// Service Worker (where `window` and `location` are unavailable).
const richConfirmDialogPath = path.join(extlibDir, 'RichConfirmDialog.js');
if (fs.existsSync(richConfirmDialogPath)) {
  let code = fs.readFileSync(richConfirmDialogPath, 'utf8');
  const tailBlock = `window.RichConfirmDialog = RichConfirmDialog;
window.RICH_CONFIRM_DIALOG_CLASS_NAME = 'RichConfirmDialog';

if (location.search.includes('__RichConfirm__')) {
  window.addEventListener('DOMContentLoaded', () => {
    window[window.RICH_CONFIRM_DIALOG_CLASS_NAME].onLoaded();
  }, { once: true });
}`;

  const tailReplacement = `if (typeof window !== 'undefined') {
  window.RichConfirmDialog = RichConfirmDialog;
  window.RICH_CONFIRM_DIALOG_CLASS_NAME = 'RichConfirmDialog';

  if (typeof location !== 'undefined' && location.search.includes('__RichConfirm__')) {
    window.addEventListener('DOMContentLoaded', () => {
      window[window.RICH_CONFIRM_DIALOG_CLASS_NAME].onLoaded();
    }, { once: true });
  }
}`;

  if (!code.includes(tailBlock)) {
    throw new Error('Could not find expected window tail block in RichConfirmDialog.js');
  }
  code = code.replace(tailBlock, tailReplacement);
  fs.writeFileSync(richConfirmDialogPath, code, 'utf8');
  console.log('Patched extlib/RichConfirmDialog.js for MV3 Service Worker compatibility');
}
