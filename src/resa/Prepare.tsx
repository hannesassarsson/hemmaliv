import { useState } from "react";
import { BellPlus, ExternalLink, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { addTodo, type Person } from "@/lib/hemma";
import { PHRASES } from "./catalog";
import { db, useTable, type PackItem, type Task } from "./data";
import { StopSheet } from "./StopSheet";
import { useTrip } from "./useTrip";
import { card, Field, ghost, long, primary, QuickAdd, Segments, Sheet, todayIso } from "./ui";

export function Prepare({ person }: { person: Person }) {
  const [view, setView] = useState<"boka" | "packa" | "bra">("boka");
  return <div className="space-y-5"><h1 className="text-3xl">Innan ni åker</h1><Segments value={view} onChange={setView} options={[["boka", "Boka"], ["packa", "Packa"], ["bra", "Bra att ha"]]} />{view === "boka" ? <Tasks person={person} /> : view === "packa" ? <Pack person={person} /> : <Handy />}</div>;
}

function Tasks({ person }: { person: Person }) {
  const { issues, stops, save } = useTrip();
  const tasks = useTable("resa_tasks").data ?? [];
  const [edit, setEdit] = useState<Task | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const open = stops.find((s) => s.id === openId);
  const today = todayIso();
  const todo = tasks.filter((t) => !t.done);
  const done = tasks.filter((t) => t.done);
  const fromRoute = issues.filter((i) => i.stopId);
  const row = (t: Task) => (
    <li key={t.id} className="flex items-start gap-3 border-b border-border py-3 last:border-0">
      <input type="checkbox" className="mt-1" checked={t.done} aria-label={t.text} onChange={({ target: { checked: done } }) => void save("resa_tasks", () => db.update("resa_tasks", t.id, { done }), { id: t.id, patch: { done } })} />
      <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setEdit(t)}><span className={`block font-medium ${t.done ? "line-through opacity-60" : ""}`}>{t.text}</span>{!t.done && t.note && <span className="block text-sm text-muted-foreground">{t.note}</span>}{!t.done && t.due && <span className={`block text-sm ${t.due < today ? "font-medium text-destructive" : ""}`}>{t.due < today ? "Försenad, " : "Senast "}{long(t.due)}{t.who !== "Båda" && `, ${t.who}`}</span>}</button>
      {t.url && !t.done && <a href={t.url} target="_blank" rel="noreferrer" aria-label={`Öppna sida för ${t.text}`} className="grid size-11 shrink-0 place-items-center rounded-xl border border-border"><ExternalLink className="size-4" /></a>}
    </li>
  );
  return (
    <>
      <section><h2 className="text-xl">Att göra, i ordning</h2><ul>{todo.map(row)}</ul></section>
      <QuickAdd placeholder="Något mer?" onAdd={(text) => save("resa_tasks", () => db.insert("resa_tasks", { text }))} />
      {fromRoute.length > 0 && <section><h2 className="text-xl">Saknas i rutten</h2><p className="text-sm text-muted-foreground">Listan följer rutten och krymper när ni bokar.</p><ul className="mt-1">{fromRoute.map((i) => <li key={i.key}><button type="button" className="flex min-h-12 w-full items-center justify-between gap-3 border-b border-border text-left" onClick={() => setOpenId(i.stopId!)}>{i.text}<span className="shrink-0 text-sm text-primary">Öppna</span></button></li>)}</ul></section>}
      {done.length > 0 && <details><summary className="min-h-11 cursor-pointer text-muted-foreground">Klart, {done.length}</summary><ul>{done.map(row)}</ul></details>}
      {open && <StopSheet key={open.id} stop={open} onClose={() => setOpenId(null)} />}
      {edit && <TaskSheet task={edit} person={person} onClose={() => setEdit(null)} />}
    </>
  );
}

