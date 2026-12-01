import { requireMember } from "./_auth.js";
import { geminiJson } from "./_gemini.js";

const json = (response, status, body) => response.status(status).json(body);

const CATEGORIES = ["kvitto", "forsakring", "garanti", "kontrakt", "ovrigt"];

const RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    category: { type: "string", enum: CATEGORIES },
    title: { type: "string" },
    document_date: { type: "string", nullable: true },
    amount: { type: "number", nullable: true },
    issuer: { type: "string", nullable: true },
    summary: { type: "string" },
    expires_on: { type: "string", nullable: true },
  },
  required: ["category", "title", "summary"],
};

const PROMPT = `Du tittar på ett foto eller en PDF av ett dokument som hör hemma i ett svenskt hushålls arkiv (kvitton, försäkringsbrev, garantibevis, kontrakt eller övrigt).

Läs dokumentet och svara ENDAST med ett JSON-objekt enligt schemat:
- category: en av "kvitto", "forsakring", "garanti", "kontrakt", "ovrigt" — välj det som passar bäst.
- title: en kort svensk titel (max ~6 ord), t.ex. "ICA Kvantum" eller "Hemförsäkring Folksol".
- document_date: datumet på dokumentet i formatet YYYY-MM-DD, eller null om inget hittas.
- amount: totalbelopp i kronor som ett tal (utan "kr" eller mellanslag), eller null om dokumentet inte har ett belopp.
- issuer: butik, företag eller avsändare, eller null.
- summary: en kort mening (max ~15 ord) som sammanfattar vad dokumentet är.
- expires_on: för garanti, försäkring eller kontrakt – datumet då det går ut eller måste förnyas (YYYY-MM-DD). Räkna ut det om dokumentet anger en giltighetstid, t.ex. "3 års garanti" från inköpsdatum. Annars null.

Om det är ett kvitto, sätt category till "kvitto" och amount till totalsumman. Gissa aldrig vilt — sätt null när du är osäker.`;

function callGemini(base64, mimeType, fileType) {
  return geminiJson(
    [
      { type: "text", text: PROMPT },
      { type: fileType === "pdf" ? "document" : "image", data: base64, mime_type: mimeType },
    ],
    RESPONSE_SCHEMA,
  );
}

export default async function handler(request, response) {
  if (request.method !== "POST") return json(response, 405, { error: "Method not allowed" });

  const { id, storagePath, mimeType, fileType } = request.body ?? {};
  if (!id || !storagePath || !mimeType) {
    return json(response, 400, { error: "id, storagePath och mimeType krävs" });
  }

  const member = await requireMember(request, response);
  if (!member) return;
  const { supabase } = member;

  try {
    const { data: file, error: downloadError } = await supabase.storage
      .from("documents")
      .download(storagePath);
    if (downloadError) throw downloadError;

    const buffer = Buffer.from(await file.arrayBuffer());
    const base64 = buffer.toString("base64");

    const extracted = await callGemini(base64, mimeType, fileType);

    const { error: updateError } = await supabase
      .from("documents")
      .update({
        ai_status: "done",
        ai_error: null,
        category: extracted.category ?? "ovrigt",
        title: extracted.title ?? null,
        document_date: extracted.document_date ?? null,
        amount: extracted.amount ?? null,
        issuer: extracted.issuer ?? null,
        summary: extracted.summary ?? null,
        expires_on: /^\d{4}-\d{2}-\d{2}$/.test(extracted.expires_on ?? "") ? extracted.expires_on : null,
        raw_ai: extracted,
      })
      .eq("id", id);
    if (updateError) throw updateError;

    return json(response, 200, { ok: true, extracted });
  } catch (error) {
    console.error("Kunde inte tolka dokumentet", error);
    await supabase
      .from("documents")
      .update({ ai_status: "failed", ai_error: String(error?.message ?? error).slice(0, 1000) })
      .eq("id", id);
    return json(response, 502, { error: "Kunde inte tolka dokumentet" });
  }
}
