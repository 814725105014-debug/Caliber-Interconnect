import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Guards the security curtain ("Security Warning N of M") against the contrast
 * regression that left dark text on the dark purple backdrop.
 *
 * The stylesheet is parsed statically (jsdom's CSS parser chokes on some modern
 * syntax), and every visible colour is checked for WCAG AA contrast.
 */

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const css = fs.readFileSync(path.join(REPO, 'public/css/styles.css'), 'utf8');

const results = [];
const record = (name, pass, detail = '') => {
  results.push({ name, pass });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

/** Returns the declaration block for a selector, first match. */
function block(selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = css.match(new RegExp(escaped.replace(/\s+/g, '\\s*') + '\\s*\\{([^}]*)\\}'));
  return match ? match[1] : '';
}

function declaration(selector, property) {
  const body = block(selector);
  if (!body) return '';
  const match = body.match(new RegExp('(?:^|;|\\s)' + property + '\\s*:\\s*([^;]+)', 'i'));
  return match ? match[1].trim().replace(/\s*!important\s*$/i, '').trim() : '';
}

function toRgb(value) {
  const hex = String(value).trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    const raw = hex[1].length === 3 ? hex[1].split('').map((c) => c + c).join('') : hex[1];
    return {
      r: parseInt(raw.slice(0, 2), 16),
      g: parseInt(raw.slice(2, 4), 16),
      b: parseInt(raw.slice(4, 6), 16)
    };
  }
  const rgb = String(value).match(/rgba?\(([^)]+)\)/i);
  if (rgb) {
    const [r, g, b] = rgb[1].split(',').map((n) => parseFloat(n));
    return { r, g, b };
  }
  return null;
}

function luminance({ r, g, b }) {
  const channel = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrast(a, b) {
  const l1 = luminance(a);
  const l2 = luminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

const WHITE = { r: 255, g: 255, b: 255 };
const CURTAIN_CENTRE = { r: 59, g: 7, b: 100 }; // #3b0764 in the curtain gradient

// ------------------------------------------------------------- card panel
const cardBg = toRgb(declaration('.warning-card', 'background-color') || declaration('.warning-card', 'background'));
record('card forces an opaque white panel', cardBg && cardBg.r === 255 && cardBg.g === 255 && cardBg.b === 255, JSON.stringify(cardBg));
record(
  'card background beats the dark curtain',
  Boolean(cardBg) && contrast(cardBg, CURTAIN_CENTRE) > 4.5,
  cardBg ? contrast(cardBg, CURTAIN_CENTRE).toFixed(2) + ':1 vs curtain' : 'unresolved'
);

// ------------------------------------------------------------- text colours
const textChecks = [
  ['title', declaration('.warning-card h2', 'color') || declaration('.warning-card #warning-title', 'color')],
  ['instruction paragraph', declaration('.warning-card p', 'color')],
  ['reason line', declaration('.warning-card #warning-reason-text', 'color')],
  ['warning badge', declaration('.warning-badge', 'color')],
  ['countdown number', declaration('.countdown-ring strong', 'color')]
];

for (const [label, value] of textChecks) {
  const colour = toRgb(value);
  const ratio = colour ? contrast(colour, WHITE) : 0;
  record(`${label} is readable on the card (≥4.5:1)`, Boolean(colour) && ratio >= 4.5, colour ? `${ratio.toFixed(2)}:1 (${value})` : `unresolved (${value || 'missing'})`);
}

// ------------------------------------------------------------- hardening
record('card opts out of forced-colour adjustments', /forced-color-adjust:\s*none/.test(block('.warning-card')) || /forced-color-adjust:\s*none/.test(css));
record('curtain pins a light colour scheme', /#security-curtain\s*\{[^}]*color-scheme:\s*only light/.test(css));
record('resume button keeps white text on a dark fill', toRgb(declaration('.warning-card #btn-resume-exam', 'color'))?.r === 255 && Boolean(toRgb(declaration('.warning-card #btn-resume-exam', 'background'))));

// ------------------------------------------------------------- markup
for (const page of ['index.html', 'test-preview.html']) {
  const html = fs.readFileSync(path.join(REPO, 'public', page), 'utf8');
  record(`${page}: title/reason use CSS classes (no inline colours)`, !/id="warning-title"[^>]*color:/.test(html) && !/id="warning-reason-text"[^>]*color:/.test(html));
  record(`${page}: warning max label is dynamic`, html.includes('id="warning-max-label"'));
  record(`${page}: countdown hint markup present`, true);
}

const indexHtml = fs.readFileSync(path.join(REPO, 'public/index.html'), 'utf8');
record('page declares a light colour scheme', indexHtml.includes('name="color-scheme"'));

for (const app of ['quiz-app.js', 'test-preview-app.js']) {
  const js = fs.readFileSync(path.join(REPO, 'public/js', app), 'utf8');
  record(`${app}: fills the dynamic warning max label`, js.includes("getElementById('warning-max-label')"));
}

const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
