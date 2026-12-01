import { supabase } from "@/integrations/supabase";
import type { Person } from "./hemma";
import { authFetch } from "./person-context";

export type DocumentCategory = "kvitto" | "forsakring" | "garanti" | "kontrakt" | "ovrigt";

export const CATEGORY_LABELS: Record<DocumentCategory, string> = {
  kvitto: "Kvitto",
  forsakring: "Försäkring",
  garanti: "Garanti",
  kontrakt: "Kontrakt",
  ovrigt: "Övrigt",
};

export type DocumentRow = {
  id: string;
  storage_path: string;
  file_type: "image" | "pdf";
  original_filename: string | null;
  uploaded_by: string | null;
  category: DocumentCategory;
  title: string | null;
  document_date: string | null;
  amount: number | null;
  issuer: string | null;
  summary: string | null;
  ai_status: "pending" | "done" | "failed";
  ai_error: string | null;
  expires_on: string | null;
  created_at: string;
};

export async function updateDocument(id: string, patch: Partial<Pick<DocumentRow, "expires_on">>) {
  const { error } = await supabase
    .from("documents")
    .update({ ...patch, expiry_notified_at: null })
    .eq("id", id);
  if (error) throw error;
}

export type MonthSpend = { month: string; label: string; total: number; byPerson: Record<string, number> };

/** Summerar belopp per månad (dokumentets datum, annars uppladdningsdatum) för de senaste månaderna. */
export function monthlySpend(docs: DocumentRow[], months = 6, now = new Date()): MonthSpend[] {
  const result: MonthSpend[] = [];
  for (let i = months - 1; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    result.push({ month, label: d.toLocaleDateString("sv-SE", { month: "short" }), total: 0, byPerson: {} });
  }
  for (const doc of docs) {
    if (doc.amount === null || doc.category !== "kvitto") continue;
    const month = (doc.document_date ?? doc.created_at).slice(0, 7);
    const bucket = result.find((r) => r.month === month);
    if (!bucket) continue;
    bucket.total += doc.amount;
    const who = doc.uploaded_by ?? "Okänd";
    bucket.byPerson[who] = (bucket.byPerson[who] ?? 0) + doc.amount;
  }
  return result;
}

export async function fetchDocuments(): Promise<DocumentRow[]> {
  const { data, error } = await supabase
    .from("documents")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as DocumentRow[];
}

function extForMime(mimeType: string) {
  if (mimeType === "application/pdf") return "pdf";
  if (mimeType === "image/png") return "png";
  return "jpg";
}

export async function uploadDocument(file: File, uploadedBy: Person): Promise<void> {
  const fileType: "image" | "pdf" = file.type === "application/pdf" ? "pdf" : "image";
  const storagePath = `${crypto.randomUUID()}.${extForMime(file.type)}`;

  const { error: uploadError } = await supabase.storage
    .from("documents")
    .upload(storagePath, file, { contentType: file.type });
  if (uploadError) throw uploadError;

  const { data, error: insertError } = await supabase
    .from("documents")
    .insert({
      storage_path: storagePath,
      file_type: fileType,
      original_filename: file.name,
      uploaded_by: uploadedBy,
      ai_status: "pending",
    })
    .select("id")
    .single();
  if (insertError) throw insertError;

  // Fire-and-forget: let the serverless function read the file back and
  // extract structured data. The row already exists so the UI can show a
  // "tolkar..." state immediately regardless of how this call goes.
  void authFetch("/api/parse-document", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id: data.id, storagePath, mimeType: file.type, fileType }),
  }).catch(() => {
    /* surfaced via ai_status staying "pending"/"failed" on refetch */
  });
}

function mimeForPath(storagePath: string) {
  if (storagePath.endsWith(".pdf")) return "application/pdf";
  if (storagePath.endsWith(".png")) return "image/png";
  return "image/jpeg";
}

/** Startar om AI-tolkningen för ett dokument där den misslyckades eller fastnade. */
export async function retryParse(doc: Pick<DocumentRow, "id" | "storage_path" | "file_type">) {
  const { error } = await supabase
    .from("documents")
    .update({ ai_status: "pending", ai_error: null })
    .eq("id", doc.id);
  if (error) throw error;
  const res = await authFetch("/api/parse-document", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      id: doc.id,
      storagePath: doc.storage_path,
      mimeType: mimeForPath(doc.storage_path),
      fileType: doc.file_type,
    }),
  });
  if (!res.ok) throw new Error("Tolkningen misslyckades igen");
}

export async function getDocumentUrl(storagePath: string): Promise<string> {
  const { data, error } = await supabase.storage
    .from("documents")
    .createSignedUrl(storagePath, 60 * 10);
  if (error) throw error;
  return data.signedUrl;
}

export async function deleteDocument(doc: Pick<DocumentRow, "id" | "storage_path">) {
  await supabase.storage.from("documents").remove([doc.storage_path]);
  const { error } = await supabase.from("documents").delete().eq("id", doc.id);
  if (error) throw error;
}

export function formatAmount(amount: number | null) {
  if (amount === null) return null;
  return new Intl.NumberFormat("sv-SE", { style: "currency", currency: "SEK", maximumFractionDigits: 0 }).format(
    amount,
  );
}

export function formatDocDate(date: string | null) {
  if (!date) return null;
  return new Date(`${date}T12:00:00`).toLocaleDateString("sv-SE", { day: "numeric", month: "short", year: "numeric" });
}
