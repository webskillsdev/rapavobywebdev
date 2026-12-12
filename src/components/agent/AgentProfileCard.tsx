import type { CSSProperties } from "react";

// ---------------------------------------------------------------------------
// AgentProfileCard
//
// A fixed 1080 x 1350 (4:5) picture of an agent's profile, for WhatsApp Status,
// Instagram and printing. Same approach as the property share card: plain inline
// pixel styles, so it looks the same on every phone and turns into an image reliably.
// It only draws what it is given.
// ---------------------------------------------------------------------------

export const AGENT_CARD_WIDTH = 1080;
export const AGENT_CARD_HEIGHT = 1350;

const GREEN = "#15803D";
const DARK_GREEN = "#14532D";
const INK = "#1E2433";
const MUTED = "#6B7280";
const FONT = `"Inter", "Segoe UI", "Helvetica Neue", Arial, sans-serif`;

export type AgentCardData = {
  name: string;
  company: string | null;
  location: string | null;
  avatarUrl: string | null;
  verified: boolean;
  activeListings: number;
  memberSince: string | null;
  areas: string[];
  about: string | null; // shortened to 3 lines on the card
  specialisations: string[]; // e.g. ["Sales", "Rentals"]
  profileUrl: string;
  qrDataUrl: string; // QR code of profileUrl, made before drawing
};

// One line of text, "..." if too long. The explicit line height and small bottom padding stop
// the bottoms of letters (y, g, numbers) being cut off in the picture.
const oneLine: CSSProperties = {
  whiteSpace: "nowrap",
  overflow: "hidden",
  textOverflow: "ellipsis",
  lineHeight: 1.3,
  paddingBottom: 4,
};

// About text shortened to about 3 lines, ending on a whole word.
function shortAbout(text: string, max = 190): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  return cut.slice(0, cut.lastIndexOf(" ") > 120 ? cut.lastIndexOf(" ") : max).replace(/[,.;:!?-]+$/, "") + "...";
}

function displayUrl(url: string): string {
  return url.replace(/^https?:\/\//, "").replace(/^www\./, "");
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div
      style={{
        flex: 1,
        minWidth: 0,
        background: "#F0FDF4",
        border: "2px solid #BBF7D0",
        borderRadius: 28,
        padding: "18px 20px 16px",
        textAlign: "center",
      }}
    >
      <div style={{ ...oneLine, fontSize: 46, fontWeight: 800, color: DARK_GREEN }}>{value}</div>
      <div style={{ ...oneLine, marginTop: 2, fontSize: 25, fontWeight: 500, color: "#374151" }}>{label}</div>
    </div>
  );
}

