import { slugify } from "./slug";

// Public agent profile pages: /agent/<name>-<id>, e.g. /agent/lawrence-egbo-0f0962f8-...
// The id at the end is what finds the agent; the name is only there for people and Google.

export function agentPath(name: string | null | undefined, id: string): string {
  const namePart = slugify(name ?? "");
  return `/agent/${namePart ? `${namePart}-` : ""}${id}`;
}

// "Verified Rapavo Agent" only when all three checks are true:
// is_verified, id_verified (ID approved) and document_verified (business document approved).
export function isVerifiedAgent(profile: any): boolean {
  return !!(profile?.is_verified && profile?.id_verified && profile?.document_verified);
}

// Listing types as the database stores them -> what the profile shows.
export const SPECIALISATION_LABELS: Record<string, string> = {
  sale: "Sales",
  rent: "Rentals",
  shortlet: "Shortlets",
};