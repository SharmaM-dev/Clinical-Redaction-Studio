// PhiShield app shell — macOS window + sidebar + screen router

const { useState: useAppState, useEffect: useAppEffect, useMemo: useAppMemo } = React;

const SIDEBAR_ITEMS = [
  { key: 'home', label: 'Home', icon: 'Home' },
  { key: 'upload', label: 'Upload sample', icon: 'Upload' },
  { key: 'review', label: 'Review highlights', icon: 'Review', badge: 14 },
  { key: 'profile', label: 'Profiles', icon: 'Shield' },
  { key: 'batch', label: 'Batch redaction', icon: 'Batch' },
  { key: 'verify', label: 'Verification', icon: 'Search' },
  { key: 'settings', label: 'Settings', icon: 'Settings' },
];

const TWEAK_DEFAULTS = /*EDITMODE-BEGIN*/{
  "theme": "editorial",
  "accent": "#a04d2c",
  "density": "comfortable",
  "displayFont": "Newsreader"
}/*EDITMODE-END*/;

// Editorial / Ink / Sage palette presets
const THEMES = {
  editorial: {
    name: 'Editorial cream',
    '--bg-stage': '#d8cfbf',
    '--bg-app': '#f6f1e6',
    '--bg-canvas': '#efe9da',
    '--surface': '#fbf7ec',
    '--surface-2': '#f3ecdb',
    '--paper': '#fefcf6',
    '--chrome': '#1c1916',
    '--chrome-2': '#26221e',
    '--chrome-3': '#322c27',
    '--ink': '#1a1715',
    '--ink-2': '#3d3833',
    '--ink-3': '#6b645b',
    '--ink-4': '#9c9385',
    '--ink-5': '#c0b8a8',
  },
  ink: {
    name: 'Ink workstation',
    '--bg-stage': '#0e0d0c',
    '--bg-app': '#16140f',
    '--bg-canvas': '#1d1a16',
    '--surface': '#1f1c17',
    '--surface-2': '#252119',
    '--paper': '#252119',
    '--chrome': '#0a0907',
    '--chrome-2': '#16140f',
    '--chrome-3': '#1f1c17',
    '--ink': '#f0e9d8',
    '--ink-2': '#d6cdb8',
    '--ink-3': '#9e9684',
    '--ink-4': '#6b6453',
    '--ink-5': '#4a4438',
  },
  sage: {
    name: 'Sage clinic',
    '--bg-stage': '#cad3c3',
    '--bg-app': '#eef2e7',
    '--bg-canvas': '#e2e7d8',
    '--surface': '#f5f8ef',
    '--surface-2': '#eaeee0',
    '--paper': '#f9fbf4',
    '--chrome': '#1a201a',
    '--chrome-2': '#252b24',
    '--chrome-3': '#2f352d',
    '--ink': '#15181a',
    '--ink-2': '#363b37',
    '--ink-3': '#666a62',
    '--ink-4': '#8f9385',
    '--ink-5': '#b8baa9',
  },
};

const ACCENTS = {
  '#a04d2c': { deep: '#7d3a1f', soft: 'rgba(160,77,44,0.10)', glow: 'rgba(160,77,44,0.18)', name: 'Sienna' },
  '#3d6b54': { deep: '#2a4d3c', soft: 'rgba(61,107,84,0.10)', glow: 'rgba(61,107,84,0.18)', name: 'Sage' },
  '#3d5e85': { deep: '#2a4163', soft: 'rgba(61,94,133,0.10)', glow: 'rgba(61,94,133,0.18)', name: 'Ink blue' },
  '#7a5d8a': { deep: '#5a4366', soft: 'rgba(122,93,138,0.10)', glow: 'rgba(122,93,138,0.18)', name: 'Plum' },
};

