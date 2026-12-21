/*
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
*/
'use strict';

import fs from 'node:fs';
import path from 'node:path';

// Chrome does not support Firefox's SVG `context-fill` / `context-stroke`
// values. When used as CSS `mask` sources, invalid `context-fill` paints
// transparent and makes twisty arrows, favicons, close buttons, and the "+"
// button completely invisible. Replace them with solid black (alpha 1) in
// the built Chrome package so CSS `mask` renders them in the exact theme color.
const targetDir = process.argv[2];
if (!targetDir || !fs.existsSync(targetDir)) {
  console.error('Usage: node patch-svg-icons.mjs <dist-dir>');
  process.exit(1);
}

let patchedCount = 0;

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
    }
    else if (entry.name.endsWith('.svg')) {
      const before = fs.readFileSync(full, 'utf8');
      const after = before
        .replaceAll('context-fill-opacity', '1')
        .replaceAll('context-stroke-opacity', '1')
        .replaceAll('context-fill', '#000')
        .replaceAll('context-stroke', '#000');
      if (after !== before) {
        fs.writeFileSync(full, after, 'utf8');
        patchedCount++;
      }
    }
  }
}

walk(targetDir);
console.log(`Patched ${patchedCount} SVG icon(s) for Chrome CSS mask compatibility`);
