import { useState } from "react";
import { Trash2 } from "lucide-react";
import type { Person } from "@/lib/hemma";
import { costOf, RESERVATION_SEK } from "./catalog";
import { db, FALLBACK_RATES, useRates, useTable } from "./data";
import { balance, HOME } from "./plan";
import { useTrip } from "./useTrip";
import { card, Field, ghost, kr, long, primary, Sheet, todayIso } from "./ui";

const CATS = ["Mat", "Boende", "Tåg", "Nöje", "Shopping", "Övrigt"];
const num = (s: string) => Number(s.replace(/\s/g, "").replace(",", "."));

export function Budget({ person }: { person: Person }) {
  const { settings, stops, pass, length, save } = useTrip();
  const expenses = useTable("resa_expenses").data ?? [];
  const live = useRates().data;
  const rates: Record<string, number> = { ...FALLBACK_RATES, ...live };
  const [adding, setAdding] = useState(false);
  const [goal, setGoal] = useState(false);

  const abroad = stops.filter((s) => !HOME.has(s.name));
  const stay = abroad.reduce((n, s) => n + (s.nights ? (s.stay.cost ?? s.nights * costOf(s.country).sov) : 0), 0);
  const food = abroad.reduce((n, s) => n + s.nights * costOf(s.country).dag, 0) + Math.max(0, length - abroad.reduce((n, s) => n + s.nights, 0)) * 900;
  const seats = stops.reduce((n, s) => n + (s.leg.cost ?? (s.leg.reservation ? (s.leg.overnight ? RESERVATION_SEK.natt : RESERVATION_SEK.dag) : 0)), 0);
  const passes = pass.eur * 2 * rates["EUR"]!;
  const rows = [["Interrailkort, två stycken", passes], ["Nattåg och platsbiljetter", seats], ["Boende", stay], ["Mat och nöjen", food]] as const;
  const total = rows.reduce((n, [, v]) => n + v, 0);
  const spent = expenses.reduce((n, e) => n + Number(e.sek), 0);
  const debt = balance(expenses);
  const budget = Number(settings.budget_sek);

  return (
    <div className="space-y-5">
      <header><h1 className="text-3xl">Pengar</h1></header>
      <section className={card}>
        <div className="flex items-baseline justify-between"><h2 className="text-xl">Resan kostar ungefär</h2></div>
        <p className="text-4xl font-semibold tabular-nums" style={{ fontFamily: "Familjen Grotesk, Inter, sans-serif" }}>{kr(Math.round(total / 500) * 500)}</p>
        <dl className="mt-3">{rows.map(([k, v]) => <div key={k} className="flex justify-between gap-3 py-1"><dt className="text-muted-foreground">{k}</dt><dd className="tabular-nums">{kr(Math.round(v / 100) * 100)}</dd></div>)}</dl>
        <p className="mt-2 text-sm text-muted-foreground">För er båda. En grov uppskattning som blir bättre när ni fyller i riktiga priser. Korten räknas till ordinarie ungdomspris, {pass.label.toLowerCase()}.</p>
      </section>
      <section className={card}>
        <div className="flex items-center justify-between gap-3"><div><h2 className="text-xl">Utlagt {kr(spent)}</h2><p className={spent > budget ? "text-destructive" : "text-muted-foreground"}>{spent > budget ? `${kr(spent - budget)} över budget` : `${kr(budget - spent)} kvar av ${kr(budget)}`}</p></div><button type="button" className={ghost} onClick={() => setGoal(true)}>Ändra</button></div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, (spent / (budget || 1)) * 100)}%` }} /></div>
        <p className="mt-2">{Math.abs(debt) < 1 ? "Ni är jämna." : debt > 0 ? `Elvira är skyldig Hannes ${kr(debt)}.` : `Hannes är skyldig Elvira ${kr(-debt)}.`}</p>
      </section>
      <button type="button" className={`${primary} w-full`} onClick={() => setAdding(true)}>Lägg till utgift</button>
      <ul>{expenses.map((e) => <li key={e.id} className="flex items-center gap-3 border-b border-border py-2"><span className="min-w-0 flex-1"><span className="block truncate font-medium">{e.text}</span><span className="block text-sm text-muted-foreground">{long(e.spent_on)}, {e.category.toLowerCase()}, {e.paid_by}</span></span><span className="text-right tabular-nums">{kr(Number(e.sek))}{e.currency !== "SEK" && <span className="block text-sm text-muted-foreground">{Number(e.amount).toLocaleString("sv-SE")} {e.currency}</span>}</span><button type="button" aria-label={`Ta bort ${e.text}`} className="grid size-11 place-items-center text-muted-foreground" onClick={() => { if (confirm(`Ta bort ${e.text}?`)) void save("resa_expenses", () => db.remove("resa_expenses", e.id)); }}><Trash2 className="size-4" /></button></li>)}</ul>
      {adding && <ExpenseSheet person={person} rates={rates} live={!!live} onClose={() => setAdding(false)} />}
      {goal && <Sheet title="Er budget" onClose={() => setGoal(false)}><form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); const v = num(String(new FormData(e.currentTarget).get("b"))); if (v >= 0 && (await save("resa_settings", () => db.update("resa_settings", 1, { budget_sek: v })))) setGoal(false); }}><Field label="Totalt för er båda, kr"><input name="b" inputMode="numeric" defaultValue={budget} /></Field><button className={`${primary} w-full`}>Spara budget</button></form></Sheet>}
    </div>
  );
}

function ExpenseSheet({ person, rates, live, onClose }: { person: Person; rates: Record<string, number>; live: boolean; onClose: () => void }) {
  const { save } = useTrip();
  const [f, setF] = useState({ text: "", amount: "", currency: "EUR", category: "Mat", paid_by: "Gemensamt" as string, spent_on: todayIso() });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const amount = num(f.amount);
  const valid = f.amount.trim() !== "" && Number.isFinite(amount) && amount > 0;
  const sek = valid ? amount * (rates[f.currency] ?? 1) : 0;
  return (
    <Sheet title="Ny utgift" onClose={onClose}>
      <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if (!valid) return; if (await save("resa_expenses", () => db.insert("resa_expenses", { ...f, text: f.text.trim() || f.category, amount, sek: Math.round(sek * 100) / 100 }))) onClose(); }}>
        <div className="grid grid-cols-[1fr_7rem] gap-3"><Field label="Belopp"><input inputMode="decimal" required value={f.amount} onChange={set("amount")} /></Field><Field label="Valuta"><select value={f.currency} onChange={set("currency")}>{Object.keys(rates).map((c) => <option key={c}>{c}</option>)}</select></Field></div>
        {f.currency !== "SEK" && valid && <p className="text-sm text-muted-foreground">Ungefär {kr(sek)}{!live && ", med en ungefärlig kurs"}.</p>}
        <Field label="Vad"><input value={f.text} onChange={set("text")} placeholder="Middag i Verona" /></Field>
        <div className="grid grid-cols-2 gap-3"><Field label="Kategori"><select value={f.category} onChange={set("category")}>{CATS.map((c) => <option key={c}>{c}</option>)}</select></Field><Field label="Betalades av"><select value={f.paid_by} onChange={set("paid_by")}><option value="Gemensamt">Gemensamma kontot</option><option value={person}>{person}</option><option value={person === "Hannes" ? "Elvira" : "Hannes"}>{person === "Hannes" ? "Elvira" : "Hannes"}</option></select></Field></div>
        <Field label="Datum"><input type="date" required value={f.spent_on} onChange={set("spent_on")} /></Field>
        <button className={`${primary} w-full`} disabled={!valid}>Spara utgift</button>
      </form>
    </Sheet>
  );
}