function applyTheme(theme, accent, displayFont) {
  const root = document.documentElement;
  const palette = THEMES[theme] || THEMES.editorial;
  Object.entries(palette).forEach(([k, v]) => root.style.setProperty(k, v));

  const acc = ACCENTS[accent] || ACCENTS['#a04d2c'];
  root.style.setProperty('--sienna', accent);
  root.style.setProperty('--sienna-deep', acc.deep);
  root.style.setProperty('--sienna-soft', acc.soft);
  root.style.setProperty('--sienna-glow', acc.glow);

  root.style.setProperty('--font-serif', `'${displayFont}', Georgia, serif`);

  // Body background follows stage
  document.body.style.background = palette['--bg-stage'];
}

// ─────────── Sidebar ───────────
function Sidebar({ active, setActive, density }) {
  return (
    <aside style={{
      width: 232, background: 'var(--chrome)', color: 'var(--paper)',
      borderRight: '1px solid rgba(255,251,240,0.06)',
      display: 'flex', flexDirection: 'column',
      flexShrink: 0,
    }}>
      {/* Top: traffic lights + logo */}
      <div style={{ padding: '14px 16px 20px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 22 }}>
          <div style={{ display: 'flex', gap: 7 }}>
            <span style={{ width: 12, height: 12, borderRadius: '50%', background: '#ff5f57', border: '0.5px solid rgba(0,0,0,0.1)' }} />
            <span style={{ width: 12, height: 12, borderRadius: '50%', background: '#febc2e', border: '0.5px solid rgba(0,0,0,0.1)' }} />
            <span style={{ width: 12, height: 12, borderRadius: '50%', background: '#28c840', border: '0.5px solid rgba(0,0,0,0.1)' }} />
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
          <div style={{
            width: 26, height: 26, borderRadius: 7,
            background: 'var(--sienna)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxShadow: '0 0 0 1px rgba(255,255,255,0.06), 0 2px 8px rgba(160,77,44,0.4)',
          }}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 21s8-4 8-10V5l-8-3-8 3v6c0 6 8 10 8 10z"/>
              <path d="M9 11l2 2 4-4"/>
            </svg>
          </div>
          <div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 14, fontWeight: 600, letterSpacing: '-0.01em', lineHeight: 1 }}>
              Phi<span style={{ color: 'var(--sienna)' }}>Shield</span>
            </div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 9, color: 'rgba(254,252,246,0.45)', marginTop: 3, letterSpacing: '0.04em' }}>v2.4.1 · local</div>
          </div>
        </div>
      </div>

      {/* Workspace label */}
      <div style={{ padding: '0 16px', marginBottom: 8 }}>
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: 9, color: 'rgba(254,252,246,0.4)', textTransform: 'uppercase', letterSpacing: '0.18em' }}>
          Workspace
        </div>
      </div>

      <nav style={{ padding: '0 8px', flex: 1, display: 'flex', flexDirection: 'column', gap: 1 }}>
        {SIDEBAR_ITEMS.map(item => {
          const I = Icon[item.icon];
          const isActive = active === item.key;
          return (
            <button key={item.key} onClick={() => setActive(item.key)} style={{
              display: 'flex', alignItems: 'center', gap: 10,
              padding: density === 'compact' ? '6px 10px' : '8px 10px',
              borderRadius: 7, background: isActive ? 'rgba(254,252,246,0.06)' : 'transparent',
              color: isActive ? 'var(--paper)' : 'rgba(254,252,246,0.65)',
              border: 'none', cursor: 'pointer',
              fontSize: 12.5, fontFamily: 'var(--font-display)',
              fontWeight: isActive ? 500 : 400,
              transition: 'all 0.15s', textAlign: 'left',
              position: 'relative',
            }} onMouseEnter={e => { if (!isActive) e.currentTarget.style.background = 'rgba(254,252,246,0.04)'; }}
               onMouseLeave={e => { if (!isActive) e.currentTarget.style.background = 'transparent'; }}>
              {isActive && (
                <span style={{ position: 'absolute', left: -8, top: 7, bottom: 7, width: 2, borderRadius: 2, background: 'var(--sienna)' }} />
              )}
              <I style={{ width: 14, height: 14, color: isActive ? 'var(--sienna)' : 'rgba(254,252,246,0.55)' }} />
              <span style={{ flex: 1 }}>{item.label}</span>
              {item.badge && (
                <span style={{
                  fontFamily: 'var(--font-mono)', fontSize: 9.5, fontWeight: 500,
                  background: 'var(--sienna)', color: '#fff',
                  padding: '1px 6px', borderRadius: 100,
                }}>{item.badge}</span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Footer: status panel */}
      <div style={{ padding: '12px 14px', borderTop: '1px solid rgba(254,252,246,0.06)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#3d6b54', boxShadow: '0 0 6px rgba(61,107,84,0.6)', animation: 'pulse 2s infinite' }} />
          <span style={{ fontSize: 11, color: 'rgba(254,252,246,0.85)', fontWeight: 500 }}>Local model ready</span>
        </div>
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: 9.5, color: 'rgba(254,252,246,0.4)', lineHeight: 1.6 }}>
          llama-3.1-8b · MLX<br/>
          14 t/s · 4.6 GB resident
        </div>

        <div style={{
          marginTop: 10, padding: '8px 10px',
          background: 'rgba(254,252,246,0.04)',
          border: '1px solid rgba(254,252,246,0.06)',
          borderRadius: 7,
          display: 'flex', alignItems: 'center', gap: 6,
        }}>
          <Icon.Lock style={{ width: 11, height: 11, color: 'rgba(254,252,246,0.55)' }} />
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 9.5, color: 'rgba(254,252,246,0.65)', letterSpacing: '0.02em' }}>
            Airgapped · zero cloud
          </span>
        </div>
      </div>
    </aside>
  );
}

