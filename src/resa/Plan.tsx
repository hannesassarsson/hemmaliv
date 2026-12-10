import { lazy, Suspense, useState } from "react";
import { CalendarPlus, Moon, Ticket } from "lucide-react";
import { toast } from "sonner";
import { ROUTES } from "./catalog";
import { db, useForecast, useTable } from "./data";
import { diffDays, passDays, toIcs, withDates, type Dated } from "./plan";
import { StopSheet } from "./StopSheet";
import { useTrip } from "./useTrip";
import { btn, card, dur, Field, ghost, long, nätter, primary, Segments, Sheet, short, todayIso } from "./ui";

const TripMap = lazy(() => import("./TripMap"));

export function Plan() {
  const { settings, stops, length, days, pass, issues, save, setRoute } = useTrip();
  const [view, setView] = useState<"lista" | "karta">("lista");
  const [openId, setOpenId] = useState<string | null>(null);
  const [sheet, setSheet] = useState<"forslag" | "datum" | null>(null);
  const today = todayIso();
  const left = diffDays(today, settings.start_date);
  const end = stops[stops.length - 1]?.depart ?? settings.start_date;
  const open = stops.find((s) => s.id === openId);
  const nights = stops.filter((s) => s.nights > 0 || s.leg.overnight).length;
  const alarms = issues.filter((i) => i.kind === "krock" || i.kind === "flyttad" || i.kind === "hem");

  if (stops.length < 2)
    return <div className="space-y-4"><h1 className="text-3xl">Vart ska ni?</h1><p className="text-muted-foreground">Välj ett förslag att börja från. Allt går att ändra sedan.</p><Proposals onPick={(i) => void setRoute(ROUTES[i]!.stops, `${ROUTES[i]!.title} vald`)} start={settings.start_date} /></div>;

  return (
    <div className="space-y-5">
      <section>
        <h1 className="text-4xl leading-tight">{left > 0 ? `${left} dagar kvar` : end >= today ? `Dag ${1 - left} av ${length + 1}` : "Hemma igen"}</h1>
        <p className="mt-1 text-muted-foreground">{short(settings.start_date)} till {short(end)} · {length} dygn · {days} resdagar på Interrailkortet</p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button type="button" className={ghost} onClick={() => setSheet("datum")}>Byt datum</button>
          <button type="button" className={ghost} onClick={() => setSheet("forslag")}>Byt rutt</button>
        </div>
      </section>

      {left <= 0 && end >= today && <Today stops={stops} today={today} onOpen={setOpenId} />}
      {alarms.map((i) => <button key={i.key} type="button" onClick={() => i.stopId && setOpenId(i.stopId)} className="block w-full rounded-xl bg-honey px-4 py-3 text-left font-medium text-black">{i.text}</button>)}

      <Segments value={view} onChange={setView} options={[["lista", "Lista"], ["karta", "Karta"]]} />
      {view === "karta"
        ? <Suspense fallback={<div className="h-[60vh] rounded-2xl bg-muted" />}><TripMap stops={stops} onOpen={setOpenId} /></Suspense>
        : <ol className="relative">{stops.map((s, i) => <StopRow key={s.id} stop={s} prev={stops[i - 1]} last={i === stops.length - 1} today={today} onOpen={() => setOpenId(s.id)} />)}</ol>}

      <button type="button" className={`${ghost} w-full`} onClick={() => void shareIcs(stops)}><CalendarPlus className="size-4" />Lägg resan i kalendern</button>
      <p className="text-sm text-muted-foreground">Restiderna är ungefärliga. Sommarens tidtabeller är inte helt klara, så kolla varje tåg innan ni bokar. {nights > 0 && `Passar bäst: ${pass.label}.`}</p>

      {open && <StopSheet key={open.id} stop={open} onClose={() => setOpenId(null)} />}
      {sheet === "datum" && <DateSheet start={settings.start_date} onClose={() => setSheet(null)} onSave={async (start_date) => { if (await save("resa_settings", () => db.update("resa_settings", 1, { start_date }))) setSheet(null); }} />}
      {sheet === "forslag" && <Sheet title="Byt rutt" onClose={() => setSheet(null)}><p className="mb-4 text-muted-foreground">Förslaget ersätter hela rutten, även era bokningsuppgifter. Det går att ångra direkt efteråt.</p><Proposals start={settings.start_date} onPick={async (i) => { if (await setRoute(ROUTES[i]!.stops, `${ROUTES[i]!.title} vald`)) setSheet(null); }} /></Sheet>}
    </div>
  );
}

