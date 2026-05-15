// PhiShield app — second screens file (Batch, Verify, Profile, Settings)
const { useState: useStateB, useEffect: useEffectB } = React;

// ─────────── BATCH REDACTION ───────────
function ScreenBatch({ goto }) {
  const [profile, setProfile] = useStateB('Oral Pathology Report');
  const [running, setRunning] = useStateB(false);

  const rows = [
    { name: 'bagni_axelle.pdf', match: 98.4, status: 'done', red: 12, unc: 1, review: 0 },
    { name: 'thompson_s_referral.docx', match: 96.1, status: 'done', red: 8, unc: 0, review: 0 },
    { name: 'martin_j_intake.pdf', match: 94.7, status: 'done', red: 15, unc: 2, review: 1 },
    { name: 'cohort_baseline_q1.pdf', match: 91.2, status: 'running', red: '—', unc: '—', review: '—' },
    { name: 'radiology_chen_k.pdf', match: 88.3, status: 'running', red: '—', unc: '—', review: '—' },
    { name: 'discharge_2024_0214.pdf', match: 97.6, status: 'queued', red: '—', unc: '—', review: '—' },
    { name: 'oral_path_consult_b.pdf', match: 99.1, status: 'queued', red: '—', unc: '—', review: '—' },
    { name: 'intake_form_marshall.pdf', match: 73.4, status: 'queued', red: '—', unc: '—', review: '—' , flag: true },
    { name: 'referral_kapoor.docx', match: 95.8, status: 'queued', red: '—', unc: '—', review: '—' },
    { name: 'follow_up_2024_q1_summary.pdf', match: 89.2, status: 'queued', red: '—', unc: '—', review: '—' },
  ];

  const completed = rows.filter(r => r.status === 'done').length;
  const total = rows.length;

  return (
    <div style={{ padding: '24px 28px 32px' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 22 }}>
        <div>
          <SectionLabel accent>Batch redaction</SectionLabel>
          <h1 style={{ fontFamily: 'var(--font-serif)', fontSize: 28, fontWeight: 400, letterSpacing: '-0.02em', marginTop: 6, lineHeight: 1.1 }}>
            Apply <em style={{ color: 'var(--sienna)', fontStyle: 'italic' }}>{profile}</em> profile to 10 staged files.
          </h1>
          <div style={{ color: 'var(--ink-3)', fontSize: 12.5, marginTop: 6, maxWidth: 600 }}>
            Profile match ≥ 75% required. Low-match documents are flagged and routed to manual review instead of auto-redaction.
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Btn variant="secondary" size="md" icon={<Icon.Plus style={{width:13,height:13}}/>}>Add files</Btn>
          <Btn variant={running ? 'secondary' : 'primary'} size="md" icon={<Icon.Play style={{width:11,height:11}}/>} onClick={() => setRunning(!running)}>
            {running ? 'Pause batch' : 'Run batch'}
          </Btn>
        </div>
      </div>

      {/* Profile + progress bento */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.2fr 1fr 1fr', gap: 12, marginBottom: 18 }}>
        <Card pad={14}>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 9.5, color: 'var(--ink-4)', textTransform: 'uppercase', letterSpacing: '0.12em' }}>Profile</div>
          <select
            value={profile}
            onChange={e => setProfile(e.target.value)}
            style={{
              marginTop: 6, width: '100%',
              border: 'none', background: 'transparent',
              fontFamily: 'var(--font-serif)', fontSize: 16, fontWeight: 500,
              color: 'var(--ink)', cursor: 'pointer', outline: 'none',
              appearance: 'none', WebkitAppearance: 'none',
            }}>
            <option>Oral Pathology Report</option>
            <option>Referral Letter</option>
            <option>Discharge Summary</option>
            <option>Radiology Report</option>
          </select>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--ink-4)', marginTop: 6 }}>v3 · 847 docs trained</div>
        </Card>

        <Card pad={14}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 9.5, color: 'var(--ink-4)', textTransform: 'uppercase', letterSpacing: '0.12em' }}>Progress</div>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--ink-3)' }}>{completed} / {total}</span>
          </div>
          <div style={{ fontFamily: 'var(--font-serif)', fontSize: 24, fontWeight: 400, letterSpacing: '-0.02em', marginTop: 6, lineHeight: 1 }}>
            {Math.round(completed/total*100)}<span style={{ color: 'var(--ink-4)', fontSize: 14 }}>%</span>
          </div>
          <div style={{ marginTop: 10, height: 6, background: 'var(--bg-canvas)', borderRadius: 100, overflow: 'hidden', position: 'relative' }}>
            <div style={{ width: `${completed/total*100}%`, height: '100%', background: 'var(--sienna)', borderRadius: 100, transition: 'width 0.4s' }} />
            <div style={{ position: 'absolute', left: `${completed/total*100}%`, top: 0, width: 12, height: '100%', background: 'linear-gradient(90deg, var(--sienna), transparent)', opacity: running ? 1 : 0, animation: 'shimmer 1.6s infinite' }} />
          </div>
        </Card>

        <Card pad={14}>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 9.5, color: 'var(--ink-4)', textTransform: 'uppercase', letterSpacing: '0.12em' }}>ETA</div>
          <div style={{ fontFamily: 'var(--font-serif)', fontSize: 24, fontWeight: 400, letterSpacing: '-0.02em', marginTop: 6, lineHeight: 1 }}>
            04:<span style={{ fontVariantNumeric: 'tabular-nums' }}>12</span>
          </div>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--ink-4)', marginTop: 6 }}>~25s per document</div>
        </Card>

        <Card pad={14}>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 9.5, color: 'var(--ink-4)', textTransform: 'uppercase', letterSpacing: '0.12em' }}>Need review</div>
          <div style={{ fontFamily: 'var(--font-serif)', fontSize: 24, fontWeight: 400, letterSpacing: '-0.02em', marginTop: 6, lineHeight: 1, color: 'var(--status-analyzing)' }}>
            1 doc
          </div>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--ink-4)', marginTop: 6 }}>match below threshold</div>
        </Card>
      </div>

      {/* Table */}
      <Card pad={0}>
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 1fr 1fr 1fr 32px',
          padding: '10px 18px', borderBottom: '1px solid var(--border)',
          background: 'var(--surface-2)',
          fontFamily: 'var(--font-mono)', fontSize: 9.5,
          color: 'var(--ink-4)', textTransform: 'uppercase', letterSpacing: '0.12em',
        }}>
          <span>Filename</span>
          <span>Match</span>
          <span>Status</span>
          <span style={{ textAlign: 'right' }}>Redactions</span>
          <span style={{ textAlign: 'right' }}>Uncertain</span>
          <span style={{ textAlign: 'right' }}>Needs review</span>
          <span></span>
        </div>
        {rows.map((r, i) => (
          <div key={i} style={{
            display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 1fr 1fr 1fr 32px',
            padding: '12px 18px', alignItems: 'center',
            borderBottom: i < rows.length - 1 ? '1px solid var(--border)' : 'none',
            transition: 'background 0.15s', cursor: 'pointer',
          }} onMouseEnter={e => e.currentTarget.style.background = 'var(--paper)'}
             onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
              <Icon.Doc style={{width:13,height:13,color:'var(--ink-4)'}}/>
              <span style={{ fontSize: 12.5, fontWeight: 500 }}>{r.name}</span>
              {r.flag && <Pill tone="error">low match</Pill>}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ width: 50, height: 4, background: 'var(--bg-canvas)', borderRadius: 100, overflow: 'hidden' }}>
                <div style={{ width: `${r.match}%`, height: '100%', background: r.match >= 90 ? 'var(--status-ready)' : r.match >= 75 ? 'var(--sienna)' : 'var(--status-error)' }}/>
              </div>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--ink-2)' }}>{r.match.toFixed(1)}%</span>
            </div>
            <div>
              <Pill tone={r.status === 'done' ? 'ready' : r.status === 'running' ? 'analyzing' : 'neutral'} dot>{r.status}</Pill>
            </div>
            <div style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontSize: 11.5, color: r.red === '—' ? 'var(--ink-4)' : 'var(--ink-2)' }}>{r.red}</div>
            <div style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontSize: 11.5, color: r.unc === '—' ? 'var(--ink-4)' : r.unc > 0 ? 'var(--sienna)' : 'var(--ink-3)' }}>{r.unc}</div>
            <div style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontSize: 11.5, color: r.review === '—' ? 'var(--ink-4)' : r.review > 0 ? 'var(--status-error)' : 'var(--status-ready)' }}>{r.review}</div>
            <button style={{ background: 'transparent', border: 'none', color: 'var(--ink-4)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Icon.More style={{width:14,height:14}}/>
            </button>
          </div>
        ))}
      </Card>

      {/* Footer actions */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Pill tone="ready" dot>local · airgapped</Pill>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--ink-4)' }}>cpu 38% · mem 4.2 GB · 14 tok/s</span>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Btn variant="ghost" size="md" icon={<Icon.Download style={{width:13,height:13}}/>}>Export all redacted</Btn>
          <Btn variant="secondary" size="md" onClick={() => goto('verify')} icon={<Icon.Shield style={{width:13,height:13}}/>}>Run verification</Btn>
        </div>
      </div>

      <style>{`
        @keyframes shimmer { 0% { transform: translateX(-12px); opacity: 0; } 50% { opacity: 1; } 100% { transform: translateX(12px); opacity: 0; } }
      `}</style>
    </div>
  );
}

