import { supabase } from "../lib/supabase";
import { api } from "../store/base";

// Buyer Requests page for agents (/buyer-requests).
// Lists open requests: not rejected, posted in the last 30 days, not the agent's own.
// New requests count as open straight away (decision: requests are live on the web
// without waiting for approval; an admin can still reject one).
// The buyer's phone number is only asked for when the agent is verified.
// NOTE for Azubuike: this hiding is only on the page. The database must also refuse
// contact_phone to unverified agents for it to be truly private.

export const REQUEST_OPEN_DAYS = 30;
export const REQUESTS_PAGE_SIZE = 12;

const BASE_FIELDS = "id,user_id,short_text,description,budget,preferred_location,contact_option,approval_status,created_at";

export type BuyerRequest = {
  id: string;
  user_id: string;
  short_text: string;
  description: string | null;
  budget: number | null;
  preferred_location: string | null;
  contact_option: "whatsapp" | "call" | "email";
  contact_phone?: string | null; // only for verified agents
  approval_status: string;
  created_at: string;
};

export const buyerRequestsApi = api.injectEndpoints({
  endpoints: (builder) => ({
    getOpenRequests: builder.query<
      { data: BuyerRequest[]; total: number },
      { page: number; search?: string; includeContact: boolean }
    >({
      async queryFn({ page, search, includeContact }, queryApi) {
        try {
          const me = (queryApi.getState() as any).auth?.user?.uid;
          const since = new Date(Date.now() - REQUEST_OPEN_DAYS * 24 * 60 * 60 * 1000).toISOString();
          const from = (page - 1) * REQUESTS_PAGE_SIZE;

          let query = supabase
            .from("requests")
            .select(includeContact ? `${BASE_FIELDS},contact_phone` : BASE_FIELDS, { count: "exact" })
            .neq("approval_status", "rejected")
            .gte("created_at", since)
            .order("created_at", { ascending: false })
            .range(from, from + REQUESTS_PAGE_SIZE - 1);

          if (me) query = query.neq("user_id", me);

          // Search: words in the title, description or location
          const q = (search ?? "").trim().replace(/[,()%*]/g, " ").trim();
          if (q) {
            query = query.or(`short_text.ilike.%${q}%,description.ilike.%${q}%,preferred_location.ilike.%${q}%`);
          }

          const { data, error, count } = await query;
          if (error) return { error: { success: false, message: error.message } };
          return { data: { data: (data ?? []) as unknown as BuyerRequest[], total: count ?? 0 } };
        } catch (err: any) {
          return { error: { success: false, message: err?.message ?? "Unable to load requests." } };
        }
      },
      providesTags: ["Requests"],
    }),
  }),
});

export const { useGetOpenRequestsQuery } = buyerRequestsApi;