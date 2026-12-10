import assert from "node:assert/strict";
import { test } from "node:test";
import { balance, findIssues, insertBest, passDays, refreshLegs, suggestPass, toIcs, withDates, type Stop } from "../src/resa/plan.ts";
import { PLACES, ROUTES } from "../src/resa/catalog.ts";

const route = (key: string) => ROUTES.find((r) => r.key === key)!.stops.map((s, i) => ({ ...s, id: String(i), sort: i })) as Stop[];

test("längd och resdagar stämmer för förslagen", () => {
  for (const [key, end, days] of [["kort", "2027-08-12", 6], ["lagom", "2027-08-16", 7], ["lang", "2027-08-22", 10]] as const) {
    const d = withDates(route(key), "2027-08-02");
    assert.equal(d.at(-1)!.arrive, end, key);
    assert.equal(passDays(d), days, key);
  }
});
test("byte av startdatum flyttar allt, även över månadsskifte och sommartid", () => {
  const d = withDates(route("lagom"), "2027-03-26");
  assert.equal(d[2]!.arrive, "2027-03-27");
  assert.equal(d.at(-1)!.arrive, "2027-04-09");
});
test("krock med tävlingen flaggas", () => {
  assert.ok(findIssues(withDates(route("lagom"), "2027-07-01")).some((i) => i.kind === "krock"));
  assert.ok(!findIssues(withDates(route("lagom"), "2027-08-02")).some((i) => i.kind === "krock"));
});
test("bokad resa som hamnar på annat datum flaggas", () => {
  const s = route("lagom");
  s[2]!.leg = { ...s[2]!.leg, booked: true, booked_date: "2027-08-02" };
  assert.ok(!findIssues(withDates(s, "2027-08-02")).some((i) => i.kind === "flyttad"));
  assert.ok(findIssues(withDates(s, "2027-08-03")).some((i) => i.kind === "flyttad"));
});
test("nya stopp hamnar på vettig plats", () => {
  const p = PLACES.find((x) => x.name === "Milano")!;
  const next = insertBest(route("lagom"), { ...p, nights: 1, note: "", leg: {}, stay: {} });
  const i = next.findIndex((s) => s.name === "Milano");
  assert.equal(next[i - 1]!.name, "Interlaken");
  assert.equal(next[i + 1]!.name, "Gardasjön");
  assert.ok(next[i + 1]!.leg.minutes! < 345);
});
test("bokade resor rörs inte när ordningen ändras", () => {
  const s = route("lagom");
  s[4]!.leg = { ...s[4]!.leg, booked: true, depart: "08:00" };
  const n = [...s]; [n[3], n[4]] = [n[4]!, n[3]!];
  assert.equal(refreshLegs(n, s)[3]!.leg.depart, "08:00");
});
test("kort, saldo och kalender", () => {
  assert.equal(suggestPass(7, 14).eur, 286);
  assert.equal(suggestPass(10, 20).eur, 335);
  assert.equal(balance([{ sek: 100, paid_by: "Hannes" }, { sek: 40, paid_by: "Elvira" }, { sek: 999, paid_by: "Gemensamt" }]), 30);
  const ics = toIcs(withDates(route("lagom"), "2027-08-02"));
  assert.equal(ics.match(/BEGIN:VEVENT/g)!.length, ics.match(/END:VEVENT/g)!.length);
});
