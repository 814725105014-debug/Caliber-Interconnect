#!/usr/bin/env node
/**
 * Rewrites the FIREBASE_CONFIG block in public/js/firebase-config.js using the
 * output of `firebase apps:sdkconfig web <appId>` (JSON or JS snippet form).
 *
 * Usage: node scripts/sync-firebase-config.mjs <sdk-file> [more-sdk-files...]
 */
import fs from 'node:fs';
import path from 'node:path';

const TARGET = path.resolve('public/js/firebase-config.js');
const KEYS = ['apiKey', 'authDomain', 'projectId', 'storageBucket', 'messagingSenderId', 'appId', 'measurementId'];

const sources = process.argv.slice(2).filter((f) => f && fs.existsSync(f));
let raw = '';
for (const file of sources) {
  try {
    raw += '\n' + fs.readFileSync(file, 'utf8');
  } catch (_) {
    /* ignore unreadable file */
  }
}

if (!raw.trim()) {
  console.error('No SDK config output found.');
  process.exit(2);
}

// Accepts: apiKey: "x" | "apiKey": "x" | apiKey = 'x' | apiKey=`x`
function pick(key) {
  const re = new RegExp('["`\']?' + key + '["`\']?\\s*[:=]\\s*["`\']([^"`\'\\s]+)["`\']');
  const match = raw.match(re);
  return match ? match[1] : '';
}

const config = {};
for (const key of KEYS) {
  const value = pick(key);
  if (value) config[key] = value;
}

if (!config.apiKey || !config.projectId) {
  console.error('Could not parse apiKey / projectId from SDK output.');
  process.exit(3);
}

let source = fs.readFileSync(TARGET, 'utf8');
const body = Object.entries(config)
  .map(([key, value]) => `  ${key}: "${value}"`)
  .join(',\n');
const block = `export const FIREBASE_CONFIG = {\n${body}\n};`;

const pattern = /export const FIREBASE_CONFIG = \{[\s\S]*?\n\};/;
if (!pattern.test(source)) {
  console.error('FIREBASE_CONFIG block not found in ' + TARGET);
  process.exit(4);
}

fs.writeFileSync(TARGET, source.replace(pattern, block));
console.log('    projectId  ' + config.projectId);
console.log('    appId      ' + config.appId);
console.log('    apiKey     ' + config.apiKey.slice(0, 8) + '…');
