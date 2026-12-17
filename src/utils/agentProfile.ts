import { slugify } from "./slug";

// Public agent profile pages: /agent/<name>-<id>, e.g. /agent/lawrence-egbo-0f0962f8-...
// The id at the end is what finds the agent; the name is only there for people and Google.

export function agentPath(name: string | null | undefined, id: string): string {
  const namePart = slugify(name ?? "");
  return `/agent/${namePart ? `${namePart}-` : ""}${id}`;
}

// "Verified Rapavo Agent": one criterion - the agent completed the "Become a Verified Agent"
// form (agent_profile_completed). is_verified also counts: Azubuike is asked to set it
// automatically when the form is completed, so every page (cards included) agrees.
export function isVerifiedAgent(profile: any): boolean {
  return !!(profile?.is_verified || profile?.agent_profile_completed);
}

// Listing types as the database stores them -> what the profile shows.
export const SPECIALISATION_LABELS: Record<string, string> = {
  sale: "Sales",
  rent: "Rentals",
  shortlet: "Shortlets",
};