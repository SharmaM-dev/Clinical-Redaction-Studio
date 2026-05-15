import { useEffect, useMemo, useState } from "react";
import type { CSSProperties, MouseEvent, ReactNode } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Cpu,
  FilePlus2,
  FolderOpen,
  HardDrive,
  ListChecks,
  Loader2,
  RefreshCw,
  Save,
  Search,
  Settings,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react";
import brandLogo from "./assets/logo.png";
import { api, downloadModel, getApiBase, getAppStoragePaths, getBackendDataUrl, listLocalModels, listenModelDownloadProgress, openModelsFolder, startLlamaServer } from "./lib/api";
import { percent } from "./lib/utils";
import { Badge } from "./components/Badge";
import { Button } from "./components/Button";
import { Panel } from "./components/Panel";
import type {
  CandidateStatus,
  AppSettings,
  AppStoragePaths,
  DocumentSummary,
  LocalModel,
  ModelDownloadProgress,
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
type SetupRuntime = "llama.cpp" | "ollama";
type AppPhase = "loading" | "model" | "workspace";

const RECOMMENDED_MODELS = [
  {
    id: "fast",
    label: "Fast",
    name: "Qwen3 4B",
    filename: "Qwen3-4B-Q4_K_M.gguf",
    repo: "Qwen/Qwen3-4B-GGUF",
    url: "https://huggingface.co/Qwen/Qwen3-4B-GGUF/resolve/main/Qwen3-4B-Q4_K_M.gguf",
    size: "2.5 GB",
    tone: "green",
    recommended: true,
  },
  {
    id: "balanced",
    label: "Medical",
    name: "MedGemma 27B Lite",
    filename: "medgemma-27b-it-UD-IQ2_XXS.gguf",
    repo: "unsloth/medgemma-27b-it-GGUF",
    url: "https://huggingface.co/unsloth/medgemma-27b-it-GGUF/resolve/main/medgemma-27b-it-UD-IQ2_XXS.gguf",
    size: "7.85 GB",
    tone: "yellow",
  },
  {
    id: "accurate",
    label: "Accurate",
    name: "GPT-OSS 20B",
    filename: "openai_gpt-oss-20b-Q4_K_M.gguf",
    repo: "bartowski/openai_gpt-oss-20b-GGUF",
    url: "https://huggingface.co/bartowski/openai_gpt-oss-20b-GGUF/resolve/main/openai_gpt-oss-20b-Q4_K_M.gguf",
    size: "11.7 GB",
    tone: "red",
  },
] as const;

const statusTone: Record<string, "neutral" | "green" | "amber" | "red" | "blue"> = {
  uploaded: "blue",
  parsing: "amber",
  analyzing: "amber",
  ready_for_review: "green",
  redacted: "green",
  error: "red",
};

function errorMessage(error: unknown, fallback: string) {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  return fallback;
}

export default function App() {
  const [appPhase, setAppPhase] = useState<AppPhase>("loading");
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
  const [apiBase, setApiBase] = useState("http://127.0.0.1:8000");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void getApiBase().then(setApiBase);
    void refreshHomeData();
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => setAppPhase("model"), 950);
    return () => window.clearTimeout(timer);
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
      setError(errorMessage(err, "Upload failed"));
    } finally {
      setBusy(false);
    }
  }

  async function analyzeCurrentDocument() {
    if (!documentId) return;
    setBusy(true);
    setError(null);
    try {
      await ensureLocalRuntimeReady();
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
      setError(errorMessage(err, "Analysis failed"));
    } finally {
      setBusy(false);
    }
  }

  async function ensureLocalRuntimeReady() {
    try {
      const current = await api.getSettings();
      if (current.llm_provider !== "llama.cpp") return;
      let modelName = current.llama_cpp_model;
      if (!modelName) {
        const models = await listLocalModels();
        modelName = models[0]?.name || "";
      }
      if (!modelName) {
        throw new Error("No local AI model is installed. Download a model in the setup screen or Settings before analysis.");
      }
      const status = await startLlamaServer(modelName);
      if (!current.llama_cpp_model || current.llama_cpp_base_url !== status.url) {
        await api.saveSettings({
          ...current,
          llm_provider: "llama.cpp",
          llama_cpp_model: modelName,
          llama_cpp_base_url: status.url,
        });
      }
    } catch (error) {
      throw error instanceof Error ? error : new Error(String(error));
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
      setError(errorMessage(err, "Could not save review"));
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
      setError(errorMessage(err, "Could not create profile"));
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
      setError(errorMessage(err, "Could not export PDF"));
    } finally {
      setBusy(false);
    }
  }

  const acceptedCount = useMemo(() => candidates.filter((item) => item.status === "accepted" || item.status === "edited").length, [candidates]);

  async function completeSetup(runtime: SetupRuntime, modelName?: string, modelDir?: string) {
    let llamaCppBaseUrl: string | undefined;
    if (runtime === "llama.cpp" && modelName) {
      const llamaServer = await startLlamaServer(modelName);
      llamaCppBaseUrl = llamaServer.url;
    }
    try {
      const current = await api.getSettings().catch(() => null);
      if (current) {
        await api.saveSettings({
          ...current,
          llm_provider: runtime,
          llama_cpp_base_url: llamaCppBaseUrl || current.llama_cpp_base_url,
          llama_cpp_model: runtime === "llama.cpp" ? modelName || current.llama_cpp_model : current.llama_cpp_model,
          model_dir: modelDir || current.model_dir,
        });
      }
    } catch (err) {
      console.warn("Setup settings save failed.", err);
    }
    setAppPhase("workspace");
    setScreen("home");
    void refreshHomeData();
  }

  if (appPhase === "loading") {
    return <AppLoadingScreen />;
  }

  if (appPhase === "model") {
    return <ModelSelectionScreen onComplete={completeSetup} />;
  }

  return (
    <div className="phi-stage">
      <div className="phi-app-window">
        <aside className="phi-sidebar">
          <div className="phi-traffic">
            <span className="bg-[#ff5f57]" />
            <span className="bg-[#febc2e]" />
            <span className="bg-[#28c840]" />
          </div>
          <div className="phi-sidebar-brand">
            <BrandLogo className="h-10 w-auto invert-[0.96]" />
            <div className="phi-sidebar-sub">local review engine</div>
          </div>
          <div className="phi-sidebar-label">Workspace</div>
          <nav className="phi-sidebar-nav">
            <NavButton screen="home" active={screen === "home"} setScreen={setScreen} icon={<FolderOpen size={15} />} label="Home" />
            <NavButton screen="upload" active={screen === "upload"} setScreen={setScreen} icon={<Upload size={15} />} label="Upload sample" />
            <NavButton screen="review" active={screen === "review"} setScreen={setScreen} icon={<ListChecks size={15} />} label="Review highlights" />
            <NavButton screen="profile" active={screen === "profile"} setScreen={setScreen} icon={<ShieldCheck size={15} />} label="Profiles" />
            <NavButton screen="batch" active={screen === "batch"} setScreen={setScreen} icon={<FilePlus2 size={15} />} label="Batch redaction" />
            <NavButton screen="report" active={screen === "report"} setScreen={setScreen} icon={<Search size={15} />} label="Verification" />
            <NavButton screen="settings" active={screen === "settings"} setScreen={setScreen} icon={<Settings size={15} />} label="Settings" />
          </nav>
          <button className="phi-model-switch" onClick={() => setAppPhase("model")}>
            <Cpu size={13} />
            Change AI model
          </button>
          <div className="phi-local-chip">
            <span />
            Local only
          </div>
        </aside>

        <section className="phi-workspace">
          <div className="phi-topbar">
            <div>
              <div className="phi-crumb">Workspace / {screenLabel(screen)}</div>
              <div className="phi-top-title">{screenTitle(screen)}</div>
            </div>
            <div className="phi-search">
              <Search size={14} />
              <span>Search documents, profiles, spans...</span>
              <kbd>⌘K</kbd>
            </div>
          </div>

          <main className="phi-main scroll">
          {error && (
            <div className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
              <AlertTriangle size={16} className="mt-0.5" />
              <span>{error}</span>
            </div>
          )}
          {warnings.length > 0 && (
            <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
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
              apiBase={apiBase}
            />
          )}
          {screen === "profile" && <ProfileScreen profile={activeProfile} profiles={profiles} />}
          {screen === "batch" && <BatchScreen profiles={profiles} />}
          {screen === "report" && <ReportScreen verification={verification} />}
          {screen === "settings" && <SettingsScreen />}
        </main>
        </section>
      </div>
    </div>
  );
}

