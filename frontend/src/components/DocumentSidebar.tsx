"use client";

import {
  Check,
  FileText,
  LoaderCircle,
  Trash2
} from "lucide-react";
import { useState } from "react";
import DocumentUpload from "@/components/DocumentUpload";
import type { Document } from "@/types";

interface DocumentSidebarProps {
  documents: Document[];
  isCollapsed: boolean;
  isLoading: boolean;
  loadError: string | null;
  selectedDocumentIds: string[];
  onDeleteDocument: (documentId: string) => Promise<void>;
  onRefresh: () => Promise<void>;
  onSelectionChange: (documentIds: string[]) => void;
}

function formatFileSize(size: number): string {
  if (size < 1024) {
    return `${size} B`;
  }
  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(1)} KB`;
  }
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function getStatusLabel(status: Document["status"]): string {
  if (status === "indexed") {
    return "Indexed";
  }
  if (status === "failed") {
    return "Failed";
  }
  return "Processing";
}

export default function DocumentSidebar({
  documents,
  isCollapsed,
  isLoading,
  loadError,
  selectedDocumentIds,
  onDeleteDocument,
  onRefresh,
  onSelectionChange
}: DocumentSidebarProps) {
  const [deletingDocumentId, setDeletingDocumentId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const indexedDocuments = documents.filter((document) => document.status === "indexed");
  const allIndexedSelected =
    indexedDocuments.length > 0 &&
    indexedDocuments.every((document) => selectedDocumentIds.includes(document.id));

  function toggleDocument(documentId: string) {
    const nextIds = selectedDocumentIds.includes(documentId)
      ? selectedDocumentIds.filter((selectedId) => selectedId !== documentId)
      : [...selectedDocumentIds, documentId];
    onSelectionChange(nextIds);
  }

  function toggleAllIndexed() {
    onSelectionChange(
      allIndexedSelected ? [] : indexedDocuments.map((document) => document.id)
    );
  }

  async function handleDelete(document: Document) {
    if (!window.confirm(`Delete "${document.filename}"? This cannot be undone.`)) {
      return;
    }

    setDeletingDocumentId(document.id);
    setDeleteError(null);
    try {
      await onDeleteDocument(document.id);
    } catch (error) {
      setDeleteError(
        error instanceof Error ? error.message : "Could not delete document."
      );
    } finally {
      setDeletingDocumentId(null);
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div
        className={`mb-5 flex items-center justify-between gap-2 ${
          isCollapsed ? "md:justify-center" : ""
        }`}
      >
        {!isCollapsed && (
          <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-stone-500">
            Your documents
          </h2>
        )}
        {!isCollapsed && indexedDocuments.length > 0 && (
          <button
            className="text-xs font-medium text-forest hover:text-ink disabled:text-stone-400"
            onClick={toggleAllIndexed}
            type="button"
          >
            {allIndexedSelected ? "Clear" : "Select all"}
          </button>
        )}
        {isCollapsed && (
          <span className="hidden text-xs font-semibold uppercase tracking-[0.12em] text-stone-500 md:block">
            Docs
          </span>
        )}
      </div>

      <DocumentUpload compact={isCollapsed} onUploadComplete={onRefresh} />

      {!isCollapsed && (
        <div className="mt-5 min-h-0 flex-1 overflow-y-auto">
          {isLoading && documents.length === 0 && (
            <p className="py-5 text-center text-xs text-stone-500">Loading documents...</p>
          )}
          {loadError && (
            <div
              className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-xs leading-5 text-red-700"
              role="alert"
            >
              {loadError}
            </div>
          )}
          {deleteError && (
            <div
              className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-xs leading-5 text-red-700"
              role="alert"
            >
              {deleteError}
            </div>
          )}
          {!isLoading && !loadError && documents.length === 0 && (
            <div className="mt-5 rounded-2xl border border-stone-100 bg-stone-50/80 px-4 py-6 text-center">
              <div className="mx-auto mb-3 flex size-11 items-center justify-center rounded-2xl bg-white text-stone-400 shadow-sm ring-1 ring-stone-100">
                <FileText aria-hidden="true" size={20} />
              </div>
              <p className="text-sm font-medium text-ink">Your library starts here</p>
              <p className="mx-auto mt-2 max-w-[190px] text-xs leading-5 text-stone-500">
                Add PDFs, notes, or text files to build a searchable knowledge base.
              </p>
            </div>
          )}
          <ul className="space-y-2">
            {documents.map((document) => {
              const isSelected = selectedDocumentIds.includes(document.id);
              const isSelectable = document.status === "indexed";
              const statusLabel = getStatusLabel(document.status);

              return (
                <li
                  className={`rounded-xl border px-3 py-3 transition ${
                    isSelected
                      ? "border-forest/25 bg-mint/60"
                      : "border-stone-100 bg-white hover:border-stone-200"
                  }`}
                  key={document.id}
                >
                  <div className="flex min-w-0 items-start gap-2">
                    <input
                      aria-label={`Use ${document.filename} for chat`}
                      checked={isSelected}
                      className="mt-1 size-4 shrink-0 accent-forest disabled:cursor-not-allowed disabled:opacity-40"
                      disabled={!isSelectable}
                      onChange={() => toggleDocument(document.id)}
                      type="checkbox"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 items-start gap-2">
                        <FileText
                          aria-hidden="true"
                          className="mt-0.5 shrink-0 text-forest"
                          size={16}
                        />
                        <p
                          className="min-w-0 flex-1 break-words text-xs font-medium leading-5 text-ink"
                          title={document.filename}
                        >
                          {document.filename}
                        </p>
                        <button
                          aria-label={`Delete ${document.filename}`}
                          className="shrink-0 rounded-md p-1 text-stone-400 transition hover:bg-red-50 hover:text-red-600 disabled:cursor-wait disabled:opacity-50"
                          disabled={deletingDocumentId === document.id}
                          onClick={() => void handleDelete(document)}
                          type="button"
                        >
                          {deletingDocumentId === document.id ? (
                            <LoaderCircle
                              aria-hidden="true"
                              className="animate-spin"
                              size={15}
                            />
                          ) : (
                            <Trash2 aria-hidden="true" size={15} />
                          )}
                        </button>
                      </div>
                      <div className="ml-6 mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-stone-500">
                        <span>{formatFileSize(document.file_size)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{document.chunk_count} chunks</span>
                      </div>
                      <div className="ml-6 mt-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            document.status === "indexed"
                              ? "bg-emerald-50 text-emerald-700"
                              : document.status === "failed"
                                ? "bg-red-50 text-red-700"
                                : "animate-pulse bg-amber-50 text-amber-700"
                          }`}
                          title={
                            document.status === "failed"
                              ? document.error_message || statusLabel
                              : statusLabel
                          }
                        >
                          {document.status === "processing" && (
                            <LoaderCircle
                              aria-hidden="true"
                              className="animate-spin"
                              size={11}
                            />
                          )}
                          {document.status === "indexed" && (
                            <Check aria-hidden="true" size={11} />
                          )}
                          {statusLabel}
                        </span>
                        {document.status === "failed" && document.error_message && (
                          <p
                            className="mt-1 break-words text-[11px] leading-4 text-red-700"
                            title={document.error_message}
                          >
                            {document.error_message}
                          </p>
                        )}
                        {!isSelectable && document.status === "processing" && (
                          <span className="ml-2 text-[10px] text-stone-400">
                            Available when indexed
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {isCollapsed && (
        <div className="mt-4 hidden flex-col items-center gap-2 md:flex">
          {documents.map((document) => (
            <div
              aria-label={`${document.filename}: ${getStatusLabel(document.status)}`}
              className={`rounded-lg p-2 ${
                document.status === "indexed"
                  ? "text-emerald-700"
                  : document.status === "failed"
                    ? "text-red-700"
                    : "animate-pulse text-amber-700"
              }`}
              key={document.id}
              title={`${document.filename} · ${getStatusLabel(document.status)}${
                document.error_message ? `: ${document.error_message}` : ""
              }`}
            >
              <FileText aria-hidden="true" size={18} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
