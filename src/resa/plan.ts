/** Ren logik för rutten: datum, resdagar, varningar. Inga beroenden så att den går att enhetstesta. */

export type LegMode = "tåg" | "buss" | "båt" | "flyg";
export type Leg = {
  mode?: LegMode;
  minutes?: number;
  overnight?: boolean;
  reservation?: boolean;
  depart?: string;
  arrive?: string;
  cost?: number;
  booked?: boolean;
  booked_date?: string;
  note?: string;
  url?: string;
};
export type Stay = { name?: string; address?: string; url?: string; cost?: number; booked?: boolean; booked_date?: string };
export type Stop = {
  id: string;
  sort: number;
  name: string;
  country: string;
  lat: number;
  lon: number;
  nights: number;
  note: string;
  leg: Leg;
  stay: Stay;
};
export type NewStop = Omit<Stop, "id" | "sort"> & { id?: string };
export type Dated<T = Stop> = T & { legDate: string; arrive: string; depart: string };

const DAY = 86_400_000;
const toUtc = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
export const addIso = (iso: string, days: number) => new Date(toUtc(iso) + days * DAY).toISOString().slice(0, 10);
export const diffDays = (from: string, to: string) => Math.round((toUtc(to) - toUtc(from)) / DAY);

/** Alla datum räknas från startdatumet, så att ett flyttat stopp flyttar resten av resan. */
export function withDates<T extends { nights: number; leg: Leg }>(stops: T[], start: string): Dated<T>[] {
  let cursor = start;
  return stops.map((stop, i) => {
    const legDate = cursor;
    const arrive = i > 0 && stop.leg.overnight ? addIso(legDate, 1) : legDate;
    const depart = addIso(arrive, stop.nights);
    cursor = depart;
    return { ...stop, legDate, arrive, depart };
  });
}

/** Interrailkortets resdagar: varje dag man kliver på minst ett tåg. */
export const passDays = (dated: Dated<{ leg: Leg }>[]) =>
  new Set(dated.slice(1).filter((s) => (s.leg.mode ?? "tåg") === "tåg").map((s) => s.legDate)).size;

export type Pass = { label: string; eur: number };
/** Ordinarie ungdomspris (12–27 år), 2 klass, december 2026. */
export function suggestPass(days: number, length: number): Pass {
  if (length <= 30 && days <= 4) return { label: "4 resdagar inom 1 månad", eur: 212 };
  if (length <= 30 && days <= 5) return { label: "5 resdagar inom 1 månad", eur: 239 };
  if (length <= 30 && days <= 7) return { label: "7 resdagar inom 1 månad", eur: 286 };
  if (days <= 10) return { label: "10 resdagar inom 2 månader", eur: 335 };
  if (length <= 15) return { label: "15 dagar i sträck", eur: 357 };
  if (days <= 15) return { label: "15 resdagar inom 2 månader", eur: 415 };
  return { label: "1 månad i sträck", eur: 522 };
}

type Point = { lat: number; lon: number };
export function km(a: Point, b: Point) {
  const r = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * r) / 2) ** 2 +
    Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
/** Grov gissning på restid med tåg, avrundad till kvart. */
export const guessMinutes = (a: Point, b: Point) => Math.max(15, Math.round((km(a, b) / 85) * 4 + 1) * 15);

/** Gissar om resan till varje stopp vars granne har ändrats. Bokade resor rörs inte. */
export function refreshLegs<T extends NewStop>(next: T[], before: NewStop[]): T[] {
  const prevName = new Map(before.map((s, i) => [s.id ?? s.name, before[i - 1]?.id ?? before[i - 1]?.name]));
  return next.map((s, i) => {
    const prev = next[i - 1];
    if (!prev) return { ...s, leg: {} };
    if (prevName.get(s.id ?? s.name) === (prev.id ?? prev.name) || s.leg.booked) return s;
    return { ...s, leg: { mode: "tåg" as const, minutes: guessMinutes(prev, s) } };
  });
}

