export interface Citation {
  document_id: string;
  document_name: string;
  chunk_index: number;
  excerpt: string;
  similarity_score?: number | null;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations?: Citation[];
}

export interface ChatRequest {
  query: string;
  document_id?: string;
  top_k?: number;
}

export interface ChatResponse {
  answer: string;
  citations: Citation[];
}
