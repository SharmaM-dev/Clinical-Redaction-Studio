// PhiShield app screens — Home, Upload, Review, Batch, Verify, Profile
const { useState, useEffect, useRef } = React;

// ─────────── Shared bits ───────────
const Pill = ({ tone = 'neutral', children, mono = true, dot = false }) => {
  const tones = {
    neutral: { bg: 'rgba(28,25,22,0.06)', color: 'var(--ink-2)', dotC: 'var(--ink-3)' },
    ready: { bg: 'var(--status-ready-soft)', color: 'var(--status-ready)', dotC: 'var(--status-ready)' },
    analyzing: { bg: 'var(--status-analyzing-soft)', color: 'var(--status-analyzing)', dotC: 'var(--status-analyzing)' },
    error: { bg: 'var(--status-error-soft)', color: 'var(--status-error)', dotC: 'var(--status-error)' },
    info: { bg: 'var(--status-info-soft)', color: 'var(--status-info)', dotC: 'var(--status-info)' },
    accent: { bg: 'var(--sienna-soft)', color: 'var(--sienna)', dotC: 'var(--sienna)' },
  };
  const t = tones[tone] || tones.neutral;
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 5,
      padding: '3px 9px', borderRadius: 100,
      background: t.bg, color: t.color,
      fontFamily: mono ? 'var(--font-mono)' : 'var(--font-display)',
      fontSize: 10, fontWeight: 500, letterSpacing: '0.02em',
      whiteSpace: 'nowrap',
    }}>
      {dot && <span style={{ width: 5, height: 5, borderRadius: '50%', background: t.dotC, display: 'inline-block' }} />}
      {children}
    </span>
  );
};

const SectionLabel = ({ children, accent }) => (
  <div style={{
    fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 500,
    color: accent ? 'var(--sienna)' : 'var(--ink-4)',
    textTransform: 'uppercase', letterSpacing: '0.14em',
    display: 'flex', alignItems: 'center', gap: 8,
  }}>
    {accent && <span style={{ width: 16, height: 1, background: 'var(--sienna)', display: 'inline-block' }} />}
    {children}
  </div>
);

const Card = ({ children, style, pad = 18, hover = false, onClick }) => (
  <div onClick={onClick} style={{
    background: 'var(--surface)', border: '1px solid var(--border)',
    borderRadius: 14, padding: pad, position: 'relative',
    transition: 'border-color 0.2s, background 0.2s, transform 0.15s',
    cursor: onClick || hover ? 'pointer' : 'default',
    ...(hover ? { ['--hov']: 1 } : {}),
    ...style,
  }} onMouseEnter={hover ? (e) => { e.currentTarget.style.background = 'var(--paper)'; e.currentTarget.style.borderColor = 'var(--border-2)'; } : undefined}
     onMouseLeave={hover ? (e) => { e.currentTarget.style.background = 'var(--surface)'; e.currentTarget.style.borderColor = 'var(--border)'; } : undefined}>
    {children}
  </div>
);

const Btn = ({ variant = 'primary', children, icon, onClick, size = 'md', style }) => {
  const sizes = {
    sm: { p: '6px 10px', f: 11 },
    md: { p: '8px 14px', f: 12 },
    lg: { p: '11px 18px', f: 13 },
  };
  const v = sizes[size];
  const variants = {
    primary: { bg: 'var(--sienna)', color: 'var(--paper)', border: '1px solid var(--sienna)' },
    secondary: { bg: 'var(--surface)', color: 'var(--ink)', border: '1px solid var(--border-2)' },
    ghost: { bg: 'transparent', color: 'var(--ink-2)', border: '1px solid transparent' },
    dark: { bg: 'var(--chrome)', color: 'var(--paper)', border: '1px solid var(--chrome)' },
  };
  const s = variants[variant];
  return (
    <button onClick={onClick} style={{
      display: 'inline-flex', alignItems: 'center', gap: 7,
      padding: v.p, borderRadius: 8, fontSize: v.f, fontWeight: 500,
      cursor: 'pointer', transition: 'all 0.18s',
      fontFamily: 'var(--font-display)',
      ...s, ...style,
    }}>
      {icon}
      {children}
    </button>
  );
};

