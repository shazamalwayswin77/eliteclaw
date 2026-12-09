"use client";

import { useEffect, useState } from "react";
import { AlertCircle, ArrowRight, Check, Loader2, ShieldCheck } from "lucide-react";
import { BrandMark } from "./BrandMark";

interface IntakeViewProps {
  initialText?: string;
  isLoading: boolean;
  isOfflineLoading?: boolean;
  errorMessage: string | null;
  onSubmit: (requestText: string) => void;
  onRunOfflineScan?: (requestText: string) => void;
}

const MAX_CHARS = 8000;
const MIN_CHARS = 2;

const LOADING_STEPS = [
  "1/3 · Sending request...",
  "2/3 · Extracting claims & options...",
  "3/3 · Verifying quotes & coverage...",
];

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
  isOfflineLoading = false,
  errorMessage,
  onSubmit,
  onRunOfflineScan,
}: IntakeViewProps) {
  const [text, setText] = useState(initialText);
  const [localError, setLocalError] = useState<string | null>(null);
  const [loadingStepIndex, setLoadingStepIndex] = useState(0);

  useEffect(() => {
    setText(initialText);
  }, [initialText]);

  useEffect(() => {
    if (!isLoading) {
      setLoadingStepIndex(0);
      return;
    }
    setLoadingStepIndex(0);
    const t1 = setTimeout(() => setLoadingStepIndex(1), 2200);
    const t2 = setTimeout(() => setLoadingStepIndex(2), 6200);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [isLoading]);

  const trimmedLen = text.trim().length;
  const busy = isLoading || isOfflineLoading;

  function validateText(): string | null {
    if (trimmedLen < MIN_CHARS) {
      setLocalError("Please enter a project request to analyze.");
      return null;
    }
    if (trimmedLen > MAX_CHARS) {
      setLocalError(`Request must be ${MAX_CHARS.toLocaleString()} characters or fewer.`);
      return null;
    }
    setLocalError(null);
    return text.trim();
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = validateText();
    if (cleaned) {
      onSubmit(cleaned);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && !busy) {
      e.preventDefault();
      const cleaned = validateText();
      if (cleaned) {
        onSubmit(cleaned);
      }
    }
  }

  function handleOfflineClick() {
    const cleaned = validateText();
    if (cleaned && onRunOfflineScan) {
      onRunOfflineScan(cleaned);
    }
  }

  const displayError = localError || errorMessage;
  const activePercent = loadingStepIndex === 0 ? 32 : loadingStepIndex === 1 ? 68 : 94;

  return (
    <div className="min-h-screen br-studio-ground flex flex-col">
      <header className="border-b border-[#E7E5DF] bg-[#F7F6F2]/95">
        <div className="max-w-[1160px] mx-auto px-5 sm:px-8 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <BrandMark size={26} />
            <span className="text-[15px] font-semibold tracking-tight text-[#141413]">
              BriefReady
            </span>
          </div>
          <span className="text-[13px] text-[#57554E] hidden sm:inline">
            Evidence-backed requirement review
          </span>
        </div>
      </header>

      <main className="flex-1 w-full max-w-[780px] mx-auto px-5 sm:px-8 pt-10 sm:pt-14 pb-16 br-enter">
        <div className="max-w-[64ch]">
          <h1 className="font-display text-[30px] sm:text-[40px] leading-[1.14] tracking-[-0.02em] font-semibold text-[#141413]">
            Turn a rough request into a brief you can inspect.
            <span className="text-[#57554E] font-normal"> Nothing invented.</span>
          </h1>
          <p className="mt-3.5 text-[15px] sm:text-[16px] leading-[1.6] text-[#57554E]">
            Paste any client email, chat message, or product idea. BriefReady separates confirmed
            facts from vague wording and open decisions, anchors every claim to an exact quote,
            and prepares client questions you can verify and edit before committing.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-7 br-card p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <label
              htmlFor="request-input"
              className="text-[14px] font-semibold text-[#141413]"
            >
              Project request
            </label>
            <span className="text-[13px] text-[#57554E] br-nums">
              {text.length.toLocaleString()} / {MAX_CHARS.toLocaleString()} chars
            </span>
          </div>

          <textarea
            id="request-input"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (localError) setLocalError(null);
            }}
            onKeyDown={handleKeyDown}
            disabled={busy}
            rows={6}
            placeholder="Paste a client prompt, email, or feature wishlist here..."
            className="mt-2.5 w-full min-h-[168px] resize-y rounded-[12px] border border-[#E7E5DF] bg-[#FAF9F6] px-4 py-3.5 text-[15px] leading-[1.6] text-[#141413] placeholder:text-[#8A877E] transition focus:border-[#1D4ED8] focus:bg-white focus:outline-none focus:ring-3 focus:ring-[#1D4ED8]/15 disabled:opacity-70"
          />

          <div className="mt-3.5 flex flex-wrap items-center gap-2">
            <span className="text-[13px] text-[#57554E] mr-1">Try a sample:</span>
            {SAMPLE_REQUESTS.map((sample) => (
              <button
                key={sample.label}
                type="button"
                disabled={busy}
                onClick={() => {
                  setText(sample.text);
                  setLocalError(null);
                }}
                className="br-chip rounded-[10px] border border-[#E7E5DF] bg-[#FAF9F6] px-3 py-1.5 text-[13px] font-medium text-[#141413] hover:bg-white cursor-pointer disabled:opacity-50"
              >
                {sample.label}
              </button>
            ))}
          </div>

          {isLoading && (
            <div
              role="status"
              aria-live="polite"
              className="mt-4 br-subcard bg-[#FAF9F6] p-4"
            >
              <div className="h-1.5 w-full rounded-full bg-[#E7E5DF] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#141413] transition-all duration-500 ease-out"
                  style={{ width: `${activePercent}%` }}
                />
              </div>
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2">
                {LOADING_STEPS.map((step, idx) => {
                  const done = idx < loadingStepIndex;
                  const active = idx === loadingStepIndex;
                  return (
                    <div
                      key={step}
                      className={`flex items-center gap-2 text-[13px] ${
                        active
                          ? "font-medium text-[#141413]"
                          : done
                          ? "text-[#166534]"
                          : "text-[#8A877E]"
                      }`}
                    >
                      {done ? (
                        <Check className="w-3.5 h-3.5 shrink-0" />
                      ) : active ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      ) : (
                        <span className="w-2 h-2 rounded-full bg-[#D6D3CB] mx-0.5 shrink-0" />
                      )}
                      <span>{step}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {displayError && (
            <div
              role="alert"
              className="mt-4 rounded-[12px] border border-[#F5C2C0] bg-[#FEF2F2] p-4 flex flex-col gap-3"
            >
              <div className="flex items-start gap-2.5 text-[14px] leading-snug text-[#991B1B]">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{displayError}</span>
              </div>
              {errorMessage && onRunOfflineScan && trimmedLen >= MIN_CHARS && (
                <div className="flex items-center justify-between flex-wrap gap-2 pl-6">
                  <span className="text-[13px] text-[#7F1D1D]">
                    Need an immediate review anyway? Run the deterministic offline scan.
                  </span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleOfflineClick}
                    className="br-btn rounded-[10px] border border-[#E7E5DF] bg-white px-3.5 py-1.5 text-[13px] font-medium text-[#141413] hover:bg-[#FAF9F6] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {isOfflineLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Run Rule-Based Scan (AI Offline)
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="mt-5 pt-4 border-t border-[#ECEAE4] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <p className="flex items-start gap-2 text-[13px] leading-snug text-[#57554E] max-w-[46ch]">
              <ShieldCheck className="w-4 h-4 text-[#166534] shrink-0 mt-0.5" />
              <span>
                Every extracted quote is checked verbatim against this text. Don&apos;t paste
                secrets or passwords—requests stay transient and unsaved.
              </span>
            </p>

            <button
              type="submit"
              disabled={busy || trimmedLen < MIN_CHARS}
              className="br-btn rounded-[10px] bg-[#141413] px-5 py-2.5 text-[14px] font-medium text-[#F7F6F2] hover:bg-[#262624] inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {busy ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{isOfflineLoading ? "Running offline scan..." : "Analyzing brief..."}</span>
                </>
              ) : (
                <>
                  <span>Review &amp; Build Brief</span>
                  <ArrowRight className="w-4 h-4 br-arrow" />
                </>
              )}
            </button>
          </div>
        </form>

        <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4 px-1 text-[13px] leading-relaxed text-[#57554E]">
          <div>
            <p className="font-medium text-[#141413]">Verbatim quote gate</p>
            <p className="mt-0.5">
              Unverified paraphrases or ungrounded brief fields are caught automatically before
              display.
            </p>
          </div>
          <div>
            <p className="font-medium text-[#141413]">1-click or manual resolution</p>
            <p className="mt-0.5">
              Lock assumptions inline with clear <span className="text-[#1E40AF]">User-Decided</span>{" "}
              provenance, or send prioritized questions to the client.
            </p>
          </div>
          <div>
            <p className="font-medium text-[#141413]">Clean handoff exports</p>
            <p className="mt-0.5">
              Unsettled details stay marked <span className="font-medium text-[#141413]">To be confirmed</span>{" "}
              across editable Markdown and <code className="font-mono-code text-[12px]">SPEC.md</code>.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
