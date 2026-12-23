export interface HealthResponse {
  status: string;
}

export interface Document {
  id: string;
  file_name: string;
  file_type: string;
  status: "processing" | "ready" | "failed";
  created_at: string;
  chunk_count: number;
}

export interface DocumentChunk {
  id: string;
  document_id: string;
  chunk_index: number;
  content: string;
  page_number?: number | null;
}

export interface SourceCitation {
  document_id: string;
  document_name: string;
  chunk_index: number;
  page_number?: number | null;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  sources?: SourceCitation[];
}

export interface ChatRequest {
  message: string;
  document_ids?: string[];
}

export interface ChatResponse {
  answer: string;
  sources: SourceCitation[];
}
