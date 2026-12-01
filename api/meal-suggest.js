import { requireMember } from "./_auth.js";
import { geminiJson } from "./_gemini.js";

const DAYS = ["måndag", "tisdag", "onsdag", "torsdag", "fredag", "lördag", "söndag"];

const SCHEMA = {
  type: "object",
  properties: {
    suggestions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          day: { type: "string", enum: DAYS },
          dish: { type: "string" },
          is_new: { type: "boolean" },
        },
        required: ["day", "dish"],
      },
    },
  },
  required: ["suggestions"],
};

const clean = (list, max) =>
  Array.isArray(list) ? list.map((x) => String(x).trim()).filter(Boolean).slice(0, max) : [];

const prompt = ({ emptyDays, planned, favorites, recent }) => `Du planerar middagar åt ett svenskt hushåll med två vuxna.

Föreslå EN middag för var och en av dessa dagar: ${emptyDays.join(", ")}.

Redan planerat den här veckan:
${planned.length ? planned.map((p) => `- ${p}`).join("\n") : "- inget"}

Hushållets sparade favoriträtter (välj helst härifrån):
${favorites.map((f) => `- ${f}`).join("\n") || "- (inga sparade)"}

Ätit de senaste veckorna (undvik att upprepa dessa):
${recent.map((r) => `- ${r}`).join("\n") || "- (inget)"}

Regler:
- Minst två tredjedelar av förslagen ska vara rätter från favoritlistan, skrivna exakt som där.
- Högst en ny rätt som inte finns i listan; markera den med is_new = true.
- Variera mellan kött, kyckling, fisk och vegetariskt, och upprepa inte samma rätt.
- Enklare rätter på vardagar (måndag–torsdag), gärna något lite roligare fredag–söndag.
Svara ENDAST med JSON enligt schemat.`;

export default async function handler(request, response) {
  if (request.method !== "POST") return response.status(405).json({ error: "Method not allowed" });
  if (!(await requireMember(request, response))) return;

  const body = request.body ?? {};
  const emptyDays = clean(body.emptyDays, 7).filter((d) => DAYS.includes(d));
  if (!emptyDays.length) return response.status(400).json({ error: "Alla dagar är redan planerade" });

  const input = {
    emptyDays,
    planned: clean(body.planned, 7),
    favorites: clean(body.favorites, 150),
    recent: clean(body.recent, 30),
  };

  try {
    const result = await geminiJson([{ type: "text", text: prompt(input) }], SCHEMA);
    const seen = new Set();
    const suggestions = (result.suggestions ?? [])
      .filter((s) => s && emptyDays.includes(s.day) && typeof s.dish === "string" && s.dish.trim())
      .filter((s) => (seen.has(s.day) ? false : seen.add(s.day)))
      .map((s) => ({ day: s.day, dish: s.dish.trim().slice(0, 80), isNew: Boolean(s.is_new) }));
    return response.status(200).json({ suggestions });
  } catch (error) {
    console.error("meal-suggest failed", error);
    return response.status(502).json({ error: "Kunde inte ta fram förslag just nu" });
  }
}