function StopRow({ stop: s, prev, last, today, onOpen }: { stop: Dated; prev: Dated | undefined; last: boolean; today: string; onOpen: () => void }) {
  const here = today >= s.arrive && today <= s.depart && (s.nights > 0 || s.arrive === today);
  const day = s.nights === 0;
  const todo = s.leg.reservation && !s.leg.booked;
  return (
    <li className="relative">
      <button type="button" onClick={onOpen} className="block w-full text-left">
        {prev && (s.leg.overnight
          ? <span className="relative z-10 my-1 flex items-center gap-3 rounded-xl bg-[var(--natt)] px-3 py-3 text-sm text-white"><Moon className="size-4 shrink-0" /><span className="flex-1">Natt på tåget{s.leg.depart && `, ${s.leg.depart}`}{s.leg.arrive && ` till ${s.leg.arrive}`}</span><LegState todo={!!todo} booked={!!s.leg.booked} /></span>
          : <span className="flex items-center gap-2 py-2 pl-10 pr-1 text-sm text-muted-foreground"><span className="flex-1">{s.leg.depart ? `${s.leg.depart}, ` : ""}{s.leg.mode ?? "tåg"}{s.leg.minutes ? ` ca ${dur(s.leg.minutes)}` : ""}</span><LegState todo={!!todo} booked={!!s.leg.booked} /></span>)}
        <span className="flex gap-3 py-2">
          <span className="relative z-10 flex w-7 shrink-0 justify-center pt-1"><span className={`rounded-full border-[3px] border-primary ${day ? "mt-0.5 size-3.5 bg-background" : "size-5 bg-primary"} ${here ? "ring-4 ring-honey" : ""}`} /></span>
          <span className="min-w-0 flex-1">
            <span className="flex items-baseline justify-between gap-3"><span className={`font-display ${day ? "text-lg" : "text-2xl font-semibold"}`} style={{ fontFamily: "Familjen Grotesk, Inter, sans-serif" }}>{s.name}</span><span className="shrink-0 text-sm tabular-nums">{long(s.arrive)}</span></span>
            <span className="block text-sm text-muted-foreground">{s.nights > 0 ? `${nätter(s.nights)}${s.stay.name ? ` på ${s.stay.name}` : s.stay.booked ? ", boende bokat" : ", inget boende än"}` : last || !prev ? (prev ? "Hemma" : "Här börjar ni") : "Stopp under dagen"}</span>
            {s.note && <span className="mt-1 block text-sm">{s.note}</span>}
          </span>
        </span>
      </button>
      {!last && <span aria-hidden className="absolute bottom-[-.75rem] left-[13px] top-4 w-[3px] bg-primary/30" />}
    </li>
  );
}
const LegState = ({ todo, booked }: { todo: boolean; booked: boolean }) =>
  todo ? <span className="shrink-0 rounded-md bg-honey px-2 py-0.5 text-xs font-medium text-black">Boka plats</span> : booked ? <span className="flex shrink-0 items-center gap-1 text-xs"><Ticket className="size-3.5" />Bokat</span> : null;

function Today({ stops, today, onOpen }: { stops: Dated[]; today: string; onOpen: (id: string) => void }) {
  const here = [...stops].reverse().find((s) => s.arrive <= today)!;
  const next = stops[stops.indexOf(here) + 1];
  const weather = useForecast(here.lat, here.lon, true).data?.find((w) => w.date === today);
  return (
    <section className={card}>
      <h2 className="text-2xl">Idag: {here.name}</h2>
      {weather && <p className="text-muted-foreground">{Math.round(weather.min)} till {Math.round(weather.max)} grader{weather.rain >= 1 ? `, ${Math.round(weather.rain)} mm regn` : ", uppehåll"}</p>}
      {here.stay.address && <a className="mt-2 block text-primary underline" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(here.stay.address)}`}>{here.stay.name || "Boendet"}: {here.stay.address}</a>}
      {next && <button type="button" className={`${primary} mt-3 w-full`} onClick={() => onOpen(next.id)}>Nästa: {next.name}, {next.legDate === today ? "idag" : long(next.legDate)}{next.leg.depart ? ` ${next.leg.depart}` : ""}</button>}
    </section>
  );
}

function Proposals({ onPick, start }: { onPick: (i: number) => void; start: string }) {
  return (
    <div className="space-y-3">
      {ROUTES.map((r, i) => {
        const d = withDates(r.stops, start);
        return (
          <article key={r.key} className={card}>
            <h3 className="text-xl">{r.title}</h3>
            <p className="mt-1 text-muted-foreground">{r.text}</p>
            <p className="mt-2 text-sm">{r.stops.filter((s) => s.nights > 0).map((s) => `${s.name} ${s.nights}`).join(" → ")}</p>
            <p className="text-sm text-muted-foreground">{passDays(d)} resdagar, {r.stops.filter((s) => s.leg.overnight).length} nattåg. Hemma {short(d[d.length - 1]!.arrive)}.</p>
            <button type="button" className={`${btn} mt-3 w-full bg-accent text-accent-foreground`} onClick={() => onPick(i)}>Välj {r.title}</button>
          </article>
        );
      })}
    </div>
  );
}

function DateSheet({ start, onClose, onSave }: { start: string; onClose: () => void; onSave: (d: string) => void }) {
  const [date, setDate] = useState(start);
  return (
    <Sheet title="När åker ni?" onClose={onClose}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (date) onSave(date); }}>
        <Field label="Avresa"><input type="date" required value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <p className="text-sm text-muted-foreground">Alla datum i rutten flyttas med. Är något redan bokat säger appen till.</p>
        <button className={`${primary} w-full`}>Spara datum</button>
      </form>
    </Sheet>
  );
}

async function shareIcs(stops: Dated[]) {
  const file = new File([toIcs(stops)], "tagluff.ics", { type: "text/calendar" });
  try {
    if (navigator.canShare?.({ files: [file] })) return await navigator.share({ files: [file] });
    const url = URL.createObjectURL(file);
    Object.assign(document.createElement("a"), { href: url, download: file.name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  } catch (e) {
    if ((e as Error).name !== "AbortError") toast.error("Kalenderfilen kunde inte skapas.");
  }
}
