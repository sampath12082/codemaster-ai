// Verification for the brand overhaul rows that axe cannot grade by itself. Run against any copy of the app:
//   CM_BASE_URL=http://127.0.0.1:5190 node scripts/ui-verify.mjs [--json out.json]
// Checks: contrast measured on the composited real background (glass included), focus-ring size and contrast on every
// route, skill combobox keyboard model, heatmap keyboard and tooltip, console errors, layout shift on a slow network,
// the opaque fallback for glass, and the phone filter drawer. Signs up a throwaway learner on the target.
import { chromium } from '@playwright/test';
import { writeFileSync } from 'node:fs';

const base = process.env.CM_BASE_URL ?? 'http://127.0.0.1:5183';
const PASSWORD = 'Ui-Audit-Password-2026!';
const out = { contrast: [], focus: [], combobox: {}, heatmap: {}, console: [], cls: [], glassFallback: {}, drawer: {}, failures: [] };
const fail = (msg) => { out.failures.push(msg); console.log('FAIL', msg); };

async function api(p, { method = 'GET', token, body } = {}) {
  const res = await fetch(base + p, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const t = await res.text();
  return t ? JSON.parse(t) : null;
}
const email = `ui.verify.${Date.now()}@example.com`;
await api('/api/v1/auth/register', { method: 'POST', body: { email, displayName: 'Ui Verify', password: PASSWORD } });
const { token } = await api('/api/v1/auth/login', { method: 'POST', body: { email, password: PASSWORD } });
const questions = await api('/api/v1/questions', { token });
const quiz = questions.find((q) => q.type === 'TRUE_FALSE' || q.type === 'MCQ');
const code = questions.find((q) => q.answerMode === 'CODE') ?? questions[0];
for (const q of questions.filter((x) => x.type === 'TRUE_FALSE').slice(0, 3)) {
  for (const answer of [true, false]) await api(`/api/v1/questions/${encodeURIComponent(q.id)}/submissions`, { method: 'POST', token, body: { answer } });
}
const routes = [
  ['library', '#/library'], ['tracks', '#/tracks'], ['progress', '#/progress'], ['review', '#/review'], ['interview', '#/interview'],
  ['resume-interview', '#/resume-interview'], ['account', '#/account'], ['brand-preview', '#/brand-preview'],
  ['question-quiz', `#/q/${quiz.id}`], ['question-code', `#/q/${code.id}`],
];

const browser = await chromium.launch();
const newPage = async (theme, width, extra = {}) => {
  const context = await browser.newContext({ viewport: { width, height: width < 700 ? 844 : 900 }, ...extra });
  await context.addInitScript(([t, th]) => { localStorage.setItem('codemaster.token', t); localStorage.setItem('codemaster.theme', th); }, [token, theme]);
  const page = await context.newPage();
  return { context, page };
};

// ---- in-page helpers (serialised into the page) ----
const measureContrast = () => {
  const parse = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p[3] ?? 1 }; };
  const over = (top, bottom) => { const a = top.a + bottom.a * (1 - top.a); return { r: (top.r * top.a + bottom.r * bottom.a * (1 - top.a)) / a, g: (top.g * top.a + bottom.g * bottom.a * (1 - top.a)) / a, b: (top.b * top.a + bottom.b * bottom.a * (1 - top.a)) / a, a }; };
  const lum = ({ r, g, b }) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const ratio = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
  const rootBg = parse(getComputedStyle(document.body).backgroundColor);
  const page = rootBg && rootBg.a > 0 ? rootBg : parse(getComputedStyle(document.documentElement).backgroundColor) ?? { r: 255, g: 255, b: 255, a: 1 };
  // Effective background: composite each ancestor background (and the strongest gradient stop, as a worst case) over the page.
  const effectiveBg = (el) => {
    const chain = []; for (let n = el; n && n.nodeType === 1; n = n.parentElement) chain.push(n);
    let bg = { ...page, a: 1 };
    for (const n of chain.reverse()) {
      const cs = getComputedStyle(n);
      const c = parse(cs.backgroundColor); if (c && c.a > 0) bg = over(c, bg);
      if (cs.backgroundImage.includes('gradient')) {
        for (const m of cs.backgroundImage.matchAll(/rgba?\([^)]+\)/g)) { const g = parse(m[0]); if (g && g.a > 0) bg = over(g, bg); }
      }
    }
    return bg;
  };
  const rows = [];
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
    if (!r.width || !r.height || cs.visibility === 'hidden' || cs.display === 'none' || el.closest('.visually-hidden, [hidden]')) continue;
    if (!([...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()))) continue;
    if (el.matches(':disabled') || el.closest('button:disabled')) continue;
    const fg0 = parse(cs.color); if (!fg0) continue;
    const bg = effectiveBg(el); const fg = over({ ...fg0, a: fg0.a * (parseFloat(cs.opacity) || 1) }, bg);
    const size = parseFloat(cs.fontSize); const bold = parseInt(cs.fontWeight, 10) >= 700;
    const large = size >= 24 || (size >= 18.66 && bold);
    const need = large ? 3 : 4.5; const got = ratio(fg, bg);
    rows.push({ sel: `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.split(' ')[0] : ''}`, text: el.textContent.trim().slice(0, 24), got: Math.round(got * 100) / 100, need, pass: got >= need });
  }
  return rows;
};