export default function AgentProfileCard({ data }: { data: AgentCardData }) {
  const stats = [
    { value: String(data.activeListings), label: data.activeListings === 1 ? "Property listed" : "Properties listed" },
    ...(data.memberSince ? [{ value: data.memberSince, label: "Member since" }] : []),
    ...(data.areas.length > 0
      ? [{ value: String(data.areas.length), label: data.areas.length === 1 ? "Area covered" : "Areas covered" }]
      : []),
  ];
  // Coverage areas, without repeating the agent's own location (e.g. "Lekki | Lekki · Ajah").
  const otherAreas = data.areas.filter((a) => a.trim().toLowerCase() !== (data.location ?? "").trim().toLowerCase());
  const areasLine = otherAreas.slice(0, 4).join(" · ") + (otherAreas.length > 4 ? " ..." : "");
  const about = data.about ? shortAbout(data.about) : "";

  return (
    <div
      style={{
        width: AGENT_CARD_WIDTH,
        height: AGENT_CARD_HEIGHT,
        boxSizing: "border-box",
        background: "#FFFFFF",
        fontFamily: FONT,
        color: INK,
        display: "flex",
        flexDirection: "column",
        position: "relative",
        overflow: "hidden",
      }}
    >
      {/* Green top band */}
      <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: 340, background: DARK_GREEN }} />

      {/* Header */}
      <div style={{ position: "relative", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "44px 64px 0" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <img src="/rapavo-mark.png" alt="" style={{ height: 70, width: "auto" }} />
          <span style={{ fontSize: 46, fontWeight: 800, letterSpacing: 2, color: "#FFFFFF" }}>RAPAVO</span>
        </div>
        <span
          style={{
            fontSize: 24,
            fontWeight: 700,
            letterSpacing: 2,
            color: DARK_GREEN,
            background: "#DCFCE7",
            borderRadius: 999,
            padding: "12px 26px",
          }}
        >
          AGENT PROFILE
        </span>
      </div>

      {/* Photo */}
      <div style={{ position: "relative", display: "flex", justifyContent: "center", marginTop: 32 }}>
        {data.avatarUrl ? (
          <img
            src={data.avatarUrl}
            alt=""
            crossOrigin="anonymous"
            style={{ width: 240, height: 240, objectFit: "cover", borderRadius: 56, border: "10px solid #FFFFFF", background: "#DCFCE7" }}
          />
        ) : (
          <div
            style={{
              width: 240,
              height: 240,
              boxSizing: "border-box",
              borderRadius: 56,
              border: "10px solid #FFFFFF",
              background: "#DCFCE7",
              color: GREEN,
              fontSize: 120,
              fontWeight: 800,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {data.name.charAt(0).toUpperCase()}
          </div>
        )}
      </div>

      {/* Name and details */}
      <div style={{ position: "relative", textAlign: "center", padding: "0 64px", marginTop: 20 }}>
        {data.verified && (
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 12,
              background: GREEN,
              color: "#FFFFFF",
              borderRadius: 999,
              padding: "8px 24px",
              fontSize: 25,
              fontWeight: 700,
              marginBottom: 10,
            }}
          >
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
              <path d="M20 6L9 17l-5-5" />
            </svg>
            Verified Rapavo Agent
          </div>
        )}
        <div style={{ ...oneLine, fontSize: 64, fontWeight: 800 }}>{data.name}</div>
        {data.company && <div style={{ ...oneLine, fontSize: 34, fontWeight: 600, color: GREEN }}>{data.company}</div>}
        {(data.location || areasLine) && (
          <div style={{ ...oneLine, marginTop: 2, fontSize: 28, color: MUTED }}>
            {[data.location, areasLine].filter(Boolean).join("  |  ")}
          </div>
        )}
      </div>

      {/* Stats */}
      <div style={{ position: "relative", display: "flex", gap: 20, padding: "0 64px", marginTop: 24 }}>
        {stats.map((s) => (
          <Stat key={s.label} value={s.value} label={s.label} />
        ))}
      </div>

      {/* About + specialization */}
      {(about || data.specialisations.length > 0) && (
        <div style={{ position: "relative", margin: "20px 64px 0", background: "#F9FAFB", border: "2px solid #F3F4F6", borderRadius: 28, padding: "18px 28px 20px" }}>
          {about && (
            <>
              <div style={{ fontSize: 22, fontWeight: 700, letterSpacing: 2, color: GREEN, lineHeight: 1.3 }}>ABOUT ME</div>
              <div style={{ marginTop: 6, fontSize: 26, lineHeight: 1.45, color: "#374151", maxHeight: 114, overflow: "hidden" }}>{about}</div>
            </>
          )}
          {data.specialisations.length > 0 && (
            <div style={{ ...oneLine, marginTop: about ? 12 : 0, fontSize: 26, color: "#374151" }}>
              <span style={{ fontWeight: 700, color: GREEN }}>Specialization: </span>
              {data.specialisations.join(" · ")}
            </div>
          )}
        </div>
      )}

      {/* QR + link, pinned to the bottom */}
      <div style={{ marginTop: "auto", padding: "0 64px 44px", position: "relative" }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 32,
            background: DARK_GREEN,
            borderRadius: 36,
            padding: 24,
          }}
        >
          <img src={data.qrDataUrl} alt="" style={{ width: 160, height: 160, borderRadius: 18, background: "#FFFFFF", flexShrink: 0 }} />
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontSize: 38, fontWeight: 800, color: "#FFFFFF", lineHeight: 1.25 }}>Scan to see my properties</div>
            <div style={{ marginTop: 4, fontSize: 25, color: "#DCFCE7", lineHeight: 1.3 }}>Call or chat with me directly on RAPAVO</div>
            <div style={{ ...oneLine, marginTop: 8, fontSize: 26, fontWeight: 600, color: "#FFFFFF" }}>{displayUrl(data.profileUrl)}</div>
          </div>
        </div>
      </div>
    </div>
  );
}