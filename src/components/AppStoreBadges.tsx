import googlePlayBadge from "../assets/badge-google-play.png";
import appStoreBadge from "../assets/badge-app-store.png";

// The official "GET IT ON Google Play" and "Download on the App Store" badges,
// each opening the RAPAVO app's store page in a new tab.
// The badges are used as given (never stretched or recoloured), as Google and Apple require.

export const GOOGLE_PLAY_URL = "https://play.google.com/store/apps/details?id=com.rapavo.com";
export const APP_STORE_URL = "https://apps.apple.com/app/rapavo/id6792094171";

type Props = {
  size?: "sm" | "md" | "lg"; // badge height: 40, 44 or 52 px
  stacked?: boolean; // one under the other, full width (used in the small Download App menu)
  className?: string;
};

const HEIGHTS = { sm: "h-10", md: "h-11", lg: "h-[52px]" };

export default function AppStoreBadges({ size = "md", stacked = false, className = "" }: Props) {
  const h = HEIGHTS[size];
  return (
    <div className={`flex ${stacked ? "flex-col items-stretch" : "flex-wrap items-center"} gap-2.5 ${className}`}>
      <a href={GOOGLE_PLAY_URL} target="_blank" rel="noopener noreferrer" className="inline-block shrink-0 transition-opacity hover:opacity-85">
        <img src={googlePlayBadge} alt="Get it on Google Play" className={`${h} w-auto ${stacked ? "mx-auto" : ""}`} />
      </a>
      <a href={APP_STORE_URL} target="_blank" rel="noopener noreferrer" className="inline-block shrink-0 transition-opacity hover:opacity-85">
        <img src={appStoreBadge} alt="Download on the App Store" className={`${h} w-auto ${stacked ? "mx-auto" : ""}`} />
      </a>
    </div>
  );
}