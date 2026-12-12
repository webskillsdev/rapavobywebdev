import { supabase } from "../lib/supabase";
import { api } from "../store/base";

// Public agent profile pages (/agent/<name>-<id>).
// Reads only the public parts of the agent's profile (no ID or CAC documents),
// plus simple counts from the agent's active listings.

export type AgentPublicProfile = {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  about_me: string | null;
  phone_number: string | null;
  whatsapp_number: string | null;
  location: string | null;
  areas_operate: string[] | null;
  company_name: string | null;
  company_location: string | null;
  current_mode: string | null;
  is_verified: boolean | null;
  id_verified: boolean | null;
  document_verified: boolean | null;
  created_at: string | null;
};

export type AgentPageData = {
  profile: AgentPublicProfile;
  activeListings: number;
  listingTypes: { type: string; count: number }[]; // sale / rent / shortlet, most first
  propertyTypes: { type: string; count: number }[]; // duplex, land ..., most first
};

// id_verified and document_verified are not in the profiles table yet (Azubuike to add).
// Add them back here once they exist.
const PUBLIC_FIELDS =
  "id,full_name,avatar_url,about_me,phone_number,whatsapp_number,location,areas_operate," +
  "company_name,company_location,current_mode,is_verified,created_at";

function countBy(rows: any[], key: string) {
  const counts = new Map<string, number>();
  rows.forEach((r) => {
    if (r[key]) counts.set(r[key], (counts.get(r[key]) ?? 0) + 1);
  });
  return Array.from(counts, ([type, count]) => ({ type, count })).sort((a, b) => b.count - a.count);
}

export const agentApi = api.injectEndpoints({
  endpoints: (builder) => ({
    getAgentPage: builder.query<AgentPageData | null, string>({
      async queryFn(agentId) {
        try {
          const { data: profile, error } = await supabase
            .from("profiles")
            .select(PUBLIC_FIELDS)
            .eq("id", agentId)
            .maybeSingle();
          if (error) return { error: { success: false, message: error.message } };
          if (!profile) return { data: null };

          const { data: rows } = await supabase
            .from("properties")
            .select("listing_type, property_type")
            .eq("owner_id", agentId)
            .eq("status", "active")
            .limit(5000);
          const listings = rows ?? [];

          return {
            data: {
              profile: profile as unknown as AgentPublicProfile,
              activeListings: listings.length,
              listingTypes: countBy(listings, "listing_type"),
              propertyTypes: countBy(listings, "property_type"),
            },
          };
        } catch (err: any) {
          return { error: { success: false, message: err?.message ?? "Unable to load this agent." } };
        }
      },
      providesTags: ["Profile"],
    }),
  }),
});

export const { useGetAgentPageQuery } = agentApi;