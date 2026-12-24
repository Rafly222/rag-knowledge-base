"use client";

import {
  AlertCircle,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  LoaderCircle,
  Menu,
  RotateCcw,
  Sparkles,
  X
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent
} from "react";
import ChatMessageBubble from "@/components/ChatMessageBubble";
import DocumentSidebar from "@/components/DocumentSidebar";
import { deleteDocument, getDocuments, sendChatMessage } from "@/lib/api";
import type { Document } from "@/types";
import type { ChatMessage, ChatRequest } from "@/types/chat";

const starterPrompts = [
  "Summarize my documents",
  "What are the key takeaways?",
  "Find a specific detail"
];

export default function HomePage() {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [documents, setDocuments] = useState<Document[]>([]);
  const [documentsLoading, setDocumentsLoading] = useState(true);
  const [documentsError, setDocumentsError] = useState<string | null>(null);
  const [selectedDocumentIds, setSelectedDocumentIds] = useState<string[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [chatError, setChatError] = useState<{
    request: ChatRequest;
    message: string;
  } | null>(null);
  const messageSequence = useRef(0);
  const bottomAnchorRef = useRef<HTMLDivElement>(null);
  const indexedDocuments = documents.filter((document) => document.status === "indexed");
  const hasIndexedDocuments = indexedDocuments.length > 0;
  const selectedDocumentId = selectedDocumentIds[0];
  const selectedDocument = documents.find(
    (document) => document.id === selectedDocumentId
  );

  const applyDocuments = useCallback((nextDocuments: Document[]) => {
    setDocumentsError(null);
    setDocuments(nextDocuments);
    setSelectedDocumentIds((currentIds) =>
      currentIds.filter((id) =>
        nextDocuments.some(
          (document) => document.id === id && document.status === "indexed"
        )
      )
    );
    setDocumentsLoading(false);
  }, []);

  const handleDocumentLoadError = useCallback((error: unknown) => {
    setDocumentsError(
      error instanceof Error ? error.message : "Could not load documents."
    );
    setDocumentsLoading(false);
  }, []);

  const refreshDocuments = useCallback(() => {
    setDocumentsError(null);
    setDocumentsLoading(true);
    return getDocuments().then(applyDocuments, handleDocumentLoadError);
  }, [applyDocuments, handleDocumentLoadError]);

  useEffect(() => {
    void getDocuments().then(applyDocuments, handleDocumentLoadError);
  }, [applyDocuments, handleDocumentLoadError]);

  useEffect(() => {
    bottomAnchorRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, isSending, chatError]);

  async function handleDeleteDocument(documentId: string) {
    await deleteDocument(documentId);
    setDocuments((currentDocuments) =>
      currentDocuments.filter((document) => document.id !== documentId)
    );
    setSelectedDocumentIds((currentIds) =>
      currentIds.filter((id) => id !== documentId)
    );
  }

  function createMessage(
    role: ChatMessage["role"],
    content: string,
    citations?: ChatMessage["citations"]
  ): ChatMessage {
    messageSequence.current += 1;
    return {
      id: `message-${messageSequence.current}`,
      role,
      content,
      ...(citations ? { citations } : {})
    };
  }

  async function submitMessage(
    query: string,
    appendUserMessage = true,
    retryRequest?: ChatRequest
  ) {
    const normalizedQuery = query.trim();
    if (!normalizedQuery || isSending || !hasIndexedDocuments) {
      return;
    }

    const request: ChatRequest = retryRequest ?? {
      query: normalizedQuery,
      ...(selectedDocumentId ? { document_id: selectedDocumentId } : {})
    };
    if (appendUserMessage) {
      setMessages((currentMessages) => [
        ...currentMessages,
        createMessage("user", normalizedQuery)
      ]);
      setDraft("");
    }
    setChatError(null);
    setIsSending(true);

    try {
      const response = await sendChatMessage(request);
      setMessages((currentMessages) => [
        ...currentMessages,
        createMessage("assistant", response.answer, response.citations)
      ]);
    } catch (error) {
      setChatError({
        request,
        message: error instanceof Error ? error.message : "The chat request failed."
      });
    } finally {
      setIsSending(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitMessage(draft);
  }

  function handleComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      void submitMessage(draft);
    }
  }

  return (
    <div className="flex h-dvh min-h-[560px] overflow-hidden bg-canvas">
      {mobileSidebarOpen && (
        <button
          aria-label="Close document sidebar"
          className="fixed inset-0 z-20 bg-ink/30 md:hidden"
          onClick={() => setMobileSidebarOpen(false)}
          type="button"
        />
      )}

      <aside
        className={`${
          mobileSidebarOpen ? "flex" : "hidden"
        } fixed inset-y-0 left-0 z-30 w-[min(86vw,320px)] flex-col border-r border-stone-200/80 bg-white transition-[width] duration-200 md:static md:z-auto md:flex md:shrink-0 ${
          sidebarCollapsed ? "md:w-[76px]" : "md:w-[288px]"
        }`}
      >
        <div className="flex h-[76px] items-center justify-between border-b border-stone-100 px-5">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl bg-forest text-white shadow-sm">
              <Sparkles aria-hidden="true" size={19} strokeWidth={2.2} />
            </div>
            {!sidebarCollapsed && (
              <div className="hidden md:block">
                <p className="text-[15px] font-semibold tracking-tight text-ink">Context</p>
                <p className="text-xs text-stone-500">Your knowledge space</p>
              </div>
            )}
            <div className="md:hidden">
              <p className="text-[15px] font-semibold tracking-tight text-ink">Context</p>
              <p className="text-xs text-stone-500">Your knowledge space</p>
            </div>
          </div>
          <button
            aria-label="Close document sidebar"
            className="rounded-lg p-2 text-stone-500 hover:bg-stone-100 md:hidden"
            onClick={() => setMobileSidebarOpen(false)}
            type="button"
          >
            <X aria-hidden="true" size={18} />
          </button>
          <button
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="hidden rounded-lg p-2 text-stone-500 transition hover:bg-stone-100 hover:text-ink md:inline-flex"
            onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
            type="button"
          >
            {sidebarCollapsed ? (
              <ChevronRight aria-hidden="true" size={18} />
            ) : (
              <ChevronLeft aria-hidden="true" size={18} />
            )}
          </button>
        </div>

        <div
          className={`min-h-0 flex-1 overflow-y-auto py-6 ${
            sidebarCollapsed ? "px-3" : "px-5"
          }`}
        >
          <DocumentSidebar
            documents={documents}
            isCollapsed={sidebarCollapsed}
            isLoading={documentsLoading}
            loadError={documentsError}
            onDeleteDocument={handleDeleteDocument}
            onRefresh={refreshDocuments}
            onSelectionChange={setSelectedDocumentIds}
            selectedDocumentIds={selectedDocumentIds}
          />
        </div>

        <div className={`${sidebarCollapsed ? "md:px-3" : "px-5"} border-t border-stone-100 py-4`}>
          <div className="flex items-center gap-3 rounded-xl px-2 py-2">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#e8eee8] text-xs font-semibold text-forest">
              Y
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-ink">Your workspace</p>
                <p className="text-xs text-stone-500">Free plan</p>
              </div>
            )}
          </div>
        </div>
      </aside>

      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-[76px] shrink-0 items-center justify-between border-b border-stone-200/70 bg-white/80 px-4 backdrop-blur sm:px-7">
          <div className="flex min-w-0 items-center gap-3">
            <button
              aria-label="Open document sidebar"
              className="rounded-lg p-2 text-stone-500 transition hover:bg-stone-100 hover:text-ink md:hidden"
              onClick={() => setMobileSidebarOpen(true)}
              type="button"
            >
              <Menu aria-hidden="true" size={19} />
            </button>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink">
                {messages.length > 0 ? "Document chat" : "New conversation"}
              </p>
              <p className="mt-0.5 hidden text-xs text-stone-500 sm:block">
                Answers grounded in your knowledge
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-full border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-600">
            <span
              className={`size-1.5 rounded-full ${
                selectedDocument
                  ? "bg-emerald-500"
                  : hasIndexedDocuments
                    ? "bg-forest"
                    : "bg-amber-400"
              }`}
            />
            <span className="max-w-[180px] truncate">
              {selectedDocument
                ? selectedDocument.filename
                : hasIndexedDocuments
                  ? "All indexed sources"
                  : "No indexed sources"}
            </span>
          </div>
        </header>

        <section className="flex min-h-0 flex-1 flex-col">
          <div
            className={`min-h-0 flex-1 overflow-y-auto px-5 py-8 sm:px-8 ${
              messages.length === 0 ? "flex" : ""
            }`}
          >
            {messages.length === 0 ? (
              <div className="my-auto w-full">
                <div className="mx-auto max-w-[680px]">
                  <div className="mx-auto mb-7 flex size-[68px] items-center justify-center rounded-[22px] bg-mint text-forest ring-1 ring-forest/5">
                    <Sparkles aria-hidden="true" size={29} strokeWidth={1.8} />
                  </div>
                  <div className="mb-9 text-center">
                    <p className="mb-3 text-xs font-semibold uppercase tracking-[0.16em] text-forest">
                      A little more clarity
                    </p>
                    <h1 className="text-3xl font-semibold tracking-tight text-ink sm:text-[38px]">
                      Your ideas, understood.
                    </h1>
                    <p className="mx-auto mt-4 max-w-[470px] text-sm leading-6 text-stone-500 sm:text-base">
                      Bring your documents together and ask thoughtful questions. Every answer
                      stays grounded in your sources.
                    </p>
                  </div>

                  <div className="mb-4 grid gap-3 sm:grid-cols-3">
                    {starterPrompts.map((prompt) => (
                      <button
                        className="rounded-2xl border border-stone-200/80 bg-white px-4 py-4 text-left text-sm leading-5 text-stone-600 shadow-sm transition hover:-translate-y-0.5 hover:border-forest/30 hover:text-ink hover:shadow-soft disabled:cursor-not-allowed disabled:opacity-50"
                        disabled={!hasIndexedDocuments}
                        key={prompt}
                        onClick={() => setDraft(prompt)}
                        type="button"
                      >
                        <span className="mb-3 block text-forest">
                          <Sparkles aria-hidden="true" size={16} />
                        </span>
                        {prompt}
                      </button>
                    ))}
                  </div>
                  {!hasIndexedDocuments && (
                    <p className="text-center text-xs text-stone-400">
                      Index a document to start chatting.
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <div className="mx-auto w-full max-w-[800px] py-2">
                <div className="space-y-6">
                  {messages.map((message) => (
                    <ChatMessageBubble key={message.id} message={message} />
                  ))}
                </div>
                {isSending && (
                  <div
                    aria-live="polite"
                    className="mt-6 flex items-center gap-3 text-sm text-stone-500"
                    role="status"
                  >
                    <LoaderCircle
                      aria-hidden="true"
                      className="animate-spin text-forest"
                      size={18}
                    />
                    Preparing an answer from your sources...
                  </div>
                )}
                {chatError && (
                  <div
                    className="mt-6 flex flex-col gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 sm:flex-row sm:items-center sm:justify-between"
                    role="alert"
                  >
                    <div className="flex items-start gap-2">
                      <AlertCircle aria-hidden="true" className="mt-0.5 shrink-0" size={17} />
                      <p>{chatError.message}</p>
                    </div>
                    <button
                      className="inline-flex shrink-0 items-center justify-center gap-2 self-start rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-800 transition hover:bg-red-100 sm:self-auto"
                      onClick={() =>
                        void submitMessage(
                          chatError.request.query,
                          false,
                          chatError.request
                        )
                      }
                      type="button"
                    >
                      <RotateCcw aria-hidden="true" size={14} />
                      Retry
                    </button>
                  </div>
                )}
                <div ref={bottomAnchorRef} />
              </div>
            )}
          </div>

          <div className="shrink-0 bg-canvas px-5 pb-5 pt-2 sm:px-8">
            <div className="mx-auto w-full max-w-[800px]">
              <form
                className="rounded-[22px] border border-stone-200 bg-white p-3 shadow-soft"
                onSubmit={handleSubmit}
              >
                <label className="sr-only" htmlFor="message">
                  Ask a question about your documents
                </label>
                <textarea
                  className="min-h-[72px] w-full resize-none bg-transparent px-3 pt-2 text-sm text-ink outline-none placeholder:text-stone-400 disabled:cursor-not-allowed"
                  disabled={!hasIndexedDocuments || isSending}
                  id="message"
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={handleComposerKeyDown}
                  placeholder={
                    hasIndexedDocuments
                      ? "Ask a question about your documents..."
                      : "Index a document to start chatting..."
                  }
                  value={draft}
                />
                <div className="flex items-center justify-between px-1 pb-1">
                  <p className="text-xs text-stone-400">
                    {selectedDocument
                      ? `Using ${selectedDocument.filename}`
                      : hasIndexedDocuments
                        ? "Searching all indexed documents"
                        : "Select an indexed document to start chatting"}
                  </p>
                  <button
                    aria-label="Send message"
                    className="flex size-9 items-center justify-center rounded-xl bg-forest text-white transition hover:bg-ink disabled:cursor-not-allowed disabled:bg-stone-200 disabled:text-stone-400"
                    disabled={!hasIndexedDocuments || isSending || !draft.trim()}
                    type="submit"
                  >
                    {isSending ? (
                      <LoaderCircle aria-hidden="true" className="animate-spin" size={17} />
                    ) : (
                      <ArrowUp aria-hidden="true" size={18} />
                    )}
                  </button>
                </div>
              </form>

              <p className="mt-3 text-center text-xs text-stone-400">
                Context can make mistakes. Check important details against your sources.
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
