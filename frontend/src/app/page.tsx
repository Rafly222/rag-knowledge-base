"use client";

import {
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  FileText,
  Menu,
  Plus,
  Search,
  Sparkles,
  Upload,
  X
} from "lucide-react";
import { useState, type FormEvent } from "react";

const starterPrompts = [
  "Summarize my documents",
  "What are the key takeaways?",
  "Find a specific detail"
];

export default function HomePage() {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [draft, setDraft] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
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

        <div className={`${sidebarCollapsed ? "md:px-3" : "px-5"} flex-1 overflow-y-auto py-6`}>
          <div className="mb-5 flex items-center justify-between">
            {!sidebarCollapsed && (
              <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-stone-500">
                Your documents
              </h2>
            )}
            {sidebarCollapsed && <span className="hidden md:block" />}
            <button
              aria-label="Search documents"
              className="rounded-lg p-2 text-stone-500 transition hover:bg-stone-100 hover:text-ink"
              type="button"
            >
              <Search aria-hidden="true" size={17} />
            </button>
          </div>

          <button
            className={`flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-stone-300 bg-stone-50 px-3 py-3 text-sm font-medium text-forest transition hover:border-forest/40 hover:bg-mint ${
              sidebarCollapsed ? "md:px-0" : ""
            }`}
            type="button"
          >
            <Upload aria-hidden="true" size={17} />
            <span className={sidebarCollapsed ? "md:hidden" : ""}>Upload documents</span>
            <span className="hidden md:inline-flex" aria-hidden="true">
              {sidebarCollapsed ? <Plus size={16} /> : null}
            </span>
          </button>

          {!sidebarCollapsed && (
            <div className="mt-10 rounded-2xl border border-stone-100 bg-stone-50/80 px-5 py-7 text-center">
              <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-2xl bg-white text-stone-400 shadow-sm ring-1 ring-stone-100">
                <FileText aria-hidden="true" size={21} />
              </div>
              <p className="text-sm font-medium text-ink">Your library starts here</p>
              <p className="mx-auto mt-2 max-w-[190px] text-xs leading-5 text-stone-500">
                Add PDFs, notes, or text files to build a searchable knowledge base.
              </p>
            </div>
          )}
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
              <p className="truncate text-sm font-semibold text-ink">New conversation</p>
              <p className="mt-0.5 hidden text-xs text-stone-500 sm:block">
                Answers grounded in your knowledge
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-full border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-600">
            <span className="size-1.5 rounded-full bg-amber-400" />
            No sources yet
          </div>
        </header>

        <section className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-5 py-8 sm:px-8">
          <div className="w-full max-w-[680px]">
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
                Bring your documents together and ask thoughtful questions. Every answer stays
                grounded in your sources.
              </p>
            </div>

            <div className="mb-8 grid gap-3 sm:grid-cols-3">
              {starterPrompts.map((prompt) => (
                <button
                  className="rounded-2xl border border-stone-200/80 bg-white px-4 py-4 text-left text-sm leading-5 text-stone-600 shadow-sm transition hover:-translate-y-0.5 hover:border-forest/30 hover:text-ink hover:shadow-soft"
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

            <form
              className="rounded-[22px] border border-stone-200 bg-white p-3 shadow-soft"
              onSubmit={handleSubmit}
            >
              <label className="sr-only" htmlFor="message">
                Ask a question about your documents
              </label>
              <textarea
                className="min-h-[72px] w-full resize-none bg-transparent px-3 pt-2 text-sm text-ink outline-none placeholder:text-stone-400"
                id="message"
                onChange={(event) => setDraft(event.target.value)}
                placeholder="Ask a question about your documents..."
                value={draft}
              />
              <div className="flex items-center justify-between px-1 pb-1">
                <p className="text-xs text-stone-400">Upload documents to start chatting</p>
                <button
                  aria-label="Send message"
                  className="flex size-9 items-center justify-center rounded-xl bg-forest text-white transition hover:bg-ink disabled:cursor-not-allowed disabled:bg-stone-200 disabled:text-stone-400"
                  disabled
                  type="submit"
                >
                  <ArrowUp aria-hidden="true" size={18} />
                </button>
              </div>
            </form>

            <p className="mt-4 text-center text-xs text-stone-400">
              Context can make mistakes. Check important details against your sources.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