// ─────────── VERIFICATION REPORT ───────────
function ScreenVerify({ goto }) {
  const findings = [
    { type: 'PATIENT_NAME', count: 142, residual: 0 },
    { type: 'MRN', count: 138, residual: 0 },
    { type: 'DATE_OF_BIRTH', count: 138, residual: 0 },
    { type: 'PROVIDER_NAME', count: 287, residual: 1 },
    { type: 'ORGANIZATION', count: 94, residual: 0 },
    { type: 'DATE', count: 412, residual: 2 },
    { type: 'CONTEXT_CLUE', count: 14, residual: 1 },
  ];

  const total = findings.reduce((a, b) => a + b.count, 0);
  const residual = findings.reduce((a, b) => a + b.residual, 0);

  return (
    <div style={{ padding: '24px 28px 32px' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 22 }}>
        <div>
          <SectionLabel accent>Verification report</SectionLabel>
          <h1 style={{ fontFamily: 'var(--font-serif)', fontSize: 28, fontWeight: 400, letterSpacing: '-0.02em', marginTop: 6, lineHeight: 1.1 }}>
            Post-export sweep · <em style={{ color: 'var(--sienna)', fontStyle: 'italic' }}>3 documents</em>
          </h1>
          <div style={{ color: 'var(--ink-3)', fontSize: 12.5, marginTop: 6, maxWidth: 600 }}>
            Re-verification pass on the burned-in PDF text layer. Confirms no residual PHI in extractable content.
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Btn variant="secondary" size="md" icon={<Icon.Download style={{width:13,height:13}}/>}>Audit PDF</Btn>
          <Btn variant="dark" size="md" icon={<Icon.Lock style={{width:13,height:13}}/>}>Sign &amp; seal</Btn>
        </div>
      </div>

      {/* Summary banner */}
      <Card style={{ marginBottom: 18, padding: 0, overflow: 'hidden' }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr 1fr 1fr', borderBottom: '1px solid var(--border)' }}>
          {[
            { label: 'Overall status', val: residual === 0 ? 'PASS' : 'REVIEW', tone: residual === 0 ? 'var(--status-ready)' : 'var(--sienna)' },
            { label: 'Spans redacted', val: total.toLocaleString() },
            { label: 'Residual matches', val: residual, tone: residual > 0 ? 'var(--sienna)' : 'var(--status-ready)' },
            { label: 'Confidence avg', val: '96.4%' },
          ].map((s, i) => (
            <div key={i} style={{ padding: '20px 22px', borderRight: i < 3 ? '1px solid var(--border)' : 'none' }}>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: 9.5, color: 'var(--ink-4)', textTransform: 'uppercase', letterSpacing: '0.12em' }}>{s.label}</div>
              <div style={{ fontFamily: 'var(--font-serif)', fontSize: 32, fontWeight: 400, letterSpacing: '-0.025em', marginTop: 8, lineHeight: 1, color: s.tone || 'var(--ink)' }}>
                {s.val}
              </div>
            </div>
          ))}
        </div>

        {/* Re-verification methodology */}
        <div style={{ padding: '14px 22px', background: 'var(--surface-2)', display: 'flex', alignItems: 'center', gap: 18, fontSize: 11, color: 'var(--ink-3)', fontFamily: 'var(--font-mono)' }}>
          <span>
            <Icon.Cpu style={{width:11,height:11,verticalAlign:-1,marginRight:4}}/>
            llama-3.1-8b-instruct · sha 7c4a…b3f1
          </span>
          <span>·</span>
          <span>HIPAA Safe Harbor · 18 identifier categories</span>
          <span>·</span>
          <span>PHIPA aligned</span>
          <span>·</span>
          <span style={{ marginLeft: 'auto' }}>run 14 May 2026 · 11:42 AM EDT</span>
        </div>
      </Card>

      {/* Two-column: per-type breakdown + audit log */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.2fr', gap: 14 }}>
        <Card pad={0}>
          <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)' }}>
            <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: 16, fontWeight: 500 }}>By PHI category</h3>
            <div style={{ fontSize: 11, color: 'var(--ink-3)', marginTop: 2 }}>Detected and re-scanned across all 3 documents</div>
          </div>
          <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
            {findings.map((f, i) => {
              const phiKey = f.type.toLowerCase().replace(/_/g, '');
              const phiMap = {
                patientname: 'phi-name', mrn: 'phi-mrn', dateofbirth: 'phi-dob',
                providername: 'phi-provider', organization: 'phi-org', date: 'phi-date', contextclue: 'phi-name',
              };
              const color = `var(--${phiMap[phiKey] || 'sienna'})`;
              const pct = (f.count / total) * 100;
              return (
                <div key={i}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ width: 6, height: 6, borderRadius: 2, background: color }} />
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--ink-2)', letterSpacing: '0.02em' }}>{f.type}</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      {f.residual > 0 && <Pill tone="error">{f.residual} residual</Pill>}
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, color: 'var(--ink)', minWidth: 40, textAlign: 'right' }}>{f.count}</span>
                    </div>
                  </div>
                  <div style={{ height: 4, background: 'var(--bg-canvas)', borderRadius: 100, overflow: 'hidden' }}>
                    <div style={{ width: `${pct}%`, height: '100%', background: color, opacity: 0.85, borderRadius: 100 }}/>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        <Card pad={0}>
          <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: 16, fontWeight: 500 }}>Audit log</h3>
            <Pill tone="info">JSONL · 12.3 KB</Pill>
          </div>
          <div className="scroll" style={{ maxHeight: 320, overflow: 'auto', fontFamily: 'var(--font-mono)', fontSize: 10.5, color: 'var(--ink-3)', padding: '12px 18px', lineHeight: 1.85 }}>
            <Log time="11:42:01" tag="ok" line="batch start · profile=oral_path_report v3 · docs=3"/>
            <Log time="11:42:02" tag="ok" line="bagni_axelle.pdf · loaded · pages=2 · chars=1947"/>
            <Log time="11:42:04" tag="ok" line="bagni_axelle.pdf · 12 spans · avg conf 97.2%"/>
            <Log time="11:42:07" tag="ok" line="bagni_axelle.pdf · burned · 12 redactions"/>
            <Log time="11:42:08" tag="ok" line="bagni_axelle.pdf · re-verify · residual=0"/>
            <Log time="11:42:11" tag="ok" line="thompson_referral.docx · 8 spans · avg conf 96.0%"/>
            <Log time="11:42:13" tag="ok" line="thompson_referral.docx · re-verify · residual=0"/>
            <Log time="11:42:18" tag="warn" line="discharge_2024.pdf · low-conf span at p.4 char 1820–1854"/>
            <Log time="11:42:20" tag="ok" line="discharge_2024.pdf · 21 spans · avg conf 95.4%"/>
            <Log time="11:42:23" tag="ok" line="discharge_2024.pdf · re-verify · residual=0"/>
            <Log time="11:42:24" tag="ok" line="batch end · 41 spans redacted · 4 flagged for review"/>
            <Log time="11:42:25" tag="ok" line="audit packet signed · ed25519:b3f1a2…9c4d"/>
          </div>
        </Card>
      </div>
    </div>
  );
}

