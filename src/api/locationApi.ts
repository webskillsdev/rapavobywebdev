import { supabase } from "../lib/supabase";
import { api } from "../store/base";

// Location landing pages (/locations/:slug).
// Reads the public `locations` table and Azubuike's location functions.
// Listings themselves come from the normal property search (getProperties with
// locationIds), which already shows only active listings.

export type LocationLink = {
  id: string;
  name: string;
  slug: string;
  type: string | null;
  parent_id: string | null;
};

export type LocationWithCount = LocationLink & { count: number };

export type LocationPageData = {
  location: LocationLink & {
    seo_title?: string | null;
    seo_description?: string | null;
  };
  ancestors: LocationLink[]; // e.g. [Lagos] for Lekki (top first)
  locationIds: string[]; // this location + all its neighbourhoods
  neighbourhoods: LocationWithCount[]; // direct children, with listing counts
  nearby: LocationLink[]; // other locations under the same parent
  totals: {
    all: number;
    sale: number;
    rent: number;
    shortlet: number;
    minPrice: number | null;
    maxPrice: number | null;
  };
  propertyTypes: { type: string; count: number }[]; // only types that have listings here
  // Combination pages with listings here, busiest first, e.g.
  // { listing: "sale", ptype: "duplex", count: 12 } -> Duplexes for Sale in Lekki
  combos: { listing: string; ptype?: string; beds?: number; count: number }[];
};

const LINK_FIELDS = "id,name,slug,type,parent_id";

