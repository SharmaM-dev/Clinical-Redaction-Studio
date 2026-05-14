import type {
  AnalyzeResponse,
  DocumentSummary,
  ParsedDocument,
  RedactionCandidate,
  RedactionPreviewResponse,
  RedactionProfile,
  ReviewPayloadItem,
  UploadResponse,
  VerificationResult,
} from "../types/api";

export const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "http://127.0.0.1:8000";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, init);
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.detail ?? `Request failed: ${response.status}`);
  }
  return response.json() as Promise<T>;
}

export const api = {
  listDocuments: () => request<DocumentSummary[]>("/documents"),
  uploadDocument: async (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<UploadResponse>("/documents/upload", { method: "POST", body: form });
  },
  getDocument: (documentId: string) => request<{ document: DocumentSummary; parsed: ParsedDocument | null }>(`/documents/${documentId}`),
  parseDocument: (documentId: string) => request<ParsedDocument>(`/documents/${documentId}/parse`, { method: "POST" }),
  analyzeDocument: (documentId: string) => request<AnalyzeResponse>(`/documents/${documentId}/analyze`, { method: "POST" }),
  listCandidates: (documentId: string) => request<RedactionCandidate[]>(`/documents/${documentId}/candidates`),
  saveReview: (documentId: string, reviews: ReviewPayloadItem[]) =>
    request<{ saved_count: number }>(`/documents/${documentId}/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reviews }),
    }),
  previewRedactions: (documentId: string, reviews: ReviewPayloadItem[]) =>
    request<RedactionPreviewResponse>(`/documents/${documentId}/redaction-preview`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reviews }),
    }),
  createProfile: (documentId: string) =>
    request<{ profile: RedactionProfile; warnings: string[] }>(`/profiles/from-document/${documentId}`, { method: "POST" }),
  listProfiles: () => request<RedactionProfile[]>("/profiles"),
  exportPdf: (documentId: string) => request<VerificationResult>(`/export/pdf/${documentId}`, { method: "POST" }),
  verifyDocument: (documentId: string) => request<VerificationResult>(`/verify/${documentId}`, { method: "POST" }),
  documentFileUrl: (documentId: string) => `${API_BASE}/documents/${documentId}/file`,
};