const Log = ({ time, tag, line }) => {
  const tagColors = { ok: 'var(--status-ready)', warn: 'var(--status-analyzing)', err: 'var(--status-error)' };
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '60px 30px 1fr', gap: 6, marginBottom: 4 }}>
      <span style={{ color: 'var(--ink-4)' }}>{time}</span>
      <span style={{ color: tagColors[tag], textTransform: 'uppercase', fontSize: 9.5, fontWeight: 600, letterSpacing: '0.08em' }}>{tag}</span>
      <span>{line}</span>
    </div>
  );
};

// ─────────── PROFILE DETAIL ───────────
function ScreenProfile({ goto }) {
  return (
    <div style={{ padding: '24px 28px 32px' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 22 }}>
        <div>
          <SectionLabel accent>Profile · v3 · last updated 2 days ago</SectionLabel>
          <h1 style={{ fontFamily: 'var(--font-serif)', fontSize: 28, fontWeight: 400, letterSpacing: '-0.02em', marginTop: 6, lineHeight: 1.1 }}>
            Oral Pathology Report
          </h1>
          <div style={{ color: 'var(--ink-3)', fontSize: 12.5, marginTop: 6, maxWidth: 600 }}>
            Learned from <em style={{ fontFamily: 'var(--font-serif)' }}>oral_path_consult_axelle.pdf</em> on March 8 · refined by 847 redactions.
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Btn variant="secondary" size="md" icon={<Icon.Eye style={{width:13,height:13}}/>}>Preview rules</Btn>
          <Btn variant="primary" size="md" icon={<Icon.Play style={{width:11,height:11}}/>} onClick={() => goto('batch')}>Run batch</Btn>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 1, background: 'var(--border-2)', border: '1px solid var(--border-2)', borderRadius: 14, overflow: 'hidden', marginBottom: 18 }}>
        {[
          { label: 'Docs processed', val: '847' },
          { label: 'PHI spans redacted', val: '14,318' },
          { label: 'Manual review rate', val: '2.1%' },
        ].map((s, i) => (
          <div key={i} style={{ background: 'var(--surface)', padding: '20px 22px' }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 9.5, color: 'var(--ink-4)', textTransform: 'uppercase', letterSpacing: '0.12em' }}>{s.label}</div>
            <div style={{ fontFamily: 'var(--font-serif)', fontSize: 32, fontWeight: 400, letterSpacing: '-0.025em', marginTop: 8, lineHeight: 1 }}>{s.val}</div>
          </div>
        ))}
      </div>

      {/* Drift chart */}
      <Card pad={20} style={{ marginBottom: 18 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <div>
            <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: 16, fontWeight: 500 }}>Profile match · last 90 days</h3>
            <div style={{ fontSize: 11, color: 'var(--ink-3)', marginTop: 2 }}>Watching for template drift in incoming documents</div>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <Pill tone="neutral">7d</Pill>
            <Pill tone="accent">30d</Pill>
            <Pill tone="neutral">90d</Pill>
          </div>
        </div>
        <DriftChart />
      </Card>

      <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr', gap: 14 }}>
        <Card>
          <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: 16, fontWeight: 500, marginBottom: 12 }}>Anchor patterns</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {[
              { sel: 'Patient Name:', loc: 'header · field label', conf: 99 },
              { sel: 'MRN[-#]?[0-9]{4}[-_]?[0-9]{4,5}', loc: 'regex · MRN block', conf: 98 },
              { sel: 'DOB:|Date of Birth:', loc: 'header · field label', conf: 98 },
              { sel: 'Referring Clinician:', loc: 'header · provider', conf: 96 },
              { sel: '[Dd]r\\. [A-Z][a-z]+ [A-Z][a-z]+', loc: 'narrative · provider', conf: 89 },
            ].map((a, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 10px', background: 'var(--bg-canvas)', borderRadius: 8 }}>
                <code style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--ink)', background: 'var(--paper)', padding: '2px 6px', borderRadius: 3, border: '1px solid var(--border-2)' }}>{a.sel}</code>
                <span style={{ fontSize: 11, color: 'var(--ink-3)', flex: 1 }}>{a.loc}</span>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--status-ready)' }}>{a.conf}%</span>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: 16, fontWeight: 500, marginBottom: 12 }}>PHI categories</h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {[
              ['PATIENT_NAME','phi-name'],['DATE_OF_BIRTH','phi-dob'],['MRN','phi-mrn'],
              ['PROVIDER_NAME','phi-provider'],['ORGANIZATION','phi-org'],['DATE','phi-date'],
              ['DIAGNOSIS_CODE','phi-name'],['ADDRESS','phi-org'],['PHONE','phi-mrn'],
            ].map(([n, c]) => (
              <span key={n} style={{
                background: phiSoft(c), color: `var(--${c})`,
                fontFamily: 'var(--font-mono)', fontSize: 10.5, fontWeight: 500,
                padding: '4px 10px', borderRadius: 4, letterSpacing: '0.02em',
              }}>{n}</span>
            ))}
          </div>

          <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 9.5, color: 'var(--ink-4)', textTransform: 'uppercase', letterSpacing: '0.12em', marginBottom: 8 }}>Disposition</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <DispItem label="Burn (true redaction)" pct={68} />
              <DispItem label="Pseudonymize (consistent token)" pct={22} />
              <DispItem label="Date-shift (±30 days)" pct={10} />
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}