export const locationApi = api.injectEndpoints({
  endpoints: (builder) => ({
    getLocationPage: builder.query<LocationPageData | null, string>({
      async queryFn(slug) {
        try {
          // 1. The location itself
          const { data: location, error } = await supabase
            .from("locations")
            .select("*")
            .eq("slug", slug)
            .eq("is_active", true)
            .maybeSingle();
          if (error) return { error: { success: false, message: error.message } };
          if (!location) return { data: null };

          // 2. Its parents, for the breadcrumb (Home > Lagos > Lekki)
          const ancestors: LocationLink[] = [];
          let parentId: string | null = location.parent_id ?? null;
          for (let i = 0; parentId && i < 6; i++) {
            const { data: parent } = await supabase
              .from("locations")
              .select(LINK_FIELDS)
              .eq("id", parentId)
              .maybeSingle();
            if (!parent) break;
            ancestors.unshift(parent as LocationLink);
            parentId = (parent as LocationLink).parent_id;
          }

          // 3. All its neighbourhoods (Azubuike's function), and nearby areas
          const [{ data: descendantRows }, { data: nearbyRows }] = await Promise.all([
            supabase.rpc("get_location_descendants", { p_location_id: location.id }),
            location.parent_id
              ? supabase
                  .from("locations")
                  .select(LINK_FIELDS)
                  .eq("parent_id", location.parent_id)
                  .eq("is_active", true)
                  .neq("id", location.id)
                  .order("name")
                  .limit(12)
              : Promise.resolve({ data: [] as LocationLink[] }),
          ]);

          const descendants: (LocationLink & { depth: number })[] = descendantRows ?? [];
          const locationIds = Array.from(new Set([location.id, ...descendants.map((d) => d.id)]));

          // 4. Counts from the active listings in this area (one light query)
          const { data: rows } = await supabase
            .from("properties")
            .select("property_type, listing_type, price, bedrooms, location_id")
            .eq("status", "active")
            .in("location_id", locationIds)
            .limit(5000);

          const listings = rows ?? [];
          const prices = listings.map((r: any) => Number(r.price)).filter((n) => Number.isFinite(n) && n > 0);
          const typeCounts = new Map<string, number>();
          listings.forEach((r: any) => {
            if (r.property_type) typeCounts.set(r.property_type, (typeCounts.get(r.property_type) ?? 0) + 1);
          });

          // Each listing counts towards the direct child (neighbourhood) it sits under.
          const parentOf = new Map<string, string | null>(descendants.map((d) => [d.id, d.parent_id]));
          const childCount = new Map<string, number>();
          listings.forEach((r: any) => {
            let id: string | null = r.location_id;
            while (id && parentOf.get(id) && parentOf.get(id) !== location.id) id = parentOf.get(id) ?? null;
            if (id && parentOf.get(id) === location.id) childCount.set(id, (childCount.get(id) ?? 0) + 1);
          });

          // Counts for each combination page (listing type; type + listing; bedrooms + type + listing)
          const comboCounts = new Map<string, { listing: string; ptype?: string; beds?: number; count: number }>();
          const addCombo = (key: string, c: { listing: string; ptype?: string; beds?: number }) => {
            const existing = comboCounts.get(key);
            if (existing) existing.count += 1;
            else comboCounts.set(key, { ...c, count: 1 });
          };
          listings.forEach((r: any) => {
            const listing = r.listing_type;
            const ptype = r.property_type;
            const beds = Number(r.bedrooms);
            if (!listing) return;
            addCombo(`l:${listing}`, { listing });
            if (ptype) addCombo(`lp:${listing}:${ptype}`, { listing, ptype });
            if (ptype && (listing === "sale" || listing === "rent") && Number.isInteger(beds) && beds >= 1 && beds <= 5) {
              addCombo(`blp:${beds}:${listing}:${ptype}`, { listing, ptype, beds });
            }
          });

          const neighbourhoods = descendants
            .filter((d) => d.depth === 1)
            .map((d) => ({ id: d.id, name: d.name, slug: d.slug, type: d.type, parent_id: d.parent_id, count: childCount.get(d.id) ?? 0 }))
            .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

          return {
            data: {
              location,
              ancestors,
              locationIds,
              neighbourhoods,
              nearby: (nearbyRows ?? []) as LocationLink[],
              totals: {
                all: listings.length,
                sale: listings.filter((r: any) => r.listing_type === "sale").length,
                rent: listings.filter((r: any) => r.listing_type === "rent").length,
                shortlet: listings.filter((r: any) => r.listing_type === "shortlet").length,
                minPrice: prices.length ? Math.min(...prices) : null,
                maxPrice: prices.length ? Math.max(...prices) : null,
              },
              propertyTypes: Array.from(typeCounts, ([type, count]) => ({ type, count })).sort(
                (a, b) => b.count - a.count,
              ),
              combos: Array.from(comboCounts.values()).sort((a, b) => b.count - a.count),
            },
          };
        } catch (err: any) {
          return { error: { success: false, message: err?.message ?? "Unable to load this location." } };
        }
      },
      providesTags: ["Properties"],
    }),

    // A property's location and its parent, for "More properties in Ikota / Lekki" links.
    getLocationById: builder.query<{ location: LocationLink; parent: LocationLink | null } | null, string>({
      async queryFn(id) {
        try {
          const { data: location } = await supabase
            .from("locations")
            .select(LINK_FIELDS)
            .eq("id", id)
            .eq("is_active", true)
            .maybeSingle();
          if (!location) return { data: null };
          let parent: LocationLink | null = null;
          if ((location as LocationLink).parent_id) {
            const { data } = await supabase
              .from("locations")
              .select(LINK_FIELDS)
              .eq("id", (location as LocationLink).parent_id)
              .eq("is_active", true)
              .maybeSingle();
            parent = (data as LocationLink) ?? null;
          }
          return { data: { location: location as LocationLink, parent } };
        } catch (err: any) {
          return { error: { success: false, message: err?.message ?? "Unable to load location." } };
        }
      },
    }),

    // Location pages that qualify for Google (Azubuike's rules), busiest first. Used in the footer.
    getSeoLocations: builder.query<{ name: string; slug: string; total: number }[], void>({
      async queryFn() {
        try {
          const { data, error } = await supabase.rpc("get_seo_location_pages");
          if (error) return { data: [] };
          const rows = (data ?? []) as any[];
          return {
            data: rows
              .filter((r) => r.location_slug)
              .map((r) => ({ name: r.location_name, slug: r.location_slug, total: Number(r.total_listings) || 0 }))
              .sort((a, b) => b.total - a.total),
          };
        } catch {
          return { data: [] };
        }
      },
    }),

    // Turns a place name typed on listings ("Lekki", "Eti-Osa") into its location page,
    // using Azubuike's resolve_location (exact name or approved spelling only).
    // Returns null when there is no single clear match.
    resolveLocationSlug: builder.query<{ name: string; slug: string } | null, string>({
      async queryFn(name) {
        try {
          const { data, error } = await supabase.rpc("resolve_location", { p_input: name });
          if (error) return { data: null };
          const match = ((data ?? []) as any[])[0];
          if (!match || match.match_status !== "matched" || !match.location_slug) return { data: null };
          return { data: { name: match.location_name ?? name, slug: match.location_slug } };
        } catch {
          return { data: null };
        }
      },
    }),
  }),
});

export const {
  useGetLocationPageQuery,
  useGetLocationByIdQuery,
  useGetSeoLocationsQuery,
  useResolveLocationSlugQuery,
} = locationApi;