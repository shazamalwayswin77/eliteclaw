"use client";

import { useEffect, useState } from "react";
import { AlertCircle, ArrowRight, Loader2, Server, ShieldCheck } from "lucide-react";
import { buildApiUrl } from "@/lib/api";

interface IntakeViewProps {
  initialText?: string;
  isLoading: boolean;
  errorMessage: string | null;
  apiOrigin?: string;
  onApiOriginChange?: (nextOrigin: string) => string;
  onSubmit: (requestText: string) => void;
}

const MAX_CHARS = 8000;
const MIN_CHARS = 2;

const SAMPLE_REQUESTS = [
  {
    label: "Vague Client Request",
    text: "Build a modern website quickly",
  },
  {
    label: "Personal Chrome Extension",
    text: "Build a Chrome extension just for me that hides YouTube Shorts and shows a daily watch counter locally in the popup.",
  },
  {
    label: "Conflicting SaaS Brief",
    text: "I want a simple SaaS study app for college students launching next month. Users can create notes, manage tasks, and share boards. It must work completely offline-only with real-time cloud sync across devices. We will provide brand colors, while you handle copy and hosting.",
  },
];

export function IntakeView({
  initialText = "",
  isLoading,
  errorMessage,
  apiOrigin = "",
  onApiOriginChange,
  onSubmit,
}: IntakeViewProps) {
  const [text, setText] = useState(initialText);
  const [localError, setLocalError] = useState<string | null>(null);
  const [showBackendBar, setShowBackendBar] = useState(false);
  const [backendDraft, setBackendDraft] = useState(apiOrigin);
  const [backendStatus, setBackendStatus] = useState<string | null>(null);

  useEffect(() => {
    setBackendDraft(apiOrigin);
    if (
      apiOrigin ||
      (typeof window !== "undefined" && window.location.hostname.endsWith("github.io"))
    ) {
      setShowBackendBar(true);
    }
  }, [apiOrigin]);

  const trimmedLen = text.trim().length;

  async function handleSaveAndCheckBackend() {
    const updated = onApiOriginChange ? onApiOriginChange(backendDraft) : backendDraft.trim();
    setBackendDraft(updated);
    setBackendStatus("Checking...");
    try {
      const resp = await fetch(buildApiUrl("/api/health", updated));
      if (!resp.ok) {
        setBackendStatus(`HTTP ${resp.status}`);
        return;
      }
      const data = await resp.json().catch(() => null);
      const first = data?.providers_configured?.[0];
      setBackendStatus(
        first ? `Connected (${first.provider}: ${first.model})` : "Connected"
      );
    } catch {
      setBackendStatus("Unreachable");
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (trimmedLen < MIN_CHARS) {
      setLocalError("Please enter a project request to analyze.");
      return;
    }
    if (trimmedLen > MAX_CHARS) {
      setLocalError(`Request must be ${MAX_CHARS.toLocaleString()} characters or fewer.`);
      return;
    }
    setLocalError(null);
    onSubmit(text.trim());
  }

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-slate-200 bg-white/90 backdrop-blur-sm">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-[#0F2132] text-white text-xs font-bold tracking-tight">
              BR
            </span>
            <span className="font-display text-lg font-bold tracking-tight text-[#0F2132]">
              BriefReady
            </span>
            <span className="hidden sm:inline-block text-xs text-slate-400 pl-1">
              · Think before you build.
            </span>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
            Deterministic Quote Gate
          </span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-10 sm:py-16">
        <div className="w-full max-w-3xl">
          <div className="mb-6 text-center sm:text-left">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500 mb-2">
              Evidence-Backed Requirement Verification
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0F2132] leading-tight">
              Turn a vague request into a brief you can inspect.
            </h1>
            <p className="mt-2.5 text-sm sm:text-base text-slate-600 max-w-2xl">
              Paste any rough idea, client email, or chat message. BriefReady separates
              quote-verified requirements from unclear wording, contradictions, and
              missing engineering decisions.
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden"
          >
            <div className="p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <label
                  htmlFor="request-input"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-500"
                >
                  Original Project Request
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-slate-400">Try sample:</span>
                  {SAMPLE_REQUESTS.map((sample) => (
                    <button
                      key={sample.label}
                      type="button"
                      disabled={isLoading}
                      onClick={() => {
                        setText(sample.text);
                        if (localError) setLocalError(null);
                      }}
                      className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-700 hover:border-[#0F2132] hover:bg-white transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      {sample.label}
                    </button>
                  ))}
                </div>
              </div>
              <textarea
                id="request-input"
                rows={7}
                value={text}
                disabled={isLoading}
                onChange={(e) => {
                  setText(e.target.value);
                  if (localError) setLocalError(null);
                }}
                placeholder="Paste a rough project request, founder note, or client message here (e.g., who it is for, core features, platforms, constraints, and goals)..."
                className="w-full resize-y rounded-lg border border-slate-200 bg-slate-50/60 px-3.5 py-3 text-sm sm:text-[15px] leading-relaxed text-[#0F2132] placeholder:text-slate-400 focus:border-[#0F2132] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F2132]/10 disabled:opacity-60"
              />
              <div className="mt-2 flex items-center justify-between text-xs text-slate-400">
                <span>
                  Every extracted quote is checked verbatim against this text.
                </span>
                <span className={trimmedLen > MAX_CHARS ? "text-red-600 font-medium" : ""}>
                  {trimmedLen.toLocaleString()} / {MAX_CHARS.toLocaleString()}
                </span>
              </div>
            </div>

            {(localError || errorMessage) && (
              <div className="mx-4 sm:mx-5 mb-4 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs sm:text-sm text-red-800">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
                <div>
                  <p className="font-medium">Could not complete review</p>
                  <p className="text-red-700 mt-0.5">{localError || errorMessage}</p>
                </div>
              </div>
            )}

            <div className="border-t border-slate-100 bg-slate-50/70 px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 font-medium text-emerald-800 border border-emerald-200">
                  Confirmed
                </span>
                <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-2 py-0.5 font-medium text-amber-800 border border-amber-200">
                  Unclear
                </span>
                <span className="inline-flex items-center gap-1 rounded bg-red-50 px-2 py-0.5 font-medium text-red-800 border border-red-200">
                  Missing &amp; Conflicts
                </span>
              </div>

              <button
                type="submit"
                disabled={isLoading || trimmedLen === 0}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0F2132] px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#19334d] focus:outline-none focus:ring-2 focus:ring-[#0F2132]/30 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Verifying quotes &amp; decision areas...
                  </>
                ) : (
                  <>
                    Analyze Request
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>
          </form>

          <div className="mt-3 flex flex-col gap-2 text-xs text-slate-500">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setShowBackendBar((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-slate-500 hover:text-[#0F2132] cursor-pointer"
              >
                <Server className="h-3.5 w-3.5" />
                {apiOrigin ? `VPS Backend: ${apiOrigin}` : "Backend: Same-origin (/api)"}
              </button>
              {backendStatus && (
                <span className="font-medium text-slate-600">{backendStatus}</span>
              )}
            </div>

            {showBackendBar && (
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
                <input
                  type="url"
                  value={backendDraft}
                  onChange={(e) => setBackendDraft(e.target.value)}
                  placeholder="https://your-vps-tunnel.trycloudflare.com (empty = same origin)"
                  className="flex-1 rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-[#0F2132] focus:border-[#0F2132] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleSaveAndCheckBackend}
                  className="rounded border border-slate-300 bg-slate-100 px-3 py-1.5 text-xs font-medium text-[#0F2132] hover:bg-slate-200 cursor-pointer"
                >
                  Save &amp; Test
                </button>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
