import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase";
import type { Person } from "@/lib/hemma";
import { db, removeFiles, uploadFile, useFileUrl, useTable, type Diary, type FileRow } from "./data";
import { useTrip } from "./useTrip";
import { Field, ghost, long, primary, Sheet, todayIso } from "./ui";

export function DiaryView({ person }: { person: Person }) {
  const { save } = useTrip();
  const entries = useTable("resa_diary").data ?? [];
  const files = useTable("resa_files").data ?? [];
  const [writing, setWriting] = useState(false);
  const remove = async (d: Diary, photos: FileRow[]) => {
    if (!confirm("Ta bort inlägget och bilderna?")) return;
    try { await removeFiles(photos); } catch { toast.error("Bilderna gick inte att ta bort."); return; }
    await save("resa_diary", () => db.remove("resa_diary", d.id));
  };
  return (
    <div className="space-y-5">
      <h1 className="text-3xl">Dagbok</h1>
      <button type="button" className={`${primary} w-full`} onClick={() => setWriting(true)}>Skriv något</button>
      {entries.length === 0 && <p className="text-muted-foreground">Här samlas bilder och minnen från resan. Ni ser båda allt.</p>}
      {entries.map((d) => {
        const photos = files.filter((f) => f.diary_id === d.id);
        return <article key={d.id} className="border-b border-border pb-5"><div className="flex items-center justify-between gap-3"><div><h2 className="text-xl">{d.place || long(d.day)}</h2><p className="text-sm text-muted-foreground">{d.place && `${long(d.day)}, `}{d.author}</p></div><button type="button" aria-label="Ta bort inlägg" className="grid size-11 place-items-center text-muted-foreground" onClick={() => void remove(d, photos)}><Trash2 className="size-4" /></button></div>{d.text && <p className="mt-2 whitespace-pre-wrap">{d.text}</p>}{photos.length > 0 && <div className={`mt-3 grid gap-1 ${photos.length > 1 ? "grid-cols-2" : ""}`}>{photos.map((f) => <Photo key={f.id} file={f} />)}</div>}</article>;
      })}
      {writing && <Write person={person} onClose={() => setWriting(false)} />}
    </div>
  );
}

function Photo({ file }: { file: FileRow }) {
  const url = useFileUrl(file).data;
  return url ? <a href={url} target="_blank" rel="noreferrer"><img src={url} alt="Foto från resan" loading="lazy" className="aspect-square w-full rounded-lg object-cover" /></a> : <div className="aspect-square rounded-lg bg-muted" />;
}

function Write({ person, onClose }: { person: Person; onClose: () => void }) {
  const { stops } = useTrip();
  const qc = useQueryClient();
  const today = todayIso();
  const [day, setDay] = useState(today);
  const [place, setPlace] = useState([...stops].reverse().find((s) => s.arrive <= today && s.depart >= today)?.name ?? "");
  const [text, setText] = useState("");
  const [photos, setPhotos] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    const { data, error } = await supabase.from("resa_diary").insert({ day, place: place.trim(), text: text.trim(), author: person }).select("id").single();
    if (error) { toast.error("Det gick inte att spara. Texten ligger kvar."); setBusy(false); return; }
    let failed = 0;
    for (const p of photos) try { await uploadFile(p, { kind: "foto", uploaded_by: person, diary_id: data.id as string }); } catch { failed++; }
    if (failed) toast.error(`${failed} av ${photos.length} bilder kunde inte laddas upp.`);
    void qc.invalidateQueries({ queryKey: ["resa"] });
    onClose();
  };
  return (
    <Sheet title="Nytt inlägg" onClose={onClose}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <div className="grid grid-cols-2 gap-3"><Field label="Dag"><input type="date" required value={day} onChange={(e) => setDay(e.target.value)} /></Field><Field label="Plats"><input value={place} onChange={(e) => setPlace(e.target.value)} /></Field></div>
        <Field label="Vad hände?"><textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} /></Field>
        <label className={`${ghost} w-full cursor-pointer focus-within:ring-2`}>{photos.length ? `${photos.length} bilder valda` : "Välj bilder"}<input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => setPhotos([...(e.target.files ?? [])])} /></label>
        <button className={`${primary} w-full`} disabled={busy || (!text.trim() && !photos.length)}>{busy ? "Sparar…" : "Spara inlägg"}</button>
      </form>
    </Sheet>
  );
}
