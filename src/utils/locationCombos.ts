// Combination pages for locations, e.g.
//   /locations/lekki-lagos/for-rent                      Properties for Rent in Lekki
//   /locations/lekki-lagos/duplexes-for-sale             Duplexes for Sale in Lekki
//   /locations/epe-lagos/land-for-sale                   Land for Sale in Epe
//   /locations/ajah-lagos/2-bedroom-apartments-for-rent  2 Bedroom Apartments for Rent in Ajah
//   /locations/lekki-lagos/shortlets                     Shortlets in Lekki
//   /locations/lekki-lagos/shortlet-apartments           Shortlet Apartments in Lekki
// The same rules are copied in public/location.php and public/sitemap.php,
// so the website, Google's version and the sitemap always agree.

export type Combo = {
  listing?: string; // "sale" | "rent" | "shortlet"
  ptype?: string; // property_type value from the database, e.g. "duplex"
  beds?: number; // exact number of bedrooms (1 to 5)
};

export function titleCase(text: string): string {
  return text
    .replace(/[_-]+/g, " ")
    .split(" ")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

// "Duplex" -> "Duplexes", "Apartment" -> "Apartments", "Land" -> "Land"
export function plural(label: string): string {
  if (/land$/i.test(label) || /s$/i.test(label)) return label;
  if (/(x|ch|sh)$/i.test(label)) return `${label}es`;
  return `${label}s`;
}

function slugify(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

// "duplex" -> "duplexes", "land" -> "land"
export function typeSlug(type: string): string {
  return slugify(plural(titleCase(type)));
}

// The part after /locations/<slug>/ for a combination, or null if it has no page of its own.
export function comboSegment(c: Combo): string | null {
  const { listing, ptype, beds } = c;
  if (!listing) return null; // every combination page includes sale, rent or shortlet
  if (listing === "shortlet") {
    if (beds) return null;
    return ptype ? `shortlet-${typeSlug(ptype)}` : "shortlets";
  }
  if (listing !== "sale" && listing !== "rent") return null;
  if (beds && !ptype) return null;
  const bedPart = beds ? `${beds}-bedroom-` : "";
  return ptype ? `${bedPart}${typeSlug(ptype)}-for-${listing}` : `for-${listing}`;
}

export function comboPath(slug: string, c: Combo): string | null {
  const seg = comboSegment(c);
  return seg ? `/locations/${slug}/${seg}` : null;
}

// Turns the address back into filters. knownTypes = property types used on the site.
// Returns null when the address isn't a valid combination.
export function parseCombo(segment: string, knownTypes: string[]): Combo | null {
  const s = segment.toLowerCase();
  if (s === "for-sale") return { listing: "sale" };
  if (s === "for-rent") return { listing: "rent" };
  if (s === "shortlets" || s === "shortlet") return { listing: "shortlet" };

  const typeFrom = (part: string): string | null => {
    const known = knownTypes.find((t) => typeSlug(t) === part || slugify(t) === part);
    if (known) return known;
    // Not among the types listed here yet: best guess from the plural ("bungalows" -> "bungalow").
    const guess = part.replace(/-/g, "_").replace(/(x|ch|sh)es$/, "$1").replace(/s$/, "");
    return guess || null;
  };

  let m = s.match(/^shortlet-([a-z0-9-]+)$/);
  if (m) {
    const ptype = typeFrom(m[1]);
    return ptype ? { listing: "shortlet", ptype } : null;
  }

  m = s.match(/^(?:([1-5])-bedroom-)?([a-z0-9-]+?)-for-(sale|rent)$/);
  if (m) {
    const ptype = typeFrom(m[2]);
    if (!ptype) return null;
    return { listing: m[3], ptype, ...(m[1] ? { beds: Number(m[1]) } : {}) };
  }
  return null;
}

// "Duplexes for Sale in Lekki", "2 Bedroom Apartments for Rent in Ajah", "Shortlets in Lekki"
// bedsMin: the "3+" bedrooms filter (not part of the address).
export function comboHeading(name: string, c: Combo & { bedsMin?: number }): string {
  const what = c.ptype ? plural(titleCase(c.ptype)) : "Properties";
  const bedPart = c.beds ? `${c.beds} Bedroom ` : c.bedsMin ? `${c.bedsMin}+ Bedroom ` : "";
  if (c.listing === "shortlet") {
    return c.ptype || bedPart ? `${bedPart}Shortlet ${what} in ${name}` : `Shortlets in ${name}`;
  }
  const phrase = c.listing === "sale" ? "for Sale" : c.listing === "rent" ? "for Rent" : "for Sale and Rent";
  return `${bedPart}${what} ${phrase} in ${name}`;
}