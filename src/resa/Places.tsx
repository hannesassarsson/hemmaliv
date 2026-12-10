import { useState } from "react";
import { Check, Search } from "lucide-react";
import { toast } from "sonner";
import type { Person } from "@/lib/hemma";
import { PLACES, type Place } from "./catalog";
import { db, geocode, useTable, type Geo } from "./data";
import { insertBest } from "./plan";
import { useTrip } from "./useTrip";
import { btn, card, ghost, primary } from "./ui";

const CHOICES = [[2, "Ja"], [1, "Kanske"], [0, "Nej"]] as const;

export function Places({ person }: { person: Person }) {
  const { raw, setRoute, save } = useTrip();
  const votes = useTable("resa_votes").data ?? [];
  const custom = useTable("resa_places").data ?? [];
  const other: Person = person === "Hannes" ? "Elvira" : "Hannes";
  const all: Place[] = [...custom.map((c) => ({ key: c.id, name: c.name, country: c.country, lat: c.lat, lon: c.lon, nights: 2, text: `Tillagt av ${c.added_by ?? "er"}.` })), ...PLACES];
  const voteOf = (key: string, p: Person) => votes.find((v) => v.place === key && v.person === p)?.vote;
  const inRoute = (p: Place) => raw.some((s) => s.name === p.name);
  const matches = all.filter((p) => !inRoute(p) && voteOf(p.key, person) === 2 && voteOf(p.key, other) === 2);
  const left = all.filter((p) => voteOf(p.key, person) === undefined);
  const done = all.filter((p) => voteOf(p.key, person) !== undefined && !matches.includes(p));
  const add = (p: Place) => setRoute(insertBest(raw, { name: p.name, country: p.country, lat: p.lat, lon: p.lon, nights: p.nights, note: "", leg: { mode: "tåg" }, stay: {} }), `${p.name} inlagt i rutten`);
  const vote = (p: Place, v: 0 | 1 | 2) => save("resa_votes", () => (voteOf(p.key, person) === v ? db.unvote(p.key, person) : db.vote({ place: p.key, person, vote: v })));

  const row = (p: Place) => {
    const mine = voteOf(p.key, person);
    const theirs = voteOf(p.key, other);
    return (
      <article key={p.key} className={card}>
        <div className="flex items-baseline justify-between gap-3"><h3 className="text-xl">{p.name}</h3><span className="text-sm text-muted-foreground">{p.country}</span></div>
        <p className="mt-1 text-muted-foreground">{p.text}</p>
        <div className="mt-3 flex gap-2" role="group" aria-label={`Din röst på ${p.name}`}>{CHOICES.map(([v, label]) => <button key={v} type="button" aria-pressed={mine === v} onClick={() => void vote(p, v)} className={`${btn} flex-1 px-2 ${mine === v ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground"}`}>{label}</button>)}</div>
        {mine !== undefined && <div className="mt-2 flex min-h-11 items-center justify-between gap-2 text-sm"><span className="text-muted-foreground">{theirs === undefined ? `${other} har inte röstat` : `${other}: ${CHOICES.find(([v]) => v === theirs)![1].toLowerCase()}`}</span>{inRoute(p) ? <span className="flex items-center gap-1"><Check className="size-4" />I rutten</span> : mine > 0 && <button type="button" className="min-h-11 font-medium text-primary" onClick={() => void add(p)}>Lägg i rutten</button>}</div>}
      </article>
    );
  };

  return (
    <div className="space-y-6">
      <header><h1 className="text-3xl">Vart vill ni?</h1><p className="mt-1 text-muted-foreground">Rösta var för sig. Vill båda åka dit hamnar stället överst.</p></header>
      {matches.length > 0 && <section className="space-y-2"><h2 className="text-xl">Ni vill båda</h2>{matches.map((p) => <div key={p.key} className="flex items-center justify-between gap-3 rounded-2xl bg-accent p-4 text-accent-foreground"><span className="font-medium">{p.name}</span><button type="button" className={primary} onClick={() => void add(p)}>Lägg i rutten</button></div>)}</section>}
      <FindPlace onAdd={async (g) => { if (await save("resa_places", () => db.insert("resa_places", { name: g.name, country: g.country, lat: g.lat, lon: g.lon, added_by: person }))) toast.success(`${g.name} tillagt`); }} />
      {left.length > 0 && <section className="space-y-3"><h2 className="text-xl">Kvar att rösta på, {left.length}</h2>{left.map(row)}</section>}
      {done.length > 0 && <section className="space-y-3"><h2 className="text-xl">Du har röstat</h2>{done.map(row)}</section>}
    </div>
  );
}

function FindPlace({ onAdd }: { onAdd: (g: Geo) => Promise<void> }) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Geo[] | null>(null);
  return (
    <section className="space-y-2">
      <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (q.trim().length < 2) return; try { setHits(await geocode(q.trim())); } catch { toast.error("Sökningen fungerade inte. Försök igen."); } }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Sök en annan stad" aria-label="Sök en annan stad" /><button className={ghost} aria-label="Sök"><Search className="size-4" /></button>
      </form>
      {hits?.length === 0 && <p className="text-sm text-muted-foreground">Ingen träff. Prova stadens namn på engelska.</p>}
      {hits?.map((g) => <button key={`${g.lat}${g.lon}`} type="button" className={`${ghost} w-full justify-between`} onClick={async () => { await onAdd(g); setHits(null); setQ(""); }}><span>{g.name}</span><span className="truncate text-sm text-muted-foreground">{[g.region, g.country].filter(Boolean).join(", ")}</span></button>)}
    </section>
  );
}
