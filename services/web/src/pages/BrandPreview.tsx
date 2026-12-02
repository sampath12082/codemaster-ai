import { Mark, Wordmark } from '../components/Logo';
import { contrastRatio, ratioLabel } from '../contrast';

const PAPER = '#f6f4ee';
const INK = '#0e1220';

const colors = [
  { name: 'Signal Amber 400', hex: '#ffb84d' },
  { name: 'Signal Amber 500', hex: '#f5a524' },
  { name: 'Signal Amber 600', hex: '#d98e12' },
  { name: 'Terminal Teal', hex: '#2dd4bf' },
  { name: 'Ember', hex: '#f97316' },
  { name: 'Danger', hex: '#f43f5e' },
  { name: 'Ink', hex: INK },
  { name: 'Paper', hex: PAPER },
];

const typography = [
  { label: 'Headline', font: 'Space Grotesk', size: '2rem', weight: 700 },
  { label: 'Title', font: 'Inter', size: '1.5rem', weight: 600 },
  { label: 'Body', font: 'Inter', size: '1rem', weight: 400 },
  { label: 'Small body', font: 'Inter', size: '0.9375rem', weight: 400 },
  { label: 'Meta and labels', font: 'Inter', size: '0.8125rem', weight: 500 },
  { label: 'Metrics', font: 'JetBrains Mono', size: '1rem', weight: 500 },
];

const grade = (ratio: number) => (ratio >= 4.5 ? 'AA text' : ratio >= 3 ? 'large text and graphics only' : 'decoration only');

const buttonKinds: Array<[string, string]> = [
  ['Primary', ''],
  ['Secondary', 'secondary'],
  ['Ghost', 'ghost'],
];

/** Reference page for the brand system. Reached by #/brand-preview; deliberately not in the navigation. */
export function BrandPreview() {
  return (
    <div className="brand-preview">
      <h1>Brand preview</h1>
      <p className="muted">The CodeMaster AI brand system in one place. Not linked from the navigation.</p>

      <section aria-labelledby="bp-logo">
        <h2 id="bp-logo">Logo</h2>
        <p className="muted">Angle brackets around a rising three-bar streak. Amber bars; brackets in the text colour.</p>
        <div className="bp-grid">
          <figure className="bp-tile bp-paper">
            <Mark size={64} />
            <figcaption>Mark on Paper</figcaption>
          </figure>
          <figure className="bp-tile bp-ink">
            <Mark size={64} />
            <figcaption>Mark on Ink</figcaption>
          </figure>
          <figure className="bp-tile bp-paper">
            <span className="bp-lockup"><Wordmark /></span>
            <figcaption>Horizontal lockup on Paper</figcaption>
          </figure>
          <figure className="bp-tile bp-ink">
            <span className="bp-lockup"><Wordmark /></span>
            <figcaption>Horizontal lockup on Ink</figcaption>
          </figure>
        </div>
        <p className="muted">
          Files: <code>/favicon.svg</code>, <code>/favicon-32.png</code>, <code>/apple-touch-icon.png</code>, <code>/icon-512.png</code>,
          <code>/og-image.png</code>. PNG sizes 32, 64, 180 and 512 live in <code>brand/png</code>.
        </p>
      </section>

      <section aria-labelledby="bp-colour">
        <h2 id="bp-colour">Colour and contrast</h2>
        <p className="muted">Ratios are computed from the hex values. Amber is a fill and a highlight; on Paper it needs Ink text on top.</p>
        <div className="bp-grid">
          {colors.map((c) => (
            <div key={c.hex} className="bp-swatch">
              <div className="bp-chip" style={{ background: c.hex }} aria-hidden="true" />
              <strong>{c.name}</strong>
              <code>{c.hex}</code>
              <span>On Paper {ratioLabel(c.hex, PAPER)}: {grade(contrastRatio(c.hex, PAPER))}</span>
              <span>On Ink {ratioLabel(c.hex, INK)}: {grade(contrastRatio(c.hex, INK))}</span>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="bp-type">
        <h2 id="bp-type">Typography</h2>
        <div className="bp-stack">
          {typography.map((t) => (
            <div key={t.label} className="bp-row">
              <span className="muted">{t.label} · {t.font} · {t.size}</span>
              <span style={{ fontFamily: `'${t.font}', sans-serif`, fontSize: t.size, fontWeight: t.weight }}>Ship the answer.</span>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="bp-buttons">
        <h2 id="bp-buttons">Buttons and states</h2>
        <p className="muted">Hover, active and focus are pinned with a class so they can be seen without a pointer.</p>
        <div className="bp-states">
          {buttonKinds.map(([label, cls]) => (
            <div key={label} className="bp-state-col">
              <h3>{label}</h3>
              <button type="button" className={cls}>Default</button>
              <button type="button" className={`${cls} bp-hover`}>Hover</button>
              <button type="button" className={`${cls} bp-active`}>Active</button>
              <button type="button" className={`${cls} bp-focus`}>Focus</button>
              <button type="button" className={cls} disabled>Disabled</button>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="bp-surfaces">
        <h2 id="bp-surfaces">Surfaces</h2>
        <div className="bp-grid">
          <div className="card"><h3>Solid card</h3><p>Content sits on solid surfaces.</p></div>
          <div className="bp-glass-demo"><h3>Glass</h3><p>Chrome only: header, sidebar, dialogs.</p></div>
        </div>
      </section>
    </div>
  );
}
