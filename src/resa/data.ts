import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase";
import type { Person } from "@/lib/hemma";
import type { NewStop, Stop } from "./plan";

export type Settings = { id: number; title: string; start_date: string; budget_sek: number };
export type CustomPlace = { id: string; name: string; country: string; lat: number; lon: number; added_by: string | null };
export type Vote = { place: string; person: Person; vote: 0 | 1 | 2 };
export type Task = { id: string; text: string; note: string; url: string | null; due: string | null; who: string; done: boolean };
export type PackItem = { id: string; text: string; list: "gemensamt" | "hannes" | "elvira"; done: boolean };
export type Expense = { id: string; text: string; amount: number; currency: string; sek: number; category: string; paid_by: string; spent_on: string };
export type Diary = { id: string; day: string; place: string; text: string; author: string; created_at: string };
export type FileRow = { id: string; kind: "biljett" | "foto"; path: string; name: string; mime: string; stop_id: string | null; diary_id: string | null };

type Tables = {
  resa_settings: Settings; resa_stops: Stop; resa_places: CustomPlace; resa_votes: Vote; resa_tasks: Task;
  resa_packing: PackItem; resa_expenses: Expense; resa_diary: Diary; resa_files: FileRow;
};
export type TableName = keyof Tables;
export const TABLES: TableName[] = ["resa_settings", "resa_stops", "resa_places", "resa_votes", "resa_tasks", "resa_packing", "resa_expenses", "resa_diary", "resa_files"];
const ORDER: Record<TableName, string> = {
  resa_settings: "id", resa_stops: "sort", resa_places: "created_at", resa_votes: "place", resa_tasks: "due",
  resa_packing: "created_at", resa_expenses: "spent_on", resa_diary: "day", resa_files: "created_at",
};

export async function fetchTable<K extends TableName>(table: K): Promise<Tables[K][]> {
  const desc = table === "resa_expenses" || table === "resa_diary";
  const { data, error } = await supabase.from(table).select("*").order(ORDER[table], { ascending: !desc });
  if (error) throw error;
  return data as Tables[K][];
}
export const useTable = <K extends TableName>(table: K) =>
  useQuery({ queryKey: ["resa", table], queryFn: () => fetchTable(table) });

type Result = { error: { message: string } | null };
/** Kör en ändring, säger till om den misslyckas och hämtar om tabellen. */
export function useSave() {
  const qc = useQueryClient();
  return async (table: TableName, action: () => PromiseLike<Result>, instant?: { id: string; patch: object }) => {
    const key = ["resa", table];
    const before = qc.getQueryData(key);
    if (instant) {
      // Visa ändringen direkt. Går den inte att spara hämtas den riktiga datan nedan.
      await qc.cancelQueries({ queryKey: key });
      qc.setQueryData<{ id: string }[]>(key, (rows) => rows?.map((r) => (r.id === instant.id ? { ...r, ...instant.patch } : r)));
    }
    try {
      const { error } = await action();
      if (error) throw error;
      return true;
    } catch {
      if (instant) qc.setQueryData(key, before);
      toast.error(navigator.onLine ? "Det gick inte att spara. Försök igen." : "Ni är offline, så inget sparades.");
      return false;
    } finally {
      void qc.invalidateQueries({ queryKey: key });
    }
  };
}

export const db = {
  insert: (t: TableName, row: object) => supabase.from(t).insert(row),
  update: (t: TableName, id: string | number, patch: object) => supabase.from(t).update(patch).eq("id", id),
  remove: (t: TableName, id: string) => supabase.from(t).delete().eq("id", id),
  vote: (row: Vote) => supabase.from("resa_votes").upsert(row, { onConflict: "place,person" }),
  unvote: (place: string, person: Person) => supabase.from("resa_votes").delete().eq("place", place).eq("person", person),
  route: (stops: NewStop[]) => supabase.rpc("resa_replace_route", { p_stops: stops }),
};

/* ---------- Filer ---------- */
const FILE_CACHE = "resa-filer";
const cacheKey = (path: string) => `/__resa/${path}`;

async function shrink(file: File): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k);
    c.height = Math.round(bmp.height * k);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise((ok) => c.toBlob((b) => ok(b ?? file), "image/jpeg", 0.82));
  } catch { return file; }
}

