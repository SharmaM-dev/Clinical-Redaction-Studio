import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  FilePlus2,
  Loader2,
  Minus,
  Plus,
  Save,
  Shield,
  X,
  ZoomIn,
} from "lucide-react";
import { api, getBackendDataUrl } from "../lib/api";
import { percent } from "../lib/utils";
import { Button } from "./Button";
import type {
  CandidateStatus,
  RedactionCandidate,
  RedactionCategory,
  RedactionPreviewResponse,
  ReviewPayloadItem,
} from "../types/api";
import { CATEGORIES as CATEGORY_OPTIONS } from "../types/api";

/* ─── Category color system ─── */

const CAT_COLORS: Record<string, { hl: string; hlSel: string; dot: string; bg: string; tx: string; border: string }> = {
  PATIENT_NAME:            { hl: "rgba(192,57,43,0.18)",  hlSel: "rgba(192,57,43,0.35)",  dot: "#c0392b", bg: "#fde8e5", tx: "#922b21", border: "#c0392b" },
  PROVIDER_NAME:           { hl: "rgba(39,174,96,0.16)",  hlSel: "rgba(39,174,96,0.32)",  dot: "#27ae60", bg: "#e8f8f0", tx: "#1e8449", border: "#27ae60" },
  MEDICAL_RECORD_NUMBER:   { hl: "rgba(142,68,173,0.18)", hlSel: "rgba(142,68,173,0.34)", dot: "#8e44ad", bg: "#f0e6f6", tx: "#6c3483", border: "#8e44ad" },
  HEALTH_CARD_NUMBER:      { hl: "rgba(142,68,173,0.15)", hlSel: "rgba(142,68,173,0.30)", dot: "#8e44ad", bg: "#f0e6f6", tx: "#6c3483", border: "#8e44ad" },
  DATE_OF_BIRTH:           { hl: "rgba(243,156,18,0.18)", hlSel: "rgba(243,156,18,0.34)", dot: "#f39c12", bg: "#fef5e0", tx: "#b7791f", border: "#f39c12" },
  DATE:                    { hl: "rgba(230,126,34,0.16)", hlSel: "rgba(230,126,34,0.32)", dot: "#e67e22", bg: "#fdf2e9", tx: "#a04000", border: "#e67e22" },
  ORGANIZATION:            { hl: "rgba(41,128,185,0.16)", hlSel: "rgba(41,128,185,0.32)", dot: "#2980b9", bg: "#e8f0fe", tx: "#1a5276", border: "#2980b9" },
  PHONE:                   { hl: "rgba(6,182,212,0.14)",  hlSel: "rgba(6,182,212,0.28)",  dot: "#0891b2", bg: "#e0f7fa", tx: "#155e75", border: "#0891b2" },
  EMAIL:                   { hl: "rgba(6,182,212,0.14)",  hlSel: "rgba(6,182,212,0.28)",  dot: "#0891b2", bg: "#e0f7fa", tx: "#155e75", border: "#0891b2" },
  ADDRESS:                 { hl: "rgba(16,185,129,0.14)", hlSel: "rgba(16,185,129,0.28)", dot: "#10b981", bg: "#d1fae5", tx: "#065f46", border: "#10b981" },
  LOCATION:                { hl: "rgba(16,185,129,0.14)", hlSel: "rgba(16,185,129,0.28)", dot: "#10b981", bg: "#d1fae5", tx: "#065f46", border: "#10b981" },
  ACCOUNT_NUMBER:          { hl: "rgba(239,68,68,0.14)",  hlSel: "rgba(239,68,68,0.28)",  dot: "#ef4444", bg: "#fee2e2", tx: "#991b1b", border: "#ef4444" },
  DEVICE_IDENTIFIER:       { hl: "rgba(139,92,246,0.14)", hlSel: "rgba(139,92,246,0.28)", dot: "#8b5cf6", bg: "#ede9fe", tx: "#5b21b6", border: "#8b5cf6" },
  INDIRECT_IDENTIFIER:     { hl: "rgba(236,72,153,0.16)", hlSel: "rgba(236,72,153,0.32)", dot: "#ec4899", bg: "#fce7f3", tx: "#9d174d", border: "#ec4899" },
  URL:                     { hl: "rgba(100,116,139,0.12)",hlSel: "rgba(100,116,139,0.24)",dot: "#64748b", bg: "#f1f5f9", tx: "#334155", border: "#64748b" },
  IP_ADDRESS:              { hl: "rgba(100,116,139,0.12)",hlSel: "rgba(100,116,139,0.24)",dot: "#64748b", bg: "#f1f5f9", tx: "#334155", border: "#64748b" },
  BIOMETRIC_IDENTIFIER:    { hl: "rgba(168,85,247,0.14)", hlSel: "rgba(168,85,247,0.28)", dot: "#a855f7", bg: "#f3e8ff", tx: "#7e22ce", border: "#a855f7" },
  IMAGE_OR_FACE:           { hl: "rgba(168,85,247,0.14)", hlSel: "rgba(168,85,247,0.28)", dot: "#a855f7", bg: "#f3e8ff", tx: "#7e22ce", border: "#a855f7" },
  OTHER_UNIQUE_IDENTIFIER: { hl: "rgba(100,116,139,0.12)",hlSel: "rgba(100,116,139,0.24)",dot: "#94a3b8", bg: "#f1f5f9", tx: "#475569", border: "#94a3b8" },
  UNKNOWN:                 { hl: "rgba(100,116,139,0.10)",hlSel: "rgba(100,116,139,0.22)",dot: "#94a3b8", bg: "#f1f5f9", tx: "#475569", border: "#94a3b8" },
};