function AppLoadingScreen() {
  return (
    <div className="phi-stage">
      <div className="phi-loading-card">
        <BrandLogo className="h-auto w-[340px] max-w-[72vw]" />
        <div className="phi-loading-line">
          <span />
        </div>
        <div className="phi-loading-copy">Starting local redaction workspace</div>
      </div>
    </div>
  );
}

function ModelSelectionScreen({
  onComplete,
}: {
  onComplete: (runtime: SetupRuntime, modelName?: string, modelDir?: string) => Promise<void>;
}) {
  const [paths, setPaths] = useState<AppStoragePaths | null>(null);
  const [models, setModels] = useState<LocalModel[]>([]);
  const runtime: SetupRuntime = "llama.cpp";
  const [selectedModel, setSelectedModel] = useState("");
  const [selectedRecommendation, setSelectedRecommendation] = useState<(typeof RECOMMENDED_MODELS)[number]["id"]>("balanced");
  const [downloadingModel, setDownloadingModel] = useState<string | null>(null);
  const [downloadProgress, setDownloadProgress] = useState<ModelDownloadProgress | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function refreshModels() {
    setBusy(true);
    setMessage("");
    try {
      const [loadedPaths, loadedModels] = await Promise.all([getAppStoragePaths(), listLocalModels()]);
      setPaths(loadedPaths);
      setModels(loadedModels);
      setSelectedModel((current) => current || loadedModels[0]?.name || "");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not read local model folder.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    void refreshModels();
  }, []);

  useEffect(() => {
    let unsubscribe: (() => void) | null = null;
    void listenModelDownloadProgress((progress) => {
      setDownloadProgress(progress);
      if (progress.status === "complete") {
        setMessage(`${progress.filename} downloaded.`);
      } else {
        const percentText = progress.percent == null ? "" : ` ${progress.percent.toFixed(1)}%`;
        setMessage(`Downloading ${progress.filename}${percentText}`);
      }
    }).then((unlisten) => {
      unsubscribe = unlisten;
    });
    return () => {
      unsubscribe?.();
    };
  }, []);

  async function openFolder() {
    setBusy(true);
    setMessage("");
    try {
      const folder = await openModelsFolder();
      setMessage(folder ? `Opened ${folder}` : "Open the project model folder and place GGUF files in data/models.");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not open model folder.");
    } finally {
      setBusy(false);
    }
  }

  async function downloadRecommendedModel(model: (typeof RECOMMENDED_MODELS)[number]) {
    setSelectedRecommendation(model.id);
    setBusy(true);
    setDownloadingModel(model.id);
    setDownloadProgress(null);
    setMessage(`Downloading ${model.name}. Keep the app open.`);
    try {
      const result = await downloadModel(model.url, model.filename);
      const loadedModels = await listLocalModels();
      setModels(loadedModels.length > 0 ? loadedModels : [result.model]);
      setSelectedModel(result.model.name);
      setMessage(`${model.name} downloaded to the local Models folder.`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : `Could not download ${model.name}.`);
    } finally {
      setBusy(false);
      setDownloadingModel(null);
      setDownloadProgress(null);
    }
  }

  const canEnter = selectedModel.length > 0;

  async function enterWorkspace() {
    setBusy(true);
    setMessage("Starting internal llama.cpp runtime...");
    try {
      await onComplete(runtime, selectedModel, paths?.models);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not enter workspace.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="phi-stage">
      <div className="mx-auto grid min-h-screen max-w-[1240px] grid-cols-1 items-center gap-8 px-6 py-8 xl:grid-cols-[0.75fr_1.25fr] xl:px-8 xl:py-10">
        <section className="space-y-8">
          <div>
            <BrandLogo className="h-auto w-[350px] max-w-full" />
            <p className="mt-5 max-w-[520px] text-lg leading-8 text-[#5c574e]">
              Choose the local AI model for this session, then open the workstation.
            </p>
          </div>
          <WelcomeRedactionAnimation />
        </section>

        <Panel className="overflow-hidden border-[rgba(160,77,44,0.18)] bg-paper shadow-2xl shadow-[rgba(77,54,37,0.16)]">
          <div className="border-b border-border bg-surface px-6 py-5">
            <h2 className="text-2xl font-semibold">Model Workspace</h2>
          </div>

          <div className="space-y-5 p-6">
            <div className="rounded-lg border border-border bg-paper">
              <div className="border-b border-border px-4 py-4">
                <div className="text-lg font-semibold">Choose an AI model to download locally</div>
                <div className="mt-1 text-sm text-[#6d6256]">Downloaded models are selectable immediately. You can return here on every launch.</div>
              </div>
              <div className="grid grid-cols-1 gap-3 p-3 lg:grid-cols-3">
                {RECOMMENDED_MODELS.map((model) => {
                  const isSelected = selectedRecommendation === model.id;
                  const isInstalled = models.some((item) => item.name === model.filename);
                  const isDownloading = downloadingModel === model.id;
                  const toneClasses =
                    model.tone === "green"
                      ? isSelected
                        ? "border-[#4f8a62] bg-[#edf7ef]"
                        : "border-[#bdd8c3] bg-[#f7fbf6]"
                      : model.tone === "yellow"
                        ? isSelected
                          ? "border-[#c49a2f] bg-[#fff6d8]"
                          : "border-[#e4d7aa] bg-[#fffaf0]"
                        : isSelected
                          ? "border-[#b45a42] bg-[#fff0eb]"
                          : "border-[#e0b8aa] bg-[#fff8f5]";
                  const labelClasses =
                    model.tone === "green" ? "text-[#3d6b54]" : model.tone === "yellow" ? "text-[#87681c]" : "text-[#99432e]";
                  return (
                    <div
                      key={model.id}
                      className={`rounded-lg border p-4 transition ${toneClasses}`}
                    >
                      <div className="flex min-h-[92px] flex-col">
                        <div className={`text-xs font-semibold uppercase tracking-[0.14em] ${labelClasses}`}>{model.label}</div>
                        <div className="mt-3 text-xl font-semibold text-[#1a1715]">{model.name}</div>
                        <div className="mt-1 text-sm font-medium text-[#6d6256]">{model.size}</div>
                      </div>
                      {isDownloading && downloadProgress?.filename === model.filename && (
                        <div className="mt-4 space-y-2">
                          <div className="h-2 overflow-hidden rounded-full bg-[rgba(160,77,44,0.12)]">
                            <div
                              className="h-full rounded-full bg-primary transition-all"
                              style={{ width: `${Math.max(2, Math.min(100, downloadProgress.percent ?? 8))}%` }}
                            />
                          </div>
                          <div className="flex items-center justify-between text-xs text-[#6d6256]">
                            <span>{downloadProgress.percent == null ? "Downloading" : `${downloadProgress.percent.toFixed(1)}%`}</span>
                            <span>
                              {formatBytes(downloadProgress.downloaded_bytes)}
                              {downloadProgress.total_bytes ? ` / ${formatBytes(downloadProgress.total_bytes)}` : ""}
                            </span>
                          </div>
                        </div>
                      )}
                      <Button
                        className="mt-4 w-full"
                        variant={isInstalled ? "secondary" : "primary"}
                        disabled={busy && !isDownloading}
                        onClick={() => (isInstalled ? setSelectedModel(model.filename) : downloadRecommendedModel(model))}
                      >
                        {isDownloading ? <Loader2 size={16} className="animate-spin" /> : isInstalled ? <CheckCircle2 size={16} /> : <HardDrive size={16} />}
                        {isDownloading ? "Downloading" : isInstalled ? "Use Installed" : "Download"}
                      </Button>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-lg border border-border bg-surface/70 p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="font-semibold">Models Folder</div>
                  <div className="mt-1 break-all text-sm text-[#5c574e]">{paths?.models || "Preparing model folder..."}</div>
                </div>
                <div className="flex shrink-0 gap-2">
                  <Button variant="secondary" onClick={openFolder} disabled={busy}>
                    <FolderOpen size={16} />
                    Open
                  </Button>
                  <Button variant="secondary" onClick={refreshModels} disabled={busy}>
                    <RefreshCw size={16} className={busy ? "animate-spin" : ""} />
                    Refresh
                  </Button>
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-border bg-paper">
              <div className="flex items-center justify-between border-b border-border px-4 py-3">
                <div className="font-semibold">Installed AI Models</div>
                <Badge>{models.length}</Badge>
              </div>
              <div className="max-h-56 overflow-auto">
                {models.length === 0 ? (
                  <div className="px-4 py-8 text-center text-sm leading-6 text-[#6d6256]">
                    No local AI models found. Download a model or add one to the Models folder, then refresh.
                  </div>
                ) : (
                  models.map((model) => (
                    <button
                      key={model.path}
                      onClick={() => setSelectedModel(model.name)}
                      className={`flex w-full items-center justify-between border-b border-border px-4 py-3 text-left last:border-b-0 ${selectedModel === model.name ? "bg-primaryMuted" : "hover:bg-surface"}`}
                    >
                      <span>
                        <span className="block font-medium">{model.name}</span>
                        <span className="mt-0.5 block text-xs text-[#6d6256]">{formatBytes(model.size_bytes)}</span>
                      </span>
                      {selectedModel === model.name && <CheckCircle2 size={18} className="text-primary" />}
                    </button>
                  ))
                )}
              </div>
            </div>

            {message && <div className="rounded-md border border-border bg-surface2 px-3 py-2 text-sm text-[#5c574e]">{message}</div>}

            <div className="flex items-center justify-between gap-3 pt-1">
              <div className="text-sm text-[#6d6256]">{!selectedModel ? "Choose a local AI model before entering the workspace." : selectedModel}</div>
              <Button disabled={!canEnter || busy} onClick={enterWorkspace}>
                Enter Workspace
                <ArrowRight size={16} />
              </Button>
            </div>
          </div>
        </Panel>
      </div>
    </div>
  );
}

function BrandLogo({ className }: { className?: string }) {
  return <img src={brandLogo} alt="Phi Shield" className={className} draggable={false} />;
}

function SetupPill({ icon, label }: { icon: ReactNode; label: string }) {
  return (
    <div className="flex items-center justify-center gap-2 rounded-lg border border-[rgba(160,77,44,0.18)] bg-paper/70 px-3 py-2 text-sm font-medium text-[#5c574e]">
      {icon}
      {label}
    </div>
  );
}

function WelcomeRedactionAnimation() {
  return (
    <section className="phi-welcome-demo" aria-label="Animated redaction preview">
      <div className="phi-demo-card">
        <div className="phi-demo-topbar">
          <span className="phi-window-dot bg-[#ff5f57]" />
          <span className="phi-window-dot bg-[#febc2e]" />
          <span className="phi-window-dot bg-[#28c840]" />
          <span className="phi-demo-title">Clinical_Note_OralPath.pdf</span>
          <span className="phi-demo-badge">Preview</span>
        </div>

        <div className="phi-demo-body">
          <div className="phi-scan-line" />
          <div className="phi-doc-header">
            <div>
              <span className="phi-animated-span phi-org-demo">McGill Oral Pathology Clinic</span>
              <div className="mt-1 text-[11px] uppercase tracking-[0.18em] text-[#9c907f]">Consultation report</div>
            </div>
            <div className="text-right text-sm">
              <div className="text-[11px] uppercase tracking-[0.14em] text-[#9c907f]">Report Date</div>
              <span className="phi-animated-span phi-date-demo">March 15, 2024</span>
            </div>
          </div>

          <div className="phi-field-grid">
            <div>
              <div className="phi-label">Patient Name</div>
              <span className="phi-animated-span phi-name-demo">Sarah A. Thompson</span>
            </div>
            <div>
              <div className="phi-label">MRN</div>
              <span className="phi-animated-span phi-mrn-demo">MRN-2024-88341</span>
            </div>
            <div>
              <div className="phi-label">DOB</div>
              <span className="phi-animated-span phi-dob-demo">14 / 06 / 1981</span>
            </div>
            <div>
              <div className="phi-label">Provider</div>
              <span className="phi-animated-span phi-provider-demo">Dr. Arjun Mehta</span>
            </div>
          </div>

          <div className="phi-section-label">Clinical Narrative</div>
          <p className="phi-narrative">
            A patient presented with a persistent lesion and was referred by{" "}
            <span className="phi-animated-span phi-provider-demo">Dr. Mehta</span> after a routine visit at{" "}
            <span className="phi-animated-span phi-org-demo">Downtown Dental Associates</span>. Biopsy performed on{" "}
            <span className="phi-animated-span phi-date-demo">March 18, 2024</span>.
          </p>
        </div>
      </div>

      <div className="phi-status-stack">
        <div className="phi-status-chip phi-chip-one">
          <span>PHI detected</span>
          <strong>8 spans</strong>
        </div>
        <div className="phi-status-chip phi-chip-two">
          <span>Profile match</span>
          <strong>Oral path report</strong>
        </div>
        <div className="phi-status-chip phi-chip-three">
          <span>Export check</span>
          <strong>Ready</strong>
        </div>
      </div>
    </section>
  );
}

function formatBytes(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** index).toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}

function screenLabel(screen: Screen) {
  const labels: Record<Screen, string> = {
    home: "Home",
    upload: "Upload sample",
    review: "Review highlights",
    profile: "Profiles",
    batch: "Batch redaction",
    report: "Verification",
    settings: "Settings",
  };
  return labels[screen];
}

function screenTitle(screen: Screen) {
  const titles: Record<Screen, string> = {
    home: "Local redaction workspace",
    upload: "Teach Phi Shield with one sample",
    review: "Review and preview redactions",
    profile: "Redaction profiles",
    batch: "Batch redaction",
    report: "Verification report",
    settings: "Runtime settings",
  };
  return titles[screen];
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
      className={`phi-nav-item ${active ? "is-active" : ""}`}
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
  const readyDocuments = recentDocuments.filter((document) => document.status === "ready_for_review").length;
  return (
    <div>
      <div className="mb-7 flex items-end justify-between gap-6">
        <div>
          <div className="phi-section-label">Workspace</div>
          <h1 className="mt-2 text-[34px] font-semibold leading-tight tracking-[-0.03em] text-[#1a1715]">
            Review-first clinical redaction, running locally.
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#6b645b]">
            Upload one representative file, review detected spans, then turn the reviewed sample into a reusable redaction profile.
          </p>
        </div>
        <Button variant="primary" onClick={() => setScreen("upload")}>
          <FilePlus2 size={16} /> New profile
        </Button>
      </div>

      <div className="mb-7 grid grid-cols-[1.35fr_1fr_1fr_1fr] gap-3">
        <button
          onClick={() => setScreen("upload")}
          className="phi-card relative min-h-[150px] overflow-hidden bg-[#1c1916] p-5 text-left text-[#fefcf6]"
        >
          <div className="absolute -right-12 -top-16 h-48 w-48 rounded-full bg-[rgba(160,77,44,0.28)] blur-2xl" />
          <div className="relative text-xs uppercase tracking-[0.16em] text-[#c0b8a8]">Suggested action</div>
          <div className="relative mt-4 max-w-sm text-2xl font-semibold tracking-[-0.02em]">Upload a sample clinical PDF</div>
          <div className="relative mt-4 inline-flex items-center gap-2 rounded-md bg-[#a04d2c] px-3 py-2 text-xs font-semibold">
            Start profile <ArrowRight size={14} />
          </div>
        </button>
        <HomeAction title="Review queue" subtitle={`${readyDocuments} ready`} icon={<ListChecks size={17} />} onClick={() => setScreen("review")} />
        <HomeAction title="Profiles" subtitle={`${profiles.length} saved`} icon={<ShieldCheck size={17} />} onClick={() => setScreen("profile")} />
        <HomeAction title="Batch" subtitle="Apply profile" icon={<Upload size={17} />} onClick={() => setScreen("batch")} />
      </div>

      <div className="mb-7 grid grid-cols-4 overflow-hidden rounded-[14px] border border-[rgba(28,25,22,0.13)] bg-[rgba(28,25,22,0.13)]">
        <MetricTile label="Documents" value={String(recentDocuments.length)} detail="local vault" />
        <MetricTile label="Profiles" value={String(profiles.length)} detail="trained rules" />
        <MetricTile label="Ready" value={String(readyDocuments)} detail="awaiting review" />
        <MetricTile label="Runtime" value="Local" detail="zero cloud" />
      </div>

      <div className="grid grid-cols-[1.3fr_1fr] gap-4">
        <div className="phi-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-[rgba(28,25,22,0.08)] px-5 py-4">
            <h2 className="text-base font-semibold">Recent documents</h2>
            <Badge>{recentDocuments.length}</Badge>
          </div>
          <div>
            {recentDocuments.length === 0 && <div className="px-4 py-6 text-sm text-slate-500">No sample documents uploaded yet.</div>}
            {recentDocuments.slice(0, 6).map((document) => (
              <button
                key={document.id}
                className="grid w-full grid-cols-[1fr_auto_auto] items-center gap-4 border-b border-[rgba(28,25,22,0.07)] px-5 py-3 text-left last:border-b-0 hover:bg-[#fefcf6]"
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
                  <span className="block truncate text-sm font-semibold">{document.filename}</span>
                  <span className="text-xs text-[#9c9385]">{document.file_type.toUpperCase()}</span>
                </span>
                <Badge tone={statusTone[document.status] ?? "neutral"}>{document.status.replace(/_/g, " ")}</Badge>
                <span className="text-xs text-[#9c9385]">Open</span>
              </button>
            ))}
          </div>
        </div>

        <div className="phi-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-[rgba(28,25,22,0.08)] px-5 py-4">
            <h2 className="text-base font-semibold">Profiles</h2>
            <button className="text-xs font-semibold text-[#a04d2c]" onClick={() => setScreen("profile")}>Manage</button>
          </div>
          <div className="p-2">
            {profiles.length === 0 && <div className="px-3 py-7 text-sm text-[#6b645b]">No profiles saved yet.</div>}
            {profiles.slice(0, 6).map((profile) => (
              <div key={profile.id} className="rounded-lg px-3 py-3 hover:bg-[#efe9da]">
                <div className="text-sm font-semibold">{profile.name}</div>
                <div className="mt-1 text-xs text-[#9c9385]">{profile.document_type}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function HomeAction({ title, subtitle, icon, onClick }: { title: string; subtitle: string; icon: ReactNode; onClick: () => void }) {
  return (
    <button className="phi-card flex min-h-[150px] flex-col justify-between p-5 text-left transition hover:bg-[#fefcf6]" onClick={onClick}>
      <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-[rgba(160,77,44,0.18)] bg-[rgba(160,77,44,0.10)] text-[#a04d2c]">{icon}</span>
      <span>
        <span className="block text-sm font-semibold">{title}</span>
        <span className="mt-1 block text-xs text-[#9c9385]">{subtitle}</span>
      </span>
    </button>
  );
}

function MetricTile({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className="bg-[#fbf7ec] px-5 py-4">
      <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#9c9385]">{label}</div>
      <div className="mt-2 text-3xl font-semibold tracking-[-0.03em]">{value}</div>
      <div className="mt-1 text-xs text-[#6b645b]">{detail}</div>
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
    <div className="mx-auto max-w-5xl">
      <div className="mb-6">
        <div className="phi-section-label">Step 1 of 3</div>
        <h1 className="mt-2 text-[32px] font-semibold tracking-[-0.03em]">Teach Phi Shield from one reviewed document.</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-[#6b645b]">
          Use a representative PDF first. The model suggests candidates, but you decide what becomes part of the reusable profile.
        </p>
      </div>

      <div className="grid grid-cols-[1.2fr_0.8fr] gap-4">
        <div className="phi-card p-4">
          <div
            className="flex min-h-[420px] flex-col items-center justify-center rounded-xl border border-dashed border-[rgba(160,77,44,0.32)] bg-[#fefcf6] px-6 text-center"
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              const file = event.dataTransfer.files.item(0);
              if (file) void onFile(file);
            }}
          >
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[rgba(160,77,44,0.10)] text-[#a04d2c]">
              <Upload size={28} />
            </div>
            <div className="mt-5 text-xl font-semibold">Drop a representative clinical PDF or DOCX</div>
            <div className="mt-2 max-w-md text-sm leading-6 text-[#6b645b]">
              PDF is prioritized for the MVP because it supports coordinate-based redaction previews and true PDF redaction export.
            </div>
            <label className="mt-6 inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#a04d2c] px-4 py-2 text-sm font-semibold text-white shadow-sm">
              <FilePlus2 size={16} />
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
        </div>

        <div className="space-y-4">
          <div className="phi-card p-5">
            <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#9c9385]">Selected file</div>
            <div className="mt-3 break-all text-lg font-semibold">{filename || "None"}</div>
            <div className="mt-3 flex flex-wrap gap-2">
              {fileType && <Badge tone="blue">{fileType}</Badge>}
              <Badge tone={status === "error" ? "red" : status === "ready for review" ? "green" : status === "idle" ? "neutral" : "amber"}>{status}</Badge>
            </div>
          </div>

          <div className="phi-card p-5">
            <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#9c9385]">Local pipeline</div>
            <div className="mt-4 space-y-3 text-sm">
              {["Parse document", "Detect candidate PHI", "Render review preview", "Save reviewed redactions"].map((item, index) => (
                <div key={item} className="flex items-center gap-3">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[rgba(160,77,44,0.10)] text-xs font-semibold text-[#a04d2c]">{index + 1}</span>
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </div>

          <Button className="h-12 w-full" variant="primary" disabled={!canAnalyze || busy} onClick={onAnalyze}>
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
            Analyze with Local AI
          </Button>
        </div>
      </div>
    </div>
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
  apiBase,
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
  apiBase: string;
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
    <section className="overflow-hidden rounded-[14px] border border-[rgba(28,25,22,0.08)] bg-[#fbf7ec] shadow-[0_18px_50px_rgba(28,25,22,0.08)]">
      <div className="flex h-14 items-center justify-between border-b border-[rgba(28,25,22,0.08)] bg-[#fefcf6] px-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="truncate text-sm font-semibold text-[#1a1715]">{filename || "No document selected"}</div>
          <span className="rounded-full bg-[rgba(160,77,44,0.10)] px-2.5 py-1 text-xs font-medium text-[#7d3a1f]">Redaction Preview</span>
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

      <div className="grid h-[calc(100vh-175px)] min-h-[640px] grid-cols-[minmax(0,1fr)_410px] overflow-hidden">
        <div className="scroll min-h-0 overflow-auto bg-[#3b342f] p-5">
          {!documentId ? (
            <div className="flex h-full min-h-[560px] items-center justify-center rounded-lg border border-dashed border-slate-500 bg-slate-700 text-slate-200">
              Upload and analyze a PDF to begin redaction.
            </div>
          ) : (
            <LivePdfPreview documentId={documentId} preview={pdfPreview} previewBusy={previewBusy} apiBase={apiBase} onAddAreaRedaction={addAreaRedaction} />
          )}
        </div>

        <aside className="flex min-h-0 flex-col border-l border-[rgba(28,25,22,0.08)] bg-[#faf6ec]/92 shadow-[-18px_0_40px_rgba(77,54,37,0.10)] backdrop-blur-xl">
          <div className="border-b border-[rgba(26,23,21,0.08)] bg-[#fefcf6]/70 px-4 py-4">
            <div className="text-lg font-semibold text-[#1a1715]">Redaction Wizard</div>
            <div className="mt-1 text-sm text-[#5c574e]">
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

          <div className="border-b border-[rgba(28,25,22,0.08)] px-4 py-3">
            <div className="mb-2 text-sm font-semibold">Add Missing PHI</div>
            <textarea
              value={manualText}
              onChange={(event) => setManualText(event.target.value)}
              className="h-16 w-full resize-none rounded-lg border border-[rgba(28,25,22,0.13)] bg-[#fefcf6] px-2 py-1 text-sm outline-none focus:border-[#a04d2c]"
              placeholder="Paste exact text, or drag on the PDF page"
            />
            <div className="mt-2 grid grid-cols-[1fr_72px] gap-2">
              <select
                value={manualCategory}
                onChange={(event) => setManualCategory(event.target.value as RedactionCategory)}
                className="min-w-0 rounded-lg border border-[rgba(28,25,22,0.13)] bg-[#fefcf6] px-2 py-1 text-sm"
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
                className="rounded-lg border border-[rgba(28,25,22,0.13)] bg-[#fefcf6] px-2 py-1 text-sm"
                placeholder="Page"
              />
            </div>
            <Button className="mt-2 w-full" onClick={addManualRedaction} disabled={!canAddManual || !documentId}>
              <FilePlus2 size={16} /> Add Text Redaction
            </Button>
          </div>

          <div className="scroll min-h-0 flex-1 divide-y divide-[rgba(28,25,22,0.08)] overflow-y-auto bg-[#fbf7ec]/60">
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

          <div className="grid grid-cols-2 gap-2 border-t border-[rgba(28,25,22,0.08)] bg-[#fefcf6]/90 px-4 py-3 backdrop-blur">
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
    <div className={`space-y-3 border-l-4 px-4 py-3 ${accepted ? "bg-[#fefcf6]" : "bg-[#fbf7ec]/70"}`} style={{ borderLeftColor: categoryStyle.accent }}>
      <div className="flex items-start gap-3">
        <input type="checkbox" className="mt-2 accent-teal-600" checked={selected} onChange={(event) => setSelected(event.target.checked)} />
        <div className="min-w-0 flex-1">
          <input
            value={candidate.exact_text}
            readOnly={isAreaRedaction}
            onChange={(event) => updateCandidate(candidate.id, { exact_text: event.target.value, status: "edited" })}
            className={`w-full rounded-md border border-border px-2 py-1.5 text-sm font-medium outline-none focus:border-primary focus:ring-2 focus:ring-teal-100 ${
              isAreaRedaction ? "bg-[#efe9da] text-[#6b645b]" : "bg-[#fefcf6]"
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

      <select value={candidate.category} onChange={(event) => updateCandidate(candidate.id, { category: event.target.value as RedactionCategory, status: "edited" })} className="w-full rounded-lg border border-[rgba(28,25,22,0.13)] bg-[#fefcf6] px-2 py-1.5 text-sm">
        {CATEGORY_OPTIONS.map((category) => <option key={category} value={category}>{category}</option>)}
      </select>
      <div className="rounded-lg bg-[#efe9da] px-2 py-1.5 text-xs leading-5 text-[#6b645b]">{candidate.reason || candidate.surrounding_context || "Reviewer-added item"}</div>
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
  apiBase,
  onAddAreaRedaction,
}: {
  documentId: string;
  preview: RedactionPreviewResponse | null;
  previewBusy: boolean;
  apiBase: string;
  onAddAreaRedaction: (pageNumber: number, bbox: [number, number, number, number]) => void;
}) {
  const [selection, setSelection] = useState<{
    pageNumber: number;
    startX: number;
    startY: number;
    currentX: number;
    currentY: number;
  } | null>(null);
  const [pageImageUrls, setPageImageUrls] = useState<Record<number, string>>({});

  useEffect(() => {
    let cancelled = false;
    setPageImageUrls({});
    if (!preview) return;
    void Promise.all(
      preview.pages.map(async (page) => {
        const imagePath = `${page.image_url}?zoom=2`;
        const src = await getBackendDataUrl(imagePath, "image/png");
        return [page.page_number, src] as const;
      }),
    )
      .then((entries) => {
        if (!cancelled) {
          setPageImageUrls(Object.fromEntries(entries));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPageImageUrls(
            Object.fromEntries(preview.pages.map((page) => [page.page_number, `${apiBase}${page.image_url}?zoom=2`])),
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [apiBase, preview]);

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
                src={pageImageUrls[page.page_number] || `${apiBase}${page.image_url}?zoom=2`}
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

function asArray(value: unknown) {
  return Array.isArray(value) ? value : [];
}

function ProfileScreen({ profile, profiles }: { profile: RedactionProfile | null; profiles: RedactionProfile[] }) {
  const displayed = profile ?? profiles[0] ?? null;
  return (
    <div style={{ padding: "24px 28px 32px" }}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 22 }}>
        <div>
          <SectionLabel accent>{displayed ? "Profile · generated locally" : "Profile"}</SectionLabel>
          <h1 style={{ fontFamily: "var(--font-serif)", fontSize: 28, fontWeight: 400, letterSpacing: "-0.02em", marginTop: 6, lineHeight: 1.1 }}>
            {displayed ? displayed.name : "Reusable redaction intelligence"}
          </h1>
          <div style={{ color: "var(--ink-3)", fontSize: 12.5, marginTop: 6, maxWidth: 600 }}>
            Reviewed redactions become document fingerprints, field rules, layout anchors, and semantic checks for similar files.
          </div>
        </div>
        <SmallDesignButton onClick={() => undefined} disabled={!displayed}>Save profile</SmallDesignButton>
      </div>

      {!displayed ? (
        <DesignCard style={{ padding: 42, textAlign: "center", color: "var(--ink-3)", fontSize: 13 }}>
          Create a profile from reviewed redactions to see learned rules.
        </DesignCard>
      ) : (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 1, background: "var(--border-2)", border: "1px solid var(--border-2)", borderRadius: 14, overflow: "hidden", marginBottom: 18 }}>
            {[
              { label: "Document type", val: displayed.document_type || "Clinical" },
              { label: "Field rules", val: String(asArray(displayed.field_rules_json).length) },
              { label: "Layout anchors", val: String(asArray(displayed.layout_rules_json).length) },
            ].map((stat) => (
              <div key={stat.label} style={{ background: "var(--surface)", padding: "20px 22px" }}>
                <div style={{ fontFamily: "var(--font-mono)", fontSize: 9.5, color: "var(--ink-4)", textTransform: "uppercase", letterSpacing: "0.12em" }}>{stat.label}</div>
                <div style={{ fontFamily: "var(--font-serif)", fontSize: 30, fontWeight: 400, letterSpacing: "-0.025em", marginTop: 8, lineHeight: 1 }}>{stat.val}</div>
              </div>
            ))}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1.1fr 1fr", gap: 14 }}>
            <DesignCard>
              <h3 style={{ fontFamily: "var(--font-serif)", fontSize: 16, fontWeight: 500, marginBottom: 12 }}>Profile lifecycle</h3>
              <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
                {["Sample reviewed", "Profile generated", "Ready for test document", "Batch-ready after validation"].map((item, index) => (
                  <div key={item} style={{ display: "flex", alignItems: "center", gap: 12, padding: "9px 10px", background: "var(--bg-canvas)", borderRadius: 8 }}>
                    <span style={{ display: "grid", placeItems: "center", width: 26, height: 26, borderRadius: 8, background: "rgba(160,77,44,0.10)", color: "var(--sienna)", fontSize: 12, fontWeight: 650 }}>{index + 1}</span>
                    <span style={{ fontSize: 12.5, color: "var(--ink-2)" }}>{item}</span>
                  </div>
                ))}
              </div>
            </DesignCard>

            <DesignCard>
              <h3 style={{ fontFamily: "var(--font-serif)", fontSize: 16, fontWeight: 500, marginBottom: 12 }}>Rule categories</h3>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {["PATIENT_NAME", "DATE_OF_BIRTH", "MRN", "PROVIDER_NAME", "ORGANIZATION", "DATE", "ADDRESS", "PHONE", "EMAIL"].map((name) => (
                  <span key={name} style={{ background: "rgba(160,77,44,0.08)", color: "var(--sienna)", fontFamily: "var(--font-mono)", fontSize: 10.5, fontWeight: 500, padding: "4px 10px", borderRadius: 4, letterSpacing: "0.02em" }}>
                    {name}
                  </span>
                ))}
              </div>
              <div style={{ marginTop: 18, paddingTop: 14, borderTop: "1px solid var(--border)" }}>
                <DispItem label="Burn true redaction" pct={68} />
                <DispItem label="Pseudonymize consistent token" pct={22} />
                <DispItem label="Date-shift relative dates" pct={10} />
              </div>
            </DesignCard>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginTop: 14 }}>
            <RuleBlock title="Learned Field Rules" value={displayed.field_rules_json} />
            <RuleBlock title="Learned Layout Rules" value={displayed.layout_rules_json} />
            <RuleBlock title="Semantic Rules" value={displayed.semantic_rules_json} />
            <RuleBlock title="Never Redact" value={displayed.never_redact_json} />
          </div>
        </>
      )}
    </div>
  );
}

function DispItem({ label, pct }: { label: string; pct: number }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 7 }}>
      <span style={{ flex: 1, fontSize: 11.5, color: "var(--ink-2)" }}>{label}</span>
      <div style={{ width: 80, height: 4, background: "var(--bg-canvas)", borderRadius: 100, overflow: "hidden" }}>
        <div style={{ width: `${pct}%`, height: "100%", background: "var(--sienna)", borderRadius: 100 }} />
      </div>
      <span style={{ fontFamily: "var(--font-mono)", fontSize: 10.5, color: "var(--ink-3)", minWidth: 32, textAlign: "right" }}>{pct}%</span>
    </div>
  );
}

function RuleBlock({ title, value }: { title: string; value: unknown }) {
  return (
    <div className="scroll" style={{ overflow: "hidden", borderRadius: 14, border: "1px solid var(--border)", background: "var(--surface)" }}>
      <div style={{ borderBottom: "1px solid var(--border)", padding: "12px 16px", fontFamily: "var(--font-serif)", fontSize: 15, fontWeight: 500 }}>{title}</div>
      <pre style={{ maxHeight: 220, overflow: "auto", margin: 0, background: "var(--chrome)", padding: 16, color: "var(--paper)", fontFamily: "var(--font-mono)", fontSize: 11, lineHeight: 1.65 }}>
        {JSON.stringify(value, null, 2)}
      </pre>
    </div>
  );
}

function BatchScreen({ profiles }: { profiles: RedactionProfile[] }) {
  const stagedRows = [
    { name: "sample_batch_01.pdf", match: 98.4, status: "ready", red: "—", unc: "—", review: "—" },
    { name: "sample_batch_02.pdf", match: 91.2, status: "queued", red: "—", unc: "—", review: "—" },
    { name: "low_match_intake.pdf", match: 73.4, status: "needs review", red: "—", unc: "—", review: "yes", flag: true },
  ];

  return (
    <div style={{ padding: "24px 28px 32px" }}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 22 }}>
        <div>
          <SectionLabel accent>Batch redaction</SectionLabel>
          <h1 style={{ fontFamily: "var(--font-serif)", fontSize: 28, fontWeight: 400, letterSpacing: "-0.02em", marginTop: 6, lineHeight: 1.1 }}>
            Apply profiles across similar documents.
          </h1>
          <div style={{ color: "var(--ink-3)", fontSize: 12.5, marginTop: 6, maxWidth: 620 }}>
            Profile match ≥ 85% allows automatic redaction. Low-match documents are flagged and routed to manual review.
          </div>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <SmallDesignButton onClick={() => undefined}>Add files</SmallDesignButton>
          <SmallDesignButton onClick={() => undefined} disabled>Run batch</SmallDesignButton>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1.2fr 1fr 1fr", gap: 12, marginBottom: 18 }}>
        <DesignMetric label="Profile" value={profiles.length ? profiles[0].name : "None"} detail={`${profiles.length} available`} />
        <DesignMetric label="Match gate" value="85%" detail="auto apply" />
        <DesignMetric label="Review gate" value="65%" detail="quick review" />
        <DesignMetric label="Runtime" value="Local" detail="private batch" />
      </div>

      <DesignCard style={{ padding: 0, overflow: "hidden" }}>
        <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr 1fr 1fr 1fr", padding: "10px 18px", borderBottom: "1px solid var(--border)", background: "var(--surface-2)", fontFamily: "var(--font-mono)", fontSize: 9.5, color: "var(--ink-4)", textTransform: "uppercase", letterSpacing: "0.12em" }}>
          <span>Filename</span><span>Match</span><span>Status</span><span style={{ textAlign: "right" }}>Redactions</span><span style={{ textAlign: "right" }}>Uncertain</span><span style={{ textAlign: "right" }}>Needs review</span>
        </div>
        {stagedRows.map((row, index) => (
          <div key={row.name} style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr 1fr 1fr 1fr", padding: "13px 18px", alignItems: "center", borderBottom: index < stagedRows.length - 1 ? "1px solid var(--border)" : "none" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
              <FilePlus2 size={13} color="var(--ink-4)" />
              <span style={{ fontSize: 12.5, fontWeight: 500 }}>{row.name}</span>
              {row.flag && <span style={designPill("error")}>low match</span>}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <div style={{ width: 50, height: 4, background: "var(--bg-canvas)", borderRadius: 100, overflow: "hidden" }}>
                <div style={{ width: `${row.match}%`, height: "100%", background: row.match >= 90 ? "var(--status-ready)" : row.match >= 75 ? "var(--sienna)" : "var(--status-error)" }} />
              </div>
              <span style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--ink-2)" }}>{row.match.toFixed(1)}%</span>
            </div>
            <span style={designPill(row.status === "needs review" ? "error" : "neutral")}>{row.status}</span>
            <span style={{ textAlign: "right", fontFamily: "var(--font-mono)", fontSize: 11.5, color: "var(--ink-4)" }}>{row.red}</span>
            <span style={{ textAlign: "right", fontFamily: "var(--font-mono)", fontSize: 11.5, color: "var(--ink-4)" }}>{row.unc}</span>
            <span style={{ textAlign: "right", fontFamily: "var(--font-mono)", fontSize: 11.5, color: row.review === "yes" ? "var(--status-error)" : "var(--ink-4)" }}>{row.review}</span>
          </div>
        ))}
      </DesignCard>
    </div>
  );
}

function ReportScreen({ verification }: { verification: VerificationResult | null }) {
  const possibleRemaining = verification?.possible_remaining_phi.length ?? 0;
  const warnings = verification?.warnings.length ?? 0;
  const status = verification?.verification_status ?? "pending";
  return (
    <div style={{ padding: "24px 28px 32px" }}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 22 }}>
        <div>
          <SectionLabel accent>Verification report</SectionLabel>
          <h1 style={{ fontFamily: "var(--font-serif)", fontSize: 28, fontWeight: 400, letterSpacing: "-0.02em", marginTop: 6, lineHeight: 1.1 }}>
            Post-export sweep
          </h1>
          <div style={{ color: "var(--ink-3)", fontSize: 12.5, marginTop: 6, maxWidth: 620 }}>
            Re-verification pass on the exported document text layer. Possible residual PHI is routed back to review.
          </div>
        </div>
        <SmallDesignButton onClick={() => undefined} disabled={!verification}>Audit JSON</SmallDesignButton>
      </div>

      <DesignCard style={{ padding: 0, overflow: "hidden", marginBottom: 18 }}>
        <div style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr 1fr 1fr", borderBottom: "1px solid var(--border)" }}>
          {[
            { label: "Overall status", val: status.toUpperCase(), tone: status === "pass" ? "var(--status-ready)" : status === "warning" ? "var(--sienna)" : "var(--status-error)" },
            { label: "Spans redacted", val: String(verification?.redactions_applied ?? 0) },
            { label: "Residual matches", val: String(possibleRemaining), tone: possibleRemaining > 0 ? "var(--sienna)" : "var(--status-ready)" },
            { label: "Warnings", val: String(warnings) },
          ].map((item, index) => (
            <div key={item.label} style={{ padding: "20px 22px", borderRight: index < 3 ? "1px solid var(--border)" : "none" }}>
              <div style={{ fontFamily: "var(--font-mono)", fontSize: 9.5, color: "var(--ink-4)", textTransform: "uppercase", letterSpacing: "0.12em" }}>{item.label}</div>
              <div style={{ fontFamily: "var(--font-serif)", fontSize: 32, fontWeight: 400, letterSpacing: "-0.025em", marginTop: 8, lineHeight: 1, color: item.tone || "var(--ink)" }}>{item.val}</div>
            </div>
          ))}
        </div>
        <div style={{ padding: "14px 22px", background: "var(--surface-2)", display: "flex", alignItems: "center", gap: 18, fontSize: 11, color: "var(--ink-3)", fontFamily: "var(--font-mono)" }}>
          <span>local model · private verification</span>
          <span>·</span>
          <span>assisted de-identification</span>
          <span style={{ marginLeft: "auto" }}>audit remains on this Mac</span>
        </div>
      </DesignCard>

      {!verification ? (
        <DesignCard style={{ padding: 42, textAlign: "center", color: "var(--ink-3)", fontSize: 13 }}>Export a redacted PDF to generate a verification report.</DesignCard>
      ) : (
        <RuleBlock title="Report JSON" value={verification} />
      )}
    </div>
  );
}

function DesignMetric({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <DesignCard style={{ padding: 14 }}>
      <div style={{ fontFamily: "var(--font-mono)", fontSize: 9.5, color: "var(--ink-4)", textTransform: "uppercase", letterSpacing: "0.12em" }}>{label}</div>
      <div style={{ fontFamily: "var(--font-serif)", fontSize: 24, fontWeight: 400, letterSpacing: "-0.02em", marginTop: 6, lineHeight: 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{value}</div>
      <div style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--ink-4)", marginTop: 6 }}>{detail}</div>
    </DesignCard>
  );
}

function designPill(tone: "neutral" | "error") {
  return {
    display: "inline-flex",
    width: "fit-content",
    alignItems: "center",
    borderRadius: 4,
    background: tone === "error" ? "rgba(184,70,61,0.10)" : "var(--bg-canvas)",
    color: tone === "error" ? "var(--status-error)" : "var(--ink-3)",
    fontFamily: "var(--font-mono)",
    fontSize: 10.5,
    fontWeight: 500,
    padding: "3px 8px",
    textTransform: "uppercase" as const,
    letterSpacing: "0.04em",
  };
}

function SettingsScreen() {
  const [provider, setProvider] = useState<"ollama" | "llama.cpp">("ollama");
  const [ollamaBaseUrl, setOllamaBaseUrl] = useState("http://localhost:11434");
  const [ollamaModel, setOllamaModel] = useState("qwen3.5:4b");
  const [llamaBaseUrl, setLlamaBaseUrl] = useState("http://127.0.0.1:18766");
  const [llamaModel, setLlamaModel] = useState("");
  const [modelDir, setModelDir] = useState("data/models");
  const [mode, setMode] = useState<"balanced" | "strict" | "fast">("balanced");
  const [autoReviewLowConfidence, setAutoReviewLowConfidence] = useState(false);
  const [requireEveryDocumentReview, setRequireEveryDocumentReview] = useState(true);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void api
      .getSettings()
      .then((settings) => {
        setProvider(settings.llm_provider === "llama.cpp" ? "llama.cpp" : "ollama");
        setOllamaBaseUrl(settings.ollama_base_url);
        setOllamaModel(settings.ollama_model);
        setLlamaBaseUrl(settings.llama_cpp_base_url);
        setLlamaModel(settings.llama_cpp_model);
        setModelDir(settings.model_dir);
        setMode(settings.mode === "strict" || settings.mode === "fast" ? settings.mode : "balanced");
        setAutoReviewLowConfidence(settings.automatically_review_low_confidence);
        setRequireEveryDocumentReview(settings.require_review_for_every_document);
      })
      .catch(() => undefined);
  }, []);

  function currentSettings(): AppSettings {
    return {
      llm_provider: provider,
      ollama_base_url: ollamaBaseUrl,
      ollama_model: ollamaModel,
      llama_cpp_base_url: llamaBaseUrl,
      llama_cpp_model: llamaModel,
      model_dir: modelDir,
      mode,
      automatically_review_low_confidence: autoReviewLowConfidence,
      require_review_for_every_document: requireEveryDocumentReview,
    };
  }

  async function testConnection() {
    setBusy(true);
    setMessage("");
    try {
      const result = await api.testRuntime(currentSettings());
      setMessage(`${result.message}${result.models?.length ? `: ${result.models.join(", ")}` : ""}`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Connection test failed");
    } finally {
      setBusy(false);
    }
  }

  async function saveSettings() {
    setBusy(true);
    setMessage("");
    try {
      await api.saveSettings(currentSettings());
      setMessage("Settings saved. New analysis, profile generation, export audit, and verification will use this runtime.");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Saving settings failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ padding: "24px 28px 32px", maxWidth: 820 }}>
      <SectionLabel accent>Settings</SectionLabel>
      <h1 style={{ fontFamily: "var(--font-serif)", fontSize: 28, fontWeight: 400, letterSpacing: "-0.02em", marginTop: 6, lineHeight: 1.1, marginBottom: 22 }}>
        Local model &amp; behavior
      </h1>

      <DesignCard style={{ marginBottom: 12 }}>
        <SettingRow
          label="Local inference engine"
          desc="All processing runs on this device. Choose between MLX-optimized for Apple Silicon or llama.cpp universal binary."
          control={
            <div style={{ display: "flex", gap: 6 }}>
              {[
                ["MLX", "llama.cpp"],
                ["llama.cpp", "llama.cpp"],
                ["Ollama", "ollama"],
              ].map(([label, value]) => {
                const active = provider === value && label !== "MLX";
                const isPreviewOnly = label === "MLX";
                return (
                  <button
                    key={label}
                    onClick={() => {
                      if (!isPreviewOnly) setProvider(value as "llama.cpp" | "ollama");
                    }}
                    style={{
                      padding: "5px 12px",
                      borderRadius: 6,
                      fontSize: 11.5,
                      cursor: isPreviewOnly ? "default" : "pointer",
                      background: active ? "var(--chrome)" : "var(--surface)",
                      color: active ? "var(--paper)" : "var(--ink-2)",
                      border: active ? "1px solid var(--chrome)" : "1px solid var(--border-2)",
                      fontFamily: "var(--font-display)",
                      fontWeight: 500,
                      opacity: isPreviewOnly ? 0.62 : 1,
                    }}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          }
        />
        <SettingRow
          label="Model"
          desc="Larger models catch more nuanced PHI but are slower."
          control={
            provider === "llama.cpp" ? (
              <select
                value={llamaModel}
                onChange={(event) => setLlamaModel(event.target.value)}
                style={designSelectStyle(270)}
              >
                <option value="">Select installed model</option>
                <option value="Qwen3-4B-Q4_K_M.gguf">Qwen3 4B · 2.5 GB</option>
                <option value="medgemma-27b-it-UD-IQ2_XXS.gguf">MedGemma 27B Lite · 7.85 GB</option>
                <option value="openai_gpt-oss-20b-Q4_K_M.gguf">GPT-OSS 20B · 11.7 GB</option>
              </select>
            ) : (
              <input
                value={ollamaModel}
                onChange={(event) => setOllamaModel(event.target.value)}
                placeholder="qwen3.5:4b"
                style={designInputStyle(260)}
              />
            )
          }
        />
        <SettingRow
          label="Review threshold"
          desc="Spans below this confidence are flagged for human review."
          control={
            <div style={{ display: "flex", alignItems: "center", gap: 10, width: 220 }}>
              <input type="range" min="50" max="99" value={mode === "strict" ? 90 : mode === "fast" ? 65 : 75} readOnly style={{ flex: 1, accentColor: "var(--sienna)" }} />
              <span style={{ fontFamily: "var(--font-mono)", fontSize: 11, minWidth: 30, textAlign: "right" }}>{mode === "strict" ? "90%" : mode === "fast" ? "65%" : "75%"}</span>
            </div>
          }
        />
        <SettingRow
          label="Runtime URL"
          desc="Internal service address used by the local backend."
          control={
            <input
              value={provider === "llama.cpp" ? llamaBaseUrl : ollamaBaseUrl}
              onChange={(event) => (provider === "llama.cpp" ? setLlamaBaseUrl(event.target.value) : setOllamaBaseUrl(event.target.value))}
              style={designInputStyle(260)}
            />
          }
          last
        />
      </DesignCard>

      <DesignCard style={{ marginBottom: 12 }}>
        <SettingRow
          label="Network access"
          desc="Phi Shield operates fully offline. Disable to guarantee airgap."
          control={<Toggle on={false} label="Disabled" />}
        />
        <SettingRow
          label="Telemetry"
          desc="Anonymous app-health pings. Never includes document content."
          control={<Toggle on={false} label="Off" />}
        />
        <SettingRow
          label="Analysis mode"
          desc="Controls the balance between recall, speed, and review burden."
          control={
            <div style={{ display: "flex", gap: 6 }}>
              {(["fast", "balanced", "strict"] as const).map((option) => (
                <button
                  key={option}
                  onClick={() => setMode(option)}
                  style={{
                    padding: "5px 12px",
                    borderRadius: 6,
                    fontSize: 11.5,
                    cursor: "pointer",
                    background: mode === option ? "var(--chrome)" : "var(--surface)",
                    color: mode === option ? "var(--paper)" : "var(--ink-2)",
                    border: mode === option ? "1px solid var(--chrome)" : "1px solid var(--border-2)",
                    fontFamily: "var(--font-display)",
                    fontWeight: 500,
                    textTransform: "capitalize",
                  }}
                >
                  {option}
                </button>
              ))}
            </div>
          }
        />
        <SettingRow
          label="Audit log retention"
          desc="Cryptographically signed audit packets remain on this device."
          control={<span style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--ink-2)" }}>365 days · local only</span>}
          last
        />
      </DesignCard>

      <DesignCard>
        <SettingRow
          label="Workspace location"
          desc="Files, profiles, and audit logs are stored here."
          control={<code style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--ink-2)", background: "var(--bg-canvas)", padding: "4px 10px", borderRadius: 4 }}>{modelDir}</code>}
        />
        <SettingRow
          label="Document review behavior"
          desc="Controls whether low-confidence items and every document must be reviewed."
          control={
            <div style={{ display: "flex", gap: 14 }}>
              <Toggle on={autoReviewLowConfidence} label="Low confidence" onClick={() => setAutoReviewLowConfidence(!autoReviewLowConfidence)} />
              <Toggle on={requireEveryDocumentReview} label="Every document" onClick={() => setRequireEveryDocumentReview(!requireEveryDocumentReview)} />
            </div>
          }
        />
        <SettingRow
          label="Runtime check"
          desc="Verify the local backend can reach the selected inference runtime and save these settings."
          control={
            <div style={{ display: "flex", gap: 8 }}>
              <SmallDesignButton onClick={testConnection} disabled={busy}>{busy ? "Testing..." : "Test runtime"}</SmallDesignButton>
              <SmallDesignButton onClick={saveSettings} disabled={busy}>Save</SmallDesignButton>
            </div>
          }
          last
        />
      </DesignCard>

      {message && (
        <div style={{ marginTop: 12, padding: "10px 12px", borderRadius: 8, background: "var(--surface)", border: "1px solid var(--border)", color: "var(--ink-3)", fontSize: 12 }}>
          {message}
        </div>
      )}
    </div>
  );
}

function DesignCard({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return (
    <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 14, padding: 18, position: "relative", ...style }}>
      {children}
    </div>
  );
}

function SectionLabel({ children, accent }: { children: ReactNode; accent?: boolean }) {
  return (
    <div
      style={{
        fontFamily: "var(--font-mono)",
        fontSize: 10,
        fontWeight: 500,
        color: accent ? "var(--sienna)" : "var(--ink-4)",
        textTransform: "uppercase",
        letterSpacing: "0.14em",
        display: "flex",
        alignItems: "center",
        gap: 8,
      }}
    >
      {accent && <span style={{ width: 16, height: 1, background: "var(--sienna)", display: "inline-block" }} />}
      {children}
    </div>
  );
}

function SettingRow({ label, desc, control, last }: { label: string; desc: string; control: ReactNode; last?: boolean }) {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "1fr auto",
        gap: 24,
        alignItems: "center",
        padding: "16px 4px",
        borderBottom: last ? "none" : "1px solid var(--border)",
      }}
    >
      <div>
        <div style={{ fontWeight: 600, fontSize: 13, color: "var(--ink)" }}>{label}</div>
        <div style={{ fontSize: 11.5, color: "var(--ink-3)", marginTop: 3, maxWidth: 440 }}>{desc}</div>
      </div>
      <div>{control}</div>
    </div>
  );
}

function Toggle({ on, label, onClick }: { on: boolean; label: string; onClick?: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      style={{ display: "flex", alignItems: "center", gap: 8, border: 0, background: "transparent", cursor: onClick ? "pointer" : "default", padding: 0 }}
    >
      <div
        style={{
          width: 32,
          height: 18,
          borderRadius: 100,
          background: on ? "var(--sienna)" : "var(--bg-canvas)",
          border: "1px solid var(--border-2)",
          position: "relative",
          transition: "background 0.2s",
        }}
      >
        <div
          style={{
            width: 14,
            height: 14,
            borderRadius: "50%",
            background: "var(--paper)",
            position: "absolute",
            top: 1,
            left: on ? 16 : 1,
            transition: "left 0.2s",
            boxShadow: "0 1px 2px rgba(0,0,0,0.2)",
          }}
        />
      </div>
      <span style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--ink-3)" }}>{label}</span>
    </button>
  );
}

function SmallDesignButton({ children, onClick, disabled }: { children: ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      style={{
        padding: "6px 10px",
        borderRadius: 6,
        fontSize: 11.5,
        cursor: disabled ? "default" : "pointer",
        background: "var(--surface)",
        color: "var(--ink-2)",
        border: "1px solid var(--border-2)",
        fontFamily: "var(--font-display)",
        fontWeight: 500,
        opacity: disabled ? 0.55 : 1,
      }}
    >
      {children}
    </button>
  );
}

function designInputStyle(width: number): CSSProperties {
  return {
    width,
    padding: "5px 10px",
    borderRadius: 6,
    fontSize: 11.5,
    background: "var(--surface)",
    border: "1px solid var(--border-2)",
    fontFamily: "var(--font-display)",
    color: "var(--ink)",
    outline: "none",
  };
}

function designSelectStyle(width: number): CSSProperties {
  return {
    ...designInputStyle(width),
    padding: "5px 28px 5px 10px",
    cursor: "pointer",
    appearance: "none",
    WebkitAppearance: "none",
    backgroundImage:
      "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='10' viewBox='0 0 24 24' fill='none' stroke='%236b645b' stroke-width='2.5'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E\")",
    backgroundRepeat: "no-repeat",
    backgroundPosition: "right 8px center",
  };
}
