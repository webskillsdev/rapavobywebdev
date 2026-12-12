import { useEffect, useMemo, useState } from "react";
import { useGetMyPropertiesQuery } from "../../api/propertyApi";
import { scoreMatch } from "../../utils/matchingEngine";
import { buildShareSlug } from "../../utils/slug";
import { toWhatsAppNumber, whatsappLink } from "../../utils/contact";
import { videoOnlyCover } from "../../utils/videoThumbnail";
import SafeImage from "../SafeImage";

// "Send a matching property": the agent picks one of their own active listings and
// sends it to the buyer on WhatsApp with a ready-made message and the property link.
// Best matches (by the same matching engine as "Matches for you") are listed first.

type Props = {
  request: any; // the buyer request (with contact_phone - verified agents only)
  agentName: string;
};

function coverOf(property: any): string | null {
  const media = property.property_media ?? [];
  return (
    videoOnlyCover(media) ??
    media.find((m: any) => m.is_cover)?.media_url ??
    media[0]?.media_url ??
    property.primary_media ??
    null
  );
}

export default function SendMatchingProperty({ request, agentName }: Props) {
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<string | null>(null);
  const { data, isLoading } = useGetMyPropertiesQuery(undefined, { skip: !open });

  const waNumber = toWhatsAppNumber(request.contact_phone);

  // The agent's active listings, best matches first.
  const listings = useMemo(() => {
    const active = ((data as any)?.data ?? []).filter((p: any) => p.status === "active");
    const requestText = `${request.short_text ?? ""} ${request.description ?? ""}`;
    return active
      .map((p: any) => {
        const result = scoreMatch({
          propertyLocation: p.location,
          propertyPrice: p.price,
          propertyType: p.property_type,
          propertyBedrooms: p.bedrooms,
          propertyTitle: p.title,
          requestLocation: request.preferred_location,
          requestBudget: request.budget,
          requestText,
        });
        return { property: p, score: result?.score ?? 0, matchedFields: result?.matchedFields ?? [] };
      })
      .sort((a: any, b: any) => b.score - a.score);
  }, [data, request]);

  // Pre-select the best match when the list opens.
  useEffect(() => {
    if (open && !chosen && listings.length > 0) setChosen(listings[0].property.id);
  }, [open, chosen, listings]);

  // Close with the Escape key.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!waNumber) return null; // nothing to send to

  const selected = listings.find((l: any) => l.property.id === chosen)?.property;
  const link = selected ? `${window.location.origin}/property/${buildShareSlug(selected.title, selected.id)}` : "";
  const message = selected
    ? `Hi, I saw your property request on RAPAVO: "${request.short_text}"` +
      (request.preferred_location ? ` in ${request.preferred_location}` : "") +
      `.\n\nI'm ${agentName}, an agent on RAPAVO. I have a property that matches:\n` +
      `${selected.title} – ₦${Number(selected.price ?? 0).toLocaleString()}` +
      (selected.location ? `, ${selected.location}` : "") +
      `\n${link}\n\nLet me know if you'd like to see it.`
    : "";

  function send() {
    if (!selected) return;
    window.open(whatsappLink(waNumber!, message), "_blank", "noopener,noreferrer");
    setOpen(false);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 h-10 text-sm font-semibold text-gray-800 hover:bg-gray-50"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 10l9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1V10z" />
        </svg>
        Send a matching property
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40" onClick={() => setOpen(false)}>
          <div
            role="dialog"
            aria-label="Send a matching property"
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg max-h-[90vh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-white shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
              <div className="min-w-0">
                <h2 className="text-lg font-semibold text-gray-900">Send a matching property</h2>
                <p className="text-xs text-gray-500 truncate">For: {request.short_text}</p>
              </div>
              <button type="button" aria-label="Close" onClick={() => setOpen(false)} className="h-10 w-10 flex items-center justify-center rounded-lg hover:bg-gray-100">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#374151" strokeWidth="2" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4">
              {isLoading ? (
                <p className="text-sm text-gray-500">Loading your listings...</p>
              ) : listings.length === 0 ? (
                <p className="text-sm text-gray-600">You don't have any active listings yet. Post a property first, then send it to buyers.</p>
              ) : (
                <div className="space-y-2.5">
                  {listings.map(({ property, score, matchedFields }: any) => {
                    const isChosen = property.id === chosen;
                    return (
                      <button
                        key={property.id}
                        type="button"
                        onClick={() => setChosen(property.id)}
                        aria-pressed={isChosen}
                        className={`w-full flex items-center gap-3 rounded-xl border p-2.5 text-left ${
                          isChosen ? "border-green-600 bg-green-50 ring-1 ring-green-600" : "border-gray-200 hover:bg-gray-50"
                        }`}
                      >
                        <div className="h-16 w-20 shrink-0 overflow-hidden rounded-lg bg-gray-100">
                          <SafeImage src={coverOf(property)} alt="" className="h-full w-full object-cover" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-gray-900 truncate">{property.title}</p>
                          <p className="text-sm font-semibold text-green-700">₦{Number(property.price ?? 0).toLocaleString()}</p>
                          <p className="text-xs text-gray-500 truncate">{property.location}</p>
                          {score > 0 && (
                            <p className="mt-0.5 text-[11px] font-semibold text-green-800">Good match: {matchedFields.join(", ")}</p>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {selected && (
              <div className="border-t border-gray-200 px-5 py-4">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Message preview</p>
                <p className="mt-1.5 max-h-28 overflow-y-auto rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-700 whitespace-pre-line">{message}</p>
                <button
                  type="button"
                  onClick={send}
                  className="mt-3 w-full flex items-center justify-center gap-2 rounded-lg bg-green-600 h-11 text-sm font-semibold text-white hover:bg-green-700"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M3 21l1.7-4.6A8.5 8.5 0 1 1 8 19.6L3 21z" />
                    <path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.3-1.8-1-.9.8a4 4 0 0 1-2-2l.8-.9-1-1.8L9 9.5z" />
                  </svg>
                  Send on WhatsApp
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}