function catColor(cat: string) {
  return CAT_COLORS[cat] ?? CAT_COLORS.UNKNOWN;
}

function isAccepted(c: RedactionCandidate) {
  return c.status === "accepted" || c.status === "edited";
}

function prettyCategory(cat: string) {
  return cat.replace(/_/g, " ");
}

/* Build a preview payload for ALL candidates so we get PDF rects for every span */
function allCandidatesPayload(items: RedactionCandidate[]): ReviewPayloadItem[] {
  return items.map((c) => ({
    candidate_id: c.id,
    exact_text: c.exact_text,
    category: c.category,
    page_number: c.page_number,
    bbox: c.bbox,
    start_char: c.start_char,
    end_char: c.end_char,
    status: "accepted" as CandidateStatus,
    action: "redact" as const,
    replacement_text: c.replacement_text || "[REDACTED]",
    reviewer_note: "",
  }));
}

function acceptedPayload(items: RedactionCandidate[]): ReviewPayloadItem[] {
  return items.filter(isAccepted).map((c) => ({
    candidate_id: c.source === "user" ? undefined : c.id,
    exact_text: c.exact_text,
    category: c.category,
    page_number: c.page_number,
    bbox: c.bbox,
    start_char: c.start_char,
    end_char: c.end_char,
    status: c.status,
    action: c.status === "rejected" ? ("keep" as const) : ("redact" as const),
    replacement_text: c.replacement_text || "[REDACTED]",
    reviewer_note: "",
  }));
}

/* ─── Rect lookup: candidate_id → rects ─── */
interface HighlightRect {
  candidateId: string;
  category: string;
  pageNumber: number;
  rect: [number, number, number, number];
  exactText: string;
}

function buildHighlightMap(preview: RedactionPreviewResponse | null): Map<string, HighlightRect[]> {
  const map = new Map<string, HighlightRect[]>();
  if (!preview) return map;
  for (const r of preview.redactions) {
    const id = r.candidate_id ?? "";
    const list = map.get(id) ?? [];
    list.push({
      candidateId: id,
      category: r.category,
      pageNumber: r.page_number,
      rect: r.rect,
      exactText: r.exact_text,
    });
    map.set(id, list);
  }
  return map;
}

/* ════════════════════════════════════════════════════════
   Main ReviewScreen
   ════════════════════════════════════════════════════════ */

export interface ReviewScreenProps {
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
}