// ─────────── Top bar ───────────
function TopBar({ active }) {
  const labels = {
    home: ['Workspace', 'Home'],
    upload: ['Workspace', 'Upload sample'],
    review: ['Workspace', 'Review highlights'],
    profile: ['Workspace', 'Profiles', 'Oral Pathology Report'],
    batch: ['Workspace', 'Batch redaction'],
    verify: ['Workspace', 'Verification report'],
    settings: ['Workspace', 'Settings'],
  };
  const crumb = labels[active] || ['Workspace'];

  return (
    <div style={{
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      padding: '10px 22px', borderBottom: '1px solid var(--border)',
      background: 'rgba(251,247,236,0.6)',
      backdropFilter: 'blur(20px)',
      WebkitBackdropFilter: 'blur(20px)',
      flexShrink: 0,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
        {crumb.map((c, i) => (
          <React.Fragment key={i}>
            <span style={{
              fontSize: 12, fontWeight: 500,
              color: i === crumb.length - 1 ? 'var(--ink)' : 'var(--ink-3)',
            }}>{c}</span>
            {i < crumb.length - 1 && (
              <Icon.Chevron style={{ width: 11, height: 11, color: 'var(--ink-4)' }} />
            )}
          </React.Fragment>
        ))}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <div style={{
          display: 'flex', alignItems: 'center', gap: 8,
          background: 'var(--surface)', border: '1px solid var(--border-2)',
          borderRadius: 7, padding: '4px 10px 4px 10px',
          width: 280,
        }}>
          <Icon.Search style={{ width: 12, height: 12, color: 'var(--ink-4)' }} />
          <span style={{ fontSize: 11.5, color: 'var(--ink-4)', flex: 1 }}>Search documents, profiles, spans…</span>
          <span style={{
            fontFamily: 'var(--font-mono)', fontSize: 9.5, color: 'var(--ink-4)',
            background: 'var(--bg-canvas)', padding: '1px 5px', borderRadius: 3, border: '1px solid var(--border)',
          }}>⌘K</span>
        </div>

        <span style={{
          display: 'inline-flex', alignItems: 'center', gap: 5,
          background: 'var(--sienna-soft)', color: 'var(--sienna)',
          padding: '4px 9px', borderRadius: 6,
          fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 500, letterSpacing: '0.04em',
          border: '1px solid var(--sienna-glow)',
        }}>
          <span style={{ width: 5, height: 5, borderRadius: '50%', background: 'var(--sienna)' }} />
          LOCAL ONLY
        </span>

        <button style={{
          width: 28, height: 28, borderRadius: '50%',
          background: 'var(--chrome)', color: 'var(--paper)',
          border: 'none', cursor: 'pointer',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 11, fontWeight: 600,
          fontFamily: 'var(--font-display)',
        }}>M</button>
      </div>
    </div>
  );
}

// ─────────── App ───────────
function App() {
  const [active, setActive] = useAppState('home');
  const [t, setTweak] = useTweaks(TWEAK_DEFAULTS);

  useAppEffect(() => {
    applyTheme(t.theme, t.accent, t.displayFont);
  }, [t.theme, t.accent, t.displayFont]);

  const Screen = useAppMemo(() => ({
    home: ScreenHome,
    upload: ScreenUpload,
    review: ScreenReview,
    profile: ScreenProfile,
    batch: ScreenBatch,
    verify: ScreenVerify,
    settings: ScreenSettings,
  }[active] || ScreenHome), [active]);

  return (
    <div style={{
      width: '100%', height: '100%', display: 'flex',
      alignItems: 'center', justifyContent: 'center',
      padding: 24,
    }}>
      {/* macOS window */}
      <div style={{
        width: 'min(1400px, 100%)',
        height: 'min(880px, 100%)',
        borderRadius: 14,
        overflow: 'hidden',
        display: 'flex',
        background: 'var(--bg-app)',
        boxShadow: '0 0 0 1px rgba(0,0,0,0.15), 0 30px 80px rgba(0,0,0,0.30), 0 8px 24px rgba(0,0,0,0.12)',
        position: 'relative',
      }} className="grain">
        <Sidebar active={active} setActive={setActive} density={t.density} />
        <main style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, position: 'relative' }}>
          <TopBar active={active} />
          <div className="scroll" style={{ flex: 1, overflow: 'auto', background: 'var(--bg-app)' }}>
            <Screen goto={setActive} />
          </div>
        </main>
      </div>

      <TweaksPanel title="Tweaks">
        <TweakSection label="Theme">
          <TweakRadio
            label="Palette"
            value={t.theme}
            onChange={v => setTweak('theme', v)}
            options={[
              { value: 'editorial', label: 'Cream' },
              { value: 'ink', label: 'Ink' },
              { value: 'sage', label: 'Sage' },
            ]}
          />
          <TweakColor
            label="Accent"
            value={t.accent}
            onChange={v => setTweak('accent', v)}
            options={Object.keys(ACCENTS)}
          />
          <TweakRadio
            label="Display font"
            value={t.displayFont}
            onChange={v => setTweak('displayFont', v)}
            options={[
              { value: 'Newsreader', label: 'Serif' },
              { value: 'Geist', label: 'Sans' },
            ]}
          />
        </TweakSection>
        <TweakSection label="Density">
          <TweakRadio
            label="Sidebar"
            value={t.density}
            onChange={v => setTweak('density', v)}
            options={[
              { value: 'comfortable', label: 'Comfortable' },
              { value: 'compact', label: 'Compact' },
            ]}
          />
        </TweakSection>
        <TweakSection label="Quick nav">
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            {SIDEBAR_ITEMS.map(it => (
              <button key={it.key} onClick={() => setActive(it.key)} style={{
                background: active === it.key ? 'var(--sienna-soft)' : 'transparent',
                color: active === it.key ? 'var(--sienna)' : 'var(--ink-2)',
                border: '1px solid var(--border-2)',
                padding: '6px 10px', borderRadius: 6,
                fontSize: 11, cursor: 'pointer',
                fontFamily: 'var(--font-display)',
                textAlign: 'left',
              }}>{it.label}</button>
            ))}
          </div>
        </TweakSection>
      </TweaksPanel>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<App />);

// global pulse keyframes
const styleSheet = document.createElement('style');
styleSheet.textContent = `
  @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.4; } }
`;
document.head.appendChild(styleSheet);