const focusWalk = async (page, limit = 60) => {
  const results = [];
  await page.evaluate(() => document.body.focus());
  for (let i = 0; i < limit; i++) {
    await page.keyboard.press('Tab');
    const r = await page.evaluate(() => {
      const el = document.activeElement; if (!el || el === document.body) return null;
      const cs = getComputedStyle(el); const rect = el.getBoundingClientRect();
      if (!rect.width) return null;
      const parse = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p[3] ?? 1 }; };
      const over = (t, b) => ({ r: t.r * t.a + b.r * (1 - t.a), g: t.g * t.a + b.g * (1 - t.a), b: t.b * t.a + b.b * (1 - t.a), a: 1 });
      const lum = ({ r, g, b }) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
      let bg = parse(getComputedStyle(document.body).backgroundColor); if (!bg || bg.a === 0) bg = { r: 255, g: 255, b: 255, a: 1 };
      const chain = []; for (let n = el.parentElement; n; n = n.parentElement) chain.push(n);
      for (const n of chain.reverse()) { const c = parse(getComputedStyle(n).backgroundColor); if (c && c.a > 0) bg = over(c, bg); }
      const ow = parseFloat(cs.outlineWidth); const oc = parse(cs.outlineColor);
      const cm = oc ? (() => { const [hi, lo] = [lum(over(oc, bg)), lum(bg)].sort((a, b) => b - a); return (hi + 0.05) / (lo + 0.05); })() : 0;
      return { tag: el.tagName.toLowerCase(), label: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 20), cls: String(el.className).slice(0, 20), width: ow, style: cs.outlineStyle, offset: parseFloat(cs.outlineOffset), contrast: Math.round(cm * 100) / 100, isCal: el.classList.contains('cal-day') };
    });
    if (r) results.push(r);
  }
  return results;
};

// ---- 1. contrast + 2. focus rings + 3. console, every route, both themes ----
for (const theme of ['light', 'dark']) {
  for (const width of [1280, 390]) {
    for (const [name, hash] of routes) {
      const { context, page } = await newPage(theme, width);
      const errors = [];
      page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
      page.on('pageerror', (e) => errors.push('pageerror: ' + e.message.slice(0, 160)));
      await page.goto(`${base}/${hash}`);
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(500);
      const rows = await page.evaluate(measureContrast);
      const bad = rows.filter((r) => !r.pass);
      out.contrast.push({ theme, width, route: name, checked: rows.length, failing: bad.length, worst: Math.min(...rows.map((r) => r.got)), samples: bad.slice(0, 5) });
      if (bad.length) fail(`contrast ${theme} ${width} ${name}: ${bad.length} failing, e.g. ${JSON.stringify(bad[0])}`);
      if (width === 1280) {
        const walk = await focusWalk(page, 40);
        const badFocus = walk.filter((w) => !w.isCal && (w.style === 'none' || w.width < 2 || w.contrast < 3 || w.offset < 2));
        out.focus.push({ theme, route: name, stops: walk.length, bad: badFocus.slice(0, 4) });
        if (badFocus.length) fail(`focus ring ${theme} ${name}: ${JSON.stringify(badFocus[0])}`);
      }
      if (theme === 'light' && width === 1280) out.console.push({ route: name, errors });
      if (errors.length) fail(`console ${theme} ${width} ${name}: ${errors[0]}`);
      await context.close();
    }
  }
}

