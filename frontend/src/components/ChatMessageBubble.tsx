"use client";

import { Bot, ChevronDown, ChevronUp, FileText, UserRound } from "lucide-react";
import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { ChatMessage } from "@/types/chat";

interface ChatMessageBubbleProps {
  message: ChatMessage;
}

export default function ChatMessageBubble({ message }: ChatMessageBubbleProps) {
  const [expandedCitation, setExpandedCitation] = useState<number | null>(null);
  const isUser = message.role === "user";

  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
      <article
        className={`flex max-w-[min(90%,680px)] gap-3 ${
          isUser ? "flex-row-reverse" : ""
        }`}
      >
        <div
          aria-hidden="true"
          className={`mt-1 flex size-8 shrink-0 items-center justify-center rounded-full ${
            isUser ? "bg-stone-100 text-stone-600" : "bg-mint text-forest"
          }`}
        >
          {isUser ? <UserRound size={16} /> : <Bot size={16} />}
        </div>
        <div
          className={`min-w-0 rounded-2xl px-4 py-3 ${
            isUser
              ? "rounded-tr-md bg-forest text-white"
              : "rounded-tl-md border border-stone-200/80 bg-white text-ink shadow-sm"
          }`}
        >
          <p
            className={`mb-2 text-[11px] font-semibold uppercase tracking-[0.1em] ${
              isUser ? "text-white/70" : "text-forest"
            }`}
          >
            {isUser ? "You" : "Context"}
          </p>
          {isUser ? (
            <p className="whitespace-pre-wrap break-words text-sm leading-6">
              {message.content}
            </p>
          ) : (
            <div className="break-words text-sm leading-6 [&_a]:font-medium [&_a]:text-forest [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:border-forest/30 [&_blockquote]:pl-3 [&_code]:rounded [&_code]:bg-stone-100 [&_code]:px-1 [&_code]:py-0.5 [&_h1]:mb-2 [&_h1]:text-lg [&_h1]:font-semibold [&_h2]:mt-3 [&_h2]:font-semibold [&_li]:ml-5 [&_ol]:list-decimal [&_p]:mb-2 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-stone-900 [&_pre]:p-3 [&_pre]:text-stone-100 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-stone-200 [&_td]:p-2 [&_th]:border [&_th]:border-stone-200 [&_th]:bg-stone-50 [&_th]:p-2 [&_ul]:list-disc">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{message.content}</ReactMarkdown>
            </div>
          )}

          {!isUser && message.citations && message.citations.length > 0 && (
            <div className="mt-4 border-t border-stone-100 pt-3">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-stone-400">
                Sources
              </p>
              <div className="flex flex-wrap gap-2">
                {message.citations.map((citation, index) => {
                  const isExpanded = expandedCitation === index;
                  const citationId = `citation-${message.id}-${index}`;

                  return (
                    <div
                      className="max-w-full"
                      key={`${citation.document_id}-${citation.chunk_index}-${index}`}
                    >
                      <button
                        aria-controls={citationId}
                        aria-expanded={isExpanded}
                        className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-stone-200 bg-stone-50 px-3 py-1.5 text-left text-xs font-medium text-stone-600 transition hover:border-forest/30 hover:bg-mint/50 hover:text-forest"
                        onClick={() =>
                          setExpandedCitation(isExpanded ? null : index)
                        }
                        type="button"
                      >
                        <FileText aria-hidden="true" className="shrink-0" size={13} />
                        <span className="truncate">{citation.document_name}</span>
                        <span className="shrink-0 text-stone-400">
                          · Chunk {citation.chunk_index}
                        </span>
                        {isExpanded ? (
                          <ChevronUp aria-hidden="true" className="shrink-0" size={13} />
                        ) : (
                          <ChevronDown aria-hidden="true" className="shrink-0" size={13} />
                        )}
                      </button>
                      {isExpanded && (
                        <div
                          className="mt-2 rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs leading-5 text-stone-600"
                          id={citationId}
                        >
                          <p className="font-semibold text-ink">
                            {citation.document_name} · Chunk {citation.chunk_index}
                          </p>
                          <p className="mt-1 whitespace-pre-wrap">{citation.excerpt}</p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </article>
    </div>
  );
}