// ─────────── HOME / WORKSPACE ───────────
function ScreenHome({ goto }) {
  const stats = [
    { label: 'Documents redacted', val: '4,892', delta: '+312 this week', tone: 'ink' },
    { label: 'Active profiles', val: '7', delta: '2 drifting', tone: 'analyzing' },
    { label: 'Avg confidence', val: '96.4%', delta: 'Stable · 30d', tone: 'ready' },
    { label: 'Manual review rate', val: '2.1%', delta: '−0.4% this week', tone: 'ready' },
  ];

  const recentDocs = [
    { name: 'bagni_axelle.pdf', profile: 'Oral Path Report', status: 'ready', spans: 12, time: '2m ago' },
    { name: 'thompson_s_referral.docx', profile: 'Referral Letter', status: 'ready', spans: 8, time: '14m ago' },
    { name: 'cohort_baseline_q1.pdf', profile: 'Intake Form', status: 'analyzing', spans: '—', time: 'just now' },
    { name: 'radiology_chen_k.pdf', profile: 'Radiology Report', status: 'analyzing', spans: '—', time: 'just now' },
    { name: 'discharge_2024_0214.pdf', profile: 'Discharge Summary', status: 'ready', spans: 21, time: '38m ago' },
    { name: 'martin_j_intake.pdf', profile: 'Intake Form', status: 'review', spans: 17, time: '1h ago' },
  ];

  const profiles = [
    { name: 'Oral Pathology Report', docs: 847, conf: 97.2 },
    { name: 'Referral Letter', docs: 312, conf: 94.8 },
    { name: 'Discharge Summary', docs: 1204, conf: 96.1 },
    { name: 'Radiology Report', docs: 589, conf: 91.4 },
  ];

  return (
    <div style={{ padding: '24px 28px 40px' }}>
      {/* Greeting strip */}
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 28 }}>
        <div>
          <SectionLabel accent>Workspace · Local instance</SectionLabel>
          <h1 style={{
            fontFamily: 'var(--font-serif)', fontSize: 32, fontWeight: 400,
            letterSpacing: '-0.02em', lineHeight: 1.05, marginTop: 8,
            color: 'var(--ink)',
          }}>
            Good morning, <em style={{ fontStyle: 'italic', color: 'var(--sienna)' }}>Maya.</em>
          </h1>
          <div style={{ color: 'var(--ink-3)', marginTop: 6, fontSize: 13 }}>
            4 documents finished analysis since you stepped away. 2 need review.
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Btn variant="secondary" icon={<Icon.Search style={{width:13,height:13}}/>} size="md">Search vault</Btn>
          <Btn variant="dark" icon={<Icon.Plus style={{width:14,height:14}}/>} size="md">New profile</Btn>
        </div>
      </div>

      {/* Top quick-action row — bento */}
      <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr 1fr 1fr', gap: 12, marginBottom: 28 }}>
        <Card pad={0} style={{
          background: 'linear-gradient(135deg, #1c1916 0%, #2a221c 100%)',
          color: 'var(--paper)', borderColor: 'transparent',
          overflow: 'hidden', minHeight: 132,
        }}>
          <div style={{
            position: 'absolute', top: -40, right: -40, width: 200, height: 200,
            background: 'radial-gradient(circle, rgba(160,77,44,0.25), transparent 70%)',
            borderRadius: '50%',
          }} />
          <div style={{ padding: 18, position: 'relative', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', height: '100%' }}>
            <div>
              <SectionLabel>Suggested action</SectionLabel>
              <div style={{ fontFamily: 'var(--font-serif)', fontSize: 22, fontWeight: 400, letterSpacing: '-0.015em', marginTop: 10, lineHeight: 1.15 }}>
                Run batch on <em style={{ color: '#e08560', fontStyle: 'italic' }}>312 staged intake forms</em>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 16 }}>
              <Btn variant="primary" size="sm" icon={<Icon.Play style={{width:10,height:10}}/>} onClick={() => goto('batch')}>Run batch</Btn>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'rgba(254,252,246,0.55)' }}>
                est. 4m 12s · 98.9% profile match
              </span>
            </div>
          </div>
        </Card>

        {[
          { icon: Icon.Upload, title: 'Upload sample', sub: 'Teach a new profile', dest: 'upload' },
          { icon: Icon.Review, title: 'Review queue', sub: '14 spans pending', dest: 'review' },
          { icon: Icon.Shield, title: 'Verify export', sub: 'Last: 3 docs ✓', dest: 'verify' },
        ].map((a) => {
          const I = a.icon;
          return (
            <Card key={a.title} hover onClick={() => goto(a.dest)} style={{ minHeight: 132, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
              <div style={{
                width: 32, height: 32, borderRadius: 8,
                background: 'var(--sienna-soft)', color: 'var(--sienna)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                border: '1px solid var(--sienna-glow)',
              }}>
                <I style={{width:15,height:15}} />
              </div>
              <div>
                <div style={{ fontWeight: 600, fontSize: 14, letterSpacing: '-0.005em' }}>{a.title}</div>
                <div style={{ color: 'var(--ink-3)', fontSize: 11.5, marginTop: 3, fontFamily: 'var(--font-mono)' }}>{a.sub}</div>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Stats strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 1, background: 'var(--border-2)', border: '1px solid var(--border-2)', borderRadius: 14, overflow: 'hidden', marginBottom: 28 }}>
        {stats.map((s, i) => (
          <div key={i} style={{ background: 'var(--surface)', padding: '18px 20px' }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 9.5, letterSpacing: '0.12em', color: 'var(--ink-4)', textTransform: 'uppercase' }}>{s.label}</div>
            <div style={{ fontFamily: 'var(--font-serif)', fontSize: 30, fontWeight: 400, letterSpacing: '-0.025em', marginTop: 8, lineHeight: 1, color: 'var(--ink)' }}>{s.val}</div>
            <div style={{
              fontSize: 10.5, marginTop: 6, fontFamily: 'var(--font-mono)',
              color: s.tone === 'ready' ? 'var(--status-ready)' : s.tone === 'analyzing' ? 'var(--status-analyzing)' : 'var(--ink-3)',
            }}>{s.delta}</div>
          </div>
        ))}
      </div>

      {/* Two columns: Recent Documents + Profiles */}
      <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: 16 }}>
        <Card pad={0}>
          <div style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            padding: '14px 18px', borderBottom: '1px solid var(--border)',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: 17, fontWeight: 500 }}>Recent documents</h3>
              <Pill>6 of 4,892</Pill>
            </div>
            <button style={{ background: 'transparent', border: 'none', color: 'var(--ink-3)', fontSize: 11, fontFamily: 'var(--font-mono)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}>
              View all <Icon.Arrow style={{width:11,height:11}}/>
            </button>
          </div>
          <div>
            {recentDocs.map((d, i) => (
              <div key={i} style={{
                display: 'grid', gridTemplateColumns: '1fr auto auto auto',
                gap: 14, alignItems: 'center',
                padding: '11px 18px',
                borderBottom: i < recentDocs.length - 1 ? '1px solid var(--border)' : 'none',
                transition: 'background 0.15s', cursor: 'pointer',
              }} onMouseEnter={e => e.currentTarget.style.background = 'var(--paper)'}
                 onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <Icon.Doc style={{width:14,height:14,color:'var(--ink-4)',flexShrink:0}}/>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 500, color: 'var(--ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.name}</div>
                    <div style={{ fontSize: 10.5, color: 'var(--ink-4)', fontFamily: 'var(--font-mono)' }}>{d.profile}</div>
                  </div>
                </div>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--ink-3)' }}>
                  {d.spans !== '—' ? `${d.spans} spans` : '—'}
                </span>
                <Pill tone={d.status === 'analyzing' ? 'analyzing' : d.status === 'review' ? 'error' : 'ready'} dot>
                  {d.status === 'analyzing' ? 'analyzing' : d.status === 'review' ? 'needs review' : 'ready'}
                </Pill>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5, color: 'var(--ink-4)', minWidth: 56, textAlign: 'right' }}>{d.time}</span>
              </div>
            ))}
          </div>
        </Card>

        <Card pad={0}>
          <div style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            padding: '14px 18px', borderBottom: '1px solid var(--border)',
          }}>
            <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: 17, fontWeight: 500 }}>Profiles</h3>
            <button onClick={() => goto('profile')} style={{ background: 'transparent', border: 'none', color: 'var(--ink-3)', fontSize: 11, fontFamily: 'var(--font-mono)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}>
              Manage <Icon.Arrow style={{width:11,height:11}}/>
            </button>
          </div>
          <div style={{ padding: 8 }}>
            {profiles.map((p, i) => (
              <div key={i} style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                padding: '12px 12px', borderRadius: 8,
                transition: 'background 0.15s', cursor: 'pointer',
              }} onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-canvas)'}
                 onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                <div>
                  <div style={{ fontSize: 12.5, fontWeight: 500, color: 'var(--ink)' }}>{p.name}</div>
                  <div style={{ fontSize: 10.5, color: 'var(--ink-4)', fontFamily: 'var(--font-mono)', marginTop: 2 }}>{p.docs.toLocaleString()} docs</div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{ width: 48, height: 4, background: 'var(--bg-canvas)', borderRadius: 100, overflow: 'hidden' }}>
                    <div style={{ width: `${p.conf}%`, height: '100%', background: p.conf > 95 ? 'var(--status-ready)' : p.conf > 92 ? 'var(--sienna)' : 'var(--status-analyzing)', borderRadius: 100 }} />
                  </div>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--ink-2)', minWidth: 38, textAlign: 'right' }}>{p.conf.toFixed(1)}%</span>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

