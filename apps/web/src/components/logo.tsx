/** The P mark. In dark mode the tile turns white, like the selected page in the sidebar. Same drawing as public/favicon.svg. */
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <rect width="64" height="64" rx="15" className="fill-ink" />
      <g fill="none" strokeWidth="8" strokeLinecap="round">
        <path d="M19.5 50V27A12.5 12.5 0 0 1 32 14.5" className="stroke-white dark:stroke-[#18181b]" />
        <path d="M32 14.5a12.5 12.5 0 1 1 0 25" className="stroke-[#ff8a14] dark:stroke-[#e06f00]" />
      </g>
    </svg>
  );
}
