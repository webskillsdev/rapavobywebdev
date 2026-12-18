import { useEffect, useRef, useState } from "react";
import AppStoreBadges from "./AppStoreBadges";

// "Download App" button in the top menu. Opens a small panel with the two store badges.
// Closes on a click outside or the Escape key.

export default function DownloadAppButton() {
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={boxRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex items-center gap-1.5 rounded-md border border-green-600 px-3.5 py-2 text-sm font-semibold text-green-700 hover:bg-green-50"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="7" y="2" width="10" height="20" rx="2" />
          <path d="M11 18h2" />
        </svg>
        Download App
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-2 w-72 rounded-xl border border-gray-200 bg-white p-4 shadow-xl z-50">
          <p className="text-base font-bold text-gray-900">Get the RAPAVO app</p>
          <p className="mt-1 text-sm text-gray-600">Find, save and enquire on the go. Free on Android and iPhone.</p>
          <AppStoreBadges size="lg" stacked className="mt-3" />
        </div>
      )}
    </div>
  );
}