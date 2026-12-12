import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useSelector } from "react-redux";
import type { RootState } from "../store";
import { usePageMeta } from "../hooks/usePageMeta";
import { useGetOpenRequestsQuery, REQUESTS_PAGE_SIZE } from "../api/buyerRequestsApi";
import { useGetMatchingBuyerRequestsQuery } from "../api/propertyApi";
import { useGetUserProfileQuery } from "../api/userApi";
import DashboardShell from "../components/Layout/DashboardShell";
import PageHeader from "../components/Layout/PageHeader";
import AgentSidebar from "../components/Layout/AgentSidebar";
import Sidebar from "../components/Layout/Sidebar";
import BuyerRequestCard from "../components/BuyerRequests/BuyerRequestCard";
import SendMatchingProperty from "../components/BuyerRequests/SendMatchingProperty";
import { withNext } from "../utils/redirect";

// Buyer Requests (/buyer-requests): what buyers are looking for, for agents.
//   "Matches for you" - requests that match one of the agent's own listings (existing matching engine)
//   "All requests"    - every open request, newest first, with search and pages
// Contact buttons only for verified agents (for now: is_verified; later the three checks).

export default function BuyerRequestsPage() {
  usePageMeta("Buyer Requests", "Property requests from buyers on RAPAVO.");
  const { isAuthenticated, user } = useSelector((state: RootState) => state.auth);
  const isAgent = user?.currentMode === "agent";
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "all" ? "all" : "matches";
  const page = Math.max(1, Number(params.get("page")) || 1);
  const [searchInput, setSearchInput] = useState(params.get("q") ?? "");
  const search = params.get("q") ?? "";

  const { data: profile } = useGetUserProfileQuery(user?.uid ?? "", { skip: !user?.uid });
  const verified = !!(profile as any)?.is_verified; // later: is_verified + id_verified + document_verified
  const agentName = ((profile as any)?.full_name as string | undefined)?.trim() || "an agent";

  const matches = useGetMatchingBuyerRequestsQuery(undefined, { skip: !isAuthenticated || !isAgent });
  const all = useGetOpenRequestsQuery(
    { page, search, includeContact: verified },
    { skip: !isAuthenticated || !isAgent || tab !== "all" || !profile },
  );

  // Search waits until the agent stops typing for a moment.
  useEffect(() => {
    const t = window.setTimeout(() => {
      if (searchInput.trim() === search) return;
      const next = new URLSearchParams(params);
      if (searchInput.trim()) next.set("q", searchInput.trim());
      else next.delete("q");
      next.delete("page");
      setParams(next, { replace: true });
    }, 400);
    return () => window.clearTimeout(t);
  }, [searchInput, search, params, setParams]);

  function setTab(key: "matches" | "all") {
    const next = new URLSearchParams(params);
    if (key === "all") next.set("tab", "all");
    else next.delete("tab");
    next.delete("page");
    setParams(next, { replace: true });
  }

  function goToPage(n: number) {
    const next = new URLSearchParams(params);
    if (n > 1) next.set("page", String(n));
    else next.delete("page");
    setParams(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  if (!isAuthenticated) {
    return (
      <div className="max-w-md mx-auto px-6 py-16 text-center">
        <h1 className="text-2xl font-bold text-gray-900">Buyer requests</h1>
        <p className="mt-1 text-sm text-gray-500">Log in to your agent account to see what buyers are looking for.</p>
        <Link
          to={withNext("/login", "/buyer-requests")}
          className="mt-6 flex w-full items-center justify-center rounded-lg bg-green-700 px-4 py-3 text-sm font-semibold text-white hover:bg-green-800"
        >
          Log In
        </Link>
      </div>
    );
  }

  if (!isAgent) {
    return (
      <DashboardShell sidebar={<Sidebar />}>
        <div className="max-w-md mx-auto px-6 py-16 text-center">
          <h1 className="text-xl font-semibold text-gray-900">Buyer requests are for agents</h1>
          <p className="mt-2 text-sm text-gray-600">Switch to your agent account to see what buyers are looking for.</p>
          <Link to="/my-requests" className="mt-4 inline-block text-sm font-semibold text-green-700 hover:underline">
            See your own requests
          </Link>
        </div>
      </DashboardShell>
    );
  }

  const matchItems: any[] = matches.data?.data ?? [];
  const allItems = all.data?.data ?? [];
  const totalPages = Math.max(1, Math.ceil((all.data?.total ?? 0) / REQUESTS_PAGE_SIZE));
  const loading = tab === "matches" ? matches.isLoading : all.isLoading || !profile;
  const failed = tab === "matches" ? matches.isError : all.isError;

  const tabs = [
    { key: "matches" as const, label: "Matches for you", count: matches.data?.total },
    { key: "all" as const, label: "All requests", count: all.data?.total },
  ];

  return (
    <DashboardShell sidebar={<AgentSidebar />}>
      <PageHeader
        containerClassName="max-w-5xl"
        title="Buyer Requests"
        subtitle="What buyers are looking for. Reach out when you have a matching property."
      />

      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6">
        {!verified && profile && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
            <p className="text-sm text-amber-900">
              <strong className="font-semibold">You can browse requests, but only verified agents can contact buyers.</strong>
            </p>
            <Link to="/verification" className="rounded-lg bg-white border border-amber-300 px-4 h-9 flex items-center text-sm font-semibold text-amber-900 hover:bg-amber-100">
              Get verified
            </Link>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:justify-between">
          <div className="flex gap-2">
            {tabs.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`h-10 rounded-full px-4 text-sm ${
                  tab === t.key ? "bg-green-600 font-semibold text-white" : "border border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
                }`}
              >
                {t.label}
                {t.count != null && ` (${t.count})`}
              </button>
            ))}
          </div>
          {tab === "all" && (
            <div className="relative sm:w-72">
              <label htmlFor="br-search" className="sr-only">
                Search requests
              </label>
              <input
                id="br-search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search e.g. duplex, Lekki"
                className="w-full rounded-lg border border-gray-300 bg-white px-3.5 h-10 text-sm focus:border-green-600 focus:outline-none focus:ring-2 focus:ring-green-100"
              />
            </div>
          )}
        </div>

        {tab === "matches" && (
          <p className="mt-3 text-xs text-gray-500">Requests whose location and budget fit one of your active listings.</p>
        )}

        <div className="mt-5">
          {loading ? (
            <p className="text-sm text-gray-500">Loading requests...</p>
          ) : failed ? (
            <div className="rounded-xl border border-gray-200 bg-white p-8 text-center">
              <p className="text-sm text-gray-600">Requests couldn't be loaded.</p>
              <button
                type="button"
                onClick={() => (tab === "matches" ? matches.refetch() : all.refetch())}
                className="mt-3 text-sm font-semibold text-green-700 hover:underline"
              >
                Try again
              </button>
            </div>
          ) : tab === "matches" ? (
            matchItems.length === 0 ? (
              <div className="rounded-xl border border-gray-200 bg-white p-10 text-center">
                <p className="text-base font-semibold text-gray-900">No matches yet</p>
                <p className="mt-1 text-sm text-gray-600">
                  When a buyer asks for something your listings fit, it shows up here. Meanwhile, browse all requests.
                </p>
                <button type="button" onClick={() => setTab("all")} className="mt-4 text-sm font-semibold text-green-700 hover:underline">
                  See all requests
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {matchItems.map((r) => (
                  <BuyerRequestCard
                    key={r.id}
                    request={verified ? r : { ...r, contact_phone: null }}
                    verified={verified}
                    agentName={agentName}
                    match={{ title: r.matchedProperty?.title ?? "", matchedFields: r.matchedFields ?? [], count: r.matchedListingsCount ?? 1 }}
                    actions={verified ? <SendMatchingProperty request={r} agentName={agentName} /> : undefined}
                  />
                ))}
              </div>
            )
          ) : allItems.length === 0 ? (
            <div className="rounded-xl border border-gray-200 bg-white p-10 text-center">
              <p className="text-sm text-gray-600">{search ? `No open requests match "${search}".` : "No open buyer requests right now."}</p>
            </div>
          ) : (
            <>
              <div className={`space-y-4 ${all.isFetching ? "opacity-60" : ""}`}>
                {allItems.map((r) => (
                  <BuyerRequestCard
                    key={r.id}
                    request={r}
                    verified={verified}
                    agentName={agentName}
                    actions={verified ? <SendMatchingProperty request={r} agentName={agentName} /> : undefined}
                  />
                ))}
              </div>
              {totalPages > 1 && (
                <nav aria-label="Pages" className="mt-6 flex items-center justify-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => goToPage(page - 1)}
                    className="h-10 rounded-lg border border-gray-300 bg-white px-4 text-sm text-gray-700 disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <span className="px-2 text-sm text-gray-600">
                    Page {page} of {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => goToPage(page + 1)}
                    className="h-10 rounded-lg border border-gray-300 bg-white px-4 text-sm text-gray-700 disabled:opacity-40"
                  >
                    Next
                  </button>
                </nav>
              )}
            </>
          )}
        </div>
      </div>
    </DashboardShell>
  );
}