// Builds the logo files in this folder: SVG sources and PNG exports at 32, 64, 180 and 512 px wide.
//   node brand/build.mjs      (needs e2e/node_modules for Playwright's Chromium, and services/web/node_modules for the font)
// The wordmark font (Space Grotesk 700) is embedded in each lockup SVG, so the files look the same everywhere.
import { chromium } from '../e2e/node_modules/@playwright/test/index.mjs';
import { mkdirSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const font64 = readFileSync(path.join(root, 'services/web/node_modules/@fontsource/space-grotesk/files/space-grotesk-latin-700-normal.woff2')).toString('base64');

const INK = '#0E1220', PAPER = '#F6F4EE', AMBER = '#F5A524', TEAL = '#2DD4BF', AMBER_ON_PAPER = '#B86F00';

// The mark on a 64 x 64 grid: angle brackets with a rising three-bar streak between them.
const brackets = (c) => `<path d="M21 15 5 32l16 17M43 15l16 17-16 17" fill="none" stroke="${c}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`;
const bars = (c) => `<rect x="25" y="37" width="4" height="9" rx="2" fill="${c}"/><rect x="30" y="29" width="4" height="17" rx="2" fill="${c}"/><rect x="35" y="21" width="4" height="25" rx="2" fill="${c}"/>`;
const mark = (bracket, bar) => brackets(bracket) + bars(bar);

const fontCss = `<style>@font-face{font-family:'Space Grotesk';font-weight:700;src:url(data:font/woff2;base64,${font64}) format('woff2');}text{font-family:'Space Grotesk',sans-serif;font-weight:700;letter-spacing:-0.02em}</style>`;
const svg = (w, h, body, extra = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="CodeMaster AI">${extra}${body}</svg>\n`;

const files = {};
// Icon: the mark on an Ink tile (app icon, favicon, avatar)
files['icon'] = svg(64, 64, `<rect width="64" height="64" rx="14" fill="${INK}"/><g transform="translate(6.4 6.4) scale(.8)">${mark(PAPER, AMBER)}</g>`);
// Mark only, for Paper and for Ink backgrounds
files['mark-on-paper'] = svg(64, 64, mark(INK, AMBER));
files['mark-on-ink'] = svg(64, 64, mark(PAPER, AMBER));
// Monochrome: one colour, for stamps, print and single-ink use
files['mark-mono'] = svg(64, 64, mark('#000000', '#000000'));
// Horizontal lockup, for Paper and for Ink
const horiz = (ink, amber) => svg(260, 64, `<g>${mark(ink === INK ? INK : PAPER, AMBER)}</g><text x="76" y="43" font-size="30" fill="${ink}">CodeMaster <tspan fill="${amber}">AI</tspan></text>`, fontCss);
files['logo-horizontal'] = horiz(INK, AMBER_ON_PAPER);
files['logo-horizontal-on-ink'] = svg(260, 64, `<g>${mark(PAPER, AMBER)}</g><text x="76" y="43" font-size="30" fill="${PAPER}">CodeMaster <tspan fill="${AMBER}">AI</tspan></text>`, fontCss);
// Stacked lockup
files['logo-stacked'] = svg(200, 120, `<g transform="translate(68 0)">${mark(INK, AMBER)}</g><text x="100" y="104" font-size="26" text-anchor="middle" fill="${INK}">CodeMaster <tspan fill="${AMBER_ON_PAPER}">AI</tspan></text>`, fontCss);
files['logo-stacked-on-ink'] = svg(200, 120, `<g transform="translate(68 0)">${mark(PAPER, AMBER)}</g><text x="100" y="104" font-size="26" text-anchor="middle" fill="${PAPER}">CodeMaster <tspan fill="${AMBER}">AI</tspan></text>`, fontCss);
files['logo-mono'] = svg(260, 64, `<g>${mark('#000', '#000')}</g><text x="76" y="43" font-size="30" fill="#000">CodeMaster AI</text>`, fontCss);

mkdirSync(path.join(here, 'png'), { recursive: true });
for (const [name, content] of Object.entries(files)) writeFileSync(path.join(here, `${name}.svg`), content);

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [name, content] of Object.entries(files)) {
  const m = content.match(/viewBox="0 0 (\d+) (\d+)"/); const ratio = Number(m[2]) / Number(m[1]);
  for (const w of [32, 64, 180, 512]) {
    const h = Math.max(1, Math.round(w * ratio));
    await page.setViewportSize({ width: w, height: h });
    await page.setContent(`<html><body style="margin:0;background:transparent"><img src="data:image/svg+xml;base64,${Buffer.from(content).toString('base64')}" width="${w}" height="${h}"></body></html>`);
    await page.waitForTimeout(60);
    await page.screenshot({ path: path.join(here, 'png', `${name}-${w}.png`), omitBackground: true, clip: { x: 0, y: 0, width: w, height: h } });
  }
}

// Social card (OG image) 1200 x 630: Ink, grid, stacked lockup and the tagline
const og = `<html><body style="margin:0"><div style="width:1200px;height:630px;background:${INK};background-image:linear-gradient(rgba(255,255,255,.04) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.04) 1px,transparent 1px);background-size:40px 40px;position:relative;overflow:hidden;font-family:'Space Grotesk',sans-serif">
<style>@font-face{font-family:'Space Grotesk';font-weight:700;src:url(data:font/woff2;base64,${font64}) format('woff2');}</style>
<div style="position:absolute;inset:0;background:radial-gradient(700px 400px at 0% 0%,rgba(245,165,36,.18),transparent 70%)"></div>
<div style="position:absolute;left:96px;top:150px;display:flex;align-items:center;gap:36px"><svg viewBox="0 0 64 64" width="150" height="150">${mark(PAPER, AMBER)}</svg><div style="font-weight:700;font-size:84px;color:${PAPER};letter-spacing:-.02em">CodeMaster <span style="color:${AMBER}">AI</span></div></div>
<div style="position:absolute;left:96px;top:370px;font-weight:700;font-size:54px;color:${PAPER};letter-spacing:-.02em">Ship the answer.</div>
<div style="position:absolute;left:96px;top:450px;font-size:30px;color:#A9B1CC;font-family:Inter,Arial,sans-serif">Practice for senior backend and cloud interviews.</div>
<div style="position:absolute;left:96px;bottom:60px;width:96px;height:6px;border-radius:3px;background:${TEAL}"></div></div></body></html>`;
await page.setViewportSize({ width: 1200, height: 630 });
await page.setContent(og);
await page.waitForTimeout(200);
await page.screenshot({ path: path.join(here, 'png', 'og-image-1200.png') });
await browser.close();

// Files the web app serves
const pub = path.join(root, 'services/web/public');
copyFileSync(path.join(here, 'icon.svg'), path.join(pub, 'favicon.svg'));
copyFileSync(path.join(here, 'png', 'icon-32.png'), path.join(pub, 'favicon-32.png'));
copyFileSync(path.join(here, 'png', 'icon-180.png'), path.join(pub, 'apple-touch-icon.png'));
copyFileSync(path.join(here, 'png', 'icon-512.png'), path.join(pub, 'icon-512.png'));
copyFileSync(path.join(here, 'png', 'og-image-1200.png'), path.join(pub, 'og-image.png'));
console.log('brand assets built');