export function ReviewScreen(props: ReviewScreenProps) {
  const {
    documentId, filename, parsedText, candidates, updateCandidate, markCandidate,
    acceptAllHighConfidence, saveReview, createProfile, exportRedactedPdf,
    addManualCandidate, busy, acceptedCount, apiBase,
  } = props;

  const [selectedSpanId, setSelectedSpanId] = useState<string | null>(null);
  const [allPreview, setAllPreview] = useState<RedactionPreviewResponse | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [pageImageUrls, setPageImageUrls] = useState<Record<number, string>>({});
  const [currentPage, setCurrentPage] = useState(1);
  const [zoom, setZoom] = useState(100);
  const [categoryFilter, setCategoryFilter] = useState<string>("all");

  const spanListRef = useRef<HTMLDivElement>(null);
  const spanRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const pageRefs = useRef<Record<number, HTMLDivElement | null>>({});

  const totalPages = allPreview?.pages.length ?? 0;
  const pendingCount = candidates.filter((c) => c.status === "pending").length;
  const rejectedCount = candidates.filter((c) => c.status === "rejected").length;
  const lowConfCount = candidates.filter((c) => c.confidence < 0.75).length;

  const highlightMap = useMemo(() => buildHighlightMap(allPreview), [allPreview]);

  const selectedCandidate = useMemo(
    () => (selectedSpanId ? candidates.find((c) => c.id === selectedSpanId) ?? null : null),
    [selectedSpanId, candidates],
  );

  const filteredCandidates = useMemo(() => {
    if (categoryFilter === "all") return candidates;
    return candidates.filter((c) => c.category === categoryFilter);
  }, [candidates, categoryFilter]);

  /* Load preview rects for ALL candidates */
  useEffect(() => {
    if (!documentId || candidates.length === 0) {
      setAllPreview(null);
      setPreviewError(null);
      return;
    }
    const timer = window.setTimeout(() => {
      setPreviewLoading(true);
      setPreviewError(null);
      api
        .previewRedactions(documentId, allCandidatesPayload(candidates))
        .then((preview) => {
          setAllPreview({
            ...preview,
            pages: Array.isArray(preview.pages) ? preview.pages : [],
            redactions: Array.isArray(preview.redactions) ? preview.redactions : [],
            unmatched: Array.isArray(preview.unmatched) ? preview.unmatched : [],
          });
        })
        .catch((error) => {
          setAllPreview(null);
          setPreviewError(error instanceof Error ? error.message : "Document preview could not be rendered.");
        })
        .finally(() => setPreviewLoading(false));
    }, 300);
    return () => window.clearTimeout(timer);
  }, [documentId, candidates]);

  /* Load page images */
  useEffect(() => {
    let cancelled = false;
    setPageImageUrls({});
    if (!allPreview) return;
    void Promise.all(
      allPreview.pages.map(async (page) => {
        const src = await getBackendDataUrl(`${page.image_url}?zoom=2`, "image/png").catch(() => `${apiBase}${page.image_url}?zoom=2`);
        return [page.page_number, src] as const;
      }),
    )
      .then((entries) => { if (!cancelled) setPageImageUrls(Object.fromEntries(entries)); })
      .catch(() => {
        if (!cancelled && allPreview) {
          setPageImageUrls(Object.fromEntries(allPreview.pages.map((p) => [p.page_number, `${apiBase}${p.image_url}?zoom=2`])));
        }
      });
    return () => { cancelled = true; };
  }, [apiBase, allPreview]);

  /* Scroll sidebar to selected span */
  useEffect(() => {
    if (!selectedSpanId) return;
    const el = spanRefs.current[selectedSpanId];
    el?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [selectedSpanId]);

  const scrollToPage = useCallback((pageNum: number) => {
    setCurrentPage(pageNum);
    pageRefs.current[pageNum]?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  function selectSpan(id: string) {
    if (!id) return;
    setSelectedSpanId((prev) => (prev === id ? null : id));
    const c = candidates.find((x) => x.id === id);
    if (c?.page_number) scrollToPage(c.page_number);
  }

  function rejectAll() {
    candidates.forEach((c) => markCandidate(c.id, "rejected"));
  }

  function acceptAll() {
    acceptAllHighConfidence();
  }

  /* ─── No document state ─── */
  if (!documentId) {
    return (
      <div className="rv-empty">
        <div className="rv-empty-icon"><Shield size={48} /></div>
        <div className="rv-empty-title">Upload and analyze a document</div>
        <div className="rv-empty-sub">Go to Upload Sample, drop a PDF, and click Analyze with Local AI.</div>
      </div>
    );
  }

  return (
    <div className="rv-root">
      {/* ── Header ── */}
      <div className="rv-header">
        <div className="rv-header-left">
          <span className="rv-step-label">— Step 3 of 3 · Review Highlights</span>
          <h2 className="rv-span-count">
            <em>{candidates.length} spans</em> detected in {filename}
          </h2>
        </div>
        <div className="rv-header-actions">
          <button className="rv-action-btn rv-action-reject" onClick={rejectAll} disabled={busy || candidates.length === 0}>
            <X size={14} /> Reject all
          </button>
          <button className="rv-action-btn rv-action-accept" onClick={acceptAll} disabled={busy || candidates.length === 0}>
            <Check size={14} /> Accept all
          </button>
          <Button variant="primary" onClick={exportRedactedPdf} disabled={busy || acceptedCount === 0}>
            Export redacted
          </Button>
        </div>
      </div>

      {/* ── Main two-column layout ── */}
      <div className="rv-columns">
        {/* LEFT: PDF viewer */}
        <div className="rv-pdf-col">
          {/* Toolbar */}
          <div className="rv-pdf-toolbar">
            <span className="rv-pdf-filename">{filename} · Page {currentPage} of {totalPages || "?"}</span>
            <div className="rv-pdf-controls">
              <span className="rv-zoom-label">zoom {zoom}%</span>
              <button className="rv-tool-btn" onClick={() => setZoom((z) => Math.max(50, z - 25))} title="Zoom out"><Minus size={14} /></button>
              <button className="rv-tool-btn" onClick={() => setZoom((z) => Math.min(200, z + 25))} title="Zoom in"><Plus size={14} /></button>
              <select
                className="rv-cat-filter"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
              >
                <option value="all">all types</option>
                {CATEGORY_OPTIONS.map((c) => (
                  <option key={c} value={c}>{prettyCategory(c)}</option>
                ))}
              </select>
            </div>
          </div>

          {/* PDF pages */}
          <div className="rv-pdf-scroll scroll">
            {previewLoading && !allPreview && (
              <div className="rv-pdf-loading">
                <Loader2 size={24} className="animate-spin" />
                <span>Rendering document preview…</span>
              </div>
            )}
            {!previewLoading && previewError && (
              <PreviewFallback title="PDF preview unavailable" message={previewError} parsedText={parsedText} />
            )}
            {!previewLoading && !previewError && allPreview && allPreview.pages.length === 0 && (
              <PreviewFallback title="No page preview available" message="The document was analyzed, but no rendered PDF pages were returned." parsedText={parsedText} />
            )}
            {allPreview?.pages.map((page) => {
              const pageHighlights = allPreview.redactions.filter(
                (r) => r.page_number === page.page_number && (categoryFilter === "all" || r.category === categoryFilter),
              );
              return (
                <div
                  key={page.page_number}
                  ref={(el) => { pageRefs.current[page.page_number] = el; }}
                  className="rv-page-wrap"
                >
                  <div
                    className="rv-page"
                    style={{ width: `${zoom}%`, maxWidth: zoom > 100 ? "none" : undefined }}
                  >
                    <img
                      src={pageImageUrls[page.page_number] || `${apiBase}${page.image_url}?zoom=2`}
                      alt={`Page ${page.page_number}`}
                      className="rv-page-img"
                      draggable={false}
                    />
                    {/* Highlight overlays */}
                    {pageHighlights.map((r, idx) => {
                      const [x0, y0, x1, y1] = r.rect;
                      if (!Number.isFinite(page.width) || !Number.isFinite(page.height) || page.width <= 0 || page.height <= 0) return null;
                      if (![x0, y0, x1, y1].every(Number.isFinite) || x1 <= x0 || y1 <= y0) return null;
                      const cid = r.candidate_id ?? "";
                      const isSelected = selectedSpanId === cid;
                      const cand = candidates.find((c) => c.id === cid);
                      const isRejected = cand?.status === "rejected";
                      const colors = catColor(r.category);
                      return (
                        <div
                          key={`${page.page_number}-${idx}`}
                          className={`rv-highlight ${isSelected ? "is-selected" : ""} ${isRejected ? "is-rejected" : ""}`}
                          title={`${prettyCategory(r.category)}: ${r.exact_text}`}
                          onClick={() => selectSpan(cid)}
                          style={{
                            left: `${(x0 / page.width) * 100}%`,
                            top: `${(y0 / page.height) * 100}%`,
                            width: `${((x1 - x0) / page.width) * 100}%`,
                            height: `${((y1 - y0) / page.height) * 100}%`,
                            backgroundColor: isSelected ? colors.hlSel : colors.hl,
                            borderColor: isSelected ? colors.border : "transparent",
                          }}
                        />
                      );
                    })}
                  </div>
                  {/* Page nav arrows */}
                  <div className="rv-page-nav">
                    <button
                      className="rv-page-nav-btn"
                      disabled={page.page_number <= 1}
                      onClick={() => scrollToPage(page.page_number - 1)}
                    >
                      <ChevronLeft size={16} />
                    </button>
                    <span className="rv-page-num">Page {page.page_number}</span>
                    <button
                      className="rv-page-nav-btn"
                      disabled={page.page_number >= totalPages}
                      onClick={() => scrollToPage(page.page_number + 1)}
                    >
                      <ChevronRight size={16} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Model status chip */}
          <div className="rv-model-chip">
            <span className="rv-model-dot" />
            Local model ready
          </div>
        </div>

        {/* RIGHT: Detected spans + detail drawer */}
        <div className="rv-spans-col">
          {/* Spans header */}
          <div className="rv-spans-header">
            <h3 className="rv-spans-title">Detected spans</h3>
            {lowConfCount > 0 && (
              <span className="rv-low-conf-badge">
                <AlertTriangle size={12} /> {lowConfCount} low conf
              </span>
            )}
          </div>

          {/* Spans list */}
          <div className="rv-spans-list scroll" ref={spanListRef}>
            {filteredCandidates.length === 0 && (
              <div className="rv-spans-empty">No spans detected. Run analysis first.</div>
            )}
            {filteredCandidates.map((c) => {
              const colors = catColor(c.category);
              const isSelected = selectedSpanId === c.id;
              const isAcc = isAccepted(c);
              const isRej = c.status === "rejected";
              return (
                <div
                  key={c.id}
                  ref={(el) => { spanRefs.current[c.id] = el; }}
                  className={`rv-span-card ${isSelected ? "is-selected" : ""} ${isRej ? "is-rejected" : ""} ${isAcc ? "is-accepted" : ""}`}
                  onClick={() => selectSpan(c.id)}
                >
                  <div className="rv-span-dot" style={{ backgroundColor: colors.dot }} />
                  <div className="rv-span-body">
                    <div className="rv-span-cat-row">
                      <span className="rv-span-cat" style={{ color: colors.tx }}>{prettyCategory(c.category)}</span>
                      <span className="rv-span-conf">{percent(c.confidence)}</span>
                    </div>
                    <div className="rv-span-text">{c.exact_text}</div>
                    <div className="rv-span-meta">
                      {c.page_number && <span>p. {c.page_number}</span>}
                      {isAcc && <span className="rv-span-status-acc">accepted</span>}
                      {isRej && <span className="rv-span-status-rej">rejected</span>}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Detail drawer */}
          {selectedCandidate && (
            <SpanDetailDrawer
              candidate={selectedCandidate}
              updateCandidate={updateCandidate}
              markCandidate={markCandidate}
            />
          )}

          {/* Bottom actions */}
          <div className="rv-bottom-actions">
            <Button onClick={saveReview} disabled={busy || candidates.length === 0}>
              <Save size={14} /> Save review
            </Button>
            <Button variant="primary" onClick={createProfile} disabled={busy || acceptedCount === 0}>
              Create profile
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function PreviewFallback({ title, message, parsedText }: { title: string; message: string; parsedText: string }) {
  return (
    <div className="rv-preview-fallback">
      <div className="rv-preview-fallback-card">
        <AlertTriangle size={22} />
        <div>
          <div className="rv-preview-fallback-title">{title}</div>
          <div className="rv-preview-fallback-message">{message}</div>
        </div>
      </div>
      {parsedText ? (
        <pre className="rv-preview-text">{parsedText.slice(0, 12000)}</pre>
      ) : (
        <div className="rv-preview-empty-text">No extracted text is available for this document yet.</div>
      )}
    </div>
  );
}

/* ════════════════════════════════════════════════════════
   Span Detail Drawer
   ════════════════════════════════════════════════════════ */

function SpanDetailDrawer({
  candidate: c,
  updateCandidate,
  markCandidate,
}: {
  candidate: RedactionCandidate;
  updateCandidate: (id: string, patch: Partial<RedactionCandidate>) => void;
  markCandidate: (id: string, status: CandidateStatus) => void;
}) {
  const colors = catColor(c.category);
  const [reclassOpen, setReclassOpen] = useState(false);

  return (
    <div className="rv-detail">
      {/* Category + location */}
      <div className="rv-detail-top">
        <span className="rv-detail-cat-badge" style={{ backgroundColor: colors.bg, color: colors.tx }}>
          {prettyCategory(c.category)}
        </span>
        <span className="rv-detail-loc">
          {c.page_number ? `page ${c.page_number}` : ""}
          {c.start_char != null && c.end_char != null ? ` · char ${c.start_char}–${c.end_char}` : ""}
        </span>
      </div>

      {/* Exact text */}
      <div className="rv-detail-text">"{c.exact_text}"</div>

      {/* Context */}
      {c.surrounding_context && (
        <div className="rv-detail-ctx">…{c.surrounding_context}…</div>
      )}

      {/* Metrics */}
      <div className="rv-detail-metrics">
        <div className="rv-metric">
          <span className="rv-metric-label">confidence</span>
          <span className="rv-metric-val">{percent(c.confidence)} match confidence</span>
        </div>
        <div className="rv-metric">
          <span className="rv-metric-label">source</span>
          <span className="rv-metric-val">{c.source === "llm" ? "LLM detected" : c.source === "rule" ? "Rule matched" : "User added"}</span>
        </div>
      </div>

      {/* Action buttons */}
      <div className="rv-detail-actions">
        <button
          className={`rv-act-btn rv-act-accept ${isAccepted(c) ? "is-active" : ""}`}
          onClick={() => markCandidate(c.id, "accepted")}
        >
          <CheckCircle2 size={14} /> Accept
        </button>
        <button
          className={`rv-act-btn rv-act-reject ${c.status === "rejected" ? "is-active" : ""}`}
          onClick={() => markCandidate(c.id, "rejected")}
        >
          <X size={14} /> Reject
        </button>
        <div className="rv-reclass-wrap">
          <button className="rv-act-btn" onClick={() => setReclassOpen(!reclassOpen)}>
            Reclassify…
          </button>
          {reclassOpen && (
            <select
              className="rv-reclass-select"
              value={c.category}
              onChange={(e) => {
                updateCandidate(c.id, { category: e.target.value as RedactionCategory, status: "edited" });
                setReclassOpen(false);
              }}
            >
              {CATEGORY_OPTIONS.map((cat) => (
                <option key={cat} value={cat}>{prettyCategory(cat)}</option>
              ))}
            </select>
          )}
        </div>
        <button
          className="rv-act-btn"
          onClick={() => updateCandidate(c.id, { replacement_text: "[PSEUDONYMIZED]", status: "edited" })}
        >
          Pseudonymize
        </button>
      </div>
    </div>
  );
}
