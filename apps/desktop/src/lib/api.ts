import type {
  AnalyzeResponse,
  AppSettings,
  AppStoragePaths,
  DocumentSummary,
  LocalModel,
  LlamaServerStatus,
  ModelDownloadProgress,
  ModelDownloadResult,
  ParsedDocument,
  RedactionCandidate,
  RedactionPreviewResponse,
  RedactionProfile,
  ReviewPayloadItem,
  UploadResponse,
  VerificationResult,
} from "../types/api";

declare global {
  interface Window {
    __TAURI_INTERNALS__?: unknown;
  }
}

const FALLBACK_API_BASE = import.meta.env.VITE_API_BASE_URL ?? "http://127.0.0.1:8000";

export let API_BASE = FALLBACK_API_BASE;
let apiBasePromise: Promise<string> | null = null;

export async function getApiBase(): Promise<string> {
  if (apiBasePromise) {
    return apiBasePromise;
  }
  apiBasePromise = resolveApiBase();
  API_BASE = await apiBasePromise;
  return API_BASE;
}

export function isDesktopRuntime(): boolean {
  return Boolean(window.__TAURI_INTERNALS__);
}

export async function getAppStoragePaths(): Promise<AppStoragePaths> {
  if (!isDesktopRuntime()) {
    return {
      app_support: "data",
      models: "data/models",
      profiles: "data/profiles",
      working: "data/uploads",
      database: "data/app.db",
    };
  }
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<AppStoragePaths>("prepare_app_storage");
}

export async function listLocalModels(): Promise<LocalModel[]> {
  if (!isDesktopRuntime()) {
    return [];
  }
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<LocalModel[]>("list_local_models");
}

export async function openModelsFolder(): Promise<string | null> {
  if (!isDesktopRuntime()) {
    return null;
  }
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<string>("open_models_folder");
}

export async function downloadModel(url: string, filename: string): Promise<ModelDownloadResult> {
  if (!isDesktopRuntime()) {
    throw new Error("Model downloads are available in the desktop app.");
  }
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<ModelDownloadResult>("download_model", { url, filename });
}

export async function listenModelDownloadProgress(
  callback: (progress: ModelDownloadProgress) => void,
): Promise<(() => void) | null> {
  if (!isDesktopRuntime()) {
    return null;
  }
  const { listen } = await import("@tauri-apps/api/event");
  return listen<ModelDownloadProgress>("model-download-progress", (event) => callback(event.payload));
}

export async function getLlamaServerStatus(): Promise<LlamaServerStatus | null> {
  if (!isDesktopRuntime()) {
    return null;
  }
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<LlamaServerStatus>("get_llama_server_status");
}

export async function startLlamaServer(modelName: string): Promise<LlamaServerStatus> {
  if (!isDesktopRuntime()) {
    return {
      running: false,
      url: "http://127.0.0.1:18766",
      model_path: null,
    };
  }
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<LlamaServerStatus>("start_llama_server", { modelName });
}

export async function stopLlamaServer(): Promise<LlamaServerStatus | null> {
  if (!isDesktopRuntime()) {
    return null;
  }
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<LlamaServerStatus>("stop_llama_server");
}

export async function getBackendDataUrl(path: string, mimeType?: string): Promise<string> {
  if (!isDesktopRuntime()) {
    const baseUrl = await getApiBase();
    return `${baseUrl}${path}`;
  }
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<string>("backend_binary_data_url", { path, mimeType });
}

function toError(error: unknown, fallback: string): Error {
  if (error instanceof Error) return error;
  if (typeof error === "string") return new Error(error);
  return new Error(fallback);
}

async function resolveApiBase(): Promise<string> {
  if (!window.__TAURI_INTERNALS__) {
    return FALLBACK_API_BASE;
  }

  try {
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke("prepare_app_storage");
    return await invoke<string>("start_backend_sidecar");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Local Phi Shield backend could not start: ${message}`);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  if (isDesktopRuntime()) {
    const { invoke } = await import("@tauri-apps/api/core");
    const bodyJson = typeof init?.body === "string" ? init.body : undefined;
    const method = init?.method ?? "GET";
    try {
      const raw = await invoke<string>("backend_request", { method, path, bodyJson });
      return JSON.parse(raw) as T;
    } catch (error) {
      throw toError(error, "Local backend request failed.");
    }
  }

  const baseUrl = await getApiBase();
  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, init);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Local backend request failed. Restart Phi Shield and try again. Details: ${message}`);
  }
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.detail ?? `Request failed: ${response.status}`);
  }
  return response.json() as Promise<T>;
}

export const api = {
  listDocuments: () => request<DocumentSummary[]>("/documents"),
  uploadDocument: async (file: File) => {
    if (isDesktopRuntime()) {
      const { invoke } = await import("@tauri-apps/api/core");
      const bytes = Array.from(new Uint8Array(await file.arrayBuffer()));
      try {
        const raw = await invoke<string>("backend_upload_document", { filename: file.name, bytes });
        return JSON.parse(raw) as UploadResponse;
      } catch (error) {
        throw toError(error, "Upload failed.");
      }
    }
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
  getSettings: () => request<AppSettings>("/settings"),
  saveSettings: (settings: AppSettings) =>
    request<AppSettings>("/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(settings),
    }),
  testRuntime: (settings: AppSettings) =>
    request<{ ok: boolean; message: string; models: string[]; provider: string }>("/settings/test-runtime", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(settings),
    }),
  documentFileUrl: (documentId: string) => `${API_BASE}/documents/${documentId}/file`,
};
