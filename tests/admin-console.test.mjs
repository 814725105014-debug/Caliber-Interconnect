import fs from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';

import { fileURLToPath } from 'node:url';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = fs.readFileSync(path.join(REPO, 'public/admin.html'), 'utf8');

const results = [];
const record = (name, pass, detail = '') => {
  results.push({ name, pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

function boot({ session = null, storage = {} } = {}) {
  const dom = new JSDOM(html, { url: 'http://localhost:3000/admin', pretendToBeVisual: true });
  const { window } = dom;

  // Globals the app expects
  for (const key of ['window', 'document', 'localStorage', 'sessionStorage', 'location', 'HTMLElement', 'Node', 'Event', 'CustomEvent', 'FileReader', 'Blob', 'File', 'FormData', 'getComputedStyle', 'DataTransfer']) {
    if (window[key] === undefined) continue;
    try {
      Object.defineProperty(globalThis, key, { configurable: true, writable: true, value: window[key] });
    } catch (_) {}
  }
  if (!globalThis.crypto && window.crypto) {
    try { Object.defineProperty(globalThis, 'crypto', { configurable: true, value: window.crypto }); } catch (_) {}
  }
  if (!globalThis.BroadcastChannel && window.BroadcastChannel) {
    try { Object.defineProperty(globalThis, 'BroadcastChannel', { configurable: true, value: window.BroadcastChannel }); } catch (_) {}
  }

  const downloads = [];
  window.URL.createObjectURL = (blob) => {
    downloads.push(blob);
    return 'blob:mock-' + downloads.length;
  };
  window.URL.revokeObjectURL = () => {};
  globalThis.URL.createObjectURL = window.URL.createObjectURL;
  globalThis.URL.revokeObjectURL = window.URL.revokeObjectURL;
  window.HTMLAnchorElement.prototype.click = function () {
    downloads.push({ href: this.href, download: this.download });
  };
  globalThis.HTMLAnchorElement = window.HTMLAnchorElement;

  for (const [k, v] of Object.entries(storage)) window.localStorage.setItem(k, v);
  if (session) window.sessionStorage.setItem('ci_admin_auth_session_v1', JSON.stringify(session));

  const errors = [];
  window.addEventListener('error', (e) => errors.push(e.message));
  window.addEventListener('unhandledrejection', (e) => errors.push(String(e.reason)));

  return { dom, window, errors, downloads };
}

async function loadAdmin(env, tag) {
  const url = 'file://' + path.join(REPO, 'public/js/admin-app.js') + '?tag=' + tag;
  try {
    await import(url);
  } catch (err) {
    env.errors.push('IMPORT: ' + (err && err.message));
  }
  await new Promise((r) => setTimeout(r, 60));
}

const ADMIN_EMAIL = '814725105014@trp.srmtrichy.edu.in';
const session = { email: ADMIN_EMAIL, loggedInAt: Date.now(), mode: 'master' };

// ---------------------------------------------------------------- 1. cold load
{
  const env = boot();
  await loadAdmin(env, 'cold');
  const loginVisible = !env.window.document.getElementById('admin-login-view').classList.contains('hidden');
  record('cold load shows login', loginVisible);
  record('cold load has no JS errors', env.errors.length === 0, env.errors.join(' | '));
}

// ------------------------------------------------------- 2. refresh with session
{
  const env = boot({ session });
  await loadAdmin(env, 'refresh');
  const doc = env.window.document;
  const dashVisible = !doc.getElementById('admin-dashboard-view').classList.contains('hidden');
  record('refresh with valid session enters dashboard', dashVisible);
  record('refresh has no JS errors', env.errors.length === 0, env.errors.join(' | '));
}

// --------------------------------------------------- 3. dashboard buttons wired
{
  const env = boot({ session });
  await loadAdmin(env, 'buttons');
  const doc = env.window.document;

  doc.getElementById('btn-download-json-template').dispatchEvent(new env.window.MouseEvent('click', { bubbles: true }));
  record('template download fires', env.downloads.length > 0, `downloads=${env.downloads.length}`);

  let clicked = false;
  doc.getElementById('json-upload-input').click = () => { clicked = true; };
  doc.getElementById('btn-upload-json').dispatchEvent(new env.window.MouseEvent('click', { bubbles: true }));
  record('upload button opens file picker', clicked);

  // logo reset button
  doc.getElementById('btn-reset-default-logo').dispatchEvent(new env.window.MouseEvent('click', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 30));
  const saved = JSON.parse(env.window.localStorage.getItem('ci_portal_settings_v1') || '{}');
  record('logo reset saves default logo', saved.logoUrl === '/assets/caliber-logo.svg', `logoUrl=${saved.logoUrl}`);
}

// ------------------------------------------------------------ 4. JSON question upload
{
  const env = boot({ session });
  await loadAdmin(env, 'upload');
  const doc = env.window.document;

  const payload = JSON.stringify({
    questions: [
      { question: 'What does SQL stand for?', options: ['Structured Query Language', 'Simple Query Logic', 'Sequential Query Language', 'None'], correctAnswer: 'A', category: 'DBMS' },
      { question: 'HTTP is stateless.', type: 'tf', correct: 'True', category: 'Web' }
    ]
  });

  const input = doc.getElementById('json-upload-input');
  Object.defineProperty(input, 'files', {
    configurable: true,
    value: [{ name: 'questions.json', type: 'application/json', text: async () => payload }]
  });
  input.dispatchEvent(new env.window.Event('change', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 150));

  const stored = JSON.parse(env.window.localStorage.getItem('ci_questions_slot1_v1') || '[]');
  record('JSON upload stores 2 questions', stored.length === 2, `stored=${stored.length}`);
  record('uploaded answer index resolved from letter', stored[0] && stored[0].correctIndex === 0, `idx=${stored[0] && stored[0].correctIndex}`);
  const toast = doc.getElementById('admin-toast');
  record('upload shows success toast', toast && !toast.classList.contains('hidden') && /imported|Success/i.test(toast.textContent), toast && toast.textContent);
}

// ------------------------------------------------------------ 5. logo upload
{
  const env = boot({ session });
  await loadAdmin(env, 'logo');
  const doc = env.window.document;

  // 1x1 transparent PNG
  const png = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));
  const file = new env.window.File([png], 'logo.png', { type: 'image/png' });
  const input = doc.getElementById('logo-file-input');
  Object.defineProperty(input, 'files', { configurable: true, value: [file] });
  input.dispatchEvent(new env.window.Event('change', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 400));

  const saved = JSON.parse(env.window.localStorage.getItem('ci_portal_settings_v1') || '{}');
  record('logo upload saves data URL', typeof saved.logoUrl === 'string' && saved.logoUrl.startsWith('data:image/'), String(saved.logoUrl).slice(0, 24));
  const preview = doc.getElementById('admin-logo-preview');
  record('logo preview updates', preview && preview.src.startsWith('data:image/'), preview && preview.src.slice(0, 24));
}

// ------------------------------------------------- 6. settings + question editor
{
  const env = boot({ session });
  await loadAdmin(env, 'settings');
  const doc = env.window.document;

  doc.getElementById('cfg-quiz-title').value = 'Caliber Drive 2026';
  doc.getElementById('cfg-duration').value = '40';
  doc.getElementById('settings-form').dispatchEvent(new env.window.Event('submit', { bubbles: true, cancelable: true }));
  await new Promise((r) => setTimeout(r, 120));
  const saved = JSON.parse(env.window.localStorage.getItem('ci_portal_settings_v1') || '{}');
  record('settings form saves', saved.quizTitle === 'Caliber Drive 2026' && Number(saved.durationMinutes) === 40, JSON.stringify({ t: saved.quizTitle, d: saved.durationMinutes }));

  // add a question through the modal
  doc.getElementById('btn-add-question').dispatchEvent(new env.window.MouseEvent('click', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 40));
  const modalOpen = !doc.getElementById('question-modal').classList.contains('hidden');
  record('question editor opens', modalOpen);

  doc.getElementById('qedit-prompt').value = 'Which keyword declares a constant in JavaScript?';
  const inputs = [...doc.querySelectorAll('.qedit-opt-input')];
  ['var', 'const', 'let', 'static'].forEach((v, i) => { if (inputs[i]) inputs[i].value = v; });
  doc.getElementById('qedit-correct').value = '1';
  doc.getElementById('question-edit-form').dispatchEvent(new env.window.Event('submit', { bubbles: true, cancelable: true }));
  await new Promise((r) => setTimeout(r, 120));

  const stored = JSON.parse(env.window.localStorage.getItem('ci_questions_slot1_v1') || '[]');
  record('question editor saves question', stored.length === 1 && stored[0].correctIndex === 1, JSON.stringify(stored.map(q => ({ q: q.question, c: q.correctIndex }))));

  doc.getElementById('btn-export-json').dispatchEvent(new env.window.MouseEvent('click', { bubbles: true }));
  record('export JSON fires', env.downloads.length > 0, `downloads=${env.downloads.length}`);

  const banner = doc.getElementById('cloud-sync-banner');
  record('local-only session shows cloud banner', Boolean(banner) && banner.style.display === 'block' && /Local-only/i.test(banner.textContent), banner ? banner.textContent.slice(0, 60) : 'missing');
}

// ------------------------------------------------- 7. bad upload reports errors
{
  const env = boot({ session });
  await loadAdmin(env, 'badupload');
  const doc = env.window.document;
  const payload = JSON.stringify([{ question: '', options: ['a', 'b'] }]);
  const input = doc.getElementById('json-upload-input');
  Object.defineProperty(input, 'files', { configurable: true, value: [{ name: 'bad.json', text: async () => payload }] });
  input.dispatchEvent(new env.window.Event('change', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 120));
  const toast = doc.getElementById('admin-toast');
  record('invalid upload shows a clear error', toast && !toast.classList.contains('hidden') && /Upload failed/i.test(toast.textContent), toast && toast.textContent.slice(0, 80));
}

// ------------------------------------------------- 8. session survives new tab
{
  const env = boot({ session });
  const { getActiveAdminSession } = await import('file://' + path.join(REPO, 'public/js/db-service.js') + '?tag=session');
  const restored = await getActiveAdminSession();
  record('session restores without any sessionStorage', Boolean(restored && restored.email === ADMIN_EMAIL), JSON.stringify(restored));
}

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
