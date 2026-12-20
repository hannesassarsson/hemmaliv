/* Vad en vara i handlarlistan handlas till. Ren logik utan databas, så den kan testas. */

/** Tomt eller bara mellanslag blir null, annars trimmad text. */
export function cleanPurpose(value: string | null | undefined) {
  const clean = (value ?? "").trim().replace(/\s+/g, " ");
  return clean ? clean : null;
}

/** De syften som finns på listan, med antal varor kvar att handla för varje. */
export function shoppingPurposes(items: { purpose: string | null; done: boolean }[]) {
  const counts = new Map<string, { purpose: string; open: number }>();
  for (const item of items) {
    const purpose = cleanPurpose(item.purpose);
    if (!purpose) continue;
    const key = purpose.toLowerCase();
    const entry = counts.get(key) ?? { purpose, open: 0 };
    if (!item.done) entry.open += 1;
    counts.set(key, entry);
  }
  return [...counts.values()].sort((a, b) => a.purpose.localeCompare(b.purpose, "sv"));
}