const DispItem = ({ label, pct }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
    <span style={{ flex: 1, fontSize: 11.5, color: 'var(--ink-2)' }}>{label}</span>
    <div style={{ width: 80, height: 4, background: 'var(--bg-canvas)', borderRadius: 100, overflow: 'hidden' }}>
      <div style={{ width: `${pct}%`, height: '100%', background: 'var(--sienna)', borderRadius: 100 }}/>
    </div>
    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5, color: 'var(--ink-3)', minWidth: 32, textAlign: 'right' }}>{pct}%</span>
  </div>
);

function DriftChart() {
  // Generate plausible drift values
  const points = [97.2, 97.5, 97.1, 97.0, 96.8, 97.3, 97.1, 96.9, 96.4, 96.2, 95.8, 95.6, 95.9, 95.4, 95.1];
  const w = 800, h = 130;
  const min = 94, max = 99;
  const x = (i) => (i / (points.length - 1)) * w;
  const y = (v) => h - ((v - min) / (max - min)) * h;
  const path = points.map((v, i) => `${i === 0 ? 'M' : 'L'} ${x(i)} ${y(v)}`).join(' ');
  const fill = path + ` L ${w} ${h} L 0 ${h} Z`;

  return (
    <div style={{ position: 'relative' }}>
      <svg viewBox={`0 0 ${w} ${h+24}`} style={{ width: '100%', height: 160, overflow: 'visible' }}>
        <defs>
          <linearGradient id="dg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--sienna)" stopOpacity="0.25"/>
            <stop offset="100%" stopColor="var(--sienna)" stopOpacity="0"/>
          </linearGradient>
        </defs>
        {/* gridlines */}
        {[0, 0.5, 1].map((g, i) => (
          <line key={i} x1="0" y1={g*h} x2={w} y2={g*h} stroke="var(--border-2)" strokeDasharray="2 4" strokeWidth="1"/>
        ))}
        {/* threshold line */}
        <line x1="0" y1={y(95)} x2={w} y2={y(95)} stroke="var(--status-error)" strokeDasharray="4 4" strokeWidth="1" opacity="0.5"/>
        <text x={w-8} y={y(95)-4} textAnchor="end" fontSize="10" fill="var(--status-error)" fontFamily="var(--font-mono)">threshold 95%</text>
        <path d={fill} fill="url(#dg)"/>
        <path d={path} fill="none" stroke="var(--sienna)" strokeWidth="1.6"/>
        {points.map((v, i) => (
          <circle key={i} cx={x(i)} cy={y(v)} r={i === points.length-1 ? 4 : 2.5} fill={i === points.length-1 ? 'var(--sienna)' : 'var(--paper)'} stroke="var(--sienna)" strokeWidth="1.5"/>
        ))}
        {/* x labels */}
        {[0, 7, 14].map(i => (
          <text key={i} x={x(i)} y={h+18} fontSize="9.5" fill="var(--ink-4)" fontFamily="var(--font-mono)">{['90d ago','45d ago','today'][[0,7,14].indexOf(i)]}</text>
        ))}
      </svg>
    </div>
  );
}

