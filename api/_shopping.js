// Samma regler som guessCategory i src/lib/store-order.ts – ändra på båda ställena.
const RULES = [
  ["frukt", /banan|tomat|lök|vitlök|frukt|grönsak|potatis|äpple|citron|gurka|sallad|morot|paprika|avokado|lime|ingefära|persilja|basilika|svamp|broccoli|spenat|päron|druv|bär/],
  ["brod", /bröd|bulle|kaka/],
  ["kyl", /mjölk|ägg|smör|ost|yoghurt|grädde|kött|kyckling|lax|fisk|fil|kvarg|bacon|korv|skinka|färs|torsk|räk|halloumi|fraiche|crème/],
  ["frys", /fryst|glass/],
  ["hygien", /disk|toa|tvätt|schampo|tand|papper/],
  ["kolonial", /pasta|ris|kaffe|havre|mjöl|konserv|krydda|olja|spagetti|nudlar|bönor|linser|krossade|buljong|socker|te\b|müsli|flingor|sylt|honung|nötter|chips/],
];
const ORDER = ["frukt", "brod", "kyl", "frys", "kolonial", "hygien", "ovrigt"];

export function guessCategory(text) {
  const value = text.toLowerCase();
  return RULES.find(([, pattern]) => pattern.test(value))?.[0] ?? "ovrigt";
}

/** Lägger in varor på handlarlistan och hoppar över sådant som redan står där. Returnerar de tillagda. */
export async function addToShoppingList(supabase, texts, addedBy) {
  const clean = [...new Set(texts.map((t) => String(t).trim().slice(0, 80)).filter(Boolean))];
  if (!clean.length) return [];
  const { data: open } = await supabase.from("shopping_items").select("text").eq("done", false);
  const existing = new Set((open ?? []).map((i) => i.text.trim().toLowerCase()));
  const fresh = clean.filter((t) => !existing.has(t.toLowerCase()));
  if (!fresh.length) return [];
  const { error } = await supabase.from("shopping_items").insert(
    fresh.map((text) => {
      const category = guessCategory(text);
      return { text, category, sort_order: ORDER.indexOf(category), added_by: addedBy };
    }),
  );
  if (error) throw error;
  return fresh;
}
