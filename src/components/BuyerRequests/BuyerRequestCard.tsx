import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { toWhatsAppNumber, whatsappLink } from "../../utils/contact";

// One buyer request, as agents see it on the Buyer Requests page.
// Verified agents get the buyer's contact buttons; others get a prompt to get verified.

function Icon({ children, size = 16 }: { children: ReactNode; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

const WhatsAppIcon = (
  <Icon>
    <path d="M3 21l1.7-4.6A8.5 8.5 0 1 1 8 19.6L3 21z" />
    <path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.3-1.8-1-.9.8a4 4 0 0 1-2-2l.8-.9-1-1.8L9 9.5z" />
  </Icon>
);
const PhoneIcon = (
  <Icon>
    <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z" />
  </Icon>
);

const CONTACT_LABELS: Record<string, string> = { whatsapp: "WhatsApp", call: "a call", email: "email" };

export function timeAgo(date?: string): string {
  if (!date) return "";
  const minutes = Math.floor((Date.now() - new Date(date).getTime()) / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "Yesterday" : `${days} days ago`;
}

export type RequestMatch = {
  title: string;
  matchedFields: string[];
  count: number; // how many of the agent's listings match
};

type Props = {
  request: any;
  verified: boolean; // is the viewing agent verified?
  agentName: string;
  match?: RequestMatch; // set on the "Matches for you" tab
  actions?: ReactNode; // extra buttons (e.g. "Send a matching property", added later)
};

export default function BuyerRequestCard({ request, verified, agentName, match, actions }: Props) {
  const [expanded, setExpanded] = useState(false);
  const description: string = request.description ?? "";
  const long = description.length > 200;

  const phone: string | null = request.contact_phone || null;
  const waNumber = toWhatsAppNumber(phone);
  const greeting =
    `Hi, I saw your property request on RAPAVO: "${request.short_text}"` +
    (request.preferred_location ? ` in ${request.preferred_location}` : "") +
    `. I'm ${agentName}, an agent on RAPAVO, and I'd like to help you find it.`;
  const waHref = waNumber ? whatsappLink(waNumber, greeting) : null;
  const callHref = phone ? `tel:${phone.replace(/\s+/g, "")}` : null;
  const prefersCall = request.contact_option === "call";

  return (
    <article className="rounded-xl border border-gray-200 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <span className="inline-block rounded-md bg-green-50 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-green-800">
            Buyer request
          </span>
          <h2 className="mt-1.5 text-base font-semibold text-gray-900">{request.short_text}</h2>
        </div>
        <span className="shrink-0 text-xs text-gray-500">{timeAgo(request.created_at)}</span>
      </div>

      <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <p>
          <span className="text-gray-500">Budget: </span>
          <span className="font-semibold text-gray-900">₦{Number(request.budget ?? 0).toLocaleString()}</span>
        </p>
        {request.preferred_location && (
          <p>
            <span className="text-gray-500">Location: </span>
            <span className="font-medium text-gray-900">{request.preferred_location}</span>
          </p>
        )}
        <p>
          <span className="text-gray-500">Prefers: </span>
          <span className="font-medium text-gray-900">{CONTACT_LABELS[request.contact_option] ?? request.contact_option}</span>
        </p>
      </div>

      {description && (
        <div className="mt-3">
          <p className={`text-sm leading-relaxed text-gray-700 whitespace-pre-line ${!expanded && long ? "line-clamp-3" : ""}`}>
            {description}
          </p>
          {long && (
            <button type="button" onClick={() => setExpanded((v) => !v)} className="mt-1 text-xs font-semibold text-green-700 hover:underline">
              {expanded ? "Show less" : "Read more"}
            </button>
          )}
        </div>
      )}

      {match && (
        <div className="mt-3 rounded-lg border border-green-200 bg-green-50 px-3.5 py-2.5 text-sm">
          <p className="text-green-900">
            Matches your listing <strong className="font-semibold">{match.title}</strong>
            {match.count > 1 && ` and ${match.count - 1} more`}
          </p>
          {match.matchedFields.length > 0 && (
            <p className="mt-0.5 text-xs text-green-800">Matched on: {match.matchedFields.join(", ")}</p>
          )}
        </div>
      )}

      <div className="mt-4 border-t border-gray-100 pt-4">
        {verified ? (
          phone ? (
            <div className="flex flex-wrap gap-2.5">
              {waHref && (
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`flex items-center gap-2 rounded-lg px-4 h-10 text-sm font-semibold ${
                    prefersCall ? "border border-green-600 text-green-700 hover:bg-green-50" : "bg-green-600 text-white hover:bg-green-700"
                  }`}
                >
                  {WhatsAppIcon}
                  WhatsApp buyer
                </a>
              )}
              {callHref && (
                <a
                  href={callHref}
                  className={`flex items-center gap-2 rounded-lg px-4 h-10 text-sm font-semibold ${
                    prefersCall ? "bg-green-600 text-white hover:bg-green-700" : "border border-green-600 text-green-700 hover:bg-green-50"
                  }`}
                >
                  {PhoneIcon}
                  Call buyer
                </a>
              )}
              {actions}
            </div>
          ) : (
            <p className="text-sm text-gray-500">The buyer didn't leave a phone number.</p>
          )
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-amber-50 border border-amber-200 px-3.5 py-3">
            <p className="text-sm text-amber-900">Only verified agents can contact buyers.</p>
            <Link to="/verification" className="rounded-lg bg-white border border-amber-300 px-3.5 h-9 flex items-center text-sm font-semibold text-amber-900 hover:bg-amber-100">
              Get verified
            </Link>
          </div>
        )}
        {verified && request.contact_option === "email" && phone && (
          <p className="mt-2 text-xs text-gray-500">This buyer prefers email. Their email address isn't shared yet, so use their phone number for now.</p>
        )}
      </div>
    </article>
  );
}