// ─────────── SETTINGS ───────────
function ScreenSettings({ goto }) {
  return (
    <div style={{ padding: '24px 28px 32px', maxWidth: 820 }}>
      <SectionLabel accent>Settings</SectionLabel>
      <h1 style={{ fontFamily: 'var(--font-serif)', fontSize: 28, fontWeight: 400, letterSpacing: '-0.02em', marginTop: 6, lineHeight: 1.1, marginBottom: 22 }}>
        Local model &amp; behavior
      </h1>

      <Card style={{ marginBottom: 12 }}>
        <SettingRow
          label="Local inference engine"
          desc="All processing runs on this device. Choose between MLX-optimized for Apple Silicon or llama.cpp universal binary."
          control={
            <div style={{ display: 'flex', gap: 6 }}>
              {['MLX', 'llama.cpp', 'Ollama'].map((o, i) => (
                <button key={o} style={{
                  padding: '5px 12px', borderRadius: 6, fontSize: 11.5, cursor: 'pointer',
                  background: i === 0 ? 'var(--chrome)' : 'var(--surface)',
                  color: i === 0 ? 'var(--paper)' : 'var(--ink-2)',
                  border: i === 0 ? '1px solid var(--chrome)' : '1px solid var(--border-2)',
                  fontFamily: 'var(--font-display)', fontWeight: 500,
                }}>{o}</button>
              ))}
            </div>
          }
        />
        <SettingRow
          label="Model"
          desc="Larger models catch more nuanced PHI but are slower."
          control={
            <select style={{
              padding: '5px 28px 5px 10px', borderRadius: 6, fontSize: 11.5,
              background: 'var(--surface)', border: '1px solid var(--border-2)',
              fontFamily: 'var(--font-display)', color: 'var(--ink)', cursor: 'pointer',
              appearance: 'none', WebkitAppearance: 'none',
              backgroundImage: 'url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'10\' height=\'10\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'%236b645b\' stroke-width=\'2.5\'%3E%3Cpath d=\'M6 9l6 6 6-6\'/%3E%3C/svg%3E")',
              backgroundRepeat: 'no-repeat', backgroundPosition: 'right 8px center',
            }}>
              <option>llama-3.1-8b-instruct · 4.6 GB</option>
              <option>qwen2.5-7b-instruct · 4.2 GB</option>
              <option>medllama-7b · 4.0 GB</option>
            </select>
          }
        />
        <SettingRow
          label="Review threshold"
          desc="Spans below this confidence are flagged for human review."
          control={
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, width: 220 }}>
              <input type="range" min="50" max="99" defaultValue="75" style={{ flex: 1, accentColor: 'var(--sienna)' }}/>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, minWidth: 30, textAlign: 'right' }}>75%</span>
            </div>
          }
          last
        />
      </Card>

      <Card style={{ marginBottom: 12 }}>
        <SettingRow
          label="Network access"
          desc="PhiShield operates fully offline. Disable to guarantee airgap."
          control={<Toggle on={false} label="Disabled" />}
        />
        <SettingRow
          label="Telemetry"
          desc="Anonymous app-health pings. Never includes document content."
          control={<Toggle on={false} label="Off" />}
        />
        <SettingRow
          label="Audit log retention"
          desc="Cryptographically signed audit packets remain on this device."
          control={<span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--ink-2)' }}>365 days · 12 MB used</span>}
          last
        />
      </Card>

      <Card>
        <SettingRow
          label="Workspace location"
          desc="Files, profiles, and audit logs are stored here."
          control={<code style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--ink-2)', background: 'var(--bg-canvas)', padding: '4px 10px', borderRadius: 4 }}>~/Library/PhiShield/</code>}
        />
        <SettingRow
          label="Reset learned profiles"
          desc="Removes all profile rules. Documents remain untouched."
          control={<Btn variant="secondary" size="sm">Reset all</Btn>}
          last
        />
      </Card>
    </div>
  );
}

