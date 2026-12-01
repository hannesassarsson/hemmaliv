import { supabase } from "@/integrations/supabase";
import type { Person } from "./hemma";

export type HemmaSettings = { person: Person; notify_activity: boolean; quick_add_token: string | null };

export async function fetchMySettings(person: Person): Promise<HemmaSettings> {
  const { data, error } = await supabase
    .from("hemma_settings")
    .select("person, notify_activity, quick_add_token")
    .eq("person", person)
    .maybeSingle();
  if (error) throw error;
  return (data as HemmaSettings | null) ?? { person, notify_activity: false, quick_add_token: null };
}

export async function updateMySettings(person: Person, patch: Partial<Omit<HemmaSettings, "person">>) {
  const { error } = await supabase.from("hemma_settings").update(patch).eq("person", person);
  if (error) throw error;
}

/** Ny slumpad nyckel för Siri-genvägen; den gamla slutar fungera. */
export function newQuickAddToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export type HemmaEvent = { id: number; actor: string; kind: string; text: string; created_at: string };

export async function fetchRecentEvents(): Promise<HemmaEvent[]> {
  const since = new Date(Date.now() - 36 * 60 * 60_000).toISOString();
  const { data, error } = await supabase
    .from("hemma_events")
    .select("id, actor, kind, text, created_at")
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(40);
  if (error) throw error;
  return (data ?? []) as HemmaEvent[];
}
