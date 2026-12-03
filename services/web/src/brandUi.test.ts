import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildCalendar } from './activity';
import { ActivityCalendar } from './components/ProgressPanels';
import { CardSkeletons, RowSkeletons, SkeletonRegion } from './components/Skeleton';
import { EmptyState } from './components/EmptyState';
import { copy } from './copy';

const web = path.resolve(__dirname, '..');
const html = readFileSync(path.join(web, 'index.html'), 'utf8');
const publicFile = (url: string) => path.join(web, 'public', url.replace(/^\//, '').replace(/^https:\/\/[^/]+\//, ''));

describe('brand assets referenced from index.html', () => {
  const hrefs = [...html.matchAll(/<link[^>]+rel="(?:icon|apple-touch-icon|manifest)"[^>]*href="([^"]+)"/g)].map((m) => m[1]);

  it('links an svg icon, a 32px png, an apple touch icon and a manifest', () => {
    expect(hrefs).toEqual(expect.arrayContaining(['/favicon.svg', '/favicon-32.png', '/apple-touch-icon.png', '/manifest.webmanifest']));
  });
  it('points every icon link at a file that exists', () => {
    for (const href of hrefs) expect(existsSync(publicFile(href)), href).toBe(true);
  });
  it('serves the brand mark in Signal Amber on Ink, with no copper or violet', () => {
    const svg = readFileSync(path.join(web, 'public/favicon.svg'), 'utf8').toLowerCase();
    expect(svg).toContain('#f5a524');
    expect(svg).toContain('#0e1220');
    for (const off of ['#c6613f', '#7c3aed', '#8b5cf6', '#a78bfa']) expect(svg).not.toContain(off);
  });
  it('has PNG icons at the stated sizes', () => {
    const size = (f: string) => {
      const b = readFileSync(path.join(web, 'public', f));
      return [b.readUInt32BE(16), b.readUInt32BE(20)];
    };
    expect(size('favicon-32.png')).toEqual([32, 32]);
    expect(size('apple-touch-icon.png')).toEqual([180, 180]);
    expect(size('icon-512.png')).toEqual([512, 512]);
    expect(size('og-image.png')).toEqual([1200, 630]);
  });
  it('declares Open Graph and Twitter tags that use the brand image', () => {
    expect(html).toMatch(/property="og:title"/);
    expect(html).toMatch(/property="og:description"/);
    expect(html).toMatch(/name="twitter:card" content="summary_large_image"/);
    const og = /property="og:image" content="([^"]+)"/.exec(html)?.[1] ?? '';
    expect(og).toMatch(/\/og-image\.png$/);
    expect(statSync(publicFile(og)).size).toBeGreaterThan(1000);
  });
  it('has a manifest that names the app and points at brand icons', () => {
    const manifest = JSON.parse(readFileSync(path.join(web, 'public/manifest.webmanifest'), 'utf8'));
    expect(manifest.name).toBe('CodeMaster AI');
    expect(manifest.theme_color).toBe('#0e1220');
    for (const icon of manifest.icons) expect(existsSync(publicFile(icon.src)), icon.src).toBe(true);
  });
});

describe('heatmap', () => {
  const days = buildCalendar({ '2026-11-30': 3, '2026-12-01': 1 }, '2026-12-02');
  const out = renderToStaticMarkup(createElement(ActivityCalendar, { days }));

  it('has a Less to More legend', () => {
    expect(out).toContain('Less');
    expect(out).toContain('More');
    expect(out).not.toContain('Fewer');
  });
  it('names each cell with its date and count', () => {
    expect(out).toMatch(/aria-label="[^"]*30 Nov 2026: 3 submissions"/);
    expect(out).toMatch(/aria-label="[^"]*1 Dec 2026: 1 submission"/);
    expect(out).toMatch(/aria-label="[^"]*no submissions"/);
  });
  it('carries tooltip text for hover and focus, and one tab stop', () => {
    expect(out).toMatch(/data-tip="[^"]*Dec 2026: 1 submission"/);
    expect(out.match(/tabindex="0"/g)).toHaveLength(1);
  });
});

describe('loading skeletons', () => {
  it('mark the region busy, announce one line and hide the shapes', () => {
    const out = renderToStaticMarkup(createElement(SkeletonRegion, { label: 'Loading questions…', children: createElement(CardSkeletons, { count: 3 }) }));
    expect(out).toContain('aria-busy="true"');
    expect(out).toContain('role="status"');
    expect(out).toContain('Loading questions…');
    expect(out).toContain('aria-hidden="true"');
    expect(out.match(/skeleton-card/g)).toHaveLength(3);
  });
  it('has a row variant for the tracks grid', () => {
    expect(renderToStaticMarkup(createElement(RowSkeletons, { count: 2 })).match(/skeleton-card row/g)).toHaveLength(2);
  });
});

describe('empty states', () => {
  it('shows a title, a reason and one action', () => {
    const out = renderToStaticMarkup(createElement(EmptyState, { title: copy.review.emptyTitle, art: 'review', action: { label: copy.review.emptyAction, href: '#/library' }, children: copy.review.empty }));
    expect(out).toContain('<h3>Nothing to review</h3>');
    expect(out).toContain('Missed questions will land here.');
    expect(out).toContain('href="#/library"');
  });
  it('does not repeat the heading in the body', () => {
    expect(copy.review.empty).not.toContain(copy.review.emptyTitle);
    expect(copy.review.emptyAction).toBe('Browse questions');
  });
});
