import { adminClient } from "./_auth.js";
import { addToShoppingList } from "./_shopping.js";

/**
 * Snabbtillägg till handlarlistan, för Siri-genvägar och liknande.
 * Autentiseras med personens nyckel från Inställningar (Authorization: Bearer <nyckel>).
 * Body: { "text": "mjölk, ägg" } eller ?text=mjölk
 */
export default async function handler(request, response) {
  if (request.method !== "POST") return response.status(405).json({ error: "Använd POST" });

  const supabase = adminClient();
  if (!supabase) return response.status(500).json({ error: "Saknar Supabase-konfiguration" });

  const token = /^Bearer (.+)$/.exec(request.headers.authorization ?? "")?.[1]?.trim();
  if (!token || token.length < 20) return response.status(401).json({ error: "Saknar nyckel" });

  const { data: owner } = await supabase
    .from("hemma_settings")
    .select("person")
    .eq("quick_add_token", token)
    .maybeSingle();
  if (!owner) return response.status(401).json({ error: "Okänd nyckel" });

  const raw = typeof request.body === "string" ? request.body : (request.body?.text ?? request.query?.text ?? "");
  const texts = String(raw).split(/[,;\n]+|\s+och\s+/i);

  try {
    const added = await addToShoppingList(supabase, texts, owner.person);
    const message = added.length
      ? `La till ${added.join(", ")} på handlarlistan.`
      : "Det fanns redan på handlarlistan.";
    return response.status(200).json({ ok: true, added, message });
  } catch (error) {
    console.error("quick-add failed", error);
    return response.status(500).json({ error: "Kunde inte lägga till" });
  }
}
