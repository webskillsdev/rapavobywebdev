import { useEffect, useState, type MouseEvent, type ReactNode } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useSelector } from "react-redux";
import type { RootState } from "../store";
import { usePageMeta } from "../hooks/usePageMeta";
import { useGetAgentPageQuery } from "../api/agentApi";
import { useGetPropertiesQuery } from "../api/propertyApi";
import PropertyCard from "../components/PropertyCard/PropertyCard";
import SignInPrompt from "../components/SignInPrompt";
import { buildShareSlug, extractIdFromSlug, slugify } from "../utils/slug";
import { downloadVCard } from "../utils/vcard";
import AgentShareMenu from "../components/agent/AgentShareMenu";
import { toWhatsAppNumber, whatsappLink } from "../utils/contact";
import { agentPath, isVerifiedAgent, SPECIALISATION_LABELS } from "../utils/agentProfile";
import { plural, titleCase } from "../utils/locationCombos";
import coverImage from "../assets/agent-hero.jpg";

// Public agent profile: /agent/<name>-<id>
// Phase 1 shows only what RAPAVO actually knows about the agent (no typed-in numbers).

const PAGE_SIZE = 12;

// Listing tabs: "all", the listing types the agent uses (sale / rent / shortlet), and "land".
const TAB_LABELS: Record<string, string> = { sale: "For Sale", rent: "For Rent", shortlet: "Shortlet" };

const TickIcon = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M20 6L9 17l-5-5" />
  </svg>
);

const PinIcon = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" />
    <circle cx="12" cy="10" r="2.5" />
  </svg>
);

const CalendarIcon = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="5" width="18" height="16" rx="2" />
    <path d="M3 10h18M8 3v4M16 3v4" />
  </svg>
);

const PhoneIcon = (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z" />
  </svg>
);

const ContactIcon = (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="10" cy="8" r="4" />
    <path d="M2 21a8 8 0 0 1 13.3-6M19 15v6M16 18h6" />
  </svg>
);

const WhatsAppIcon = (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 21l1.7-4.6A8.5 8.5 0 1 1 8 19.6L3 21z" />
    <path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.3-1.8-1-.9.8a4 4 0 0 1-2-2l.8-.9-1-1.8L9 9.5z" />
  </svg>
);

function Chips({ items }: { items: string[] }) {
  return (
    <div className="flex flex-wrap gap-1.5 mt-2">
      {items.map((item) => (
        <span key={item} className="text-xs px-2.5 py-1 rounded-full bg-green-50 text-green-800 border border-green-100">
          {item}
        </span>
      ))}
    </div>
  );
}

function InfoBlock({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <p className="text-xs font-semibold tracking-wide text-gray-500 uppercase">{title}</p>
      {children}
    </div>
  );
}

function Stat({ value, label, highlight = false }: { value: string; label: string; highlight?: boolean }) {
  return (
    <div className={`rounded-xl border px-4 py-3 ${highlight ? "bg-green-50 border-green-200" : "bg-white border-gray-200"}`}>
      <p className={`text-xl font-semibold ${highlight ? "text-green-700" : "text-gray-900"}`}>{value}</p>
      <p className={`text-xs ${highlight ? "text-green-800" : "text-gray-500"}`}>{label}</p>
    </div>
  );
}

