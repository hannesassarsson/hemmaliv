/** Butikskategorier i den ordning man normalt går genom affären. */
export const STORE_CATEGORIES = [
  "frukt",
  "brod",
  "kyl",
  "frys",
  "kolonial",
  "hygien",
  "ovrigt",
] as const;

export type StoreCategory = (typeof STORE_CATEGORIES)[number];

export const CATEGORY_LABEL: Record<StoreCategory, string> = {
  frukt: "Frukt & grönt",
  brod: "Bröd",
  kyl: "Kyl & mejeri",
  frys: "Frys",
  kolonial: "Kolonial & torrvaror",
  hygien: "Hygien & hushåll",
  ovrigt: "Övrigt",
};

export function categoryIndex(category: string | null | undefined) {
  const i = STORE_CATEGORIES.indexOf((category ?? "ovrigt") as StoreCategory);
  return i === -1 ? STORE_CATEGORIES.length : i;
}

export function normalizeCategory(value: string | null | undefined): StoreCategory {
  const clean = (value ?? "").trim().toLowerCase();
  return (STORE_CATEGORIES as readonly string[]).includes(clean)
    ? (clean as StoreCategory)
    : "ovrigt";
}

/** Gissar butikskategori utifrån varans namn. */
export function guessCategory(text: string): StoreCategory {
  const value = text.toLowerCase();
  if (/banan|tomat|lök|vitlök|frukt|grönsak|potatis|äpple|citron|gurka|sallad|morot|paprika|avokado|lime|ingefära|persilja|basilika|svamp|broccoli|spenat|päron|druv|bär/.test(value)) return "frukt";
  if (/bröd|bulle|kaka/.test(value)) return "brod";
  if (/mjölk|ägg|smör|ost|yoghurt|grädde|kött|kyckling|lax|fisk|fil|kvarg|bacon|korv|skinka|färs|torsk|räk|halloumi|fraiche|crème/.test(value)) return "kyl";
  if (/fryst|glass/.test(value)) return "frys";
  if (/disk|toa|tvätt|schampo|tand|papper/.test(value)) return "hygien";
  if (/pasta|ris|kaffe|havre|mjöl|konserv|krydda|olja|spagetti|nudlar|bönor|linser|krossade|buljong|socker|te\b|müsli|flingor|sylt|honung|nötter|chips/.test(value)) return "kolonial";
  return "ovrigt";
}