// ---- 4. skill combobox ----
{
  const { context, page } = await newPage('light', 1280);
  await page.goto(`${base}/#/library`); await page.waitForLoadState('networkidle');
  const combo = page.getByRole('combobox', { name: /skill/i });
  const log = out.combobox;
  log.role = await combo.getAttribute('role'); log.hasListbox = (await page.getByRole('listbox', { name: 'Skill' }).count()) > 0;
  await combo.focus(); await page.keyboard.press('ArrowDown');
  log.expandedAfterArrow = await combo.getAttribute('aria-expanded');
  await page.keyboard.press('ArrowDown');
  log.activeDescendant = !!(await combo.getAttribute('aria-activedescendant'));
  await page.keyboard.press('Escape');
  log.collapsedAfterEscape = await combo.getAttribute('aria-expanded');
  log.focusAfterEscape = await page.evaluate(() => document.activeElement?.getAttribute('role'));
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter');
  log.valueAfterEnter = await combo.inputValue();
  await combo.fill(''); await combo.fill('zzzzqq'); await page.waitForTimeout(150);
  log.noMatch = (await page.getByRole('listbox', { name: 'Skill' }).innerText()).trim();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Tab');
  log.tabMovesOn = await page.evaluate(() => document.activeElement?.getAttribute('role') !== 'combobox');
  if (log.role !== 'combobox' || log.expandedAfterArrow !== 'true' || !log.activeDescendant || log.collapsedAfterEscape !== 'false' || log.focusAfterEscape !== 'combobox' || !/^[^]+$/.test(log.valueAfterEnter) || !/No skill matches/.test(log.noMatch) || !log.tabMovesOn) fail('combobox: ' + JSON.stringify(log));
  await context.close();
}

// ---- 5. heatmap legend, tooltip, keyboard ----
{
  const { context, page } = await newPage('light', 1280);
  await page.goto(`${base}/#/progress`); await page.waitForLoadState('networkidle'); await page.waitForTimeout(400);
  const h = out.heatmap;
  h.legendText = (await page.locator('.cal-legend').innerText()).replace(/\s+/g, ' ').trim();
  h.cells = await page.locator('.cal-day[aria-label]').count();
  h.firstLabel = await page.locator('.cal-day[aria-label]').first().getAttribute('aria-label');
  h.tabStops = await page.locator('.cal-day[tabindex="0"]').count();
  await page.locator('.cal-day[tabindex="0"]').focus(); await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowLeft');
  h.afterArrows = await page.evaluate(() => document.activeElement?.getAttribute('aria-label'));
  h.focusTooltip = await page.evaluate(() => getComputedStyle(document.activeElement, '::after').content);
  await page.locator('.cal-day[aria-label]').nth(40).hover();
  h.hoverTooltip = await page.evaluate(() => getComputedStyle(document.querySelector('.cal-day[aria-label]:hover'), '::after').content);
  if (!/^Less.*More$/.test(h.legendText) || h.tabStops !== 1 || !/\d{4}:/.test(h.firstLabel) || h.focusTooltip === 'none' || h.hoverTooltip === 'none') fail('heatmap: ' + JSON.stringify(h));
  await context.close();
}

