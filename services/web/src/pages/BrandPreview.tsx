export function BrandPreview() {
  const colors = [
    { name: 'Signal Amber 500', hex: '#f5a524', light: 7.5, dark: 5.3 },
    { name: 'Signal Amber 400', hex: '#ffb84d', light: 10.4, dark: 7.4 },
    { name: 'Signal Amber 600', hex: '#d98e12', light: 5.8, dark: 4.1 },
    { name: 'Terminal Teal', hex: '#2dd4bf', light: 6.1, dark: 8.9 },
    { name: 'Ember', hex: '#f97316', light: 5.4, dark: 7.9 },
    { name: 'Danger', hex: '#f43f5e', light: 5.9, dark: 8.6 },
  ];

  const typography = [
    { label: 'Headlines', font: 'Space Grotesk', sizes: ['2rem', '3rem'], weights: [600, 700] },
    { label: 'Titles', font: 'Inter', size: '1.75rem', weight: 600 },
    { label: 'Body', font: 'Inter', size: '1rem', weight: '400/500' },
    { label: 'Small body', font: 'Inter', size: '0.9375rem', weight: 400 },
    { label: 'Meta / labels', font: 'Inter', size: '0.8125rem', weight: 500 },
    { label: 'Monospace (metrics)', font: 'JetBrains Mono', size: '0.9375rem–1rem', weight: '400/500' },
  ];

  return (
    <div style={{ padding: '2rem', maxWidth: '1200px', margin: '0 auto' }}>
      <h1>Brand Preview</h1>
      <p>CodeMaster AI brand system reference.</p>

      {/* Color Palette */}
      <section style={{ marginTop: '3rem' }}>
        <h2>Color Palette</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
          {colors.map((color) => (
            <div key={color.hex} style={{ padding: '1rem', border: '1px solid var(--cm-border)', borderRadius: '0.5rem' }}>
              <div
                style={{
                  width: '100%',
                  height: '80px',
                  backgroundColor: color.hex,
                  borderRadius: '0.25rem',
                  marginBottom: '0.5rem',
                }}
              />
              <div style={{ fontSize: '0.875rem' }}>
                <div style={{ fontWeight: 600 }}>{color.name}</div>
                <div style={{ fontFamily: 'JetBrains Mono', fontSize: '0.75rem' }}>{color.hex}</div>
                <div style={{ fontSize: '0.75rem', marginTop: '0.25rem' }}>
                  Paper: {color.light}:1 | Ink: {color.dark}:1
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Typography */}
      <section style={{ marginTop: '3rem' }}>
        <h2>Typography</h2>
        <div style={{ display: 'grid', gap: '1.5rem' }}>
          {typography.map((type, i) => (
            <div key={i} style={{ padding: '1rem', border: '1px solid var(--cm-border)', borderRadius: '0.5rem' }}>
              <div style={{ fontSize: '0.875rem', marginBottom: '0.5rem' }}>
                <strong>{type.label}</strong> • {type.font}
              </div>
              <div style={{ fontFamily: type.font === 'JetBrains Mono' ? 'JetBrains Mono' : 'Space Grotesk' }}>
                {type.label === 'Headlines' ? (
                  <div>
                    <div style={{ fontSize: '2rem', fontWeight: 600 }}>Heading 2rem</div>
                    <div style={{ fontSize: '3rem', fontWeight: 700, marginTop: '0.5rem' }}>Heading 3rem</div>
                  </div>
                ) : (
                  <div style={{ fontSize: type.size || '1rem', fontWeight: type.weight }}>
                    Sample text demonstrating {type.label.toLowerCase()}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Logo */}
      <section style={{ marginTop: '3rem' }}>
        <h2>Logo</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '2rem' }}>
          <div>
            <svg viewBox="0 0 64 64" width="64" height="64">
              <rect width="64" height="64" rx="14" fill="#0E1220" />
              <text x="32" y="32" textAnchor="middle" dominantBaseline="middle" fill="#F6F4EE" fontSize="10">
                Mark
              </text>
            </svg>
            <div style={{ fontSize: '0.75rem', marginTop: '0.5rem' }}>Icon</div>
          </div>
        </div>
      </section>

      {/* Buttons */}
      <section style={{ marginTop: '3rem' }}>
        <h2>Buttons</h2>
        <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
          <button style={{ padding: '0.75rem 1.5rem', backgroundColor: '#f5a524', color: '#0e1220', border: 'none', borderRadius: '0.5rem', fontWeight: 600, cursor: 'pointer' }}>
            Primary
          </button>
          <button style={{ padding: '0.75rem 1.5rem', backgroundColor: 'transparent', color: 'var(--cm-text)', border: '1px solid var(--cm-border)', borderRadius: '0.5rem', fontWeight: 600, cursor: 'pointer' }}>
            Secondary
          </button>
          <button style={{ padding: '0.75rem 1.5rem', backgroundColor: 'transparent', color: 'var(--cm-text)', border: 'none', borderRadius: '0.5rem', fontWeight: 600, cursor: 'pointer' }}>
            Ghost
          </button>
        </div>
      </section>

      {/* Cards */}
      <section style={{ marginTop: '3rem' }}>
        <h2>Cards</h2>
        <div style={{ padding: '1rem', backgroundColor: 'var(--cm-surface)', border: '1px solid var(--cm-border)', borderRadius: '0.875rem' }}>
          <h3 style={{ marginTop: 0 }}>Card Title</h3>
          <p>This is a content card with a solid background.</p>
        </div>
      </section>

      {/* States */}
      <section style={{ marginTop: '3rem' }}>
        <h2>States</h2>
        <div style={{ display: 'grid', gap: '1rem' }}>
          <div style={{ padding: '1rem', backgroundColor: 'var(--cm-surface)', border: '1px solid var(--cm-border)', borderRadius: '0.875rem', textAlign: 'center' }}>
            <p style={{ margin: 0, color: 'var(--cm-text-muted)' }}>Empty state example</p>
          </div>
          <div style={{ padding: '1rem', backgroundColor: 'var(--cm-surface)', border: '2px solid #2dd4bf', borderRadius: '0.875rem' }}>
            <p>Focus ring example (2px teal outline)</p>
          </div>
        </div>
      </section>

      <div style={{ marginTop: '3rem', paddingTop: '2rem', borderTop: '1px solid var(--cm-border)', fontSize: '0.875rem', color: 'var(--cm-text-muted)' }}>
        <p>This page is for reference only and is not linked from the main navigation.</p>
      </div>
    </div>
  );
}
