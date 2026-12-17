import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useSelector } from "react-redux";
import type { RootState } from "../../store";
import { useGetMyRequestsQuery } from "../../api/requestApi";
import { useGetMatchingBuyerRequestsQuery } from "../../api/propertyApi";
import { useGetOpenRequestsQuery } from "../../api/buyerRequestsApi";

// Buyer requests on My Feed, so they're easy to find:
//   FeedRequestsBox      - the box at the top of the feed
//   FeedRequestsSideCard - the card in the right-hand column (laptops)
//   FeedRequestsFab      - the round button in the bottom corner (phones)
// Buyers: "What property are you looking for?" -> Post a Request, plus My Requests.
// Agents: Buyer Requests, with how many requests match their listings.
// Same green look for both.

function Icon({ children, size = 18 }: { children: ReactNode; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

const Plus = (
  <Icon>
    <path d="M12 5v14M5 12h14" />
  </Icon>
);

const Clipboard = (
  <Icon size={22}>
    <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" />
    <rect x="9" y="3" width="6" height="4" rx="1" />
    <path d="M9 12h6M9 16h4" />
  </Icon>
);

function useFeedRequests() {
  const { isAuthenticated, user } = useSelector((state: RootState) => state.auth);
  const isAgent = user?.currentMode === "agent";
  const mine = useGetMyRequestsQuery(undefined, { skip: !isAuthenticated || isAgent });
  const matches = useGetMatchingBuyerRequestsQuery(undefined, { skip: !isAuthenticated || !isAgent });
  const latest = useGetOpenRequestsQuery(
    { page: 1, search: "", includeContact: false },
    { skip: !isAuthenticated || !isAgent },
  );
  return {
    isAuthenticated,
    isAgent,
    initial: (user?.fullName ?? "").trim().charAt(0).toUpperCase() || "R",
    photo: user?.photoURL ?? null,
    myRequests: (mine.data?.data ?? []) as any[],
    matchIds: new Set(((matches.data?.data ?? []) as any[]).map((r) => r.id)),
    matchCount: matches.data?.total ?? 0,
    latest: (latest.data?.data ?? []) as any[],
  };
}

function shortNaira(n: number | null | undefined): string {
  const v = Number(n ?? 0);
  if (v >= 1_000_000_000) return `₦${(v / 1_000_000_000).toFixed(1).replace(/\.0$/, "")}B`;
  if (v >= 1_000_000) return `₦${(v / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  return `₦${v.toLocaleString()}`;
}

function ago(date?: string): string {
  if (!date) return "";
  const hours = Math.floor((Date.now() - new Date(date).getTime()) / 3600000);
  if (hours < 1) return "Just now";
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "Yesterday" : `${days} days ago`;
}

function statusOf(r: any): { label: string; className: string } {
  const daysLeft = Math.max(0, Math.ceil(30 - (Date.now() - new Date(r.created_at).getTime()) / 86400000));
  if (r.approval_status === "rejected") return { label: "Not approved", className: "text-red-700 bg-red-50 border-red-200" };
  if (daysLeft === 0) return { label: "Closed", className: "text-gray-600 bg-gray-100 border-gray-200" };
  if (r.approval_status === "approved")
    return { label: `Live · ${daysLeft} days left`, className: "text-green-700 bg-green-50 border-green-200" };
  return { label: "Pending review", className: "text-amber-800 bg-amber-50 border-amber-200" };
}

// ---------- Top of the feed ----------
export function FeedRequestsBox() {
  const d = useFeedRequests();
  if (!d.isAuthenticated) return null;

  if (d.isAgent) {
    return (
      <div className="mb-6 rounded-xl border border-green-200 bg-white p-4 sm:p-5 shadow-sm">
        <div className="flex flex-wrap items-center gap-4">
          <span className="h-12 w-12 rounded-xl bg-green-50 text-green-700 flex items-center justify-center shrink-0">{Clipboard}</span>
          <div className="flex-1 min-w-[200px]">
            <p className="text-base font-semibold text-gray-900">Buyer Requests</p>
            <p className="mt-0.5 text-sm text-gray-600">
              {d.matchCount > 0 ? (
                <>
                  <strong className="font-semibold text-gray-900">
                    {d.matchCount} {d.matchCount === 1 ? "buyer is" : "buyers are"}
                  </strong>{" "}
                  looking for properties that match your listings.
                </>
              ) : (
                "See what buyers are looking for and reach out with a matching property."
              )}
            </p>
          </div>
          <Link
            to="/buyer-requests"
            className="w-full sm:w-auto flex items-center justify-center rounded-lg bg-green-600 px-5 h-11 text-sm font-semibold text-white hover:bg-green-700"
          >
            View buyer requests
          </Link>
        </div>
      </div>
    );
  }

  const count = d.myRequests.length;
  return (
    <div className="mb-6 rounded-xl border border-green-200 bg-white p-4 sm:p-5 shadow-sm">
      <div className="flex items-center gap-3">
        <span className="hidden sm:flex h-11 w-11 rounded-full bg-green-100 text-green-700 items-center justify-center font-semibold shrink-0 overflow-hidden">
          {d.photo ? <img src={d.photo} alt="" className="h-full w-full object-cover" /> : d.initial}
        </span>
        <Link
          to="/post-request"
          className="flex-1 min-w-0 flex items-center gap-2.5 rounded-full border border-gray-300 bg-gray-50 px-4 h-12 text-sm sm:text-[15px] text-gray-500 hover:bg-gray-100"
        >
          <span className="text-green-600 shrink-0">
            <Icon>
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" />
            </Icon>
          </span>
          <span className="truncate">What property are you looking for?</span>
        </Link>
        <Link
          to="/post-request"
          className="hidden sm:flex items-center gap-1.5 rounded-full bg-green-600 px-5 h-12 text-sm font-semibold text-white hover:bg-green-700 shrink-0"
        >
          {Plus}
          Post Request
        </Link>
      </div>

      {/* Phone: two buttons side by side */}
      <div className="mt-3 grid grid-cols-2 gap-2 sm:hidden">
        <Link to="/post-request" className="flex items-center justify-center gap-1.5 rounded-lg bg-green-600 h-11 text-sm font-semibold text-white">
          {Plus}
          Post Request
        </Link>
        <Link to="/my-requests" className="flex items-center justify-center rounded-lg border border-green-600 h-11 text-sm font-semibold text-green-700">
          My Requests{count > 0 && ` (${count})`}
        </Link>
      </div>

      {/* Laptop: a short line with the My Requests link */}
      <div className="mt-3 hidden sm:flex flex-wrap items-center gap-x-4 gap-y-1 pl-14 text-sm text-gray-600">
        <span>Can't find it? Tell agents and they'll reach out with matching properties.</span>
        <Link to="/my-requests" className="font-semibold text-green-700 hover:underline">
          My Requests{count > 0 && ` (${count})`} →
        </Link>
      </div>
    </div>
  );
}

// ---------- Right-hand column (laptops) ----------
export function FeedRequestsSideCard() {
  const d = useFeedRequests();
  if (!d.isAuthenticated) return null;

  if (d.isAgent) {
    return (
      <div className="bg-white rounded-xl shadow-sm p-4">
        <div className="flex items-center justify-between mb-3">
          <p className="text-sm font-semibold text-gray-900">Latest buyer requests</p>
          <Link to="/buyer-requests?tab=all" className="text-xs font-semibold text-green-700 hover:underline">
            See all
          </Link>
        </div>
        {d.latest.length === 0 ? (
          <p className="text-xs text-gray-500">No open requests right now.</p>
        ) : (
          <div className="space-y-2.5">
            {d.latest.slice(0, 3).map((r) => (
              <Link key={r.id} to="/buyer-requests?tab=all" className="block rounded-lg border border-gray-100 px-3 py-2.5 hover:bg-gray-50">
                <p className="text-xs font-semibold text-gray-900 truncate">{r.short_text}</p>
                <p className="mt-0.5 text-[11px] text-gray-500 truncate">
                  {[r.preferred_location, shortNaira(r.budget), ago(r.created_at)].filter(Boolean).join(" · ")}
                </p>
                {d.matchIds.has(r.id) && (
                  <span className="mt-1.5 inline-block rounded-full border border-green-200 bg-green-50 px-2 py-0.5 text-[10px] font-semibold text-green-700">
                    Matches your listing
                  </span>
                )}
              </Link>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl shadow-sm p-4">
      <div className="flex items-center justify-between mb-3">
        <p className="text-sm font-semibold text-gray-900">My Requests</p>
        {d.myRequests.length > 0 && (
          <Link to="/my-requests" className="text-xs font-semibold text-green-700 hover:underline">
            See all
          </Link>
        )}
      </div>
      {d.myRequests.length === 0 ? (
        <p className="text-xs text-gray-500">Tell agents what you're looking for, and they'll reach out with matches.</p>
      ) : (
        <div className="space-y-2.5">
          {d.myRequests.slice(0, 2).map((r) => {
            const s = statusOf(r);
            return (
              <Link key={r.id} to="/my-requests" className="block rounded-lg border border-gray-100 px-3 py-2.5 hover:bg-gray-50">
                <p className="text-xs font-semibold text-gray-900 truncate">{r.short_text}</p>
                <p className="mt-0.5 text-[11px] text-gray-500 truncate">
                  {[r.preferred_location, shortNaira(r.budget)].filter(Boolean).join(" · ")}
                </p>
                <span className={`mt-1.5 inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold ${s.className}`}>{s.label}</span>
              </Link>
            );
          })}
        </div>
      )}
      <Link
        to="/post-request"
        className="mt-3 flex items-center justify-center gap-1 rounded-lg border border-green-600 h-10 text-sm font-semibold text-green-700 hover:bg-green-50"
      >
        + New request
      </Link>
    </div>
  );
}

// ---------- Round button in the bottom corner (phones) ----------
export function FeedRequestsFab() {
  const d = useFeedRequests();
  if (!d.isAuthenticated) return null;

  return (
    <Link
      to={d.isAgent ? "/buyer-requests" : "/post-request"}
      className="sm:hidden fixed right-4 bottom-5 z-30 flex items-center gap-2 rounded-full bg-green-600 pl-4 pr-5 h-13 py-3.5 text-sm font-bold text-white shadow-[0_8px_20px_rgba(22,163,74,0.35)] active:bg-green-700"
    >
      {d.isAgent ? (
        <>
          Buyer Requests
          {d.matchCount > 0 && (
            <span className="min-w-6 h-6 px-1.5 rounded-full bg-white text-green-700 text-xs flex items-center justify-center">{d.matchCount}</span>
          )}
        </>
      ) : (
        <>
          {Plus}
          Request
        </>
      )}
    </Link>
  );
}