export type DocumentStatus = "uploaded" | "parsing" | "analyzing" | "ready_for_review" | "error" | "redacted";
export type FileType = "pdf" | "docx";
export type CandidateStatus = "pending" | "accepted" | "rejected" | "edited";
export type CandidateSource = "llm" | "rule" | "user" | "profile";

export type RedactionCategory =
  | "PATIENT_NAME"
  | "DATE_OF_BIRTH"
  | "DATE"
  | "MEDICAL_RECORD_NUMBER"
  | "HEALTH_CARD_NUMBER"
  | "PHONE"
  | "EMAIL"
  | "ADDRESS"
  | "LOCATION"
  | "PROVIDER_NAME"
  | "ORGANIZATION"
  | "ACCOUNT_NUMBER"
  | "DEVICE_IDENTIFIER"
  | "URL"
  | "IP_ADDRESS"
  | "BIOMETRIC_IDENTIFIER"
  | "IMAGE_OR_FACE"
  | "OTHER_UNIQUE_IDENTIFIER"
  | "INDIRECT_IDENTIFIER"
  | "UNKNOWN";

export const CATEGORIES: RedactionCategory[] = [
  "PATIENT_NAME",
  "DATE_OF_BIRTH",
  "DATE",
  "MEDICAL_RECORD_NUMBER",
  "HEALTH_CARD_NUMBER",
  "PHONE",
  "EMAIL",
  "ADDRESS",
  "LOCATION",
  "PROVIDER_NAME",
  "ORGANIZATION",
  "ACCOUNT_NUMBER",
  "DEVICE_IDENTIFIER",
  "URL",
  "IP_ADDRESS",
  "BIOMETRIC_IDENTIFIER",
  "IMAGE_OR_FACE",
  "OTHER_UNIQUE_IDENTIFIER",
  "INDIRECT_IDENTIFIER",
  "UNKNOWN",
];

export interface UploadResponse {
  document_id: string;
  status: DocumentStatus;
  filename: string;
  file_type: FileType;
}

export interface DocumentSummary {
  id: string;
  filename: string;
  file_type: FileType;
  status: DocumentStatus;
  page_count: number;
  created_at: string;
}

export interface TextBlock {
  page_number: number;
  text: string;
  bbox: number[] | null;
  block_index: number;
}

export interface ParsedDocument {
  document: DocumentSummary & {
    original_path: string;
    parsed_text_path?: string;
    metadata_json: Record<string, unknown>;
  };
  text: string;
  blocks: TextBlock[];
}

export interface RedactionCandidate {
  id: string;
  document_id: string;
  exact_text: string;
  normalized_text: string;
  category: RedactionCategory;
  confidence: number;
  reason: string;
  source: CandidateSource;
  page_number: number | null;
  bbox: number[] | null;
  start_char: number | null;
  end_char: number | null;
  surrounding_context: string;
  status: CandidateStatus;
  replacement_text: string;
  created_at: string;
}

export interface AnalyzeResponse {
  document_id: string;
  candidates: RedactionCandidate[];
  warnings: string[];
}

export interface ReviewPayloadItem {
  candidate_id?: string;
  exact_text: string;
  category: RedactionCategory;
  page_number: number | null;
  bbox: number[] | null;
  start_char: number | null;
  end_char: number | null;
  status: CandidateStatus;
  action: "redact" | "pseudonymize" | "date_shift" | "keep";
  replacement_text: string;
  reviewer_note: string;
}

export interface RedactionProfile {
  id: string;
  name: string;
  document_type: string;
  created_from_document_id: string;
  fingerprint_json: Record<string, unknown>;
  field_rules_json: Array<Record<string, unknown>>;
  layout_rules_json: Array<Record<string, unknown>>;
  semantic_rules_json: Array<Record<string, unknown>>;
  never_redact_json: string[];
  created_at: string;
  updated_at: string;
}

export interface VerificationResult {
  possible_remaining_phi: Array<Record<string, unknown>>;
  verification_status: "pass" | "warning" | "fail";
  warnings: string[];
  exported_path?: string;
  redactions_applied: number;
  audit_report_path?: string;
}

export interface AppSettings {
  llm_provider: "ollama" | "llama.cpp" | string;
  ollama_base_url: string;
  ollama_model: string;
  llama_cpp_base_url: string;
  llama_cpp_model: string;
  model_dir: string;
  mode: "balanced" | "strict" | "fast" | string;
  automatically_review_low_confidence: boolean;
  require_review_for_every_document: boolean;
}

export interface AppStoragePaths {
  app_support: string;
  models: string;
  profiles: string;
  working: string;
  database: string;
}

export interface LocalModel {
  name: string;
  path: string;
  size_bytes: number;
}

export interface ModelDownloadResult {
  model: LocalModel;
  path: string;
}

export interface ModelDownloadProgress {
  filename: string;
  downloaded_bytes: number;
  total_bytes: number | null;
  percent: number | null;
  status: "downloading" | "complete" | string;
}

export interface LlamaServerStatus {
  running: boolean;
  url: string;
  model_path: string | null;
}

export interface RedactionPreviewPage {
  page_number: number;
  width: number;
  height: number;
  image_url: string;
}

export interface RedactionPreviewRect {
  candidate_id?: string;
  exact_text: string;
  category: RedactionCategory;
  page_number: number;
  rect: [number, number, number, number];
  replacement_text: string;
}

export interface RedactionPreviewResponse {
  document_id: string;
  pages: RedactionPreviewPage[];
  redactions: RedactionPreviewRect[];
  unmatched: Array<{
    candidate_id?: string;
    exact_text: string;
    category: RedactionCategory;
    page_number: number | null;
  }>;
}
