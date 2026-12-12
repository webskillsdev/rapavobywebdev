import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { toBlob } from "html-to-image";
import QRCode from "qrcode";
import AgentProfileCard, { AGENT_CARD_HEIGHT, AGENT_CARD_WIDTH, type AgentCardData } from "./AgentProfileCard";

// Turns the agent profile card into a PNG picture (a Blob).
// Works the same way as the property share card (see share-cards/generateCardImage.ts):
// check the photo can be used, draw the card off-screen at full size, wait for images,
// take the picture, then remove the hidden card.

// Resolves true if the browser can load (and therefore reuse) this image.
function canUseImage(url: string | null): Promise<boolean> {
  if (!url) return Promise.resolve(false);
  return new Promise((resolve) => {
    const img = new Image();
    const timer = window.setTimeout(() => resolve(false), 12000);
    img.crossOrigin = "anonymous";
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(true);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(false);
    };
    img.src = url;
  });
}

function waitForImages(root: HTMLElement): Promise<void> {
  const pending = Array.from(root.querySelectorAll("img"))
    .filter((img) => !img.complete)
    .map(
      (img) =>
        new Promise<void>((resolve) => {
          img.addEventListener("load", () => resolve(), { once: true });
          img.addEventListener("error", () => resolve(), { once: true });
        }),
    );
  return Promise.all(pending).then(() => undefined);
}

// Safari (iPhone and Mac) often returns a blank picture on the very first try.
function isSafari(): boolean {
  return /^((?!chrome|android|crios|fxios).)*safari/i.test(navigator.userAgent);
}

export async function generateAgentCard(data: Omit<AgentCardData, "qrDataUrl">): Promise<Blob> {
  const [avatarOk, qrDataUrl] = await Promise.all([
    canUseImage(data.avatarUrl),
    QRCode.toDataURL(data.profileUrl, { width: 380, margin: 1, color: { dark: "#14532d", light: "#ffffff" } }),
  ]);
  const safeData: AgentCardData = { ...data, avatarUrl: avatarOk ? data.avatarUrl : null, qrDataUrl };

  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  host.style.cssText = `position:fixed;left:-10000px;top:0;width:${AGENT_CARD_WIDTH}px;height:${AGENT_CARD_HEIGHT}px;pointer-events:none;`;
  document.body.appendChild(host);
  const root = createRoot(host);

  try {
    flushSync(() => {
      root.render(createElement(AgentProfileCard, { data: safeData }));
    });

    await waitForImages(host);
    if (document.fonts?.ready) await document.fonts.ready;

    const node = host.firstElementChild as HTMLElement | null;
    if (!node) throw new Error("The profile card could not be drawn.");

    const options = {
      width: AGENT_CARD_WIDTH,
      height: AGENT_CARD_HEIGHT,
      pixelRatio: 1,
      cacheBust: true,
      backgroundColor: "#ffffff",
      skipFonts: true,
    };

    if (isSafari()) await toBlob(node, options); // warm-up pass
    const blob = await toBlob(node, options);
    if (!blob) throw new Error("The profile card picture could not be created.");
    return blob;
  } finally {
    root.unmount();
    host.remove();
  }
}