/** Lägger in ett stopp där omvägen blir minst, men aldrig mitt i en nattresa eller bokad resa. */
export function insertBest(stops: NewStop[], stop: NewStop): NewStop[] {
  let best = -1;
  let cost = Infinity;
  for (let i = 1; i < stops.length; i++) {
    const a = stops[i - 1]!;
    const b = stops[i]!;
    if (b.leg.overnight || b.leg.booked) continue;
    const extra = km(a, stop) + km(stop, b) - km(a, b);
    if (extra < cost) { cost = extra; best = i; }
  }
  if (best < 0) best = Math.max(1, stops.length - 1);
  const next = [...stops.slice(0, best), stop, ...stops.slice(best)];
  return refreshLegs(next, stops);
}

export const HOME = new Set(["Malmö", "Ystad", "Malmö C", "Lund", "Köpenhamn"]);
export type Issue = { key: string; stopId?: string; kind: "boende" | "plats" | "flyttad" | "krock" | "hem"; text: string };

/** Datum som redan är upptagna. */
export const BLOCKED = [{ from: "2027-07-09", to: "2027-07-12", text: "IRONMAN 70.3 Jönköping 11 juli" }];

export function findIssues(dated: Dated[]): Issue[] {
  const out: Issue[] = [];
  const first = dated[0];
  const last = dated[dated.length - 1];
  if (!first || !last) return out;
  for (const b of BLOCKED)
    if (first.arrive <= b.to && last.depart >= b.from) out.push({ key: `krock-${b.from}`, kind: "krock", text: `Resan krockar med ${b.text}` });
  if (!HOME.has(last.name)) out.push({ key: "hem", kind: "hem", text: "Rutten slutar inte hemma" });
  dated.forEach((s, i) => {
    const prev = dated[i - 1];
    if (prev) {
      const leg = `${prev.name}–${s.name}`;
      if (s.leg.booked && s.leg.booked_date && s.leg.booked_date !== s.legDate)
        out.push({ key: `flytt-leg-${s.id}`, stopId: s.id, kind: "flyttad", text: `${leg} är bokad ett annat datum` });
      if (s.leg.reservation && !s.leg.booked) out.push({ key: `plats-${s.id}`, stopId: s.id, kind: "plats", text: `Boka plats ${leg}` });
    }
    if (s.stay.booked && s.stay.booked_date && s.stay.booked_date !== s.arrive)
      out.push({ key: `flytt-stay-${s.id}`, stopId: s.id, kind: "flyttad", text: `Boendet i ${s.name} är bokat ett annat datum` });
    if (s.nights > 0 && !s.stay.booked && !HOME.has(s.name))
      out.push({ key: `bo-${s.id}`, stopId: s.id, kind: "boende", text: `Boka boende i ${s.name}` });
  });
  const order = ["krock", "flyttad", "hem", "plats", "boende"];
  return out.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
}

/** Vem är skyldig vem, i kronor. Positivt = Elvira är skyldig Hannes. */
export const balance = (rows: { sek: number; paid_by: string }[]) =>
  rows.reduce((sum, r) => sum + (r.paid_by === "Hannes" ? Number(r.sek) / 2 : r.paid_by === "Elvira" ? -Number(r.sek) / 2 : 0), 0);

const esc = (s: string) => s.replace(/[\;,]/g, "\\$&").replace(/\n/g, "\\n");
export function toIcs(dated: Dated[]) {
  const day = (iso: string) => iso.replace(/-/g, "");
  const ev: string[] = [];
  const add = (uid: string, from: string, to: string, title: string, text: string) =>
    ev.push("BEGIN:VEVENT", `UID:${uid}@hemma-resa`, "DTSTAMP:20260101T000000Z", `DTSTART;VALUE=DATE:${day(from)}`, `DTEND;VALUE=DATE:${day(to)}`, `SUMMARY:${esc(title)}`, ...(text ? [`DESCRIPTION:${esc(text)}`] : []), "END:VEVENT");
  dated.forEach((s, i) => {
    const prev = dated[i - 1];
    if (prev) add(`leg-${s.id}`, s.legDate, addIso(s.legDate, 1), `${s.leg.overnight ? "Nattåg" : "Tåg"} ${prev.name}–${s.name}`, [s.leg.depart, s.leg.note].filter(Boolean).join(" "));
    if (s.nights > 0) add(`stop-${s.id}`, s.arrive, s.depart, s.name, [s.stay.name, s.stay.address, s.note].filter(Boolean).join("\n"));
  });
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Hemma//Resa//SV", ...ev, "END:VCALENDAR", ""].join("\r\n");
}
