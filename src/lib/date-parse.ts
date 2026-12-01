/** Tolkning av svenska tidsuttryck för uppgifter, t.ex. "Ring tandläkaren imorgon 9". */

const WEEKDAYS = ["söndag", "måndag", "tisdag", "onsdag", "torsdag", "fredag", "lördag"];

export type QuickDeadline = "idag" | "imorgon" | "helgen" | "nastavecka";

export const QUICK_DEADLINES: { key: QuickDeadline; label: string }[] = [
  { key: "idag", label: "Idag" },
  { key: "imorgon", label: "Imorgon" },
  { key: "helgen", label: "Helgen" },
  { key: "nastavecka", label: "Nästa vecka" },
];

function at(base: Date, days: number, hour: number, minute = 0) {
  const d = new Date(base);
  d.setDate(d.getDate() + days);
  d.setHours(hour, minute, 0, 0);
  return d;
}

/** Nästa förekomst av veckodagen (0 = söndag). Idag räknas om tiden inte passerat. */
function nextWeekday(now: Date, weekday: number, hour: number, minute = 0) {
  let days = (weekday - now.getDay() + 7) % 7;
  if (days === 0 && at(now, 0, hour, minute) <= now) days = 7;
  return at(now, days, hour, minute);
}

export function quickDeadline(kind: QuickDeadline, now = new Date()): Date {
  switch (kind) {
    case "idag": {
      const evening = at(now, 0, 18);
      if (evening > now) return evening;
      // Sent på kvällen: om en timme, avrundat till hel kvart.
      const soon = new Date(now.getTime() + 60 * 60_000);
      soon.setMinutes(Math.ceil(soon.getMinutes() / 15) * 15, 0, 0);
      return soon;
    }
    case "imorgon":
      return at(now, 1, 9);
    case "helgen":
      if (now.getDay() === 0) return at(now, 0, 18) > now ? at(now, 0, 18) : at(now, 6, 10);
      return nextWeekday(now, 6, 10);
    case "nastavecka":
      return at(now, ((8 - now.getDay()) % 7) || 7, 9);
  }
}

const TIME = String.raw`(?:(?:kl\.?|klockan)\s*)?(\d{1,2})(?:[:.](\d{2}))?`;
const DAY = String.raw`(idag|i dag|ikväll|i kväll|imorgon|i morgon|övermorgon|i övermorgon|nästa vecka|i helgen|${WEEKDAYS.join("|")})`;

// "<dag> [tid]" eller "kl <tid>" i slutet av texten, med valfritt "på"/"till"/"senast" före.
const DAY_THEN_TIME = new RegExp(String.raw`\s+(?:på\s+|till\s+|senast\s+)?${DAY}(?:\s+${TIME})?\s*$`, "i");
const TIME_THEN_DAY = new RegExp(String.raw`\s+(?:kl\.?|klockan)\s*(\d{1,2})(?:[:.](\d{2}))?\s+(?:på\s+)?${DAY}\s*$`, "i");
const ONLY_TIME = new RegExp(String.raw`\s+(?:senast\s+)?(?:kl\.?|klockan)\s*(\d{1,2})(?:[:.](\d{2}))?\s*$`, "i");

function validTime(h?: string, m?: string) {
  if (h === undefined) return null;
  const hour = Number(h);
  const minute = m === undefined ? 0 : Number(m);
  if (hour > 23 || minute > 59) return null;
  return { hour, minute };
}

function resolveDay(word: string, time: { hour: number; minute: number } | null, now: Date): Date {
  const w = word.toLowerCase().replace(/\s+/g, " ");
  const t = (hour: number, minute = 0) => time ?? { hour, minute };
  if (w === "idag" || w === "i dag") {
    if (!time) return quickDeadline("idag", now);
    return at(now, 0, time.hour, time.minute);
  }
  if (w === "ikväll" || w === "i kväll") {
    const x = t(19);
    return at(now, 0, x.hour < 12 ? x.hour + 12 : x.hour, x.minute);
  }
  if (w === "imorgon" || w === "i morgon") return at(now, 1, t(9).hour, t(9).minute);
  if (w === "övermorgon" || w === "i övermorgon") return at(now, 2, t(9).hour, t(9).minute);
  if (w === "nästa vecka") {
    const monday = quickDeadline("nastavecka", now);
    return time ? at(monday, 0, time.hour, time.minute) : monday;
  }
  if (w === "i helgen") {
    const sat = quickDeadline("helgen", now);
    return time ? at(sat, 0, time.hour, time.minute) : sat;
  }
  const weekday = WEEKDAYS.indexOf(w);
  return nextWeekday(now, weekday, t(9).hour, t(9).minute);
}

export type ParsedTask = { text: string; deadline: Date | null; phrase: string | null };

export function parseTaskText(input: string, now = new Date()): ParsedTask {
  const text = input.trim();

  let m = TIME_THEN_DAY.exec(text);
  if (m) {
    const time = validTime(m[1], m[2]);
    if (time) {
      return { text: text.slice(0, m.index).trim(), deadline: resolveDay(m[3] ?? "", time, now), phrase: m[0].trim() };
    }
  }

  m = DAY_THEN_TIME.exec(text);
  if (m) {
    const time = m[2] === undefined ? null : validTime(m[2], m[3]);
    if (m[2] === undefined || time) {
      const rest = text.slice(0, m.index).trim();
      if (rest) return { text: rest, deadline: resolveDay(m[1] ?? "", time, now), phrase: m[0].trim() };
    }
  }

  m = ONLY_TIME.exec(text);
  if (m) {
    const time = validTime(m[1], m[2]);
    const rest = text.slice(0, m.index).trim();
    if (time && rest) {
      let d = at(now, 0, time.hour, time.minute);
      if (d <= now) d = at(now, 1, time.hour, time.minute);
      return { text: rest, deadline: d, phrase: m[0].trim() };
    }
  }

  return { text, deadline: null, phrase: null };
}

export type RepeatInterval = "day" | "week" | "2weeks" | "month";

export const REPEAT_OPTIONS: { value: RepeatInterval | ""; label: string }[] = [
  { value: "", label: "Upprepas inte" },
  { value: "day", label: "Varje dag" },
  { value: "week", label: "Varje vecka" },
  { value: "2weeks", label: "Varannan vecka" },
  { value: "month", label: "Varje månad" },
];

function step(date: Date, interval: RepeatInterval) {
  const d = new Date(date);
  if (interval === "day") d.setDate(d.getDate() + 1);
  else if (interval === "week") d.setDate(d.getDate() + 7);
  else if (interval === "2weeks") d.setDate(d.getDate() + 14);
  else {
    // Månadssteg som stannar på sista dagen i korta månader (31 jan -> 28 feb).
    const day = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + 1);
    d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  }
  return d;
}

/** Nästa deadline efter att en återkommande uppgift klarats: minst ett steg fram och efter nu. */
export function nextOccurrence(deadline: Date | null, interval: RepeatInterval, now = new Date()): Date {
  let next = step(deadline ?? now, interval);
  while (next <= now) next = step(next, interval);
  return next;
}
