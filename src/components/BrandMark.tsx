"use client";

import { ArrowUpRight } from "lucide-react";

const REPO_URL = "https://github.com/shazamalwayswin77/eliteclaw";

export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect x="1" y="1" width="26" height="26" rx="7" fill="#141413" />
      <path
        d="M8.5 9.5H16.5M8.5 14H19.5M8.5 18.5H14"
        stroke="#F7F6F2"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <circle cx="19" cy="18.5" r="2.2" fill="#22C55E" />
    </svg>
  );
}

export function BrandIdentity({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <BrandMark size={compact ? 24 : 26} />
      <div className="flex items-center gap-2 min-w-0">
        <span className="text-[15px] font-semibold tracking-tight text-[#141413]">
          BriefReady
        </span>
        <span
          className={`inline-flex items-baseline gap-1 rounded-full border border-[#E7E5DF] px-2.5 py-0.5 text-[12.5px] leading-tight text-[#57554E] shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] shrink-0 ${
            compact ? "bg-[#FAF9F6]" : "bg-white/85"
          }`}
        >
          <span className="font-display italic text-[13px] text-[#6E6B63]">by</span>
          <span className="font-medium tracking-tight text-[#141413]">EliteClaw</span>
        </span>
      </div>
    </div>
  );
}

export function GitHubRepoLink({ compact = false }: { compact?: boolean }) {
  return (
    <a
      href={REPO_URL}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Open EliteClaw source repository on GitHub"
      className={`br-btn group rounded-[9px] border border-[#E7E5DF] px-3 py-1.5 text-[13px] font-medium text-[#141413] shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_1px_2px_rgba(20,20,19,0.04)] hover:border-[#CFCBC2] inline-flex items-center gap-1.5 shrink-0 ${
        compact ? "bg-[#FAF9F6] hover:bg-white" : "bg-white hover:bg-[#FAF9F6]"
      }`}
    >
      <svg
        width="15"
        height="15"
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
        className="text-[#141413] shrink-0"
      >
        <path d="M12 1.27a11 11 0 0 0-3.48 21.46c.55.09.73-.24.73-.53v-1.85c-3.03.66-3.67-1.45-3.67-1.45-.5-1.26-1.21-1.6-1.21-1.6-.99-.68.07-.66.07-.66 1.09.08 1.67 1.12 1.67 1.12.97 1.66 2.54 1.18 3.16.9.1-.7.38-1.18.69-1.45-2.42-.27-4.96-1.21-4.96-5.38 0-1.19.42-2.16 1.12-2.92-.11-.28-.49-1.39.11-2.89 0 0 .92-.29 3 1.12a10.4 10.4 0 0 1 5.46 0c2.08-1.41 3-1.12 3-1.12.6 1.5.22 2.61.11 2.89.7.76 1.12 1.73 1.12 2.92 0 4.18-2.54 5.1-4.97 5.37.39.34.74 1 .74 2.02v2.99c0 .29.19.63.74.52A11 11 0 0 0 12 1.27Z" />
      </svg>
      <span>GitHub</span>
      <ArrowUpRight className="w-3.5 h-3.5 text-[#78756C] br-arrow" />
    </a>
  );
}
