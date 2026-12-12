import { useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useSelector } from "react-redux";
import type { RootState } from "../store";
import { usePageMeta } from "../hooks/usePageMeta";
import { useGetMyRequestsQuery } from "../api/requestApi";
import DashboardShell from "../components/Layout/DashboardShell";
import PageHeader from "../components/Layout/PageHeader";
import Sidebar from "../components/Layout/Sidebar";
import AgentSidebar from "../components/Layout/AgentSidebar";
import { withNext } from "../utils/redirect";

// "My Requests": the property requests this user has posted, newest first,
// with their status and how long they stay open (requests close after 30 days).

const OPEN_DAYS = 30;

function Icon({ children, size = 16 }: { children: ReactNode; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

const CONTACT_LABELS: Record<string, string> = { whatsapp: "WhatsApp", call: "Call", email: "Email" };

function postedOn(date?: string): string {
  if (!date) return "";
  return new Date(date).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" });
}

// Days left before the request closes automatically (0 = closed).
function daysLeft(date?: string): number {
  if (!date) return OPEN_DAYS;
  const age = (Date.now() - new Date(date).getTime()) / (1000 * 60 * 60 * 24);
  return Math.max(0, Math.ceil(OPEN_DAYS - age));
}

// Status badge. approval_status values come from the database: pending / approved / rejected.
function statusBadge(approval: string | undefined, left: number): { label: string; className: string } {
  if (approval === "rejected") return { label: "Not approved", className: "bg-red-50 text-red-700 border-red-200" };
  if (left === 0) return { label: "Closed", className: "bg-gray-100 text-gray-600 border-gray-200" };
  if (approval === "approved") return { label: "Live", className: "bg-green-50 text-green-700 border-green-200" };
  return { label: "Pending review", className: "bg-amber-50 text-amber-800 border-amber-200" };
}

function RequestCard({ request }: { request: any }) {
  const [expanded, setExpanded] = useState(false);
  const left = daysLeft(request.created_at);
  const badge = statusBadge(request.approval_status, left);
  const description: string = request.description ?? "";
  const long = description.length > 180;

  return (
    <article className="rounded-xl border border-gray-200 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 className="text-base font-semibold text-gray-900 min-w-0">{request.short_text}</h2>
        <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badge.className}`}>{badge.label}</span>
      </div>

      <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
        <div className="flex items-start gap-2">
          <span className="mt-0.5 text-green-700">
            <Icon>
              <rect x="2" y="6" width="20" height="14" rx="2" />
              <path d="M16 13h2M2 10h20" />
            </Icon>
          </span>
          <div>
            <p className="text-xs text-gray-500">Budget</p>
            <p className="font-semibold text-gray-900">₦{Number(request.budget ?? 0).toLocaleString()}</p>
          </div>
        </div>
        <div className="flex items-start gap-2">
          <span className="mt-0.5 text-green-700">
            <Icon>
              <path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" />
              <circle cx="12" cy="10" r="2.5" />
            </Icon>
          </span>
          <div className="min-w-0">
            <p className="text-xs text-gray-500">Preferred location</p>
            <p className="font-medium text-gray-900 break-words">{request.preferred_location}</p>
          </div>
        </div>
        <div className="flex items-start gap-2">
          <span className="mt-0.5 text-green-700">
            <Icon>
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </Icon>
          </span>
          <div>
            <p className="text-xs text-gray-500">Contact by</p>
            <p className="font-medium text-gray-900">{CONTACT_LABELS[request.contact_option] ?? request.contact_option}</p>
          </div>
        </div>
      </div>

      {description && (
        <div className="mt-3 rounded-lg bg-gray-50 px-3.5 py-2.5">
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

      <p className="mt-3 text-xs text-gray-500">
        Posted {postedOn(request.created_at)}
        {request.approval_status !== "rejected" &&
          (left > 0 ? ` · Closes in ${left} ${left === 1 ? "day" : "days"}` : " · Closed after 30 days")}
      </p>
    </article>
  );
}

export default function MyRequestsPage() {
  usePageMeta("My Requests", "The property requests you've posted on RAPAVO.");
  const { isAuthenticated, user } = useSelector((state: RootState) => state.auth);
  const isAgent = user?.currentMode === "agent";
  const { data, isLoading, isError, refetch } = useGetMyRequestsQuery(undefined, { skip: !isAuthenticated });
  const [search, setSearch] = useState("");

  const requests: any[] = data?.data ?? [];
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return requests;
    return requests.filter((r) =>
      [r.short_text, r.preferred_location, r.description].some((v) => String(v ?? "").toLowerCase().includes(q)),
    );
  }, [requests, search]);

  if (!isAuthenticated) {
    return (
      <div className="max-w-md mx-auto px-6 py-16 text-center">
        <h1 className="text-2xl font-bold text-gray-900">My requests</h1>
        <p className="mt-1 text-sm text-gray-500">Log in to see the property requests you've posted.</p>
        <div className="mt-6 space-y-2.5">
          <Link
            to={withNext("/login", "/my-requests")}
            className="flex w-full items-center justify-center rounded-lg bg-green-700 px-4 py-3 text-sm font-semibold text-white hover:bg-green-800"
          >
            Log In
          </Link>
          <Link
            to={withNext("/signup", "/my-requests")}
            className="flex w-full items-center justify-center rounded-lg border border-green-600 px-4 py-3 text-sm font-semibold text-green-700 hover:bg-green-50"
          >
            Create a free account
          </Link>
        </div>
      </div>
    );
  }

  return (
    <DashboardShell sidebar={isAgent ? <AgentSidebar /> : <Sidebar />}>
      <PageHeader
        containerClassName="max-w-4xl"
        title="My Requests"
        subtitle="The properties you've asked agents to find for you"
        actions={
          <Link
            to="/post-request"
            className="flex items-center gap-2 rounded-lg bg-green-700 px-4 h-10 text-sm font-semibold text-white hover:bg-green-800"
          >
            <Icon>
              <path d="M12 5v14M5 12h14" />
            </Icon>
            New request
          </Link>
        }
      />

      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6">
        {requests.length > 0 && (
          <div className="relative mb-4">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400">
              <Icon>
                <circle cx="11" cy="11" r="7" />
                <path d="M20 20l-3.5-3.5" />
              </Icon>
            </span>
            <label htmlFor="req-search" className="sr-only">
              Search your requests
            </label>
            <input
              id="req-search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by title or location"
              className="w-full rounded-lg border border-gray-300 bg-white pl-10 pr-3.5 h-11 text-sm focus:border-green-600 focus:outline-none focus:ring-2 focus:ring-green-100"
            />
          </div>
        )}

        {isLoading ? (
          <p className="text-sm text-gray-500">Loading your requests...</p>
        ) : isError ? (
          <div className="rounded-xl border border-gray-200 bg-white p-8 text-center">
            <p className="text-sm text-gray-600">Your requests couldn't be loaded.</p>
            <button type="button" onClick={() => refetch()} className="mt-3 text-sm font-semibold text-green-700 hover:underline">
              Try again
            </button>
          </div>
        ) : requests.length === 0 ? (
          <div className="rounded-xl border border-gray-200 bg-white p-10 text-center">
            <p className="text-base font-semibold text-gray-900">No requests yet</p>
            <p className="mt-1 text-sm text-gray-600">Tell agents what you're looking for, and they'll reach out with matching properties.</p>
            <Link
              to="/post-request"
              className="mt-5 inline-flex rounded-lg bg-green-700 px-5 h-11 items-center text-sm font-semibold text-white hover:bg-green-800"
            >
              Post a request
            </Link>
          </div>
        ) : shown.length === 0 ? (
          <p className="text-sm text-gray-500">No requests match "{search}".</p>
        ) : (
          <div className="space-y-4">
            {shown.map((r) => (
              <RequestCard key={r.id} request={r} />
            ))}
          </div>
        )}
      </div>
    </DashboardShell>
  );
}