// WCAG contrast ratios for the text and control colours, before and after the glass theme.
//   node scripts/contrast.mjs            prints a markdown table (copied into DESIGN_TOKENS.md)
// A translucent surface is composited over the page background and over the brightest part of the mesh gradient, so the
// ratio shown is the worst case a learner can see, not the best.

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (top, alpha, bottom) => top.map((c, i) => Math.round(c * alpha + bottom[i] * (1 - alpha)));
const lum = ([r, g, b]) => {
  const f = (c) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const ratio = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const white = [255, 255, 255];

const themes = {
  after_light: {
    bg: hex('#eef0fb'), glow: mix(hex('#7467ff'), 0.28, hex('#eef0fb')),
    panel: (under) => mix(white, 0.82, under), card: (under) => mix(white, 0.62, under),
    text: hex('#161a33'), muted: hex('#4a5070'), link: hex('#4438d2'), ok: hex('#0f6b3c'), warn: hex('#8a5a00'), bad: hex('#b3203a'),
    chip: (under) => mix(hex('#7467ff'), 0.12, under), border: hex('#6f7696'),
  },
  after_dark: {
    bg: hex('#0b0d1a'), glow: mix(hex('#7467ff'), 0.32, hex('#0b0d1a')),
    panel: (under) => mix(hex('#14182e'), 0.78, under), card: (under) => mix(white, 0.06, under),
    text: hex('#f1f3ff'), muted: hex('#aab1d6'), link: hex('#b3aaff'), ok: hex('#22d3b0'), warn: hex('#fbbf24'), bad: hex('#ff8da1'),
    chip: (under) => mix(hex('#7467ff'), 0.2, under), border: hex('#8189b4'),
  },
  before_light: {
    bg: hex('#f6f7f9'), glow: hex('#f6f7f9'),
    panel: () => white, card: () => white,
    text: hex('#1a1f2b'), muted: hex('#586174'), link: hex('#1f5fd0'), ok: hex('#137a43'), warn: hex('#8a5a00'), bad: hex('#c22f2f'),
    chip: () => hex('#eceef3'), border: hex('#d8dce5'),
  },
  before_dark: {
    bg: hex('#0f1117'), glow: hex('#0f1117'),
    panel: () => hex('#171a23'), card: () => hex('#171a23'),
    text: hex('#e7e9ee'), muted: hex('#9aa3b2'), link: hex('#4f8cff'), ok: hex('#2fbf71'), warn: hex('#f5b942'), bad: hex('#ff6b6b'),
    chip: () => hex('#232836'), border: hex('#2a2f3d'),
  },
};

const rows = [];
function add(label, need, fn) {
  const cells = Object.entries(themes).map(([name, t]) => [name, fn(t)]);
  rows.push({ label, need, cells });
}

add('Body text on panel', 4.5, (t) => Math.min(ratio(t.text, t.panel(t.bg)), ratio(t.text, t.panel(t.glow))));
add('Muted / helper / metadata text on panel', 4.5, (t) => Math.min(ratio(t.muted, t.panel(t.bg)), ratio(t.muted, t.panel(t.glow))));
add('Muted text on card (lighter glass)', 4.5, (t) => Math.min(ratio(t.muted, t.card(t.bg)), ratio(t.muted, t.card(t.glow))));
add('Muted text directly on page', 4.5, (t) => Math.min(ratio(t.muted, t.bg), ratio(t.muted, t.glow)));
add('Link / accent text on panel', 4.5, (t) => Math.min(ratio(t.link, t.panel(t.bg)), ratio(t.link, t.panel(t.glow))));
add('Link text directly on page', 4.5, (t) => Math.min(ratio(t.link, t.bg), ratio(t.link, t.glow)));
add('Text on chip / preset (chip over panel)', 4.5, (t) => Math.min(ratio(t.text, t.chip(t.panel(t.bg))), ratio(t.text, t.chip(t.panel(t.glow)))));
add('Muted text on chip', 4.5, (t) => Math.min(ratio(t.muted, t.chip(t.panel(t.bg))), ratio(t.muted, t.chip(t.panel(t.glow)))));
add('Success text on panel', 4.5, (t) => Math.min(ratio(t.ok, t.panel(t.bg)), ratio(t.ok, t.panel(t.glow))));
add('Warning text on panel', 4.5, (t) => Math.min(ratio(t.warn, t.panel(t.bg)), ratio(t.warn, t.panel(t.glow))));
add('Error text on panel', 4.5, (t) => Math.min(ratio(t.bad, t.panel(t.bg)), ratio(t.bad, t.panel(t.glow))));
add('Input / button outline on panel (UI component, 3:1)', 3, (t) => Math.min(ratio(t.border, t.panel(t.bg)), ratio(t.border, t.panel(t.glow))));

// Primary button text. Before: white on the accent fill. After: white on the gradient, measured at both ends.
const fills = { before_light: ['#1f5fd0', '#1f5fd0'], before_dark: ['#2563eb', '#2563eb'], after_light: ['#5b4cf0', '#4a3ce0'], after_dark: ['#5b4cf0', '#4a3ce0'] };
rows.push({
  label: 'White text on primary button (lighter end of the gradient)', need: 4.5,
  cells: Object.entries(fills).map(([name, [a, b]]) => [name, Math.min(ratio(white, hex(a)), ratio(white, hex(b)))]),
});

const order = ['before_light', 'after_light', 'before_dark', 'after_dark'];
const pass = (v, need) => (v >= need ? '' : ' FAIL');
console.log('| Pair | Needs | Before (light) | After (light) | Before (dark) | After (dark) |');
console.log('|---|---|---|---|---|---|');
for (const r of rows) {
  const by = Object.fromEntries(r.cells);
  console.log(`| ${r.label} | ${r.need}:1 | ${order.map((k) => `${by[k].toFixed(2)}${pass(by[k], r.need)}`).join(' | ')} |`);
}