export default function AgentProfilePage() {
  const { slug = "" } = useParams();
  const agentId = extractIdFromSlug(slug);
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, user } = useSelector((state: RootState) => state.auth);
  const [promptOpen, setPromptOpen] = useState(false);

  const { data, isLoading, isError } = useGetAgentPageQuery(agentId, { skip: !agentId });
  const profile = data?.profile;

  // ---------- Listings: tab and page live in the address (?tab=sale&page=2) ----------
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") || "all";
  const page = Math.max(1, Number(params.get("page")) || 1);
  // "Land" is a property type, not a listing type; use the exact value stored on the listings.
  const landType = data?.propertyTypes.find((t) => t.type.toLowerCase() === "land")?.type;
  const { data: results, isFetching: listingsLoading } = useGetPropertiesQuery(
    {
      page,
      limit: PAGE_SIZE,
      ownerId: agentId,
      listingType: TAB_LABELS[tab] ? tab : undefined,
      propertyType: tab === "land" ? landType : undefined,
    },
    { skip: !agentId || !data },
  );

  // Only agents have a public page (buyers stay private).
  const isPublic = !!profile && (profile.current_mode === "agent" || (data?.activeListings ?? 0) > 0);
  const name = profile?.full_name?.trim() || "RAPAVO Agent";
  const firstName = name.split(" ")[0];
  const canonicalPath = profile ? agentPath(profile.full_name, profile.id) : null;

  usePageMeta(
    isPublic ? `${name} – Real Estate Agent` : "Agent not found",
    isPublic
      ? `${name}${profile?.company_name ? ` of ${profile.company_name}` : ""} on RAPAVO. ${
          data?.activeListings ?? 0
        } active listings${profile?.location ? ` in ${profile.location}` : ""}. Call or chat on WhatsApp.`
      : null,
    isPublic ? canonicalPath : null,
  );

  // An old or mistyped name in the address: move to the agent's current address.
  useEffect(() => {
    if (isPublic && canonicalPath && location.pathname !== canonicalPath) {
      navigate(canonicalPath, { replace: true });
    }
  }, [isPublic, canonicalPath, location.pathname, navigate]);

  if (isLoading) {
    return <p className="max-w-6xl mx-auto px-4 py-16 text-sm text-gray-500">Loading profile...</p>;
  }

  if (isError || !profile || !isPublic) {
    return (
      <div className="max-w-md mx-auto px-6 py-16 text-center">
        <h1 className="text-xl font-semibold text-gray-900">Agent not found</h1>
        <p className="mt-2 text-sm text-gray-600">This profile doesn't exist or is no longer available.</p>
        <Link to="/" className="mt-4 inline-block text-sm font-medium text-green-700 hover:underline">
          Explore properties
        </Link>
      </div>
    );
  }

  const verified = isVerifiedAgent(profile);
  const isOwnProfile = !!user?.uid && user.uid === profile.id;
  const memberSince = profile.created_at ? new Date(profile.created_at).getFullYear().toString() : null;
  const areas = (profile.areas_operate ?? []).filter(Boolean);
  const specialisations = (data?.listingTypes ?? []).map((t) => SPECIALISATION_LABELS[t.type] ?? titleCase(t.type));
  const propertyTypes = (data?.propertyTypes ?? []).map((t) => plural(titleCase(t.type)));

  const tabs = [
    { key: "all", label: "All", count: data?.activeListings ?? 0 },
    ...(data?.listingTypes ?? [])
      .filter((t) => TAB_LABELS[t.type])
      .map((t) => ({ key: t.type, label: TAB_LABELS[t.type], count: t.count })),
    ...(landType
      ? [{ key: "land", label: "Land", count: data?.propertyTypes.find((t) => t.type === landType)?.count ?? 0 }]
      : []),
  ];
  const items: any[] = results?.data ?? [];
  const totalPages = Math.max(1, Math.ceil((results?.total ?? 0) / PAGE_SIZE));

  function chooseTab(key: string) {
    const next = new URLSearchParams(params);
    if (key === "all") next.delete("tab");
    else next.set("tab", key);
    next.delete("page");
    setParams(next, { replace: true });
  }

  function goToPage(n: number) {
    const next = new URLSearchParams(params);
    if (n > 1) next.set("page", String(n));
    else next.delete("page");
    setParams(next);
    document.getElementById("agent-listings")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const callNumber = profile.phone_number || profile.whatsapp_number;
  const waNumber = toWhatsAppNumber(profile.whatsapp_number || profile.phone_number);
  const profileUrl = `${window.location.origin}${canonicalPath}`;
  const waHref = waNumber ? whatsappLink(waNumber, `Hi ${firstName}, I found your profile on RAPAVO: ${profileUrl}`) : null;
  const callHref = callNumber ? `tel:${callNumber.replace(/\s+/g, "")}` : null;

  // Logged-out visitors get the Log In / Sign Up pop-up, the same as Explore.
  function guard(e: MouseEvent) {
    if (!isAuthenticated) {
      e.preventDefault();
      setPromptOpen(true);
    }
  }

  // Save Contact: downloads a contact card the phone opens into Contacts (needs a login, like Call).
  function saveContact(e: MouseEvent) {
    guard(e);
    if (!isAuthenticated || !profile) return;
    downloadVCard(
      {
        name,
        company: profile.company_name,
        phone: profile.phone_number,
        whatsapp: profile.whatsapp_number,
        url: profileUrl,
      },
      `${slugify(name) || "rapavo-agent"}.vcf`,
    );
  }

  const contactButtons = !isOwnProfile && (waHref || callHref) && (
    <>
      {waHref && (
        <a
          href={waHref}
          target="_blank"
          rel="noopener noreferrer"
          onClick={guard}
          className="col-span-2 flex items-center justify-center gap-2 rounded-lg bg-green-600 px-5 h-11 text-sm font-semibold text-white hover:bg-green-700"
        >
          {WhatsAppIcon}
          Chat on WhatsApp
        </a>
      )}
      {callHref && (
        <a
          href={callHref}
          onClick={guard}
          className="flex items-center justify-center gap-2 rounded-lg border border-green-600 bg-white px-5 h-11 text-sm font-semibold text-green-700 hover:bg-green-50"
        >
          {PhoneIcon}
          Call Now
        </a>
      )}
      <button
        type="button"
        onClick={saveContact}
        className="flex items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-5 h-11 text-sm font-semibold text-gray-800 hover:bg-gray-50"
      >
        {ContactIcon}
        Save Contact
      </button>
    </>
  );

  return (
    <div className="bg-gray-50 pb-24 sm:pb-12">
      {promptOpen && (
        <SignInPrompt
          title="Sign in to contact the agent"
          message={
            <>
              <strong className="font-semibold text-gray-900">Log In</strong> or{" "}
              <strong className="font-semibold text-gray-900">Sign Up</strong> to Call and Chat with agents directly.
            </>
          }
          next={`${location.pathname}${location.search}`}
          onClose={() => setPromptOpen(false)}
        />
      )}

      {/* ---------- Hero ---------- */}
      {/* Phone: banner on top, details below on white. Laptop: details on the banner. */}
      <section className="relative">
        <div className="absolute top-3 right-3 sm:top-5 sm:right-6 z-50">
          <AgentShareMenu
            name={name}
            profileUrl={profileUrl}
            card={{
              name,
              company: profile.company_name,
              location: profile.location,
              avatarUrl: profile.avatar_url,
              verified,
              activeListings: data?.activeListings ?? 0,
              memberSince,
              areas,
              about: profile.about_me,
              specialisations,
              profileUrl,
            }}
          />
        </div>
        <div className="relative h-36 sm:h-auto sm:absolute sm:inset-0 overflow-hidden bg-green-950">
          <img src={coverImage} alt="" className="h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-r from-green-950/90 via-green-950/70 to-green-950/30" />
        </div>
        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 sm:py-12 flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-8">
          {profile.avatar_url ? (
            <img
              src={profile.avatar_url}
              alt={name}
              className="-mt-14 sm:mt-0 h-28 w-28 sm:h-44 sm:w-44 rounded-2xl object-cover border-4 border-white shadow-md bg-green-50 shrink-0"
            />
          ) : (
            <span className="-mt-14 sm:mt-0 h-28 w-28 sm:h-44 sm:w-44 rounded-2xl border-4 border-white shadow-md bg-green-100 text-green-700 flex items-center justify-center text-4xl font-semibold shrink-0">
              {name.charAt(0).toUpperCase()}
            </span>
          )}

          <div className="min-w-0">
            {verified && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-green-600 px-3 py-1 text-xs font-semibold text-white">
                {TickIcon}
                Verified Rapavo Agent
              </span>
            )}
            <h1 className="mt-2 text-2xl sm:text-4xl font-semibold text-gray-900 sm:text-white">{name}</h1>
            {profile.company_name && (
              <p className="mt-1 text-base font-medium text-green-700 sm:text-green-100">{profile.company_name}</p>
            )}
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm text-gray-600 sm:text-green-50">
              {profile.location && (
                <span className="flex items-center gap-1.5">
                  <span className="text-green-600 sm:text-green-300">{PinIcon}</span>
                  {profile.location}
                </span>
              )}
              {memberSince && (
                <span className="flex items-center gap-1.5">
                  <span className="text-green-600 sm:text-green-300">{CalendarIcon}</span>
                  Member since {memberSince}
                </span>
              )}
            </div>
          </div>
        </div>
      </section>

      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        {/* ---------- Contact buttons ---------- */}
        {isOwnProfile ? (
          <div className="mt-5 flex flex-wrap items-center gap-3 rounded-xl bg-white border border-gray-200 p-4">
            <p className="text-sm text-gray-600 flex-1">This is how buyers see your profile.</p>
            <Link to="/profile" className="rounded-lg border border-gray-300 px-4 h-10 flex items-center text-sm font-medium text-gray-800 hover:bg-gray-50">
              Edit profile
            </Link>
          </div>
        ) : (
          contactButtons && <div className="mt-5 grid grid-cols-2 sm:flex gap-3">{contactButtons}</div>
        )}

        {/* ---------- Stats (only numbers RAPAVO knows) ---------- */}
        <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Stat value={String(data?.activeListings ?? 0)} label="Properties listed" />
          {memberSince && <Stat value={memberSince} label="Member since" />}
          {areas.length > 0 && <Stat value={String(areas.length)} label={areas.length === 1 ? "Area covered" : "Areas covered"} />}
          {verified && <Stat value="Verified" label="on Rapavo" highlight />}
        </div>

        {/* ---------- About + what they do ---------- */}
        <div className="mt-5 grid grid-cols-1 lg:grid-cols-[1.4fr_1fr] gap-4">
          <div className="rounded-xl bg-white border border-gray-200 p-5">
            <h2 className="text-lg font-semibold text-gray-900">About {firstName}</h2>
            <p className="mt-2 text-sm leading-relaxed text-gray-700 whitespace-pre-line">
              {profile.about_me?.trim() || `${name} is an agent on RAPAVO.`}
            </p>
          </div>
          {(specialisations.length > 0 || areas.length > 0 || propertyTypes.length > 0) && (
            <div className="rounded-xl bg-white border border-gray-200 p-5 space-y-4">
              {specialisations.length > 0 && (
                <InfoBlock title="Specialization">
                  <Chips items={specialisations} />
                </InfoBlock>
              )}
              {areas.length > 0 && (
                <InfoBlock title="Coverage areas">
                  <Chips items={areas} />
                </InfoBlock>
              )}
              {propertyTypes.length > 0 && (
                <InfoBlock title="Property types">
                  <Chips items={propertyTypes} />
                </InfoBlock>
              )}
            </div>
          )}
        </div>

        {/* ---------- Listings ---------- */}
        <section id="agent-listings" className="mt-8 scroll-mt-20">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <h2 className="text-xl font-semibold text-gray-900">Properties by {name}</h2>
            {tabs.length > 1 && (
              <div className="flex gap-2 overflow-x-auto pb-1 -mx-4 px-4 sm:mx-0 sm:px-0">
                {tabs.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => chooseTab(t.key)}
                    className={`shrink-0 h-9 rounded-full px-4 text-sm ${
                      tab === t.key
                        ? "bg-green-600 font-semibold text-white"
                        : "border border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
                    }`}
                  >
                    {t.label} ({t.count})
                  </button>
                ))}
              </div>
            )}
          </div>

          {listingsLoading && items.length === 0 ? (
            <p className="mt-6 text-sm text-gray-500">Loading properties...</p>
          ) : items.length === 0 ? (
            <div className="mt-4 rounded-xl border border-gray-200 bg-white p-8 text-center">
              <p className="text-sm text-gray-600">No active listings here yet.</p>
            </div>
          ) : (
            <div className={`mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 ${listingsLoading ? "opacity-60" : ""}`}>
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
                  hideAgent
                />
              ))}
            </div>
          )}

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
        </section>

        {/* ---------- Bottom banner ---------- */}
        {!isOwnProfile && waHref && (
          <div className="mt-8 rounded-2xl bg-green-700 px-6 py-6 sm:py-8 flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="flex-1">
              <p className="text-xl font-semibold text-white">Work with {name} today</p>
              <p className="mt-1 text-sm text-green-50">Let's help you find the right property or investment opportunity on Rapavo.</p>
            </div>
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={guard}
              className="self-start sm:self-auto rounded-lg bg-white px-5 h-11 flex items-center text-sm font-semibold text-green-700 hover:bg-green-50"
            >
              Contact Me Now →
            </a>
          </div>
        )}
      </div>

      {/* ---------- Phone: WhatsApp + Call stay at the bottom of the screen ---------- */}
      {!isOwnProfile && (waHref || callHref) && (
        <div className="sm:hidden fixed inset-x-0 bottom-0 z-40 flex gap-3 border-t border-gray-200 bg-white px-4 pt-2.5 pb-3.5 shadow-[0_-4px_12px_rgba(0,0,0,0.05)]">
          {waHref && (
            <a href={waHref} target="_blank" rel="noopener noreferrer" onClick={guard} className="flex-1 flex items-center justify-center gap-2 rounded-lg bg-green-600 h-11 text-sm font-semibold text-white">
              {WhatsAppIcon}
              WhatsApp
            </a>
          )}
          {callHref && (
            <a href={callHref} onClick={guard} className="flex-1 flex items-center justify-center gap-2 rounded-lg border border-green-600 h-11 text-sm font-semibold text-green-700">
              {PhoneIcon}
              Call
            </a>
          )}
        </div>
      )}
    </div>
  );
}