const SettingRow = ({ label, desc, control, last }) => (
  <div style={{
    display: 'grid', gridTemplateColumns: '1fr auto', gap: 24, alignItems: 'center',
    padding: '16px 4px', borderBottom: last ? 'none' : '1px solid var(--border)',
  }}>
    <div>
      <div style={{ fontWeight: 600, fontSize: 13, color: 'var(--ink)' }}>{label}</div>
      <div style={{ fontSize: 11.5, color: 'var(--ink-3)', marginTop: 3, maxWidth: 440 }}>{desc}</div>
    </div>
    <div>{control}</div>
  </div>
);

const Toggle = ({ on, label }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
    <div style={{
      width: 32, height: 18, borderRadius: 100,
      background: on ? 'var(--sienna)' : 'var(--bg-canvas)',
      border: '1px solid var(--border-2)',
      position: 'relative', transition: 'background 0.2s',
    }}>
      <div style={{
        width: 14, height: 14, borderRadius: '50%',
        background: 'var(--paper)', position: 'absolute',
        top: 1, left: on ? 16 : 1, transition: 'left 0.2s',
        boxShadow: '0 1px 2px rgba(0,0,0,0.2)',
      }} />
    </div>
    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--ink-3)' }}>{label}</span>
  </div>
);

window.ScreenBatch = ScreenBatch;
window.ScreenVerify = ScreenVerify;
window.ScreenProfile = ScreenProfile;
window.ScreenSettings = ScreenSettings;