// ─────────── UPLOAD SAMPLE ───────────
function ScreenUpload({ goto }) {
  const [file, setFile] = useState(null);
  const [hover, setHover] = useState(false);
  const [stage, setStage] = useState('idle'); // idle | analyzing | done

  useEffect(() => {
    if (stage === 'analyzing') {
      const t = setTimeout(() => setStage('done'), 2800);
      return () => clearTimeout(t);
    }
  }, [stage]);

  return (
    <div style={{ padding: '24px 28px 40px', maxWidth: 1100, margin: '0 auto' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 24 }}>
        <div>
          <SectionLabel accent>Step 1 of 3 · Sample upload</SectionLabel>
          <h1 style={{ fontFamily: 'var(--font-serif)', fontSize: 30, fontWeight: 400, letterSpacing: '-0.02em', marginTop: 8, lineHeight: 1.1 }}>
            Teach PhiShield from <em style={{ fontStyle: 'italic', color: 'var(--sienna)' }}>one</em> reviewed document.
          </h1>
          <div style={{ color: 'var(--ink-3)', fontSize: 13, marginTop: 6, maxWidth: 540 }}>
            Drop a representative clinical PDF or DOCX. The local model identifies sensitive spans with calibrated confidence — you accept, reject, or reclassify.
          </div>
        </div>
        <Pill tone="ready" dot>local model · llama-3.1-8b-instruct</Pill>
      </div>

      {/* Stepper */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 0, marginBottom: 28 }}>
        {[
          { n: '01', label: 'Upload', state: 'active' },
          { n: '02', label: 'Detect', state: stage === 'analyzing' || stage === 'done' ? 'active' : 'pending' },
          { n: '03', label: 'Review', state: stage === 'done' ? 'active' : 'pending' },
          { n: '04', label: 'Save profile', state: 'pending' },
        ].map((s, i, arr) => (
          <React.Fragment key={i}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{
                width: 22, height: 22, borderRadius: '50%',
                border: s.state === 'active' ? '1px solid var(--sienna)' : '1px solid var(--border-2)',
                background: s.state === 'active' ? 'var(--sienna)' : 'var(--surface)',
                color: s.state === 'active' ? 'var(--paper)' : 'var(--ink-4)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontFamily: 'var(--font-mono)', fontSize: 9, fontWeight: 500,
              }}>{s.n}</div>
              <span style={{ fontSize: 11.5, fontWeight: 500, color: s.state === 'active' ? 'var(--ink)' : 'var(--ink-4)' }}>{s.label}</span>
            </div>
            {i < arr.length - 1 && <div style={{ flex: 1, height: 1, background: 'var(--border-2)', margin: '0 12px' }} />}
          </React.Fragment>
        ))}
      </div>

      {/* Dropzone */}
      <Card pad={0} style={{ overflow: 'hidden' }}>
        <div
          onDragOver={(e) => { e.preventDefault(); setHover(true); }}
          onDragLeave={() => setHover(false)}
          onDrop={(e) => { e.preventDefault(); setHover(false); setFile({ name: 'oral_path_consult_axelle.pdf', size: '184 KB' }); }}
          style={{
            margin: 14, borderRadius: 12, padding: 56,
            border: `1.5px dashed ${hover ? 'var(--sienna)' : 'var(--border-3)'}`,
            background: hover ? 'var(--sienna-soft)' : 'var(--paper)',
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
            transition: 'all 0.2s', minHeight: 280, textAlign: 'center',
            position: 'relative', overflow: 'hidden',
          }}
        >
          {/* watermark pattern */}
          <div style={{
            position: 'absolute', inset: 0,
            backgroundImage: 'radial-gradient(circle, var(--border-2) 1px, transparent 1px)',
            backgroundSize: '24px 24px',
            opacity: 0.6, pointerEvents: 'none',
          }} />

          <div style={{
            width: 56, height: 56, borderRadius: 14,
            background: 'var(--surface)', border: '1px solid var(--border-2)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            position: 'relative', marginBottom: 18,
          }}>
            <Icon.Upload style={{width:22,height:22,color:'var(--sienna)'}}/>
          </div>

          <div style={{ fontFamily: 'var(--font-serif)', fontSize: 22, fontWeight: 400, letterSpacing: '-0.015em', color: 'var(--ink)', position: 'relative' }}>
            Drop a representative clinical PDF or DOCX
          </div>
          <div style={{ color: 'var(--ink-3)', fontSize: 12, marginTop: 6, fontFamily: 'var(--font-mono)', position: 'relative' }}>
            Up to 32 MB · stays on this machine · never sent anywhere
          </div>

          <div style={{ display: 'flex', gap: 10, marginTop: 22, position: 'relative' }}>
            <Btn variant="primary" size="md" onClick={() => setFile({ name: 'oral_path_consult_axelle.pdf', size: '184 KB' })} icon={<Icon.Folder style={{width:13,height:13}}/>}>Choose file</Btn>
            <Btn variant="secondary" size="md">Paste from clipboard</Btn>
          </div>
        </div>

        {/* Selected file footer */}
        <div style={{ borderTop: '1px solid var(--border)', padding: '14px 22px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'var(--surface-2)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--ink-4)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Selected</div>
            {file ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Icon.Doc style={{width:14,height:14,color:'var(--ink-3)'}}/>
                <span style={{ fontSize: 12.5, fontWeight: 500 }}>{file.name}</span>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5, color: 'var(--ink-4)' }}>{file.size}</span>
              </div>
            ) : (
              <span style={{ fontSize: 12.5, color: 'var(--ink-4)' }}>No file selected</span>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Pill tone={stage === 'analyzing' ? 'analyzing' : stage === 'done' ? 'ready' : 'neutral'} dot>
              {stage === 'analyzing' ? 'analyzing' : stage === 'done' ? 'ready for review' : 'idle'}
            </Pill>
            <Btn variant="primary" size="md"
              icon={stage === 'analyzing' ? null : <Icon.Sparkle style={{width:13,height:13}}/>}
              onClick={() => file && stage === 'idle' && setStage('analyzing')}
              style={file ? {} : { opacity: 0.5, pointerEvents: 'none' }}>
              {stage === 'analyzing' ? 'Analyzing…' : stage === 'done' ? 'Continue to review' : 'Analyze with local LLM'}
            </Btn>
          </div>
        </div>
      </Card>

      {/* Detection lane preview */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, marginTop: 22 }}>
        {[
          { title: 'Document parser', sub: 'PDF / DOCX → text + bbox', detail: 'pdfminer · python-docx' },
          { title: 'Rule engine', sub: 'Regex anchors + dictionaries', detail: 'MRN, HCN, NPI, dates, phones' },
          { title: 'Local LLM', sub: 'Span classification + confidence', detail: 'Llama 3.1 · MLX · ~14 t/s' },
        ].map((p, i) => (
          <Card key={i} pad={16}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 9.5, color: 'var(--sienna)', letterSpacing: '0.1em' }}>STAGE 0{i+1}</span>
            </div>
            <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 4 }}>{p.title}</div>
            <div style={{ fontSize: 11.5, color: 'var(--ink-3)' }}>{p.sub}</div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--ink-4)', marginTop: 8, paddingTop: 8, borderTop: '1px solid var(--border)' }}>{p.detail}</div>
          </Card>
        ))}
      </div>
    </div>
  );
}

