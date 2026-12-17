import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import QRCode from "qrcode";

// Full-screen profile photo viewer (like Instagram): the page behind is blurred, the
// agent's photo shows large in a circle (or their first letter if they have no photo),
// with Follow (coming soon), Share, Copy link and QR code buttons underneath.
// Closes with the X button, the Escape key, or a tap outside the photo.

type Props = {
  name: string;
  photo: string | null;
  profilePath: string; // e.g. /agent/lawrence-egbo-<id>
  onClose: () => void;
};

function Icon({ children, size = 22 }: { children: ReactNode; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

function RoundButton({
  label,
  sub,
  onClick,
  disabled,
  children,
}: {
  label: string;
  sub?: string;
  onClick?: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className="flex flex-col items-center gap-1.5 w-20 disabled:cursor-not-allowed group">
      <span
        className={`h-14 w-14 rounded-full flex items-center justify-center shadow-md ${
          disabled ? "bg-white/70 text-gray-400" : "bg-white text-gray-900 group-hover:bg-gray-100"
        }`}
      >
        {children}
      </span>
      <span className="text-xs font-medium text-white drop-shadow">{label}</span>
      {sub && <span className="-mt-1 text-[10px] text-white/80">{sub}</span>}
    </button>
  );
}

export default function ProfilePhotoViewer({ name, photo, profilePath, onClose }: Props) {
  const profileUrl = `${window.location.origin}${profilePath}`;
  const [copied, setCopied] = useState(false);
  const [qr, setQr] = useState<string | null>(null);
  const [photoFailed, setPhotoFailed] = useState(false);

  // Close with Escape; stop the page behind from scrolling while open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [onClose]);

  async function share() {
    const text = `${name} on RAPAVO: view their properties and contact them directly.`;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: `${name} on RAPAVO`, text, url: profileUrl });
      } catch {
        // closed the share menu
      }
      return;
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(`${text}\n${profileUrl}`)}`, "_blank", "noopener,noreferrer");
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(profileUrl);
    } catch {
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

  async function toggleQr() {
    if (qr) return setQr(null);
    setQr(await QRCode.toDataURL(profileUrl, { width: 480, margin: 2, color: { dark: "#14532d", light: "#ffffff" } }));
  }

  const showPhoto = !!photo && !photoFailed;

  return createPortal(
    // Clicks inside never reach the card or page underneath.
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${name}'s profile photo`}
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-black/40 backdrop-blur-xl px-6"
    >
      <button
        type="button"
        aria-label="Close"
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
        className="absolute top-4 right-4 h-11 w-11 rounded-full bg-white/90 text-gray-900 flex items-center justify-center hover:bg-white"
      >
        <Icon>
          <path d="M6 6l12 12M18 6L6 18" />
        </Icon>
      </button>

      <div onClick={(e) => e.stopPropagation()} className="flex flex-col items-center">
        {qr ? (
          <img src={qr} alt={`QR code for ${name}'s profile`} className="h-64 w-64 sm:h-80 sm:w-80 rounded-3xl bg-white p-3 shadow-2xl" />
        ) : showPhoto ? (
          <img
            src={photo!}
            alt={name}
            onError={() => setPhotoFailed(true)}
            className="h-64 w-64 sm:h-80 sm:w-80 rounded-full object-cover bg-white shadow-2xl"
          />
        ) : (
          <span className="h-64 w-64 sm:h-80 sm:w-80 rounded-full bg-green-100 text-green-700 flex items-center justify-center text-[120px] sm:text-[150px] font-semibold shadow-2xl">
            {name.charAt(0).toUpperCase()}
          </span>
        )}

        <p className="mt-5 text-lg font-semibold text-white drop-shadow text-center">{name}</p>
        <Link to={profilePath} onClick={onClose} className="mt-1 text-sm font-medium text-white/90 underline underline-offset-4 hover:text-white">
          View profile
        </Link>

        <div className="mt-8 flex items-start justify-center gap-3 sm:gap-5">
          <RoundButton label="Follow" sub="coming soon" disabled>
            <Icon>
              <circle cx="10" cy="8" r="4" />
              <path d="M3 20a7 7 0 0 1 12.5-4.3M19 14v6M16 17h6" />
            </Icon>
          </RoundButton>
          <RoundButton label="Share" onClick={share}>
            <Icon>
              <circle cx="12" cy="12" r="9" />
              <circle cx="12" cy="10" r="3" />
              <path d="M6.5 18.5a6.5 6.5 0 0 1 11 0" />
            </Icon>
          </RoundButton>
          <RoundButton label={copied ? "Copied" : "Copy link"} onClick={copyLink}>
            <Icon>
              <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
              <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
            </Icon>
          </RoundButton>
          <RoundButton label={qr ? "Photo" : "QR code"} onClick={toggleQr}>
            <Icon>
              <rect x="3" y="3" width="7" height="7" rx="1.5" />
              <rect x="14" y="3" width="7" height="7" rx="1.5" />
              <rect x="3" y="14" width="7" height="7" rx="1.5" />
              <path d="M14 14h3v3h-3zM18 18h3v3h-3z" />
            </Icon>
          </RoundButton>
        </div>
      </div>
    </div>,
    document.body,
  );
}