import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { downloadBlob } from "../share-cards/shareCard";
import { slugify } from "../../utils/slug";
import type { AgentCardData } from "./AgentProfileCard";

// The "Share Profile" button on an agent's profile page.
// Laptop: a small menu under the button. Phone: a panel that slides up from the bottom.
//
//   Copy link            copies the profile address
//   Share on WhatsApp    opens WhatsApp with the link (the person picks a chat or their Status)
//   Download profile card a 1080 x 1350 picture of the profile (photo, stats, QR code)
//   QR code              shows a QR code of the profile address, with a Download button
//   More apps            the phone's own share menu (only shown where the phone supports it)

type Props = {
  name: string;
  profileUrl: string;
  card: Omit<AgentCardData, "qrDataUrl">; // what the profile card picture shows
};

const iconProps = {
  width: 20,
  height: 20,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

const ShareIcon = (
  <svg {...iconProps} width={16} height={16}>
    <circle cx="18" cy="5" r="3" />
    <circle cx="6" cy="12" r="3" />
    <circle cx="18" cy="19" r="3" />
    <path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" />
  </svg>
);

const LinkIcon = (
  <svg {...iconProps}>
    <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
    <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
  </svg>
);

const WhatsAppIcon = (
  <svg {...iconProps}>
    <path d="M3 21l1.7-4.6A8.5 8.5 0 1 1 8 19.6L3 21z" />
    <path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.3-1.8-1-.9.8a4 4 0 0 1-2-2l.8-.9-1-1.8L9 9.5z" />
  </svg>
);

const QrIcon = (
  <svg {...iconProps}>
    <rect x="3" y="3" width="7" height="7" rx="1" />
    <rect x="14" y="3" width="7" height="7" rx="1" />
    <rect x="3" y="14" width="7" height="7" rx="1" />
    <path d="M14 14h3v3h-3zM18 18h3v3h-3zM14 20h2M20 14h1" />
  </svg>
);

const DownloadIcon = (
  <svg {...iconProps}>
    <path d="M12 3v12M7 10l5 5 5-5M5 21h14" />
  </svg>
);

const MoreIcon = (
  <svg {...iconProps}>
    <path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7" />
    <path d="M16 6l-4-4-4 4M12 2v13" />
  </svg>
);

export default function AgentShareMenu({ name, profileUrl, card }: Props) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [qr, setQr] = useState<string | null>(null); // QR picture (data URL) while the QR view is open
  const [cardBusy, setCardBusy] = useState(false);
  const [cardError, setCardError] = useState(false);

  const shareText = `${name} on RAPAVO: view their properties and contact them directly.`;
  const canUsePhoneShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  function close() {
    setOpen(false);
    setQr(null);
    setCopied(false);
    setCardError(false);
  }

  // Close with the Escape key.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(profileUrl);
    } catch {
      // Older browsers: fall back to a hidden text box.
      const box = document.createElement("textarea");
      box.value = profileUrl;
      document.body.appendChild(box);
      box.select();
      document.execCommand("copy");
      box.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  function shareOnWhatsApp() {
    const text = encodeURIComponent(`${shareText}\n${profileUrl}`);
    window.open(`https://wa.me/?text=${text}`, "_blank", "noopener,noreferrer");
    close();
  }

  async function showQr() {
    const dataUrl = await QRCode.toDataURL(profileUrl, {
      width: 512,
      margin: 2,
      color: { dark: "#14532d", light: "#ffffff" },
    });
    setQr(dataUrl);
  }

  async function downloadQr() {
    if (!qr) return;
    const blob = await (await fetch(qr)).blob();
    downloadBlob(blob, `rapavo-${slugify(name) || "agent"}-qr.png`);
  }

  async function downloadCard() {
    setCardBusy(true);
    setCardError(false);
    try {
      // Loaded only when needed, so the profile page itself stays light.
      const { generateAgentCard } = await import("./generateAgentCard");
      const blob = await generateAgentCard(card);
      downloadBlob(blob, `rapavo-${slugify(name) || "agent"}-profile.png`);
    } catch {
      setCardError(true);
    } finally {
      setCardBusy(false);
    }
  }

  async function moreApps() {
    try {
      await navigator.share({ title: `${name} on RAPAVO`, text: shareText, url: profileUrl });
      close();
    } catch {
      // The person closed the share menu: nothing to do.
    }
  }

  const rowClass =
    "flex w-full items-center gap-3 rounded-lg px-3 h-12 text-left text-sm font-medium text-gray-800 hover:bg-gray-50";

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => (open ? close() : setOpen(true))}
        aria-expanded={open}
        className="flex items-center gap-2 rounded-full bg-gray-900/75 px-4 h-10 text-sm font-medium text-white hover:bg-gray-900/90"
      >
        {ShareIcon}
        Share Profile
      </button>

      {open && (
        <>
          {/* Dark backdrop on phones; invisible click-catcher on laptops */}
          <div className="fixed inset-0 z-40 bg-black/40 sm:bg-transparent" onClick={close} />

          <div
            role="dialog"
            aria-label="Share profile"
            className="fixed inset-x-0 bottom-0 z-50 rounded-t-2xl bg-white p-4 pb-6 shadow-xl sm:absolute sm:inset-x-auto sm:bottom-auto sm:right-0 sm:top-full sm:mt-2 sm:w-72 sm:rounded-xl sm:p-2 sm:pb-2"
          >
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-gray-300 sm:hidden" />

            {qr ? (
              <div className="p-2 text-center">
                <p className="text-sm font-semibold text-gray-900">Scan to open {name}'s profile</p>
                <img src={qr} alt={`QR code for ${name}'s profile`} className="mx-auto mt-3 h-56 w-56" />
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => setQr(null)}
                    className="flex-1 h-10 rounded-lg border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-50"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={downloadQr}
                    className="flex-1 h-10 rounded-lg bg-green-600 text-sm font-semibold text-white hover:bg-green-700"
                  >
                    Download
                  </button>
                </div>
              </div>
            ) : (
              <>
                <p className="px-3 pb-1 text-base font-semibold text-gray-900 sm:hidden">Share {name}'s profile</p>
                <button type="button" onClick={copyLink} className={rowClass}>
                  <span className="text-green-700">{LinkIcon}</span>
                  {copied ? "Link copied" : "Copy link"}
                </button>
                <button type="button" onClick={shareOnWhatsApp} className={rowClass}>
                  <span className="text-green-700">{WhatsAppIcon}</span>
                  Share on WhatsApp
                </button>
                <button type="button" onClick={downloadCard} disabled={cardBusy} className={`${rowClass} disabled:opacity-60`}>
                  <span className="text-green-700">{DownloadIcon}</span>
                  {cardBusy ? "Preparing card..." : "Download profile card"}
                </button>
                {cardError && (
                  <p className="px-3 pb-1 text-xs text-red-600">The card couldn't be created. Please try again.</p>
                )}
                <button type="button" onClick={showQr} className={rowClass}>
                  <span className="text-green-700">{QrIcon}</span>
                  QR code
                </button>
                {canUsePhoneShare && (
                  <button type="button" onClick={moreApps} className={rowClass}>
                    <span className="text-green-700">{MoreIcon}</span>
                    More apps
                  </button>
                )}
                <button
                  type="button"
                  onClick={close}
                  className="mt-2 w-full h-11 rounded-lg border border-gray-300 text-sm font-medium text-gray-700 sm:hidden"
                >
                  Cancel
                </button>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}