// ─────────── REVIEW HIGHLIGHTS ───────────
function ScreenReview({ goto }) {
  const spans = [
    { type: 'PATIENT_NAME', val: 'Sarah A. Thompson', page: 1, conf: 99, color: 'phi-name', context: 'Patient Name: Sarah A. Thompson, DOB…' },
    { type: 'MRN', val: 'MRN-2024-88341', page: 1, conf: 97, color: 'phi-mrn', context: '…Record Number: MRN-2024-88341 issued…' },
    { type: 'DATE_OF_BIRTH', val: '14 / 06 / 1981', page: 1, conf: 96, color: 'phi-dob', context: '…DOB: 14 / 06 / 1981 — Age 42…' },
    { type: 'PROVIDER_NAME', val: 'Dr. Arjun Mehta, DDS', page: 1, conf: 95, color: 'phi-provider', context: 'Referring Clinician: Dr. Arjun Mehta, DDS' },
    { type: 'ORGANIZATION', val: 'McGill Oral Pathology Clinic', page: 1, conf: 93, color: 'phi-org', context: 'McGill Oral Pathology Clinic · Faculty…' },
    { type: 'PROVIDER_NAME', val: 'Dr. Mehta', page: 2, conf: 88, color: 'phi-provider', context: '…patient was referred by Dr. Mehta following…' },
    { type: 'DATE', val: 'March 18, 2024', page: 2, conf: 84, color: 'phi-date', context: 'Biopsy performed on March 18, 2024.' },
    { type: 'CONTEXT_CLUE', val: '"only specialist in city"', page: 2, conf: 42, color: 'phi-name', context: '…was seen by the only specialist in city for…', flag: true },
  ];

  const [selected, setSelected] = useState(0);
  const s = spans[selected];

  return (
    <div style={{ padding: '20px 24px 32px', height: '100%', display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 18 }}>
        <div>
          <SectionLabel accent>Step 3 of 3 · Review highlights</SectionLabel>
          <h1 style={{ fontFamily: 'var(--font-serif)', fontSize: 26, fontWeight: 400, letterSpacing: '-0.02em', marginTop: 6, lineHeight: 1.1 }}>
            <em style={{ color: 'var(--sienna)', fontStyle: 'italic' }}>8 spans</em> detected in oral_path_consult_axelle.pdf
          </h1>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Btn variant="secondary" size="md" icon={<Icon.X style={{width:12,height:12}}/>}>Reject all</Btn>
          <Btn variant="secondary" size="md" icon={<Icon.Check style={{width:12,height:12}}/>}>Accept all</Btn>
          <Btn variant="primary" size="md" icon={<Icon.Arrow style={{width:13,height:13}}/>} onClick={() => goto('home')}>Save profile</Btn>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: 14, flex: 1, minHeight: 0 }}>
        {/* PDF preview */}
        <Card pad={0} style={{ overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
          <div style={{ padding: '10px 16px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'var(--surface-2)' }}>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5, color: 'var(--ink-3)' }}>oral_path_consult_axelle.pdf · Page 1 of 2</span>
            <div style={{ display: 'flex', gap: 6 }}>
              <Pill>zoom 100%</Pill>
              <Pill tone="info">all types</Pill>
            </div>
          </div>
          <div className="scroll" style={{ flex: 1, overflow: 'auto', padding: 24, background: 'var(--bg-canvas)' }}>
            <div style={{
              background: 'var(--paper)', borderRadius: 6,
              boxShadow: '0 8px 24px rgba(28,25,22,0.10), 0 0 0 1px var(--border)',
              padding: '38px 44px', maxWidth: 520, margin: '0 auto',
              fontSize: 12, lineHeight: 1.65, color: 'var(--ink-2)',
              fontFamily: 'var(--font-serif)',
            }}>
              <div style={{ borderBottom: '1px solid var(--border-2)', paddingBottom: 14, marginBottom: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 14, color: 'var(--ink)' }}>
                    <Highlight type="phi-org" sel={s.type==='ORGANIZATION'}>McGill Oral Pathology Clinic</Highlight>
                  </div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 9.5, color: 'var(--ink-4)', marginTop: 3 }}>Faculty of Dentistry · Consultation Report</div>
                </div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--ink-4)', textAlign: 'right' }}>March 15, 2024</div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px 24px', marginBottom: 16, fontFamily: 'var(--font-display)' }}>
                <div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 8.5, color: 'var(--ink-4)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Patient name</div>
                  <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--ink)', marginTop: 2 }}>
                    <Highlight type="phi-name" sel={s.type==='PATIENT_NAME'}>Sarah A. Thompson</Highlight>
                  </div>
                </div>
                <div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 8.5, color: 'var(--ink-4)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>MRN</div>
                  <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--ink)', marginTop: 2 }}>
                    <Highlight type="phi-mrn" sel={s.type==='MRN'}>MRN-2024-88341</Highlight>
                  </div>
                </div>
                <div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 8.5, color: 'var(--ink-4)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Date of birth</div>
                  <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--ink)', marginTop: 2 }}>
                    <Highlight type="phi-dob" sel={s.type==='DATE_OF_BIRTH'}>14 / 06 / 1981</Highlight>
                  </div>
                </div>
                <div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 8.5, color: 'var(--ink-4)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Referring clinician</div>
                  <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--ink)', marginTop: 2 }}>
                    <Highlight type="phi-provider" sel={s.type==='PROVIDER_NAME' && s.val.includes('Arjun')}>Dr. Arjun Mehta, DDS</Highlight>
                  </div>
                </div>
              </div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: 9, color: 'var(--ink-4)', textTransform: 'uppercase', letterSpacing: '0.12em', marginBottom: 8, marginTop: 12 }}>Clinical narrative</div>
              <div style={{ fontSize: 12, lineHeight: 1.75, color: 'var(--ink-2)' }}>
                A 42-year-old female presented with a persistent white lesion on the left lateral tongue. Patient was referred by{' '}
                <Highlight type="phi-provider" sel={s.type==='PROVIDER_NAME' && s.val === 'Dr. Mehta'}>Dr. Mehta</Highlight> following a routine examination. Biopsy performed on{' '}
                <Highlight type="phi-date" sel={s.type==='DATE'}>March 18, 2024</Highlight>.
                Patient noted that she was seen by{' '}
                <Highlight type="phi-name" sel={s.type==='CONTEXT_CLUE'} dashed>the only specialist in city</Highlight> for follow-up evaluation. Histopathologic diagnosis: mild epithelial dysplasia.
              </div>
            </div>
          </div>
        </Card>

        {/* Right column: spans list + detail */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, minHeight: 0 }}>
          <Card pad={0} style={{ overflow: 'hidden', flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
            <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontFamily: 'var(--font-serif)', fontSize: 15, fontWeight: 500 }}>Detected spans</span>
              <Pill tone="error" dot>1 low conf</Pill>
            </div>
            <div className="scroll" style={{ overflow: 'auto', flex: 1 }}>
              {spans.map((sp, i) => (
                <div key={i} onClick={() => setSelected(i)} style={{
                  padding: '10px 14px', cursor: 'pointer',
                  borderLeft: selected === i ? '2px solid var(--sienna)' : '2px solid transparent',
                  background: selected === i ? 'var(--surface-2)' : 'transparent',
                  borderBottom: '1px solid var(--border)',
                  display: 'flex', alignItems: 'center', gap: 10,
                }}>
                  <span style={{
                    width: 6, height: 24, borderRadius: 2,
                    background: `var(--${sp.color})`, flexShrink: 0,
                  }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: 9.5, color: 'var(--ink-4)', letterSpacing: '0.06em' }}>{sp.type}</div>
                    <div style={{ fontSize: 12, fontWeight: 500, marginTop: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{sp.val}</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5, fontWeight: 500, color: sp.conf >= 90 ? 'var(--status-ready)' : sp.conf >= 75 ? 'var(--sienna)' : 'var(--status-error)' }}>{sp.conf}%</div>
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: 9, color: 'var(--ink-4)' }}>p. {sp.page}</div>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          {/* Detail panel */}
          <Card pad={16}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
              <Pill tone="accent">{s.type}</Pill>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--ink-4)' }}>page {s.page} · char 412–438</span>
            </div>
            <div style={{ fontFamily: 'var(--font-serif)', fontSize: 18, fontWeight: 500, marginBottom: 8 }}>"{s.val}"</div>
            <div style={{ fontSize: 11.5, color: 'var(--ink-3)', fontStyle: 'italic', marginBottom: 12 }}>{s.context}</div>

            {/* Confidence decomp */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 12 }}>
              <div style={{ background: 'var(--bg-canvas)', borderRadius: 6, padding: '8px 10px' }}>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 9, color: 'var(--ink-4)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Aleatoric</div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--ink)' }}>{Math.round(100-s.conf*0.4)}% span ambiguity</div>
              </div>
              <div style={{ background: 'var(--bg-canvas)', borderRadius: 6, padding: '8px 10px' }}>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 9, color: 'var(--ink-4)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Epistemic</div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--ink)' }}>{Math.round((100-s.conf)*0.6)}% profile drift</div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 6 }}>
              <Btn variant="primary" size="sm" icon={<Icon.Check style={{width:12,height:12}}/>}>Accept</Btn>
              <Btn variant="secondary" size="sm" icon={<Icon.X style={{width:12,height:12}}/>}>Reject</Btn>
              <Btn variant="ghost" size="sm">Reclassify…</Btn>
              <Btn variant="ghost" size="sm">Pseudonymize</Btn>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

