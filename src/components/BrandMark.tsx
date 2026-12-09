"use client";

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
      <rect
        x="1"
        y="1"
        width="26"
        height="26"
        rx="7"
        fill="#141413"
      />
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
