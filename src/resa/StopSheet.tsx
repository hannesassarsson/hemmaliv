import { useState } from "react";
import { ArrowDown, ArrowUp, ExternalLink, Minus, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { usePerson } from "@/lib/person-context";
import { useQueryClient } from "@tanstack/react-query";
import { db, fileBlob, removeFiles, uploadFile, useTable, type FileRow } from "./data";
import { refreshLegs, type Dated, type LegMode } from "./plan";
import { useTrip } from "./useTrip";
import { Field, ghost, long, primary, Sheet } from "./ui";

const numOrNull = (v: string) => (v.trim() === "" ? undefined : Number(v));

export function StopSheet({ stop, onClose }: { stop: Dated; onClose: () => void }) {
  const { raw, stops, save, setRoute } = useTrip();
  const index = raw.findIndex((s) => s.id === stop.id);
  const prev = stops[index - 1];
  const [nights, setNights] = useState(stop.nights);
  const [note, setNote] = useState(stop.note);
  const [leg, setLeg] = useState(stop.leg);
  const [stay, setStay] = useState(stop.stay);
  const [busy, setBusy] = useState(false);
  const edge = index === 0 || index === raw.length - 1;

  const submit = async () => {
    setBusy(true);
    const clean = <T extends { booked?: boolean; booked_date?: string }>(o: T, old: T, date: string) => {
      const next = { ...o };
      if (!next.booked) delete next.booked_date;
      else if (!old.booked) next.booked_date = date;
      return next;
    };
    const ok = await save("resa_stops", () => db.update("resa_stops", stop.id, { nights, note: note.trim(), leg: clean(leg, stop.leg, stop.legDate), stay: clean(stay, stop.stay, stop.arrive) }));
    setBusy(false);
    if (ok) { toast.success("Sparat"); onClose(); }
  };
  const move = async (by: -1 | 1) => {
    const next = [...raw];
    const to = index + by;
    [next[index], next[to]] = [next[to]!, next[index]!];
    if (await setRoute(refreshLegs(next, raw), `${stop.name} flyttad`)) onClose();
  };
  const remove = async () => {
    if (await setRoute(refreshLegs(raw.filter((s) => s.id !== stop.id), raw), `${stop.name} borttagen`)) onClose();
  };
  const q = encodeURIComponent;
  const booking = `https://www.booking.com/searchresults.html?ss=${q(`${stop.name}, ${stop.country}`)}&checkin=${stop.arrive}&checkout=${stop.depart}&group_adults=2&no_rooms=1`;

  return (
    <Sheet title={stop.name} onClose={onClose}>
      <form className="space-y-6" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <p className="-mt-3 text-muted-foreground">{long(stop.arrive)}{stop.nights > 0 && ` till ${long(stop.depart)}`}</p>

        {!edge && <div className="flex items-center justify-between"><span>Nätter</span><span className="flex items-center gap-2"><button type="button" aria-label="Färre nätter" className={ghost} disabled={nights === 0} onClick={() => setNights(nights - 1)}><Minus className="size-4" /></button><output className="w-8 text-center text-xl tabular-nums">{nights}</output><button type="button" aria-label="Fler nätter" className={ghost} disabled={nights >= 30} onClick={() => setNights(nights + 1)}><Plus className="size-4" /></button></span></div>}

        {prev && (
          <fieldset className="space-y-3">
            <legend className="mb-2 text-lg font-semibold">Resan från {prev.name}</legend>
            {stop.leg.note && <p className="text-sm text-muted-foreground">{stop.leg.note}</p>}
            <div className="flex flex-wrap gap-2">
              <a className={ghost} target="_blank" rel="noreferrer" href={`https://www.google.com/maps/dir/?api=1&origin=${q(`${prev.name}, ${prev.country}`)}&destination=${q(`${stop.name}, ${stop.country}`)}&travelmode=transit`}>Hitta tåg<ExternalLink className="size-4" /></a>
              {leg.url?.startsWith("https://") && <a className={ghost} target="_blank" rel="noreferrer" href={leg.url}>Boka plats<ExternalLink className="size-4" /></a>}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Avgår"><input type="time" value={leg.depart ?? ""} onChange={(e) => setLeg({ ...leg, depart: e.target.value })} /></Field>
              <Field label="Framme"><input type="time" value={leg.arrive ?? ""} onChange={(e) => setLeg({ ...leg, arrive: e.target.value })} /></Field>
              <Field label="Färdsätt"><select value={leg.mode ?? "tåg"} onChange={(e) => setLeg({ ...leg, mode: e.target.value as LegMode })}><option value="tåg">Tåg</option><option value="buss">Buss</option><option value="båt">Båt</option><option value="flyg">Flyg</option></select></Field>
              <Field label="Platsbiljetter, kr"><input inputMode="numeric" type="number" min="0" value={leg.cost ?? ""} onChange={(e) => { const c = numOrNull(e.target.value); const { cost: _, ...rest } = leg; setLeg(c === undefined ? rest : { ...rest, cost: c }); }} /></Field>
            </div>
            <Check label="Natt ombord" on={!!leg.overnight} set={(v) => setLeg({ ...leg, overnight: v })} />
            <Check label="Kräver platsbiljett" on={!!leg.reservation} set={(v) => setLeg({ ...leg, reservation: v })} />
            <Check label="Plats bokad" on={!!leg.booked} set={(v) => setLeg({ ...leg, booked: v })} />
          </fieldset>
        )}

        {(nights > 0 || stay.name) && (
          <fieldset className="space-y-3">
            <legend className="mb-2 text-lg font-semibold">Boende</legend>
            <a className={ghost} target="_blank" rel="noreferrer" href={stay.url?.startsWith("https://") ? stay.url : booking}>{stay.url ? "Öppna bokningen" : "Sök på Booking.com"}<ExternalLink className="size-4" /></a>
            <Field label="Namn"><input value={stay.name ?? ""} onChange={(e) => setStay({ ...stay, name: e.target.value })} /></Field>
            <Field label="Adress"><input value={stay.address ?? ""} onChange={(e) => setStay({ ...stay, address: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Länk"><input type="url" placeholder="https://" value={stay.url ?? ""} onChange={(e) => setStay({ ...stay, url: e.target.value })} /></Field>
              <Field label="Pris totalt, kr"><input type="number" min="0" inputMode="numeric" value={stay.cost ?? ""} onChange={(e) => { const c = numOrNull(e.target.value); const { cost: _, ...rest } = stay; setStay(c === undefined ? rest : { ...rest, cost: c }); }} /></Field>
            </div>
            <Check label="Boende bokat" on={!!stay.booked} set={(v) => setStay({ ...stay, booked: v })} />
          </fieldset>
        )}

        <Field label="Anteckning"><textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <Tickets stopId={stop.id} />
        <button className={`${primary} w-full`} disabled={busy}>{busy ? "Sparar…" : "Spara"}</button>

        {!edge && <div className="flex gap-2"><button type="button" className={`${ghost} flex-1`} disabled={index <= 1} onClick={() => void move(-1)}><ArrowUp className="size-4" />Tidigare</button><button type="button" className={`${ghost} flex-1`} disabled={index >= raw.length - 2} onClick={() => void move(1)}><ArrowDown className="size-4" />Senare</button><button type="button" aria-label={`Ta bort ${stop.name}`} className={`${ghost} text-destructive`} onClick={() => void remove()}><Trash2 className="size-4" /></button></div>}
      </form>
    </Sheet>
  );
}

const Check = ({ label, on, set }: { label: string; on: boolean; set: (v: boolean) => void }) => <label className="flex min-h-11 items-center justify-between gap-3">{label}<input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} /></label>;

function Tickets({ stopId }: { stopId: string }) {
  const { person } = usePerson();
  const qc = useQueryClient();
  const files = (useTable("resa_files").data ?? []).filter((f) => f.kind === "biljett" && f.stop_id === stopId);
  const [busy, setBusy] = useState(false);
  const refresh = () => qc.invalidateQueries({ queryKey: ["resa", "resa_files"] });
  const add = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 15e6) { toast.error("Filen är för stor. Max 15 MB."); return; }
    setBusy(true);
    try { await uploadFile(file, { kind: "biljett", uploaded_by: person ?? "", stop_id: stopId }); await refresh(); }
    catch { toast.error("Biljetten kunde inte laddas upp."); }
    setBusy(false);
  };
  const show = async (f: FileRow) => {
    // Fönstret måste öppnas direkt vid trycket, annars stoppar Safari det.
    const w = window.open("", "_blank");
    try {
      const url = URL.createObjectURL(await fileBlob(f));
      if (w) w.location.href = url; else location.href = url;
      setTimeout(() => URL.revokeObjectURL(url), 600_000);
    } catch { w?.close(); toast.error("Biljetten är inte sparad i telefonen. Öppna den en gång med täckning först."); }
  };
  return (
    <div className="space-y-2">
      <h3 className="text-lg">Biljetter</h3>
      {files.map((f) => <div key={f.id} className="flex items-center gap-2"><button type="button" className={`${ghost} min-w-0 flex-1 justify-start`} onClick={() => void show(f)}><span className="truncate">{f.name}</span></button><button type="button" aria-label={`Ta bort ${f.name}`} className={ghost} onClick={async () => { if (!confirm(`Ta bort ${f.name}?`)) return; try { await removeFiles([f]); await refresh(); } catch { toast.error("Det gick inte att ta bort biljetten."); } }}><Trash2 className="size-4" /></button></div>)}
      <label className={`${ghost} w-full cursor-pointer focus-within:ring-2`}>{busy ? "Laddar upp…" : "Lägg till bild eller PDF"}<input type="file" accept="image/*,application/pdf" className="sr-only" disabled={busy} onChange={(e) => { void add(e.target.files?.[0]); e.target.value = ""; }} /></label>
    </div>
  );
}
