// Accessibility and screenshot audit of every route, in both themes at three widths.
//   PHASE=before|after  node scripts/ui-audit.mjs
// Needs the app already running (the API on 8095 and `vite preview` on 5183, as the React e2e run starts them), or
// CM_BASE_URL pointing at any other copy. It signs up a throwaway learner, gives it some progress, and visits each
// route. Axe results go to ../screenshots/axe-<phase>.json; screenshots (after only) to ../screenshots/<theme>-<width>/.
import AxeBuilder from '@axe-core/playwright';
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = process.env.CM_OUT_DIR ? path.resolve(process.env.CM_OUT_DIR) : path.resolve(here, '../../screenshots');
const base = process.env.CM_BASE_URL ?? 'http://127.0.0.1:5183';
const phase = process.env.PHASE ?? 'after';
const PASSWORD = 'Ui-Audit-Password-2026!';
const WIDTHS = [390, 768, 1280];
const THEMES = ['light', 'dark'];

async function api(pathname, { method = 'GET', token, body } = {}) {
  const res = await fetch(base + pathname, {
    method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

// A learner with a little history, so the progress, review and tracks pages have something to show.
async function seed() {
  const email = `ui.audit.${Date.now()}@example.com`;
  await api('/api/v1/auth/register', { method: 'POST', body: { email, displayName: 'Ui Audit', password: PASSWORD } });
  const login = await api('/api/v1/auth/login', { method: 'POST', body: { email, password: PASSWORD } });
  const token = login.body.token;
  const questions = (await api('/api/v1/questions', { token })).body;
  const quizzes = questions.filter((q) => q.type === 'TRUE_FALSE' || q.type === 'MCQ');
  for (const q of quizzes.slice(0, 8)) {
    const guesses = q.type === 'TRUE_FALSE' ? [true, false] : [0, 1, 2, 3];
    for (const answer of guesses.slice(0, q.id.length % 2 ? 1 : guesses.length)) {
      const r = await api(`/api/v1/questions/${encodeURIComponent(q.id)}/submissions`, { method: 'POST', token, body: { answer } });
      if (r.body?.correct) break;
    }
  }
  const tracks = JSON.parse((await import('node:fs')).readFileSync(path.resolve(here, '../../services/web/src/tracks.generated.json'), 'utf8')).tracks;
  return { email, token, quizId: quizzes[0].id, codeId: questions.find((q) => q.answerMode === 'CODE')?.id ?? questions[0].id, trackId: tracks[0].id };
}

const routes = (s) => [
  ['library', '#/library'],
  ['tracks', '#/tracks'],
  ['track', `#/tracks/${s.trackId}`],
  ['progress', '#/progress'],
  ['review', '#/review'],
  ['interview', '#/interview'],
  ['resume-interview', '#/resume-interview'],
  ['account', '#/account'],
  ['brand-preview', '#/brand-preview'],
  ['question-quiz', `#/q/${s.quizId}`],
  ['question-code', `#/q/${s.codeId}`],
];

const summary = [];
const learner = await seed();
const browser = await chromium.launch();

async function visit(name, hash, theme, width, signedIn) {
  const context = await browser.newContext({ viewport: { width, height: width < 700 ? 844 : 900 } });
  await context.addInitScript(([token, t, auth]) => {
    if (auth) localStorage.setItem('codemaster.token', token);
    localStorage.setItem('codemaster.theme', t);
  }, [learner.token, theme, signedIn]);
  const page = await context.newPage();
  await page.goto(base + '/' + hash);
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(700);
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const counts = { critical: 0, serious: 0, moderate: 0, minor: 0 };
  for (const v of result.violations) counts[v.impact] += 1;
  const contrast = result.violations.find((v) => v.id === 'color-contrast');
  const row = {
    route: name, theme, width, ...counts,
    violations: result.violations.length,
    contrastNodes: contrast ? contrast.nodes.length : 0,
    ids: result.violations.map((v) => `${v.id}(${v.nodes.length})`),
    chars: (await page.locator('main').innerText().catch(() => '')).length,
    sideways: await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1),
    ...(await page.evaluate(() => {
      // Smallest rendered text (px) over visible text nodes, touch targets under 44px, and off-palette colours.
      let minText = 99; const small = new Set(); let tiny = 0; const bad = new Set();
      const vis = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
      for (const el of document.querySelectorAll('body *')) {
        if (!vis(el)) continue;
        const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
        const cs = getComputedStyle(el);
        if (own) { const fs = parseFloat(cs.fontSize); if (fs < minText) minText = fs; if (fs < 13) small.add(`${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]}@${fs}`); }
        for (const prop of ['color', 'backgroundColor', 'borderTopColor', 'fill', 'stroke']) {
          const v = cs[prop];
          if (/rgb\(198, ?97, ?63\)|rgb\((124|139|167), ?(58|92|139), ?(237|246|250)\)/.test(v)) bad.add(`${el.tagName}.${prop}=${v}`);
        }
        if (el.matches('a[href],button,input:not([type=hidden]),select,textarea,[role=button],[role=tab],[role=option]') && !el.closest('.visually-hidden')) {
          const r = el.getBoundingClientRect();
          if ((r.width < 44 || r.height < 44) && !(el.tagName === 'A' && getComputedStyle(el).display === 'inline')) tiny += 1;
        }
      }
      return { minText, smallText: [...small].slice(0, 6), smallTargets: tiny, offPalette: [...bad].slice(0, 4) };
    })),
  };
  summary.push(row);
  if (process.env.CM_SHOTS || phase === 'after') {
    const dir = path.join(outDir, phase, `${theme}-${width}`);
    mkdirSync(dir, { recursive: true });
    await page.screenshot({ path: path.join(dir, `${name}.png`), fullPage: true });
  }
  await context.close();
}

mkdirSync(outDir, { recursive: true });
for (const theme of THEMES) {
  for (const width of WIDTHS) {
    await visit('sign-in', '#/login', theme, width, false);
    for (const [name, hash] of routes(learner)) await visit(name, hash, theme, width, true);
  }
}
await browser.close();

writeFileSync(path.join(outDir, `axe-${phase}.json`), JSON.stringify(summary, null, 2));
const total = (key) => summary.reduce((n, r) => n + r[key], 0);
console.log(`${phase}: ${summary.length} pages, violations ${total('violations')} (critical ${total('critical')}, serious ${total('serious')}), contrast nodes ${total('contrastNodes')}, sideways scroll on ${summary.filter((r) => r.sideways).length}`);
for (const r of summary.filter((x) => x.violations > 0 || x.sideways || x.chars < 150 || x.minText < 13 || x.offPalette.length)) {
  console.log(`  ${r.theme} ${r.width} ${r.route}: ${r.ids.join(' ')}${r.sideways ? ' SIDEWAYS' : ''} chars=${r.chars}`);
}