function TaskSheet({ task, person, onClose }: { task: Task; person: Person; onClose: () => void }) {
  const { save } = useTrip();
  const [t, setT] = useState(task);
  const remind = async () => {
    try {
      await addTodo(`Tågluff: ${t.text}`, t.who === "Båda" ? "gemensamt" : t.who === "Hannes" ? "hannes" : "elvira", person, t.due ? new Date(`${t.due}T09:00:00`).toISOString() : null);
      toast.success("Inlagd i Att göra i Hemma");
      onClose();
    } catch { toast.error("Det gick inte att lägga till påminnelsen."); }
  };
  return (
    <Sheet title="Ändra" onClose={onClose}>
      <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if (t.text.trim() && (await save("resa_tasks", () => db.update("resa_tasks", t.id, { text: t.text.trim(), note: t.note, due: t.due || null, who: t.who })))) onClose(); }}>
        <Field label="Vad"><input required value={t.text} onChange={(e) => setT({ ...t, text: e.target.value })} /></Field>
        <Field label="Anteckning"><textarea rows={3} value={t.note} onChange={(e) => setT({ ...t, note: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-3"><Field label="Senast"><input type="date" value={t.due ?? ""} onChange={(e) => setT({ ...t, due: e.target.value || null })} /></Field><Field label="Vem"><select value={t.who} onChange={(e) => setT({ ...t, who: e.target.value })}><option>Båda</option><option>Hannes</option><option>Elvira</option></select></Field></div>
        <button className={`${primary} w-full`}>Spara</button>
        <div className="flex gap-2"><button type="button" className={`${ghost} flex-1`} onClick={() => void remind()}><BellPlus className="size-4" />Påminn i Hemma</button><button type="button" aria-label="Ta bort" className={`${ghost} text-destructive`} onClick={async () => { if (await save("resa_tasks", () => db.remove("resa_tasks", t.id))) onClose(); }}><Trash2 className="size-4" /></button></div>
      </form>
    </Sheet>
  );
}

function Pack({ person }: { person: Person }) {
  const { save } = useTrip();
  const items = useTable("resa_packing").data ?? [];
  const [list, setList] = useState<PackItem["list"]>(person === "Elvira" ? "elvira" : "hannes");
  const mine = items.filter((i) => i.list === list);
  const left = mine.filter((i) => !i.done).length;
  return (
    <section className="space-y-4">
      <Segments value={list} onChange={setList} options={[["gemensamt", "Gemensamt"], ["hannes", "Hannes"], ["elvira", "Elvira"]]} />
      <p className="text-muted-foreground">{mine.length === 0 ? "Listan är tom." : left === 0 ? "Allt är packat." : `${left} av ${mine.length} kvar`}</p>
      <ul>{[...mine].sort((a, b) => Number(a.done) - Number(b.done)).map((i) => <li key={i.id} className="flex items-center border-b border-border"><label className="flex min-h-12 flex-1 items-center gap-3"><input type="checkbox" checked={i.done} onChange={({ target: { checked: done } }) => void save("resa_packing", () => db.update("resa_packing", i.id, { done }), { id: i.id, patch: { done } })} /><span className={i.done ? "line-through opacity-60" : ""}>{i.text}</span></label><button type="button" aria-label={`Ta bort ${i.text}`} className="grid size-11 place-items-center text-muted-foreground" onClick={() => void save("resa_packing", () => db.remove("resa_packing", i.id))}><Trash2 className="size-4" /></button></li>)}</ul>
      <QuickAdd placeholder="Lägg till sak" onAdd={(text) => save("resa_packing", () => db.insert("resa_packing", { text, list }))} />
    </section>
  );
}

function Handy() {
  return (
    <div className="space-y-4">
      <section className={card}><h2 className="text-xl">Nödläge</h2><p className="mt-1">Ring <a className="text-primary underline" href="tel:112">112</a> i alla länder på resan.</p><p className="mt-1">UD:s jour: <a className="text-primary underline" href="tel:+4684055005">+46 8 405 50 05</a></p></section>
      <section className={card}><h2 className="text-xl">På tåget</h2><ul className="mt-2 list-disc space-y-1 pl-5"><li>Lägg in dagens tåg i Rail Planner innan ni kliver på.</li><li>Ett nattåg räknas som en resdag, dagen det avgår. Byter ni tåg dagen efter räknas den också.</li><li>Kortet gäller i Sverige en gång ut och en gång hem.</li><li>Väskor går att låsa in på de flesta större stationer.</li></ul></section>
      <section className={card}><h2 className="text-xl">Fraser</h2><dl className="mt-2">{PHRASES.map(([sv, it, de]) => <div key={sv} className="border-b border-border py-2 last:border-0"><dt className="text-sm text-muted-foreground">{sv}</dt><dd lang="it">{it}</dd><dd lang="de">{de}</dd></div>)}</dl></section>
    </div>
  );
}
