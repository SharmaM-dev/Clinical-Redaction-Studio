import { useEffect, useMemo, useState } from "react";
import type { MouseEvent, ReactNode } from "react";
import {
  AlertTriangle,
  Check,
  FilePlus2,
  FolderOpen,
  ListChecks,
  Loader2,
  LockKeyhole,
  Save,
  Search,
  Settings,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react";
import { api, API_BASE } from "./lib/api";
import { percent } from "./lib/utils";
import { Badge } from "./components/Badge";
import { Button } from "./components/Button";
import { Panel } from "./components/Panel";
import type {
  CandidateStatus,
  DocumentSummary,
  RedactionCandidate,
  RedactionPreviewResponse,
  RedactionCategory,
  RedactionProfile,
  ReviewPayloadItem,
  VerificationResult,
} from "./types/api";
import { CATEGORIES as CATEGORY_OPTIONS } from "./types/api";

type Screen = "home" | "upload" | "review" | "profile" | "batch" | "report" | "settings";
type StatusText = "idle" | "uploaded" | "parsing" | "analyzing" | "ready for review" | "error";

const statusTone: Record<string, "neutral" | "green" | "amber" | "red" | "blue"> = {
  uploaded: "blue",
  parsing: "amber",
  analyzing: "amber",
  ready_for_review: "green",
  redacted: "green",
  error: "red",
};

export default function App() {
  const [screen, setScreen] = useState<Screen>("home");
  const [recentDocuments, setRecentDocuments] = useState<DocumentSummary[]>([]);
  const [profiles, setProfiles] = useState<RedactionProfile[]>([]);
  const [documentId, setDocumentId] = useState<string | null>(null);
  const [filename, setFilename] = useState("");
  const [fileType, setFileType] = useState("");
  const [parsedText, setParsedText] = useState("");
  const [status, setStatus] = useState<StatusText>("idle");
  const [candidates, setCandidates] = useState<RedactionCandidate[]>([]);
  const [selectedCandidateIds, setSelectedCandidateIds] = useState<Set<string>>(new Set());
  const [warnings, setWarnings] = useState<string[]>([]);
  const [activeProfile, setActiveProfile] = useState<RedactionProfile | null>(null);
  const [verification, setVerification] = useState<VerificationResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void refreshHomeData();
  }, []);

  async function refreshHomeData() {
    const [docs, loadedProfiles] = await Promise.all([api.listDocuments().catch(() => []), api.listProfiles().catch(() => [])]);
    setRecentDocuments(docs);
    setProfiles(loadedProfiles);
  }

  async function handleFile(file: File) {
    setBusy(true);
    setError(null);
    setWarnings([]);
    setStatus("uploaded");
    try {
      const uploadResult = await api.uploadDocument(file);
      setDocumentId(uploadResult.document_id);
      setFilename(uploadResult.filename);
      setFileType(uploadResult.file_type.toUpperCase());
      setParsedText("");
      setStatus("uploaded");
      setScreen("upload");
      await refreshHomeData();
    } catch (err) {
      setStatus("error");
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  }

  async function analyzeCurrentDocument() {
    if (!documentId) return;
    setBusy(true);
    setError(null);
    try {
      setStatus("parsing");
      const parsed = await api.parseDocument(documentId);
      setParsedText(parsed.text);
      setStatus("analyzing");
      const result = await api.analyzeDocument(documentId);
      setCandidates(result.candidates);
      setWarnings(result.warnings);
      setStatus("ready for review");
      setScreen("review");
      await refreshHomeData();
    } catch (err) {
      setStatus("error");
      setError(err instanceof Error ? err.message : "Analysis failed");
    } finally {
      setBusy(false);
    }
  }

  function updateCandidate(id: string, patch: Partial<RedactionCandidate>) {
    setCandidates((items) => items.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }

  function markCandidate(id: string, statusValue: CandidateStatus) {
    updateCandidate(id, { status: statusValue });
  }

  function acceptAllHighConfidence() {
    setCandidates((items) => items.map((item) => (item.confidence >= 0.85 ? { ...item, status: "accepted" } : item)));
  }

  function rejectSelected() {
    setCandidates((items) => items.map((item) => (selectedCandidateIds.has(item.id) ? { ...item, status: "rejected" } : item)));
    setSelectedCandidateIds(new Set());
  }

  async function saveReview() {
    if (!documentId) return;
    setBusy(true);
    setError(null);
    try {
      const reviews: ReviewPayloadItem[] = candidates
        .filter((candidate) => candidate.status !== "pending")
        .map((candidate) => ({
          candidate_id: candidate.source === "user" ? undefined : candidate.id,
          exact_text: candidate.exact_text,
          category: candidate.category,
          page_number: candidate.page_number,
          bbox: candidate.bbox,
          start_char: candidate.start_char,
          end_char: candidate.end_char,
          status: candidate.status,
          action: candidate.status === "rejected" ? "keep" : "redact",
          replacement_text: candidate.replacement_text || "[REDACTED]",
          reviewer_note: "",
        }));
      await api.saveReview(documentId, reviews);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save review");
    } finally {
      setBusy(false);
    }
  }

  async function createProfile() {
    if (!documentId) return;
    await saveReview();
    setBusy(true);
    setError(null);
    try {
      const result = await api.createProfile(documentId);
      setActiveProfile(result.profile);
      setWarnings(result.warnings);
      setScreen("profile");
      await refreshHomeData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create profile");
    } finally {
      setBusy(false);
    }
  }

  async function exportRedactedPdf() {
    if (!documentId) return;
    await saveReview();
    setBusy(true);
    setError(null);
    try {
      const result = await api.exportPdf(documentId);
      setVerification(result);
      setScreen("report");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not export PDF");
    } finally {
      setBusy(false);
    }
  }

  const acceptedCount = useMemo(() => candidates.filter((item) => item.status === "accepted" || item.status === "edited").length, [candidates]);

  return (
    <div className="min-h-screen bg-[#eef2f5] text-foreground">
      <header className="border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1480px] items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-950 text-white">
              <LockKeyhole size={18} />
            </div>
            <div>
              <h1 className="text-xl font-semibold tracking-normal">Clinical Redaction Studio</h1>
              <p className="mt-0.5 text-sm text-slate-600">Local assisted de-identification with review-first export.</p>
            </div>
          </div>
          <Badge tone="green">Local only</Badge>
        </div>
      </header>

      <div className={`mx-auto grid max-w-[1480px] gap-5 px-5 py-5 ${screen === "review" ? "grid-cols-[64px_1fr]" : "grid-cols-[250px_1fr]"}`}>
        <nav className="group sticky top-5 h-[calc(100vh-40px)] overflow-hidden rounded-xl border border-slate-800 bg-slate-950 p-3 text-white shadow-xl shadow-slate-200 transition-all duration-200 hover:w-[250px]">
          <div className={`mb-3 px-2 py-2 text-xs font-medium uppercase tracking-[0.18em] text-slate-400 ${screen === "review" ? "opacity-0 group-hover:opacity-100" : ""}`}>Workspace</div>
          <NavButton screen="home" active={screen === "home"} setScreen={setScreen} icon={<FolderOpen size={16} />} label="Home" />
          <NavButton screen="upload" active={screen === "upload"} setScreen={setScreen} icon={<Upload size={16} />} label="Upload Sample" />
          <NavButton screen="review" active={screen === "review"} setScreen={setScreen} icon={<ListChecks size={16} />} label="Review Highlights" />
          <NavButton screen="profile" active={screen === "profile"} setScreen={setScreen} icon={<ShieldCheck size={16} />} label="Create Profile" />
          <NavButton screen="batch" active={screen === "batch"} setScreen={setScreen} icon={<FilePlus2 size={16} />} label="Batch Redaction" />
          <NavButton screen="report" active={screen === "report"} setScreen={setScreen} icon={<Search size={16} />} label="Verification Report" />
          <NavButton screen="settings" active={screen === "settings"} setScreen={setScreen} icon={<Settings size={16} />} label="Settings" />
        </nav>

        <main className="min-w-0 space-y-4">
          {error && (
            <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
              <AlertTriangle size={16} className="mt-0.5" />
              <span>{error}</span>
            </div>
          )}
          {warnings.length > 0 && (
            <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              {warnings.slice(0, 3).map((warning) => (
                <div key={warning}>{warning}</div>
              ))}
            </div>
          )}

          {screen === "home" && (
            <HomeScreen
              recentDocuments={recentDocuments}
              profiles={profiles}
              setScreen={setScreen}
              setDocumentId={setDocumentId}
              setFilename={setFilename}
              setParsedText={setParsedText}
              setCandidates={setCandidates}
            />
          )}
          {screen === "upload" && (
            <UploadScreen
              filename={filename}
              fileType={fileType}
              status={status}
              busy={busy}
              onFile={handleFile}
              onAnalyze={analyzeCurrentDocument}
              canAnalyze={Boolean(documentId)}
            />
          )}
          {screen === "review" && (
            <ReviewScreen
              documentId={documentId}
              filename={filename}
              parsedText={parsedText}
              candidates={candidates}
              selectedCandidateIds={selectedCandidateIds}
              setSelectedCandidateIds={setSelectedCandidateIds}
              updateCandidate={updateCandidate}
              markCandidate={markCandidate}
              acceptAllHighConfidence={acceptAllHighConfidence}
              rejectSelected={rejectSelected}
              saveReview={saveReview}
              createProfile={createProfile}
              exportRedactedPdf={exportRedactedPdf}
              addManualCandidate={(candidate) => setCandidates((items) => [candidate, ...items])}
              busy={busy}
              acceptedCount={acceptedCount}
            />
          )}
          {screen === "profile" && <ProfileScreen profile={activeProfile} profiles={profiles} />}
          {screen === "batch" && <BatchScreen profiles={profiles} />}
          {screen === "report" && <ReportScreen verification={verification} />}
          {screen === "settings" && <SettingsScreen />}
        </main>
      </div>
    </div>
  );
}

function NavButton({
  screen,
  active,
  setScreen,
  icon,
  label,
}: {
  screen: Screen;
  active: boolean;
  setScreen: (screen: Screen) => void;
  icon: ReactNode;
  label: string;
}) {
  return (
    <button
      onClick={() => setScreen(screen)}
      className={`flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm ${
        active ? "bg-white text-slate-950 shadow-sm" : "text-slate-300 hover:bg-slate-900 hover:text-white"
      }`}
      title={label}
    >
      <span className="shrink-0">{icon}</span>
      <span className="whitespace-nowrap">{label}</span>
    </button>
  );
}

function SafetyBanner() {
  return (
    <div className="rounded-md border border-border bg-white px-4 py-3 text-sm text-slate-700 shadow-panel">
      Automated de-identification can miss identifiers. Treat all findings as candidate redactions until reviewed.
    </div>
  );
}

function HomeScreen({
  recentDocuments,
  profiles,
  setScreen,
  setDocumentId,
  setFilename,
  setParsedText,
  setCandidates,
}: {
  recentDocuments: DocumentSummary[];
  profiles: RedactionProfile[];
  setScreen: (screen: Screen) => void;
  setDocumentId: (id: string) => void;
  setFilename: (name: string) => void;
  setParsedText: (text: string) => void;
  setCandidates: (items: RedactionCandidate[]) => void;
}) {
  return (
    <div className="space-y-4">
      <Panel className="p-4">
        <div className="grid grid-cols-4 gap-3">
          <Button variant="primary" onClick={() => setScreen("upload")}>
            <FilePlus2 size={16} /> Create New Profile
          </Button>
          <Button onClick={() => setScreen("profile")}>
            <ShieldCheck size={16} /> Use Existing Profile
          </Button>
          <Button onClick={() => setScreen("batch")}>
            <Upload size={16} /> Batch Redact Documents
          </Button>
          <Button onClick={() => setScreen("settings")}>
            <Settings size={16} /> Settings
          </Button>
        </div>
      </Panel>

      <div className="grid grid-cols-2 gap-4">
        <Panel>
          <div className="border-b border-border px-4 py-3 font-medium">Recent Profiles</div>
          <div className="divide-y divide-border">
            {profiles.length === 0 && <div className="px-4 py-6 text-sm text-slate-500">No profiles saved yet.</div>}
            {profiles.slice(0, 6).map((profile) => (
              <div key={profile.id} className="px-4 py-3">
                <div className="font-medium">{profile.name}</div>
                <div className="text-sm text-slate-500">{profile.document_type}</div>
              </div>
            ))}
          </div>
        </Panel>

        <Panel>
          <div className="border-b border-border px-4 py-3 font-medium">Recent Documents</div>
          <div className="divide-y divide-border">
            {recentDocuments.length === 0 && <div className="px-4 py-6 text-sm text-slate-500">No sample documents uploaded yet.</div>}
            {recentDocuments.slice(0, 6).map((document) => (
              <button
                key={document.id}
                className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-slate-50"
                onClick={async () => {
                  setDocumentId(document.id);
                  setFilename(document.filename);
                  setParsedText("");
                  setCandidates([]);
                  setScreen("review");
                  const [documentResponse, loadedCandidates] = await Promise.all([
                    api.getDocument(document.id).catch(() => null),
                    api.listCandidates(document.id).catch(() => []),
                  ]);
                  setParsedText(documentResponse?.parsed?.text ?? "");
                  setCandidates(loadedCandidates);
                }}
              >
                <span>
                  <span className="block font-medium">{document.filename}</span>
                  <span className="text-sm text-slate-500">{document.file_type.toUpperCase()}</span>
                </span>
                <Badge tone={statusTone[document.status] ?? "neutral"}>{document.status.replace(/_/g, " ")}</Badge>
              </button>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}

function UploadScreen({
  filename,
  fileType,
  status,
  busy,
  canAnalyze,
  onFile,
  onAnalyze,
}: {
  filename: string;
  fileType: string;
  status: StatusText;
  busy: boolean;
  canAnalyze: boolean;
  onFile: (file: File) => void;
  onAnalyze: () => void;
}) {
  return (
    <Panel className="p-5">
      <div
        className="flex min-h-[280px] flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 px-6"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          const file = event.dataTransfer.files.item(0);
          if (file) void onFile(file);
        }}
      >
        <Upload size={36} className="text-slate-500" />
        <div className="mt-4 text-lg font-medium">Drop a representative clinical PDF or DOCX</div>
        <label className="mt-4 inline-flex cursor-pointer items-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-white">
          Choose File
          <input
            type="file"
            accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void onFile(file);
            }}
          />
        </label>
      </div>

      <div className="mt-4 flex items-center justify-between">
        <div className="space-y-1">
          <div className="text-sm text-slate-500">Selected file</div>
          <div className="font-medium">{filename || "None"}</div>
          {fileType && <Badge tone="blue">{fileType}</Badge>}
        </div>
        <div className="flex items-center gap-3">
          <Badge tone={status === "error" ? "red" : status === "ready for review" ? "green" : status === "idle" ? "neutral" : "amber"}>{status}</Badge>
          <Button variant="primary" disabled={!canAnalyze || busy} onClick={onAnalyze}>
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
            Analyze with Local LLM
          </Button>
        </div>
      </div>
    </Panel>
  );
}

function ReviewScreen({
  documentId,
  filename,
  parsedText,
  candidates,
  selectedCandidateIds,
  setSelectedCandidateIds,
  updateCandidate,
  markCandidate,
  acceptAllHighConfidence,
  rejectSelected,
  saveReview,
  createProfile,
  exportRedactedPdf,
  addManualCandidate,
  busy,
  acceptedCount,
}: {
  documentId: string | null;
  filename: string;
  parsedText: string;
  candidates: RedactionCandidate[];
  selectedCandidateIds: Set<string>;
  setSelectedCandidateIds: (ids: Set<string>) => void;
  updateCandidate: (id: string, patch: Partial<RedactionCandidate>) => void;
  markCandidate: (id: string, status: CandidateStatus) => void;
  acceptAllHighConfidence: () => void;
  rejectSelected: () => void;
  saveReview: () => void;
  createProfile: () => void;
  exportRedactedPdf: () => void;
  addManualCandidate: (candidate: RedactionCandidate) => void;
  busy: boolean;
  acceptedCount: number;
}) {
  const [manualText, setManualText] = useState("");
  const [manualCategory, setManualCategory] = useState<RedactionCategory>("UNKNOWN");
  const [manualPage, setManualPage] = useState("");
  const canAddManual = manualText.trim().length > 0;
  const acceptedCandidates = useMemo(() => candidates.filter(isAcceptedCandidate), [candidates]);
  const pendingCount = candidates.filter((candidate) => candidate.status === "pending").length;
  const rejectedCount = candidates.filter((candidate) => candidate.status === "rejected").length;
  const unresolvedMatches = acceptedCandidates.filter((candidate) => candidateNeedsMappingAttention(parsedText, candidate));
  const [pdfPreview, setPdfPreview] = useState<RedactionPreviewResponse | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);

  useEffect(() => {
    if (!documentId) {
      setPdfPreview(null);
      return;
    }

    const timer = window.setTimeout(() => {
      setPreviewBusy(true);
      api
        .previewRedactions(documentId, candidatesToReviewPayload(acceptedCandidates))
        .then(setPdfPreview)
        .catch(() => setPdfPreview(null))
        .finally(() => setPreviewBusy(false));
    }, 250);

    return () => window.clearTimeout(timer);
  }, [documentId, acceptedCandidates]);

  function addManualRedaction() {
    const exactText = manualText.trim();
    if (!exactText || !documentId) return;
    const id = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now());
    addManualCandidate({
      id: `user_${id}`,
      document_id: documentId,
      exact_text: exactText,
      normalized_text: exactText.toLowerCase().replace(/\s+/g, " "),
      category: manualCategory,
      confidence: 1,
      reason: "Added by reviewer",
      source: "user",
      page_number: manualPage ? Number(manualPage) : null,
      bbox: null,
      start_char: null,
      end_char: null,
      surrounding_context: "",
      status: "accepted",
      replacement_text: "[REDACTED]",
      created_at: new Date().toISOString(),
    });
    setManualText("");
    setManualCategory("UNKNOWN");
    setManualPage("");
  }

  function addAreaRedaction(pageNumber: number, bbox: [number, number, number, number]) {
    if (!documentId) return;
    const id = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now());
    addManualCandidate({
      id: `area_${id}`,
      document_id: documentId,
      exact_text: `Manual area redaction (page ${pageNumber})`,
      normalized_text: `manual area redaction page ${pageNumber}`,
      category: "UNKNOWN",
      confidence: 1,
      reason: "Drawn by reviewer on the PDF page",
      source: "user",
      page_number: pageNumber,
      bbox,
      start_char: null,
      end_char: null,
      surrounding_context: "",
      status: "accepted",
      replacement_text: "",
      created_at: new Date().toISOString(),
    });
  }

  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-panel">
      <div className="flex h-14 items-center justify-between border-b border-slate-200 px-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="truncate text-sm font-semibold text-slate-900">{filename || "No document selected"}</div>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">Redaction Preview</span>
          {unresolvedMatches.length > 0 && (
            <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-800">
              {unresolvedMatches.length} unmapped
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <CompactCount label="Accepted" value={acceptedCount} tone="green" />
          <CompactCount label="Pending" value={pendingCount} tone={pendingCount ? "amber" : "neutral"} />
          <CompactCount label="Rejected" value={rejectedCount} tone="neutral" />
          <Button onClick={saveReview} disabled={busy || candidates.length === 0}>
            <Save size={16} /> Save
          </Button>
          <Button onClick={exportRedactedPdf} disabled={busy || acceptedCount === 0} variant="primary">
            Export
          </Button>
        </div>
      </div>

      <div className="grid h-[calc(100vh-175px)] min-h-[640px] grid-cols-[minmax(0,1fr)_390px] overflow-hidden">
        <div className="min-h-0 overflow-auto bg-[#3b4149] p-5">
          {!documentId ? (
            <div className="flex h-full min-h-[560px] items-center justify-center rounded-lg border border-dashed border-slate-500 bg-slate-700 text-slate-200">
              Upload and analyze a PDF to begin redaction.
            </div>
          ) : (
            <LivePdfPreview documentId={documentId} preview={pdfPreview} previewBusy={previewBusy} onAddAreaRedaction={addAreaRedaction} />
          )}
        </div>

        <aside className="flex min-h-0 flex-col border-l border-white/50 bg-white/82 shadow-[-18px_0_40px_rgba(15,23,42,0.08)] backdrop-blur-xl">
          <div className="border-b border-white/60 px-4 py-4">
            <div className="text-lg font-semibold text-slate-900">Redaction Wizard</div>
            <div className="mt-1 text-sm text-slate-500">
              Found {candidates.length} suggestion{candidates.length === 1 ? "" : "s"}. Select what applies.
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Button onClick={acceptAllHighConfidence} disabled={busy || candidates.length === 0}>
                <Check size={16} /> Accept High
              </Button>
              <Button onClick={rejectSelected} disabled={busy || selectedCandidateIds.size === 0}>
                <X size={16} /> Reject Selected
              </Button>
            </div>
            {unresolvedMatches.length > 0 && (
              <div className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900">
                Some accepted suggestions are notes rather than extractable PDF spans. Draw a box on the page if they need a visible redaction.
              </div>
            )}
          </div>

          <div className="border-b border-white/60 px-4 py-3">
            <div className="mb-2 text-sm font-semibold">Add Missing PHI</div>
            <textarea
              value={manualText}
              onChange={(event) => setManualText(event.target.value)}
              className="h-16 w-full resize-none rounded-md border border-border bg-white px-2 py-1 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-teal-100"
              placeholder="Paste exact text, or drag on the PDF page"
            />
            <div className="mt-2 grid grid-cols-[1fr_72px] gap-2">
              <select
                value={manualCategory}
                onChange={(event) => setManualCategory(event.target.value as RedactionCategory)}
                className="min-w-0 rounded-md border border-border bg-white px-2 py-1 text-sm"
              >
                {CATEGORY_OPTIONS.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
              <input
                value={manualPage}
                onChange={(event) => setManualPage(event.target.value.replace(/\D/g, ""))}
                className="rounded-md border border-border bg-white px-2 py-1 text-sm"
                placeholder="Page"
              />
            </div>
            <Button className="mt-2 w-full" onClick={addManualRedaction} disabled={!canAddManual || !documentId}>
              <FilePlus2 size={16} /> Add Text Redaction
            </Button>
          </div>

          <div className="min-h-0 flex-1 divide-y divide-white/70 overflow-y-auto bg-white/40">
            {candidates.length === 0 && <div className="px-4 py-10 text-sm text-slate-500">No suggestions loaded.</div>}
            {candidates.map((candidate) => (
              <CandidateCard
                key={candidate.id}
                candidate={candidate}
                selected={selectedCandidateIds.has(candidate.id)}
                setSelected={(selected) => {
                  const next = new Set(selectedCandidateIds);
                  if (selected) next.add(candidate.id);
                  else next.delete(candidate.id);
                  setSelectedCandidateIds(next);
                }}
                updateCandidate={updateCandidate}
                markCandidate={markCandidate}
              />
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2 border-t border-white/70 bg-white/85 px-4 py-3 backdrop-blur">
            <Button variant="primary" onClick={createProfile} disabled={busy || acceptedCount === 0}>
              Create Profile
            </Button>
            <Button onClick={exportRedactedPdf} disabled={busy || acceptedCount === 0}>
              Export Redacted
            </Button>
          </div>
        </aside>
      </div>
    </section>
  );
}

function CompactCount({ label, value, tone }: { label: string; value: number; tone: "green" | "amber" | "neutral" }) {
  const tones = {
    green: "bg-emerald-50 text-emerald-800",
    amber: "bg-amber-50 text-amber-800",
    neutral: "bg-slate-100 text-slate-700",
  };
  return (
    <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${tones[tone]}`}>
      {label} {value}
    </span>
  );
}

function CandidateCard({
  candidate,
  selected,
  setSelected,
  updateCandidate,
  markCandidate,
}: {
  candidate: RedactionCandidate;
  selected: boolean;
  setSelected: (selected: boolean) => void;
  updateCandidate: (id: string, patch: Partial<RedactionCandidate>) => void;
  markCandidate: (id: string, status: CandidateStatus) => void;
}) {
  const accepted = isAcceptedCandidate(candidate);
  const statusToneValue = accepted ? "green" : candidate.status === "rejected" ? "red" : "neutral";
  const isAreaRedaction = Boolean(candidate.bbox && candidate.page_number && candidate.source === "user");
  const categoryStyle = categoryColor(candidate.category);
  return (
    <div className={`space-y-3 border-l-4 px-4 py-3 ${accepted ? "bg-white/80" : "bg-white/45"}`} style={{ borderLeftColor: categoryStyle.accent }}>
      <div className="flex items-start gap-3">
        <input type="checkbox" className="mt-2 accent-teal-600" checked={selected} onChange={(event) => setSelected(event.target.checked)} />
        <div className="min-w-0 flex-1">
          <input
            value={candidate.exact_text}
            readOnly={isAreaRedaction}
            onChange={(event) => updateCandidate(candidate.id, { exact_text: event.target.value, status: "edited" })}
            className={`w-full rounded-md border border-border px-2 py-1.5 text-sm font-medium outline-none focus:border-primary focus:ring-2 focus:ring-teal-100 ${
              isAreaRedaction ? "bg-slate-100 text-slate-600" : "bg-white"
            }`}
          />
          <div className="mt-2 flex flex-wrap gap-2">
            <Badge tone={candidate.source === "llm" ? "blue" : candidate.source === "user" ? "amber" : "green"}>{candidate.source}</Badge>
            <span className="inline-flex rounded px-2 py-0.5 text-xs font-medium" style={{ backgroundColor: categoryStyle.bg, color: categoryStyle.text }}>
              {candidate.category}
            </span>
            <Badge tone={candidate.confidence >= 0.85 ? "green" : candidate.confidence >= 0.75 ? "amber" : "red"}>{percent(candidate.confidence)}</Badge>
            {candidate.page_number && <Badge>page {candidate.page_number}</Badge>}
            {isAreaRedaction && <Badge tone="green">drawn area</Badge>}
            <Badge tone={statusToneValue}>{candidate.status}</Badge>
          </div>
        </div>
      </div>

      <select value={candidate.category} onChange={(event) => updateCandidate(candidate.id, { category: event.target.value as RedactionCategory, status: "edited" })} className="w-full rounded-md border border-border bg-white/90 px-2 py-1.5 text-sm">
        {CATEGORY_OPTIONS.map((category) => <option key={category} value={category}>{category}</option>)}
      </select>
      <div className="rounded-md bg-slate-50 px-2 py-1.5 text-xs leading-5 text-slate-600">{candidate.reason || candidate.surrounding_context || "Reviewer-added item"}</div>
      <div className="grid grid-cols-2 gap-2">
        <Button className="w-full" onClick={() => markCandidate(candidate.id, "accepted")}>
          <Check size={16} /> Redact
        </Button>
        <Button className="w-full" onClick={() => markCandidate(candidate.id, "rejected")}>
          <X size={16} /> Keep
        </Button>
      </div>
    </div>
  );
}

function LivePdfPreview({
  documentId,
  preview,
  previewBusy,
  onAddAreaRedaction,
}: {
  documentId: string;
  preview: RedactionPreviewResponse | null;
  previewBusy: boolean;
  onAddAreaRedaction: (pageNumber: number, bbox: [number, number, number, number]) => void;
}) {
  const [selection, setSelection] = useState<{
    pageNumber: number;
    startX: number;
    startY: number;
    currentX: number;
    currentY: number;
  } | null>(null);

  if (!preview) {
    return (
      <div className="flex min-h-[calc(100vh-250px)] items-center justify-center rounded-lg border border-dashed border-slate-500 bg-slate-700 text-slate-200">
        {previewBusy ? "Rendering redaction preview..." : "Accept a candidate to render redaction overlays."}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {preview.unmatched.length > 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {preview.unmatched.length} accepted item{preview.unmatched.length === 1 ? "" : "s"} could not be mapped to the PDF page. Draw a box on the page for any visible redaction you still need.
        </div>
      )}
      {preview.pages.map((page) => {
        const pageRedactions = preview.redactions.filter((redaction) => redaction.page_number === page.page_number);
        const activeSelection = selection?.pageNumber === page.page_number ? selection : null;
        const selectionBox = activeSelection ? normalizeSelection(activeSelection) : null;
        return (
          <div key={page.page_number} className="mx-auto max-w-[920px]">
            <div className="mb-2 flex items-center justify-between text-sm text-slate-600">
              <span className="font-medium">Page {page.page_number}</span>
              <span>{pageRedactions.length} redaction{pageRedactions.length === 1 ? "" : "s"}</span>
            </div>
            <div
              className="relative cursor-crosshair overflow-hidden rounded-sm bg-white shadow-xl ring-1 ring-slate-300"
              onMouseDown={(event) => {
                const point = pagePointFromMouse(event, page.width, page.height);
                setSelection({
                  pageNumber: page.page_number,
                  startX: point.x,
                  startY: point.y,
                  currentX: point.x,
                  currentY: point.y,
                });
              }}
              onMouseMove={(event) => {
                if (!selection || selection.pageNumber !== page.page_number) return;
                const point = pagePointFromMouse(event, page.width, page.height);
                setSelection({ ...selection, currentX: point.x, currentY: point.y });
              }}
              onMouseUp={(event) => {
                if (!selection || selection.pageNumber !== page.page_number) return;
                const point = pagePointFromMouse(event, page.width, page.height);
                const finalSelection = normalizeSelection({ ...selection, currentX: point.x, currentY: point.y });
                setSelection(null);
                if (finalSelection.width >= 4 && finalSelection.height >= 4) {
                  onAddAreaRedaction(page.page_number, [
                    finalSelection.x,
                    finalSelection.y,
                    finalSelection.x + finalSelection.width,
                    finalSelection.y + finalSelection.height,
                  ]);
                }
              }}
              onMouseLeave={() => setSelection(null)}
            >
              <img
                src={`${API_BASE}${page.image_url}?zoom=2`}
                alt={`PDF page ${page.page_number}`}
                className="block w-full select-none"
                draggable={false}
              />
              {pageRedactions.map((redaction, index) => {
                const [x0, y0, x1, y1] = redaction.rect;
                return (
                  <div
                    key={`${redaction.page_number}-${redaction.exact_text}-${index}`}
                    className="pointer-events-none absolute rounded-[2px] bg-black shadow-[0_0_0_1px_rgba(0,0,0,0.9)]"
                    title={`${redaction.category}: ${redaction.exact_text}`}
                    style={{
                      left: `${(x0 / page.width) * 100}%`,
                      top: `${(y0 / page.height) * 100}%`,
                      width: `${((x1 - x0) / page.width) * 100}%`,
                      height: `${((y1 - y0) / page.height) * 100}%`,
                    }}
                  />
                );
              })}
              {selectionBox && (
                <div
                  className="pointer-events-none absolute rounded-[2px] border-2 border-teal-400 bg-teal-400/25"
                  style={{
                    left: `${(selectionBox.x / page.width) * 100}%`,
                    top: `${(selectionBox.y / page.height) * 100}%`,
                    width: `${(selectionBox.width / page.width) * 100}%`,
                    height: `${(selectionBox.height / page.height) * 100}%`,
                  }}
                />
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function pagePointFromMouse(event: MouseEvent<HTMLDivElement>, pageWidth: number, pageHeight: number) {
  const rect = event.currentTarget.getBoundingClientRect();
  const x = Math.max(0, Math.min(pageWidth, ((event.clientX - rect.left) / rect.width) * pageWidth));
  const y = Math.max(0, Math.min(pageHeight, ((event.clientY - rect.top) / rect.height) * pageHeight));
  return { x, y };
}

function normalizeSelection(selection: { startX: number; startY: number; currentX: number; currentY: number }) {
  const x = Math.min(selection.startX, selection.currentX);
  const y = Math.min(selection.startY, selection.currentY);
  return {
    x,
    y,
    width: Math.abs(selection.currentX - selection.startX),
    height: Math.abs(selection.currentY - selection.startY),
  };
}

function isAcceptedCandidate(candidate: RedactionCandidate) {
  return candidate.status === "accepted" || candidate.status === "edited";
}

function candidateNeedsMappingAttention(text: string, candidate: RedactionCandidate) {
  if (candidate.bbox && candidate.page_number) return false;
  if (!text) return false;
  return !candidate.exact_text || !text.includes(candidate.exact_text);
}

function candidatesToReviewPayload(items: RedactionCandidate[]): ReviewPayloadItem[] {
  return items.map((candidate) => ({
    candidate_id: candidate.source === "user" ? undefined : candidate.id,
    exact_text: candidate.exact_text,
    category: candidate.category,
    page_number: candidate.page_number,
    bbox: candidate.bbox,
    start_char: candidate.start_char,
    end_char: candidate.end_char,
    status: candidate.status,
    action: candidate.status === "rejected" ? "keep" : "redact",
    replacement_text: candidate.replacement_text || "[REDACTED]",
    reviewer_note: "",
  }));
}

function categoryColor(category: RedactionCategory) {
  const groups: Record<string, { accent: string; bg: string; text: string }> = {
    PATIENT_NAME: { accent: "#6366f1", bg: "#eef2ff", text: "#3730a3" },
    PROVIDER_NAME: { accent: "#6366f1", bg: "#eef2ff", text: "#3730a3" },
    DATE_OF_BIRTH: { accent: "#f59e0b", bg: "#fef3c7", text: "#92400e" },
    DATE: { accent: "#f59e0b", bg: "#fef3c7", text: "#92400e" },
    PHONE: { accent: "#06b6d4", bg: "#cffafe", text: "#155e75" },
    EMAIL: { accent: "#06b6d4", bg: "#cffafe", text: "#155e75" },
    ADDRESS: { accent: "#10b981", bg: "#d1fae5", text: "#065f46" },
    LOCATION: { accent: "#10b981", bg: "#d1fae5", text: "#065f46" },
    MEDICAL_RECORD_NUMBER: { accent: "#ef4444", bg: "#fee2e2", text: "#991b1b" },
    HEALTH_CARD_NUMBER: { accent: "#ef4444", bg: "#fee2e2", text: "#991b1b" },
    ACCOUNT_NUMBER: { accent: "#ef4444", bg: "#fee2e2", text: "#991b1b" },
    DEVICE_IDENTIFIER: { accent: "#8b5cf6", bg: "#ede9fe", text: "#5b21b6" },
    INDIRECT_IDENTIFIER: { accent: "#ec4899", bg: "#fce7f3", text: "#9d174d" },
  };
  return groups[category] ?? { accent: "#64748b", bg: "#f1f5f9", text: "#334155" };
}

function ProfileScreen({ profile, profiles }: { profile: RedactionProfile | null; profiles: RedactionProfile[] }) {
  const displayed = profile ?? profiles[0] ?? null;
  return (
    <Panel className="p-5">
      {!displayed ? (
        <div className="text-sm text-slate-500">Create a profile from reviewed redactions to see learned rules.</div>
      ) : (
        <div className="space-y-5">
          <div className="flex items-start justify-between">
            <div>
              <div className="text-sm text-slate-500">Proposed profile name</div>
              <h2 className="text-2xl font-semibold">{displayed.name}</h2>
              <div className="mt-1 text-sm text-slate-600">Detected type: {displayed.document_type}</div>
            </div>
            <Button variant="primary">
              <Save size={16} /> Saved
            </Button>
          </div>
          <RuleBlock title="Learned Field Rules" value={displayed.field_rules_json} />
          <RuleBlock title="Learned Layout Rules" value={displayed.layout_rules_json} />
          <RuleBlock title="Semantic Rules" value={displayed.semantic_rules_json} />
          <RuleBlock title="Never Redact" value={displayed.never_redact_json} />
        </div>
      )}
    </Panel>
  );
}

function RuleBlock({ title, value }: { title: string; value: unknown }) {
  return (
    <div>
      <div className="mb-2 font-medium">{title}</div>
      <pre className="max-h-56 overflow-auto rounded-md bg-slate-950 p-3 text-xs text-slate-50">{JSON.stringify(value, null, 2)}</pre>
    </div>
  );
}

function BatchScreen({ profiles }: { profiles: RedactionProfile[] }) {
  return (
    <Panel className="p-5">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold">Batch Redaction</h2>
          <p className="text-sm text-slate-500">Profile matching and multi-file export are scaffolded for the next phase.</p>
        </div>
        <Button variant="primary" disabled>
          Run Batch
        </Button>
      </div>
      <select className="mb-4 w-full rounded border border-border bg-white px-3 py-2 text-sm">
        <option>Select existing profile</option>
        {profiles.map((profile) => (
          <option key={profile.id}>{profile.name}</option>
        ))}
      </select>
      <div className="rounded-md border border-border">
        <div className="grid grid-cols-6 gap-3 border-b border-border bg-slate-50 px-3 py-2 text-xs font-medium uppercase text-slate-500">
          <span>Filename</span>
          <span>Match</span>
          <span>Status</span>
          <span>Redactions</span>
          <span>Uncertain</span>
          <span>Needs Review</span>
        </div>
        <div className="px-3 py-8 text-center text-sm text-slate-500">Upload multiple files after validating a profile.</div>
      </div>
    </Panel>
  );
}

function ReportScreen({ verification }: { verification: VerificationResult | null }) {
  return (
    <Panel className="p-5">
      {!verification ? (
        <div className="text-sm text-slate-500">Export a redacted PDF to generate a verification report.</div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Verification Report</h2>
            <Badge tone={verification.verification_status === "pass" ? "green" : verification.verification_status === "warning" ? "amber" : "red"}>
              {verification.verification_status}
            </Badge>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Metric label="Redactions Applied" value={String(verification.redactions_applied)} />
            <Metric label="Possible Remaining PHI" value={String(verification.possible_remaining_phi.length)} />
            <Metric label="Warnings" value={String(verification.warnings.length)} />
          </div>
          <RuleBlock title="Report JSON" value={verification} />
        </div>
      )}
    </Panel>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-border bg-slate-50 px-4 py-3">
      <div className="text-sm text-slate-500">{label}</div>
      <div className="mt-1 text-2xl font-semibold">{value}</div>
    </div>
  );
}

function SettingsScreen() {
  const [baseUrl, setBaseUrl] = useState("http://localhost:11434");
  const [model, setModel] = useState("qwen2.5:7b");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function testConnection() {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(`${API_BASE}/settings/test-ollama`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ollama_base_url: baseUrl, ollama_model: model, mode: "balanced" }),
      });
      const result = await response.json();
      setMessage(`${result.message}${result.models?.length ? `: ${result.models.join(", ")}` : ""}`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Connection test failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel className="max-w-3xl p-5">
      <div className="space-y-4">
        <label className="block">
          <span className="text-sm font-medium">Ollama base URL</span>
          <input value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} className="mt-1 w-full rounded border border-border px-3 py-2" />
        </label>
        <label className="block">
          <span className="text-sm font-medium">Model name</span>
          <input value={model} onChange={(event) => setModel(event.target.value)} className="mt-1 w-full rounded border border-border px-3 py-2" />
        </label>
        <div className="grid grid-cols-3 gap-3">
          <label className="rounded border border-border px-3 py-2 text-sm">
            <input type="radio" name="mode" defaultChecked className="mr-2" />
            Balanced mode
          </label>
          <label className="rounded border border-border px-3 py-2 text-sm">
            <input type="radio" name="mode" className="mr-2" />
            Strict mode
          </label>
          <label className="rounded border border-border px-3 py-2 text-sm">
            <input type="radio" name="mode" className="mr-2" />
            Fast mode
          </label>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" />
          Automatically review low-confidence items
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" defaultChecked />
          Require review for every document
        </label>
        <Button onClick={testConnection} disabled={busy}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
          Test Ollama Connection
        </Button>
        {message && <div className="rounded-md bg-slate-50 px-3 py-2 text-sm text-slate-700">{message}</div>}
      </div>
    </Panel>
  );
}
