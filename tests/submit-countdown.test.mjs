import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_SUBMIT_COUNTDOWN_SECONDS,
  normalizeSubmitCountdown,
  startSubmitCountdown
} from '../public/js/submit-countdown.js';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const results = [];
const record = (name, pass, detail = '') => {
  results.push({ name, pass });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ------------------------------------------------------------- normalisation
record('default is 5 seconds', DEFAULT_SUBMIT_COUNTDOWN_SECONDS === 5);
record('clamps negatives to 0', normalizeSubmitCountdown(-3) === 0);
record('clamps above 60 to 60', normalizeSubmitCountdown(500) === 60);
record('rounds decimals', normalizeSubmitCountdown(4.6) === 5);
record('falls back for junk input', normalizeSubmitCountdown('abc') === 5 && normalizeSubmitCountdown(undefined) === 5);

// ------------------------------------------------------------- ticking down
{
  const ticks = [];
  let completed = 0;
  startSubmitCountdown({
    seconds: 3,
    intervalMs: 10,
    onTick: (remaining) => ticks.push(remaining),
    onComplete: () => { completed += 1; }
  });
  await wait(120);
  record('ticks 3 → 2 → 1 → 0', JSON.stringify(ticks) === JSON.stringify([3, 2, 1, 0]), JSON.stringify(ticks));
  record('completes exactly once', completed === 1, String(completed));
}

// ------------------------------------------------------------- cancellation
{
  const ticks = [];
  let completed = 0;
  const cancel = startSubmitCountdown({
    seconds: 5,
    intervalMs: 10,
    onTick: (remaining) => ticks.push(remaining),
    onComplete: () => { completed += 1; }
  });
  await wait(25);
  cancel();
  const atCancel = ticks.length;
  await wait(120);
  record('cancel stops further ticks', ticks.length === atCancel, `${atCancel} → ${ticks.length}`);
  record('cancel prevents auto-submit', completed === 0, String(completed));
}

// ------------------------------------------------------------- zero disables
{
  let completed = 0;
  const ticks = [];
  const cancel = startSubmitCountdown({ seconds: 0, intervalMs: 10, onTick: (r) => ticks.push(r), onComplete: () => { completed += 1; } });
  await wait(40);
  cancel();
  record('0 seconds submits immediately without ticking', completed === 1 && ticks.length === 1, `completed=${completed} ticks=${JSON.stringify(ticks)}`);
}

// ------------------------------------------------------------- wiring checks
{
  const indexHtml = fs.readFileSync(path.join(REPO, 'public/index.html'), 'utf8');
  const quiz = fs.readFileSync(path.join(REPO, 'public/js/quiz-app.js'), 'utf8');
  const preview = fs.readFileSync(path.join(REPO, 'public/js/test-preview-app.js'), 'utf8');
  const config = fs.readFileSync(path.join(REPO, 'public/js/firebase-config.js'), 'utf8');
  const admin = fs.readFileSync(path.join(REPO, 'public/admin.html'), 'utf8');

  record('quiz modal has the countdown hint element', indexHtml.includes('id="submit-countdown-hint"'));
  record('preview modal has the countdown hint element', fs.readFileSync(path.join(REPO, 'public/test-preview.html'), 'utf8').includes('id="submit-countdown-hint"'));
  record('quiz app wires the countdown', quiz.includes('startSubmitConfirmationCountdown') && quiz.includes("from './submit-countdown.js'"));
  record('preview app wires the countdown', preview.includes('startSubmitConfirmationCountdown'));
  record('default setting present', /submitCountdownSeconds:\s*5/.test(config));
  record('admin has the countdown field', admin.includes('id="cfg-submit-countdown"'));
}

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
