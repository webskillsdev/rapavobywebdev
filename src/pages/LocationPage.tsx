import { useEffect } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { usePageMeta } from "../hooks/usePageMeta";
import { useGetLocationPageQuery, useResolveLocationSlugQuery } from "../api/locationApi";
import { useGetPropertiesQuery } from "../api/propertyApi";
import PropertyCard from "../components/PropertyCard/PropertyCard";
import { ExploreSkeletonGrid } from "../components/Explore/ExploreStates";
import { buildShareSlug } from "../utils/slug";
import { comboHeading, comboPath, parseCombo, titleCase, type Combo } from "../utils/locationCombos";

// One page for every location: /locations/lekki-lagos, /locations/ajah-lagos ...
// Combination pages use the address too: /locations/lekki-lagos/duplexes-for-sale,
// /locations/ajah-lagos/2-bedroom-apartments-for-rent (rules in utils/locationCombos.ts).
// Other filters stay in the address as ?options (?beds=3&min=...&sort=...&page=2).

const PAGE_SIZE = 12;

const LISTING_TABS = [
  { value: "", label: "All" },
  { value: "sale", label: "For Sale" },
  { value: "rent", label: "For Rent" },
  { value: "shortlet", label: "Shortlet" },
] as const;

const PRICE_OPTIONS = [5e6, 10e6, 20e6, 50e6, 100e6, 200e6, 500e6, 1e9];

// 45000000 -> "₦45M", 1500000000 -> "₦1.5B"
function shortNaira(n: number): string {
  const fmt = (v: number) => v.toFixed(1).replace(/\.0$/, "");
  if (n >= 1e9) return `₦${fmt(n / 1e9)}B`;
  if (n >= 1e6) return `₦${fmt(n / 1e6)}M`;
  if (n >= 1e3) return `₦${fmt(n / 1e3)}K`;
  return `₦${n.toLocaleString()}`;
}

const selectClass =
  "h-10 rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-green-600";