// ---- 6. layout shift on a throttled network (3G-ish), library / tracks / progress ----
for (const [name, hash] of [['library', '#/library'], ['tracks', '#/tracks'], ['progress', '#/progress']]) {
  const { context, page } = await newPage('light', 1280);
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 400, downloadThroughput: (400 * 1024) / 8, uploadThroughput: (400 * 1024) / 8 });
  await page.addInitScript(() => {
    window.__cls = 0; window.__sawBusy = false;
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
    new MutationObserver(() => { if (document.querySelector('[aria-busy="true"]')) window.__sawBusy = true; }).observe(document, { subtree: true, childList: true, attributes: true });
  });
  await page.goto(`${base}/${hash}`, { waitUntil: 'commit' });
  await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]') && document.querySelector('main'), null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  const r = await page.evaluate(() => ({ cls: Math.round(window.__cls * 1000) / 1000, sawBusy: window.__sawBusy }));
  out.cls.push({ route: name, ...r });
  if (r.cls > 0.1) fail(`layout shift ${name}: ${r.cls}`);
  if (!r.sawBusy) fail(`skeleton never shown on ${name}`);
  await context.close();
}

// ---- 7. glass fallback: the @supports rule exists, and with it applied the chrome still passes contrast ----
for (const theme of ['light', 'dark']) {
  const { context, page } = await newPage(theme, 1280);
  await page.goto(`${base}/#/library`); await page.waitForLoadState('networkidle');
  const hasRule = await page.evaluate(() => [...document.styleSheets].some((s) => { try { return [...s.cssRules].some((r) => r.constructor.name === 'CSSSupportsRule' && /not/.test(r.conditionText) && /backdrop-filter/.test(r.conditionText)); } catch { return false; } }));
  await page.addStyleTag({ content: '.topbar,.filters,.qside,.modal,.tabbar,.phone-filters{background:var(--cm-solid-panel)!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}' });
  const rows = await page.evaluate(measureContrast);
  const bad = rows.filter((r) => !r.pass);
  out.glassFallback[theme] = { supportsRule: hasRule, checked: rows.length, failing: bad.length };
  if (!hasRule || bad.length) fail(`glass fallback ${theme}: rule=${hasRule} failing=${bad.length} ${JSON.stringify(bad[0] ?? '')}`);
  await context.close();
}

// ---- 8. phone filter drawer ----
{
  const { context, page } = await newPage('light', 390);
  await page.goto(`${base}/#/library`); await page.waitForLoadState('networkidle');
  const toggle = page.getByRole('button', { name: /^Filters/ });
  const box = await toggle.boundingBox();
  out.drawer.toggleVisible = !!box; out.drawer.toggleSize = box && [Math.round(box.width), Math.round(box.height)];
  await toggle.click(); await page.waitForTimeout(300);
  out.drawer.opens = (await page.getByRole('dialog').count()) > 0;
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  out.drawer.closesOnEscape = (await page.getByRole('dialog').count()) === 0;
  out.drawer.focusReturned = await page.evaluate(() => /^Filters/.test(document.activeElement?.textContent ?? ''));
  if (!box || box.height < 44 || !out.drawer.opens || !out.drawer.closesOnEscape) fail('drawer: ' + JSON.stringify(out.drawer));
  await context.close();
}

await browser.close();
const arg = process.argv.indexOf('--json');
if (arg > -1) writeFileSync(process.argv[arg + 1], JSON.stringify(out, null, 2));
console.log(JSON.stringify({ combobox: out.combobox, heatmap: out.heatmap, cls: out.cls, glassFallback: out.glassFallback, drawer: out.drawer }, null, 1));
console.log(`contrast: ${out.contrast.reduce((n, r) => n + r.checked, 0)} text nodes checked, ${out.contrast.reduce((n, r) => n + r.failing, 0)} failing; focus stops ${out.focus.reduce((n, r) => n + r.stops, 0)}, bad ${out.focus.reduce((n, r) => n + r.bad.length, 0)}`);
console.log(`console errors: ${out.console.reduce((n, r) => n + r.errors.length, 0)}`);
console.log(out.failures.length ? `FAILURES: ${out.failures.length}` : 'ALL CHECKS PASSED');
process.exit(out.failures.length ? 1 : 0);
