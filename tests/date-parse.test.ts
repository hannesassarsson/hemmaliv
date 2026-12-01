import { test } from "node:test";
import assert from "node:assert/strict";

import { nextOccurrence, parseTaskText, quickDeadline, type QuickDeadline } from "../src/lib/date-parse.ts";
// tisdag 1 dec 2026 14:30 lokal tid
const now = new Date(2026, 11, 1, 14, 30);
const f = (d: Date | null) => d ? `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")} ${String(d.getHours()).padStart(2,"0")}:${String(d.getMinutes()).padStart(2,"0")}` : "null";
const cases: [string, string, string][] = [
  ["Ring tandläkaren imorgon 9", "Ring tandläkaren", "2026-12-02 09:00"],
  ["Ring tandläkaren imorgon kl 9:30", "Ring tandläkaren", "2026-12-02 09:30"],
  ["Betala hyran på fredag", "Betala hyran", "2026-12-04 09:00"],
  ["Städa i helgen", "Städa", "2026-12-05 10:00"],
  ["Handla present nästa vecka", "Handla present", "2026-12-07 09:00"],
  ["Laga mat ikväll", "Laga mat", "2026-12-01 19:00"],
  ["Ring mamma kl 15", "Ring mamma", "2026-12-01 15:00"],
  ["Ring mamma kl 10", "Ring mamma", "2026-12-02 10:00"],
  ["Skicka mejl idag", "Skicka mejl", "2026-12-01 18:00"],
  ["Möte kl 13 på torsdag", "Möte", "2026-12-03 13:00"],
  ["Tvätta tisdag", "Tvätta", "2026-12-08 09:00"],
  ["Köp 2 mjölk", "Köp 2 mjölk", "null"],
  ["Måndag", "Måndag", "null"],
  ["Pant 25 kr", "Pant 25 kr", "null"],
  ["Boka tid övermorgon 14.15", "Boka tid", "2026-12-03 14:15"],
];
for (const [input, text, deadline] of cases) {
  test(`tolkar "${input}"`, () => {
    const r = parseTaskText(input, now);
    assert.equal(r.text, text);
    assert.equal(f(r.deadline), deadline);
  });
}

const quick: [QuickDeadline, string][] = [
  ["idag", "2026-12-01 18:00"],
  ["imorgon", "2026-12-02 09:00"],
  ["helgen", "2026-12-05 10:00"],
  ["nastavecka", "2026-12-07 09:00"],
];
for (const [kind, expected] of quick) {
  test(`snabbval ${kind}`, () => assert.equal(f(quickDeadline(kind, now)), expected));
}

test("idag efter kl 18 blir om en timme", () => {
  assert.equal(f(quickDeadline("idag", new Date(2026, 11, 1, 21, 5))), "2026-12-01 22:15");
});

test("återkommande varje vecka flyttar en vecka från deadline", () => {
  assert.equal(f(nextOccurrence(new Date(2026, 11, 6, 10, 0), "week", now)), "2026-12-13 10:00");
});

test("återkommande som missats hoppar fram förbi nu", () => {
  assert.equal(f(nextOccurrence(new Date(2026, 10, 1, 9, 0), "week", now)), "2026-12-06 09:00");
});

test("varje månad från 31 januari blir sista februari", () => {
  assert.equal(f(nextOccurrence(new Date(2027, 0, 31, 9, 0), "month", new Date(2027, 0, 31, 10, 0))), "2027-02-28 09:00");
});

test("utan deadline räknas från nu", () => {
  assert.equal(f(nextOccurrence(null, "day", now)), "2026-12-02 14:30");
});
