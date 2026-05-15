/* PhiShield Tweaks — applies accent/typography swaps via CSS variables */
const { useEffect } = React;

const TWEAK_DEFAULTS = /*EDITMODE-BEGIN*/{
  "accent": "#a04d2c",
  "heading_style": "sans",
  "background": "#f3ede2"
}/*EDITMODE-END*/;

// Accent → derived shades (deep, soft, glow)
const ACCENTS = {
  "#2b4a3f": { deep: "#1f3a2f", soft: "rgba(43,74,63,0.08)",  glow: "rgba(43,74,63,0.18)"  }, // forest
  "#5a3148": { deep: "#421f33", soft: "rgba(90,49,72,0.08)",  glow: "rgba(90,49,72,0.18)"  }, // aubergine
  "#2b3d5e": { deep: "#1d2c47", soft: "rgba(43,61,94,0.08)",  glow: "rgba(43,61,94,0.18)"  }, // navy
  "#a04d2c": { deep: "#7d3a1f", soft: "rgba(160,77,44,0.08)", glow: "rgba(160,77,44,0.18)" }, // sienna
};

// Background → tonal surface scale
const BACKGROUNDS = {
  "#f3ede2": { bg2: "#ebe3d3", bg3: "#e2d8c5", surface: "#faf6ec", surface2: "#f7f2e6", paper: "#fdfaf3" }, // ivory
  "#ecebe6": { bg2: "#e2e0d8", bg3: "#d8d6cc", surface: "#f5f4ee", surface2: "#f1f0ea", paper: "#fafaf6" }, // stone
  "#eef0e8": { bg2: "#e3e6db", bg3: "#d6dbcc", surface: "#f6f7f1", surface2: "#f2f4ec", paper: "#fbfcf7" }, // sage
};

const FONT_PAIRS = {
  serif:    { display: "'Instrument Serif', 'Times New Roman', serif", body: "'Geist', 'Helvetica Neue', sans-serif", italic: "italic", weight: "400" },
  newsread: { display: "'Newsreader', 'Times New Roman', serif",       body: "'Geist', 'Helvetica Neue', sans-serif", italic: "italic", weight: "400" },
  sans:     { display: "'Geist', 'Helvetica Neue', sans-serif",        body: "'Geist', 'Helvetica Neue', sans-serif", italic: "normal", weight: "700" },
};

function applyTweaks(t) {
  const root = document.documentElement.style;
  const a = ACCENTS[t.accent] || ACCENTS["#2b4a3f"];
  root.setProperty('--accent',      t.accent);
  root.setProperty('--accent-deep', a.deep);
  root.setProperty('--accent-soft', a.soft);
  root.setProperty('--accent-glow', a.glow);

  const b = BACKGROUNDS[t.background] || BACKGROUNDS["#f3ede2"];
  root.setProperty('--bg', t.background);
  Object.entries(b).forEach(([k, v]) => root.setProperty('--' + k, v));

  const f = FONT_PAIRS[t.heading_style] || FONT_PAIRS.serif;
  root.setProperty('--font-display', f.display);
  root.setProperty('--font-body',    f.body);
  document.querySelectorAll('.hero h1 em, .section-h2 em, .cta-section h2 em').forEach(el => {
    el.style.fontStyle  = f.italic;
    el.style.fontWeight = f.weight;
  });
}

function TweaksApp() {
  const [t, setTweak] = useTweaks(TWEAK_DEFAULTS);
  useEffect(() => applyTweaks(t), [t.accent, t.heading_style, t.background]);
  return (
    <TweaksPanel title="Tweaks">
      <TweakSection label="Accent" />
      <TweakColor
        label="Color"
        value={t.accent}
        options={["#2b4a3f", "#5a3148", "#2b3d5e", "#a04d2c"]}
        onChange={v => setTweak('accent', v)}
      />
      <TweakSection label="Background" />
      <TweakColor
        label="Tone"
        value={t.background}
        options={["#f3ede2", "#ecebe6", "#eef0e8"]}
        onChange={v => setTweak('background', v)}
      />
      <TweakSection label="Typography" />
      <TweakRadio
        label="Headlines"
        value={t.heading_style}
        options={[
          { value: 'serif',    label: 'Italic' },
          { value: 'newsread', label: 'News' },
          { value: 'sans',     label: 'Sans' },
        ]}
        onChange={v => setTweak('heading_style', v)}
      />
    </TweaksPanel>
  );
}

const mount = document.getElementById('tweaks-root');
if (mount) ReactDOM.createRoot(mount).render(<TweaksApp />);

// Apply defaults on load (in case Tweaks toolbar is off)
applyTweaks(TWEAK_DEFAULTS);
