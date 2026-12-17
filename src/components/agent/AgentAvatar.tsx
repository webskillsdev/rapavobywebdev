import { useState } from "react";
import ProfilePhotoViewer from "./ProfilePhotoViewer";
import { agentPath } from "../../utils/agentProfile";

// An agent's round photo (or first letter). Tapping it opens the full-screen photo viewer.
// sizeClass sets the size and letter size, e.g. "h-10 w-10 text-sm".

type Props = {
  name: string;
  photo: string | null;
  agentId: string;
  sizeClass: string;
  className?: string; // extra classes, e.g. a border
  rounded?: string; // shape, default a circle
};

export default function AgentAvatar({ name, photo, agentId, sizeClass, className = "", rounded = "rounded-full" }: Props) {
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);

  return (
    <>
      <button
        type="button"
        aria-label={`View ${name}'s photo`}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation(); // don't open the card or link underneath
          setOpen(true);
        }}
        className={`${sizeClass} ${className} ${rounded} shrink-0 overflow-hidden cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600 focus-visible:ring-offset-2`}
      >
        {photo && !failed ? (
          <img src={photo} alt="" loading="lazy" onError={() => setFailed(true)} className="h-full w-full object-cover bg-green-50" />
        ) : (
          <span className="h-full w-full bg-green-100 text-green-700 flex items-center justify-center font-semibold">
            {name.charAt(0).toUpperCase()}
          </span>
        )}
      </button>
      {open && <ProfilePhotoViewer name={name} photo={photo} profilePath={agentPath(name, agentId)} onClose={() => setOpen(false)} />}
    </>
  );
}