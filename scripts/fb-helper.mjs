#!/usr/bin/env node
/**
 * Small helpers used by deploy.sh so the shell script never has to inline
 * quote-heavy JavaScript.
 *
 *   node scripts/fb-helper.mjs project-id              -> prints .firebaserc default
 *   node scripts/fb-helper.mjs set-project <id>        -> writes .firebaserc default
 *   node scripts/fb-helper.mjs first-web-app           -> reads `apps:list WEB --json` from stdin
 *   node scripts/fb-helper.mjs list-projects           -> reads `projects:list --json` from stdin
 *   node scripts/fb-helper.mjs is-logged-in            -> reads `login:list --json` from stdin
 *   node scripts/fb-helper.mjs config-summary          -> prints hosting/firestore targets
 *   node scripts/fb-helper.mjs valid-json <file>       -> exit 0 when file parses
 */
import fs from 'node:fs';

const [, , command, arg] = process.argv;

function readStdin() {
  return new Promise((resolve) => {
    let data = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => (data += chunk));
    process.stdin.on('end', () => resolve(data));
    process.stdin.on('error', () => resolve(''));
  });
}

function parse(text) {
  try {
    return JSON.parse(text);
  } catch (_) {
    return null;
  }
}

switch (command) {
  case 'project-id': {
    const rc = parse(fs.existsSync('.firebaserc') ? fs.readFileSync('.firebaserc', 'utf8') : '') || {};
    process.stdout.write((rc.projects && rc.projects.default) || '');
    break;
  }

  case 'set-project': {
    if (!arg) {
      console.error('set-project needs a project id');
      process.exit(1);
    }
    const rc = parse(fs.existsSync('.firebaserc') ? fs.readFileSync('.firebaserc', 'utf8') : '') || {};
    rc.projects = rc.projects || {};
    rc.projects.default = arg;
    fs.writeFileSync('.firebaserc', JSON.stringify(rc, null, 2) + '\n');
    break;
  }

  case 'first-web-app': {
    const json = parse(await readStdin());
    const apps = (json && (json.result || json.apps)) || [];
    const web = apps.find((a) => !a.platform || String(a.platform).toUpperCase() === 'WEB') || apps[0];
    if (web) process.stdout.write(web.appId || web.name || '');
    break;
  }

  case 'list-projects': {
    const json = parse(await readStdin());
    const projects = (json && json.result) || [];
    for (const project of projects) {
      console.log(`    - ${project.projectId}  (${project.displayName || project.projectId})`);
    }
    break;
  }

  case 'is-logged-in': {
    const json = parse(await readStdin());
    const accounts = (json && (json.result || json.accounts)) || [];
    process.exit(Array.isArray(accounts) && accounts.length > 0 ? 0 : 1);
    break;
  }

  case 'web-config-summary': {
    const file = 'public/js/firebase-config.js';
    if (!fs.existsSync(file)) {
      console.log('  ! public/js/firebase-config.js is missing');
      break;
    }
    const source = fs.readFileSync(file, 'utf8');
    const block = source.match(/export const FIREBASE_CONFIG = \{[\s\S]*?\n\};/);
    if (!block) {
      console.log('  ! FIREBASE_CONFIG block not found');
      break;
    }
    for (const key of ['apiKey', 'authDomain', 'projectId', 'storageBucket', 'messagingSenderId', 'appId']) {
      const match = block[0].match(new RegExp(key + ':\\s*"([^"]*)"'));
      const value = match ? match[1] : '';
      const shown = key === 'apiKey' && value ? value.slice(0, 8) + '…' : value || '(empty)';
      console.log('  · ' + key.padEnd(18) + shown);
    }
    break;
  }

  case 'config-summary': {
    const config = parse(fs.existsSync('firebase.json') ? fs.readFileSync('firebase.json', 'utf8') : '') || {};
    console.log('  · hosting public  : ' + ((config.hosting && config.hosting.public) || '(missing)'));
    console.log('  · firestore rules : ' + ((config.firestore && config.firestore.rules) || '(missing)'));
    console.log('  · firestore index : ' + ((config.firestore && config.firestore.indexes) || '(missing)'));
    break;
  }

  case 'valid-json': {
    try {
      JSON.parse(fs.readFileSync(arg, 'utf8'));
    } catch (error) {
      console.error(error.message);
      process.exit(1);
    }
    break;
  }

  default:
    console.error('Unknown command: ' + command);
    process.exit(1);
}
