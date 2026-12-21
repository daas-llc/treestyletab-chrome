import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const MANIFEST_PATH = path.join(ROOT_DIR, 'webextensions', 'manifest.json');
const PACKAGE_JSON_PATH = path.join(ROOT_DIR, 'webextensions', 'package.json');
const PACKAGE_LOCK_PATH = path.join(ROOT_DIR, 'webextensions', 'package-lock.json');
const CWS_DOC_PATH = path.join(ROOT_DIR, 'CHROMEWEBSTORE.md');

// Chrome Web Store accepts 1-4 dot-separated integers; enforce 3-part SemVer (or 4-part Chrome version).
const VERSION_PATTERN = /^\d+\.\d+\.\d+(?:\.\d+)?$/;

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function writeJson(filePath, data) {
  fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function checkVersion() {
  const manifest = readJson(MANIFEST_PATH);
  const pkg = readJson(PACKAGE_JSON_PATH);
  const lock = readJson(PACKAGE_LOCK_PATH);
  const cwsDoc = fs.readFileSync(CWS_DOC_PATH, 'utf8');
  const version = manifest.version;

  const errors = [];

  if (typeof version !== 'string' || !VERSION_PATTERN.test(version))
    errors.push(`webextensions/manifest.json has invalid version: ${JSON.stringify(version)}`);

  if (pkg.version !== version)
    errors.push(`webextensions/package.json version (${pkg.version}) does not match manifest.json (${version})`);

  if (lock.version !== version)
    errors.push(`webextensions/package-lock.json version (${lock.version}) does not match manifest.json (${version})`);

  if (lock.packages?.['']?.version !== version)
    errors.push(`webextensions/package-lock.json packages[""].version (${lock.packages?.['']?.version}) does not match manifest.json (${version})`);

  const listingPattern = new RegExp(`^Version ${escapeRegExp(version)} —`, 'm');
  if (!listingPattern.test(cwsDoc))
    errors.push(`CHROMEWEBSTORE.md store listing is missing "Version ${version} —"`);

  const historyPattern = new RegExp(`^\\|\\s*${escapeRegExp(version)}\\s*\\|`, 'm');
  if (!historyPattern.test(cwsDoc))
    errors.push(`CHROMEWEBSTORE.md Version History is missing a row for "${version}"`);

  if (errors.length > 0) {
    console.error('Version consistency check failed:');
    for (const error of errors)
      console.error(`  - ${error}`);
    console.error('\nRun "make set-version VERSION=<x.y.z>" to update all files from one place.');
    process.exit(1);
  }

  console.log(`Version check passed: ${version}`);
}

function setVersion(nextVersion) {
  if (!nextVersion || !VERSION_PATTERN.test(nextVersion)) {
    console.error(`Invalid or missing version: ${JSON.stringify(nextVersion)}`);
    console.error('Usage: make set-version VERSION=<x.y.z>');
    process.exit(1);
  }

  const manifest = readJson(MANIFEST_PATH);
  const previousVersion = manifest.version;
  manifest.version = nextVersion;
  writeJson(MANIFEST_PATH, manifest);

  const pkg = readJson(PACKAGE_JSON_PATH);
  pkg.version = nextVersion;
  writeJson(PACKAGE_JSON_PATH, pkg);

  const lock = readJson(PACKAGE_LOCK_PATH);
  lock.version = nextVersion;
  if (lock.packages?.[''])
    lock.packages[''].version = nextVersion;
  writeJson(PACKAGE_LOCK_PATH, lock);

  const cwsDoc = fs.readFileSync(CWS_DOC_PATH, 'utf8');
  const listingLineRegex = /^Version \d+\.\d+\.\d+(?:\.\d+)? —/m;
  if (!listingLineRegex.test(cwsDoc)) {
    console.error('Warning: could not find "Version X.Y.Z —" listing line in CHROMEWEBSTORE.md');
  }
  else {
    const updatedDoc = cwsDoc.replace(listingLineRegex, `Version ${nextVersion} —`);
    fs.writeFileSync(CWS_DOC_PATH, updatedDoc, 'utf8');
  }

  const latestDoc = fs.readFileSync(CWS_DOC_PATH, 'utf8');
  const historyPattern = new RegExp(`^\\|\\s*${escapeRegExp(nextVersion)}\\s*\\|`, 'm');
  console.log(`Updated version: ${previousVersion} -> ${nextVersion}`);
  console.log('  - webextensions/manifest.json');
  console.log('  - webextensions/package.json');
  console.log('  - webextensions/package-lock.json');
  console.log('  - CHROMEWEBSTORE.md (store listing line)');
  if (!historyPattern.test(latestDoc))
    console.log(`\nReminder: add a Version History row for "${nextVersion}" in CHROMEWEBSTORE.md before running "make check-version".`);
}

const [command, arg] = process.argv.slice(2);
if (command === 'get') {
  console.log(readJson(MANIFEST_PATH).version);
}
else if (command === 'check') {
  checkVersion();
}
else if (command === 'set') {
  setVersion(arg);
}
else {
  console.error('Usage: node webextensions/tools/version.mjs <get|check|set <x.y.z>>');
  process.exit(1);
}
