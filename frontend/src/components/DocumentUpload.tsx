"use client";

import { CloudUpload, LoaderCircle } from "lucide-react";
import { useRef, useState, type DragEvent } from "react";
import { uploadDocument } from "@/lib/api";

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
const SUPPORTED_EXTENSIONS = [".pdf", ".md", ".txt"];

interface DocumentUploadProps {
  compact?: boolean;
  onUploadComplete: () => Promise<void>;
}

type UploadNotice = {
  tone: "error" | "info" | "success";
  text: string;
};

function isSupportedFile(file: File): boolean {
  return SUPPORTED_EXTENSIONS.some((extension) =>
    file.name.toLowerCase().endsWith(extension)
  );
}

export default function DocumentUpload({
  compact = false,
  onUploadComplete
}: DocumentUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState("");
  const [notice, setNotice] = useState<UploadNotice | null>(null);

  async function handleFiles(files: File[]) {
    if (isUploading || files.length === 0) {
      return;
    }

    const invalidFiles = files.filter(
      (file) => !isSupportedFile(file) || file.size > MAX_FILE_SIZE_BYTES
    );
    const validFiles = files.filter(
      (file) => isSupportedFile(file) && file.size <= MAX_FILE_SIZE_BYTES
    );
    const validationMessage = invalidFiles
      .map((file) => {
        if (!isSupportedFile(file)) {
          return `${file.name}: unsupported type`;
        }
        return `${file.name}: exceeds the 10 MB limit`;
      })
      .join("; ");

    if (validFiles.length === 0) {
      setNotice({ tone: "error", text: validationMessage });
      return;
    }

    setNotice(
      validationMessage
        ? { tone: "error", text: validationMessage }
        : null
    );
    setIsUploading(true);

    let indexedCount = 0;
    let failedCount = invalidFiles.length;
    let pendingCount = 0;
    let hasStoredDocuments = false;
    const failures: string[] = invalidFiles.map((file) =>
      !isSupportedFile(file)
        ? `${file.name}: unsupported file type`
        : `${file.name}: exceeds the 10 MB limit`
    );

    for (const file of validFiles) {
      setProgress(0);
      setStatusText(`Uploading ${file.name}...`);

      try {
        const document = await uploadDocument(file, (nextProgress) => {
          setProgress(nextProgress);
          if (nextProgress === 100) {
            setStatusText(`Indexing ${file.name}...`);
          }
        });
        hasStoredDocuments = true;

        if (document.status === "indexed") {
          indexedCount += 1;
        } else if (document.status === "processing") {
          pendingCount += 1;
          failures.push(`${file.name}: still processing`);
        } else {
          failedCount += 1;
          failures.push(
            `${file.name}: ${document.error_message || "indexing failed"}`
          );
        }
      } catch (error) {
        failedCount += 1;
        failures.push(
          `${file.name}: ${
            error instanceof Error ? error.message : "upload failed"
          }`
        );
      }
    }

    if (hasStoredDocuments) {
      try {
        await onUploadComplete();
      } catch (error) {
        failures.push(
          error instanceof Error
            ? `Could not refresh documents: ${error.message}`
            : "Could not refresh documents"
        );
        failedCount += 1;
      }
    }

    setIsUploading(false);
    setStatusText("");
    setProgress(0);
    setNotice(
      failedCount > 0 || pendingCount > 0
        ? {
            tone: indexedCount > 0 || pendingCount > 0 ? "info" : "error",
            text:
              [
                indexedCount > 0 ? `${indexedCount} indexed` : "",
                pendingCount > 0 ? `${pendingCount} still processing` : "",
                failedCount > 0 ? `${failedCount} failed` : ""
              ]
                .filter(Boolean)
                .join("; ") +
              (failures[0] ? `. ${failures[0]}` : "")
          }
        : {
            tone: "success",
            text:
              indexedCount === 1
                ? "Document indexed."
                : `${indexedCount} documents indexed.`
          }
    );
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    void handleFiles(Array.from(event.dataTransfer.files));
  }

  return (
    <div>
      <input
        accept=".pdf,.md,.txt,application/pdf,text/markdown,text/plain"
        className="sr-only"
        multiple
        onChange={(event) => {
          void handleFiles(Array.from(event.currentTarget.files ?? []));
          event.currentTarget.value = "";
        }}
        ref={inputRef}
        type="file"
      />
      <div
        className={`rounded-xl border border-dashed px-3 py-3 text-center transition ${
          isDragging
            ? "border-forest bg-mint"
            : "border-stone-300 bg-stone-50 hover:border-forest/40 hover:bg-mint/60"
        } ${isUploading ? "pointer-events-none opacity-80" : ""}`}
        onDragEnter={(event) => {
          event.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={(event) => {
          event.preventDefault();
          setIsDragging(false);
        }}
        onDragOver={(event) => event.preventDefault()}
        onDrop={handleDrop}
      >
        <button
          className={`flex w-full items-center justify-center gap-2 text-sm font-medium text-forest transition hover:text-ink disabled:cursor-wait ${
            compact ? "md:px-0" : ""
          }`}
          disabled={isUploading}
          onClick={() => inputRef.current?.click()}
          type="button"
        >
          {isUploading ? (
            <LoaderCircle aria-hidden="true" className="animate-spin" size={17} />
          ) : (
            <CloudUpload aria-hidden="true" size={17} />
          )}
          <span className={compact ? "md:hidden" : ""}>
            {isUploading ? statusText : "Upload documents"}
          </span>
        </button>
        {!compact && !isUploading && (
          <p className="mt-1 text-[11px] text-stone-500">
            Drop files here or browse · PDF, MD, TXT · Max 10 MB
          </p>
        )}
        {isUploading && (
          <div
            aria-label={`Upload progress: ${progress}%`}
            aria-valuemax={100}
            aria-valuemin={0}
            aria-valuenow={progress}
            className="mt-3 h-1.5 overflow-hidden rounded-full bg-stone-200"
            role="progressbar"
          >
            <div
              className="h-full rounded-full bg-forest transition-[width] duration-150"
              style={{ width: `${progress}%` }}
            />
          </div>
        )}
      </div>
      {notice && (
        <p
          aria-live="polite"
          className={`mt-2 break-words text-xs leading-5 ${
            notice.tone === "success"
              ? "text-emerald-700"
              : notice.tone === "error"
                ? "text-red-700"
                : "text-amber-700"
          }`}
        >
          {notice.text}
        </p>
      )}
    </div>
  );
}
