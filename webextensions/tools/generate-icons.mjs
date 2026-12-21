/*
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
*/
'use strict';

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RESOURCES_DIR = path.resolve(__dirname, '../resources');
const OUT_DIR = path.join(RESOURCES_DIR, 'icons', 'chrome');

// Colors match the upstream Proton icon SVG definitions in resources/*.svg
const COLORS = {
  defaultLight: 'rgb(21, 20, 26)',
  defaultDark:  'rgb(251, 251, 254)',
  toolbarLight: 'rgb(91, 91, 102)',
  toolbarDark:  'rgb(251, 251, 254)',
};

const TARGETS = [
  { source: '16x16.svg', size: 16,  color: COLORS.defaultLight, out: '16.png' },
  { source: '32x32.svg', size: 32,  color: COLORS.defaultLight, out: '32.png' },
  { source: '64x64.svg', size: 48,  color: COLORS.defaultLight, out: '48.png' },
  { source: '64x64.svg', size: 128, color: COLORS.defaultLight, out: '128.png' },
  { source: '16x16.svg', size: 16,  color: COLORS.toolbarLight, out: 'toolbar-16.png' },
  { source: '32x32.svg', size: 32,  color: COLORS.toolbarLight, out: 'toolbar-32.png' },
  { source: '16x16.svg', size: 16,  color: COLORS.toolbarDark,  out: 'toolbar-dark-16.png' },
  { source: '32x32.svg', size: 32,  color: COLORS.toolbarDark,  out: 'toolbar-dark-32.png' },
];

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);

function extractIconSvg(sourceFile, fill) {
  const raw = fs.readFileSync(path.join(RESOURCES_DIR, sourceFile), 'utf8');
  const viewBoxMatch = raw.match(/viewBox="([^"]+)"/);
  const symbolMatch = raw.match(/<symbol\s+id="icon">([\s\S]*?)<\/symbol>/);
  if (!viewBoxMatch || !symbolMatch) {
    throw new Error(`Could not extract <symbol id="icon"> from ${sourceFile}`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBoxMatch[1]}"><g fill="${fill}" fill-rule="evenodd">${symbolMatch[1]}</g></svg>`;
}

fs.mkdirSync(OUT_DIR, { recursive: true });

for (const target of TARGETS) {
  const svg = extractIconSvg(target.source, target.color);
  const resvg = new Resvg(svg, {
    fitTo: {
      mode:  'width',
      value: target.size,
    },
  });
  const pngBuffer = resvg.render().asPng();
  if (pngBuffer.length < 8 || !pngBuffer.subarray(0, 8).equals(PNG_MAGIC)) {
    throw new Error(`Generated invalid PNG for ${target.out}`);
  }
  const outPath = path.join(OUT_DIR, target.out);
  fs.writeFileSync(outPath, pngBuffer);
  console.log(`Generated ${path.relative(path.resolve(__dirname, '..'), outPath)} (${target.size}x${target.size}, ${pngBuffer.length} bytes)`);
}