export default function LocationPage() {
  const { slug = "", combo = "" } = useParams();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { data: info, isLoading: infoLoading, error: infoError } = useGetLocationPageQuery(slug, { skip: !slug });

  // Short or alternative name (e.g. /locations/lekki): find the official address and go there.
  // (On the live site the server already does this with a permanent redirect; this covers links inside the app.)
  const unknownLocation = !!slug && !infoLoading && !infoError && info === null;
  const { data: officialAddress, isFetching: resolving } = useResolveLocationSlugQuery(slug.replace(/-/g, " "), {
    skip: !unknownLocation,
  });
  const redirectSlug = officialAddress && officialAddress.slug !== slug ? officialAddress.slug : null;
  useEffect(() => {
    if (redirectSlug) {
      navigate(`/locations/${redirectSlug}${combo ? `/${combo}` : ""}${window.location.search}`, { replace: true });
    }
  }, [redirectSlug, combo, navigate]);

  // /duplexes-for-sale etc. -> filters. null = not a valid combination address.
  const parsed: Combo | null = combo ? parseCombo(combo, info?.propertyTypes.map((t) => t.type) ?? []) : null;
  const badCombo = !!combo && !parsed;

  const listing = parsed?.listing ?? params.get("listing") ?? "";
  const ptype = parsed?.ptype ?? params.get("ptype") ?? "";
  const bedsExact = parsed?.beds; // "2 Bedroom ..." pages: exactly 2
  const beds = params.get("beds") ?? ""; // the "3+" bedrooms filter
  const minPrice = params.get("min") ?? "";
  const maxPrice = params.get("max") ?? "";
  const sort = params.get("sort") ?? "";
  const page = Math.max(1, Number(params.get("page")) || 1);
  // Filters that are only ?options (not part of a page address)
  const queryFilters = !!(params.get("listing") || params.get("ptype") || beds || minPrice || maxPrice || sort);
  const hasFilters = !!combo || queryFilters;

  const { data: results, isLoading: resultsLoading, isFetching } = useGetPropertiesQuery(
    {
      page,
      limit: PAGE_SIZE,
      locationIds: info?.locationIds,
      listingType: listing || undefined,
      propertyType: ptype || undefined,
      bedrooms: !bedsExact && beds ? Number(beds) : undefined,
      bedroomsExact: bedsExact,
      minPrice: minPrice ? Number(minPrice) : undefined,
      maxPrice: maxPrice ? Number(maxPrice) : undefined,
      sort: sort || undefined,
    },
    { skip: !info || badCombo },
  );

  const name = info?.location.name ?? titleCase(slug);
  const heading = comboHeading(name, {
    listing: listing || undefined,
    ptype: ptype || undefined,
    beds: bedsExact,
    bedsMin: beds ? Number(beds) : undefined,
  });
  const totals = info?.totals;
  const comboCount = parsed
    ? info?.combos.find((c) => c.listing === parsed.listing && c.ptype === parsed.ptype && c.beds === parsed.beds)?.count ?? 0
    : 0;

  const intro = combo
    ? comboCount > 0
      ? `Browse ${comboCount} ${heading.charAt(0).toLowerCase()}${heading.slice(1)}. ` +
        "See photos, prices and details, and call or WhatsApp verified agents directly on RAPAVO."
      : `${heading}: new listings from verified agents appear here as soon as they are published.`
    : !hasFilters && info?.location.seo_description
      ? info.location.seo_description
      : totals && totals.all > 0
        ? `Browse ${totals.all} ${totals.all === 1 ? "property" : "properties"} in ${name}` +
          `${totals.sale || totals.rent ? `: ${totals.sale} for sale and ${totals.rent} for rent` : ""}` +
          `${totals.minPrice && totals.maxPrice ? `, from ${shortNaira(totals.minPrice)} to ${shortNaira(totals.maxPrice)}` : ""}. ` +
          "See photos, prices and details, and call or WhatsApp verified agents directly on RAPAVO."
        : `Find homes, land and commercial properties in ${name}. New listings from verified agents appear here as soon as they are published.`;

  const basePath = combo ? `/locations/${slug}/${combo}` : `/locations/${slug}`;
  usePageMeta(
    !hasFilters && info?.location.seo_title ? info.location.seo_title : heading,
    intro,
    page > 1 && !queryFilters ? `${basePath}?page=${page}` : basePath,
  );

  // Go to the page for a set of filters: a combination address when one exists
  // (e.g. /duplexes-for-sale), otherwise the location page with ?options.
  function goTo(next: {
    listing?: string;
    ptype?: string;
    bedsExact?: number;
    beds?: string;
    min?: string;
    max?: string;
    sort?: string;
    page?: number;
  }) {
    const path =
      comboPath(slug, { listing: next.listing || undefined, ptype: next.ptype || undefined, beds: next.bedsExact }) ??
      `/locations/${slug}`;
    const q = new URLSearchParams();
    const inPath = path !== `/locations/${slug}`;
    if (!inPath && next.listing) q.set("listing", next.listing);
    if (!inPath && next.ptype) q.set("ptype", next.ptype);
    if (next.beds) q.set("beds", next.beds);
    if (next.min) q.set("min", next.min);
    if (next.max) q.set("max", next.max);
    if (next.sort) q.set("sort", next.sort);
    if (next.page && next.page > 1) q.set("page", String(next.page));
    const qs = q.toString();
    navigate(`${path}${qs ? `?${qs}` : ""}`);
  }

  const current = { listing, ptype, bedsExact, beds, min: minPrice, max: maxPrice, sort };

  // Change one filter; going back to page 1 whenever the filters change.
  function setFilter(key: string, value: string) {
    if (key === "listing") return goTo({ ...current, listing: value, bedsExact: undefined });
    if (key === "ptype") return goTo({ ...current, ptype: value, bedsExact: undefined });
    if (key === "page") return goTo({ ...current, page: Number(value) || 1 });
    goTo({ ...current, [key]: value });
  }

  function goToPage(n: number) {
    setFilter("page", n > 1 ? String(n) : "");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // ---------- Not found ----------
  // While checking for (or moving to) the official address, show a short loading message.
  if (unknownLocation && (resolving || redirectSlug)) {
    return <div className="max-w-3xl mx-auto px-4 py-20 text-center text-gray-500">Loading...</div>;
  }

  if ((!infoLoading && !infoError && info === null) || (info && badCombo)) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center">
        <h1 className="text-2xl font-semibold text-gray-900">We couldn't find that location</h1>
        <p className="mt-2 text-gray-600">It may have been renamed, or isn't on RAPAVO yet.</p>
        <Link to="/" className="mt-6 inline-block rounded-lg bg-green-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-green-700">
          Explore all properties
        </Link>
      </div>
    );
  }

  const total = results?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const items: any[] = results?.data ?? [];

  // Related searches: the busiest combination pages here (not the one on screen).
  const relatedSearches: { label: string; to: string }[] = [];
  if (info) {
    const onScreen = parsed ? comboPath(slug, parsed) : null;
    for (const c of info.combos) {
      const to = comboPath(slug, c);
      if (!to || to === onScreen || relatedSearches.some((r) => r.to === to)) continue;
      relatedSearches.push({ label: comboHeading(name, c), to });
      if (relatedSearches.length >= 12) break;
    }
  }

  return (
    <div className="bg-gray-50 min-h-screen">
      {/* ---------- Header ---------- */}
      <section className="bg-gradient-to-b from-green-50 to-white border-b border-green-100">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
          <nav aria-label="Breadcrumb" className="text-xs text-gray-500">
            <Link to="/" className="hover:text-green-700">Home</Link>
            {info?.ancestors.map((a) => (
              <span key={a.id}>
                <span className="mx-1.5">›</span>
                <Link to={`/locations/${a.slug}`} className="hover:text-green-700">{a.name}</Link>
              </span>
            ))}
            <span className="mx-1.5">›</span>
            {combo ? (
              <>
                <Link to={`/locations/${slug}`} className="hover:text-green-700">{name}</Link>
                <span className="mx-1.5">›</span>
                <span className="text-gray-700">{heading.replace(` in ${name}`, "")}</span>
              </>
            ) : (
              <span className="text-gray-700">{name}</span>
            )}
          </nav>

          <h1 className="mt-3 text-2xl sm:text-4xl font-semibold tracking-tight text-gray-900">{heading}</h1>
          <p className="mt-3 max-w-3xl text-sm sm:text-base text-gray-600 leading-relaxed">{infoLoading ? " " : intro}</p>

          {totals && totals.all > 0 && (
            <div className="mt-5 flex flex-wrap gap-2 text-sm">
              <span className="rounded-full bg-white border border-gray-200 px-3 py-1 text-gray-700">
                <strong className="font-semibold text-gray-900">{totals.all}</strong> listings
              </span>
              {totals.sale > 0 && (
                <span className="rounded-full bg-white border border-gray-200 px-3 py-1 text-gray-700">
                  <strong className="font-semibold text-gray-900">{totals.sale}</strong> for sale
                </span>
              )}
              {totals.rent > 0 && (
                <span className="rounded-full bg-white border border-gray-200 px-3 py-1 text-gray-700">
                  <strong className="font-semibold text-gray-900">{totals.rent}</strong> for rent
                </span>
              )}
              {totals.minPrice && totals.maxPrice && (
                <span className="rounded-full bg-white border border-gray-200 px-3 py-1 text-gray-700">
                  {shortNaira(totals.minPrice)} to {shortNaira(totals.maxPrice)}
                </span>
              )}
            </div>
          )}
        </div>
      </section>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {/* ---------- Filters ---------- */}
        <div className="rounded-2xl bg-white border border-gray-200 p-4 sm:p-5">
          <div className="flex gap-2 overflow-x-auto pb-1">
            {LISTING_TABS.map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => setFilter("listing", tab.value)}
                aria-pressed={listing === tab.value}
                className={`shrink-0 rounded-full px-4 py-2 text-sm font-medium ${
                  listing === tab.value ? "bg-green-600 text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {info && info.propertyTypes.length > 0 && (
            <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
              {info.propertyTypes.map((t) => (
                <button
                  key={t.type}
                  type="button"
                  onClick={() => setFilter("ptype", ptype === t.type ? "" : t.type)}
                  aria-pressed={ptype === t.type}
                  className={`shrink-0 rounded-full border px-3 py-1.5 text-sm ${
                    ptype === t.type
                      ? "border-green-600 bg-green-50 text-green-700 font-medium"
                      : "border-gray-200 bg-white text-gray-700 hover:border-green-300"
                  }`}
                >
                  {titleCase(t.type)} <span className="text-gray-400">{t.count}</span>
                </button>
              ))}
            </div>
          )}

          <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
            <label className="text-xs text-gray-500">
              Min price
              <select value={minPrice} onChange={(e) => setFilter("min", e.target.value)} className={`${selectClass} mt-1 w-full`}>
                <option value="">Any</option>
                {PRICE_OPTIONS.map((p) => (
                  <option key={p} value={p}>{shortNaira(p)}</option>
                ))}
              </select>
            </label>
            <label className="text-xs text-gray-500">
              Max price
              <select value={maxPrice} onChange={(e) => setFilter("max", e.target.value)} className={`${selectClass} mt-1 w-full`}>
                <option value="">Any</option>
                {PRICE_OPTIONS.map((p) => (
                  <option key={p} value={p}>{shortNaira(p)}</option>
                ))}
              </select>
            </label>
            <label className="text-xs text-gray-500">
              Bedrooms
              <select value={beds} onChange={(e) => setFilter("beds", e.target.value)} className={`${selectClass} mt-1 w-full`}>
                <option value="">Any</option>
                {[1, 2, 3, 4, 5].map((b) => (
                  <option key={b} value={b}>{b}+</option>
                ))}
              </select>
            </label>
            <label className="text-xs text-gray-500">
              Sort by
              <select value={sort} onChange={(e) => setFilter("sort", e.target.value)} className={`${selectClass} mt-1 w-full`}>
                <option value="">Newest</option>
                <option value="price_asc">Price: low to high</option>
                <option value="price_desc">Price: high to low</option>
              </select>
            </label>
          </div>

          {hasFilters && (
            <button type="button" onClick={() => navigate(`/locations/${slug}`)} className="mt-3 text-sm text-green-700 hover:underline">
              Clear filters
            </button>
          )}
        </div>

        {/* ---------- Results ---------- */}
        <div className="mt-6 flex items-baseline justify-between">
          <p className="text-sm text-gray-600">
            {resultsLoading || infoLoading ? "Loading..." : `${total} ${total === 1 ? "property" : "properties"} found`}
          </p>
          {isFetching && !resultsLoading && <span className="text-xs text-gray-400">Updating...</span>}
        </div>

        {infoError ? (
          <p className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            We couldn't load this location right now. Please refresh the page.
          </p>
        ) : infoLoading || resultsLoading ? (
          <ExploreSkeletonGrid count={6} columns="grid-cols-1 sm:grid-cols-2 lg:grid-cols-3" />
        ) : items.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-dashed border-gray-300 bg-white p-10 text-center">
            <p className="font-medium text-gray-900">
              {hasFilters ? "No properties match these filters." : `No properties listed in ${name} yet.`}
            </p>
            <p className="mt-1 text-sm text-gray-500">
              {hasFilters ? "Try removing a filter." : "New listings from verified agents will appear here."}
            </p>
            <Link to="/" className="mt-4 inline-block text-sm font-medium text-green-700 hover:underline">
              Explore all properties
            </Link>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {items.map((property) => (
              <PropertyCard
                key={property.id}
                id={property.id}
                title={property.title}
                price={property.price}
                location={property.location}
                primary_media={property.primary_media}
                bedrooms={property.bedrooms}
                bathrooms={property.bathrooms}
                sqm={property.sqm}
                listing_type={property.listing_type}
                linkTo={`/property/${buildShareSlug(property.title, property.id)}`}
                property={property}
              />
            ))}
          </div>
        )}

        {/* ---------- Pagination ---------- */}
        {totalPages > 1 && (
          <nav aria-label="Pages" className="mt-8 flex items-center justify-center gap-2">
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

        {/* ---------- Neighbourhoods, related searches, nearby areas ---------- */}
        {info && info.neighbourhoods.length > 0 && (
          <section className="mt-12">
            <h2 className="text-lg font-semibold text-gray-900">Popular neighbourhoods in {name}</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {info.neighbourhoods.map((n) => (
                <Link
                  key={n.id}
                  to={`/locations/${n.slug}`}
                  className="rounded-full border border-gray-200 bg-white px-3.5 py-1.5 text-sm text-gray-700 hover:border-green-400 hover:text-green-700"
                >
                  {n.name} {n.count > 0 && <span className="text-gray-400">{n.count}</span>}
                </Link>
              ))}
            </div>
          </section>
        )}

        {relatedSearches.length > 0 && (
          <section className="mt-10">
            <h2 className="text-lg font-semibold text-gray-900">Related searches</h2>
            <ul className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-2">
              {relatedSearches.map((r) => (
                <li key={r.to}>
                  <Link to={r.to} className="text-sm text-green-700 hover:underline">{r.label}</Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {info && info.nearby.length > 0 && (
          <section className="mt-10 mb-4">
            <h2 className="text-lg font-semibold text-gray-900">Nearby areas</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {info.nearby.map((n) => (
                <Link
                  key={n.id}
                  to={`/locations/${n.slug}`}
                  className="rounded-full border border-gray-200 bg-white px-3.5 py-1.5 text-sm text-gray-700 hover:border-green-400 hover:text-green-700"
                >
                  Properties in {n.name}
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}