export async function uploadFile(file: File, row: { kind: FileRow["kind"]; uploaded_by: string; stop_id?: string; diary_id?: string }) {
  const image = file.type.startsWith("image/");
  const body = image ? await shrink(file) : file;
  const mime = body.type || file.type || "application/octet-stream";
  const ext = mime === "image/jpeg" ? "jpg" : (file.name.split(".").pop() ?? "bin").toLowerCase().replace(/[^a-z0-9]/g, "");
  const path = `${row.kind}/${crypto.randomUUID()}.${ext}`;
  const up = await supabase.storage.from("resa").upload(path, body, { contentType: mime });
  if (up.error) throw up.error;
  const { error } = await supabase.from("resa_files").insert({ ...row, path, name: file.name, mime });
  if (error) { await supabase.storage.from("resa").remove([path]); throw error; }
  if (row.kind === "biljett") await saveOffline(path, body).catch(() => {});
}
async function saveOffline(path: string, blob: Blob) {
  const c = await caches.open(FILE_CACHE);
  await c.put(cacheKey(path), new Response(blob, { headers: { "Content-Type": blob.type } }));
}
/** Biljetter sparas i telefonen första gången, så att de går att visa utan täckning. */
export async function fileBlob(file: FileRow): Promise<Blob> {
  const hit = "caches" in window ? await caches.match(cacheKey(file.path)) : undefined;
  if (hit) return hit.blob();
  const { data, error } = await supabase.storage.from("resa").download(file.path);
  if (error) throw error;
  if (file.kind === "biljett" && "caches" in window) await saveOffline(file.path, data).catch(() => {});
  return data;
}
export async function removeFiles(files: FileRow[]) {
  if (!files.length) return;
  await supabase.storage.from("resa").remove(files.map((f) => f.path));
  const { error } = await supabase.from("resa_files").delete().in("id", files.map((f) => f.id));
  if (error) throw error;
}
export const useFileUrl = (file: FileRow) =>
  useQuery({
    queryKey: ["resa-url", file.path], staleTime: 50 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from("resa").createSignedUrl(file.path, 3600);
      if (error) throw error;
      return data.signedUrl;
    },
  });

/* ---------- Öppna tjänster ---------- */
export const FALLBACK_RATES: Record<string, number> = { SEK: 1, EUR: 11, CHF: 11.8, DKK: 1.48 };
export const useRates = () =>
  useQuery({
    queryKey: ["resa", "rates"], staleTime: 12 * 3600_000,
    queryFn: async () => {
      const r = await fetch("https://api.frankfurter.dev/v1/latest?base=SEK&symbols=EUR,CHF,DKK,HUF,CZK");
      if (!r.ok) throw new Error("kurser");
      const { rates } = (await r.json()) as { rates: Record<string, number> };
      return { SEK: 1, ...Object.fromEntries(Object.entries(rates).map(([k, v]) => [k, 1 / v])) } as Record<string, number>;
    },
  });

export type Geo = { name: string; country: string; lat: number; lon: number; region: string };
export async function geocode(q: string): Promise<Geo[]> {
  const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?count=6&language=sv&name=${encodeURIComponent(q)}`);
  if (!r.ok) throw new Error("sök");
  const { results = [] } = (await r.json()) as { results?: { name: string; country?: string; admin1?: string; latitude: number; longitude: number }[] };
  return results.map((x) => ({ name: x.name, country: x.country ?? "", region: x.admin1 ?? "", lat: x.latitude, lon: x.longitude }));
}

export type DayWeather = { date: string; max: number; min: number; rain: number };
export const useForecast = (lat: number, lon: number, enabled: boolean) =>
  useQuery({
    queryKey: ["resa", "weather", lat, lon], enabled, staleTime: 3600_000,
    queryFn: async (): Promise<DayWeather[]> => {
      const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&forecast_days=16&timezone=auto`);
      if (!r.ok) throw new Error("väder");
      const { daily: d } = (await r.json()) as { daily: Record<string, (string | number)[]> };
      return d["time"]!.map((t, i) => ({ date: String(t), max: Number(d["temperature_2m_max"]![i]), min: Number(d["temperature_2m_min"]![i]), rain: Number(d["precipitation_sum"]![i]) }));
    },
  });
