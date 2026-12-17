// Documentation helper for the Tokens page; not part of the public entry.
const colors = [
  'bg',
  'surface',
  'surface-sunken',
  'text',
  'text-muted',
  'border',
  'border-strong',
  'accent',
  'accent-hover',
  'accent-text',
  'highlight',
  'highlight-text',
  'clay',
  'peak-bg',
  'peak-border',
  'peak-text',
  'danger',
  'danger-bg',
  'success',
  'success-bg',
  'warning',
  'warning-bg',
  'focus',
];
const spaces = [1, 2, 3, 4, 5, 6, 7, 8];
const radii = ['sm', 'md', 'lg', 'full'];
const sizes = ['sm', 'md', 'lg', 'xl'];

export function TokenTable() {
  return (
    <div style={{ display: 'grid', gap: 'var(--sol-space-5)' }}>
      <section>
        <h3>Color</h3>
        {colors.map((name) => (
          <div key={name} style={{ display: 'flex', alignItems: 'center', gap: 12, margin: 4 }}>
            <span
              style={{
                width: 48,
                height: 24,
                background: `var(--sol-color-${name})`,
                border: '1px solid var(--sol-color-border)',
                borderRadius: 4,
              }}
            />
            <code>--sol-color-{name}</code>
          </div>
        ))}
      </section>
      <section>
        <h3>Spacing</h3>
        {spaces.map((n) => (
          <div key={n} style={{ display: 'flex', alignItems: 'center', gap: 12, margin: 4 }}>
            <span
              style={{
                width: `var(--sol-space-${n})`,
                height: 16,
                background: 'var(--sol-color-accent)',
              }}
            />
            <code>--sol-space-{n}</code>
          </div>
        ))}
      </section>
      <section>
        <h3>Radius</h3>
        {radii.map((name) => (
          <div key={name} style={{ display: 'flex', alignItems: 'center', gap: 12, margin: 4 }}>
            <span
              style={{
                width: 48,
                height: 32,
                background: 'var(--sol-color-surface)',
                border: '1px solid var(--sol-color-border)',
                borderRadius: `var(--sol-radius-${name})`,
              }}
            />
            <code>--sol-radius-{name}</code>
          </div>
        ))}
      </section>
      <section>
        <h3>Type</h3>
        {sizes.map((name) => (
          <div key={name} style={{ fontSize: `var(--sol-font-size-${name})` }}>
            The quick brown fox <code>--sol-font-size-{name}</code>
          </div>
        ))}
        <div style={{ fontFamily: 'var(--sol-font-family-display)', fontSize: 28 }}>
          18:30 · €52 <code>--sol-font-family-display</code>
        </div>
      </section>
    </div>
  );
}
