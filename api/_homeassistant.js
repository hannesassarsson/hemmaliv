import { addToShoppingList } from "./_shopping.js";

/**
 * Home Assistants inköpslista fungerar som inkorg: varor som läggs till där (t.ex. med rösten)
 * flyttas till Hemmas handlarlista och tas bort från Home Assistant.
 * Kräver HA_URL och HA_TOKEN (long-lived access token). HA_TODO_ENTITY är valfri.
 */
export async function importFromHomeAssistant(supabase) {
  const base = process.env.HA_URL?.replace(/\/+$/, "");
  const token = process.env.HA_TOKEN;
  if (!base || !token) return { imported: 0, configured: false };
  const entity = process.env.HA_TODO_ENTITY || "todo.inkopslista";
  const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };

  const res = await fetch(`${base}/api/services/todo/get_items?return_response`, {
    method: "POST",
    headers,
    body: JSON.stringify({ entity_id: entity, status: "needs_action" }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Home Assistant svarade ${res.status}`);
  const body = await res.json();
  const items = body?.service_response?.[entity]?.items ?? [];
  const names = items.map((i) => i.summary).filter(Boolean);
  if (!names.length) return { imported: 0, configured: true };

  const added = await addToShoppingList(supabase, names, "Röst");

  // Ta bort allt som lästs in (även dubbletter som redan fanns på listan).
  const remove = await fetch(`${base}/api/services/todo/remove_item`, {
    method: "POST",
    headers,
    body: JSON.stringify({ entity_id: entity, item: items.map((i) => i.uid ?? i.summary) }),
    signal: AbortSignal.timeout(8000),
  });
  if (!remove.ok) console.error("Kunde inte rensa Home Assistant-listan", remove.status);

  return { imported: added.length, configured: true };
}
