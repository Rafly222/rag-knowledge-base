export interface HealthResponse {
  status: string;
}

export interface Document {
  id: string;
  filename: string;
  content_type: string;
  file_size: number;
  chunk_count: number;
  status: "processing" | "indexed" | "failed";
  error_message: string | null;
  created_at: string;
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