const Highlight = ({ type, sel, dashed, children }) => (
  <span style={{
    background: `var(--${type}-soft, var(--sienna-soft))`,
    color: `var(--${type})`,
    padding: '1px 4px', borderRadius: 3,
    boxShadow: sel ? `0 0 0 1.5px var(--${type})` : 'none',
    borderBottom: dashed ? `1.5px dashed var(--${type})` : 'none',
    background: phiSoft(type),
  }}>{children}</span>
);

function phiSoft(type) {
  const map = {
    'phi-name': 'rgba(184,70,61,0.16)',
    'phi-mrn': 'rgba(122,93,138,0.18)',
    'phi-dob': 'rgba(184,125,44,0.18)',
    'phi-provider': 'rgba(61,107,84,0.16)',
    'phi-org': 'rgba(61,94,133,0.16)',
    'phi-date': 'rgba(168,85,116,0.18)',
  };
  return map[type] || 'rgba(160,77,44,0.12)';
}

window.ScreenHome = ScreenHome;
window.ScreenUpload = ScreenUpload;
window.ScreenReview = ScreenReview;
window.Pill = Pill;
window.SectionLabel = SectionLabel;
window.Card = Card;
window.Btn = Btn;
window.phiSoft = phiSoft;
window.Highlight = Highlight;
