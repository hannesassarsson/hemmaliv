import { useEffect, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";

export const btn = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 font-medium disabled:opacity-50";
export const primary = `${btn} bg-primary text-primary-foreground`;
export const ghost = `${btn} border border-border bg-card`;
export const card = "rounded-2xl border border-border bg-card p-4";

const d = (iso: string) => new Date(`${iso}T12:00:00`);
export const short = (iso: string) => d(iso).toLocaleDateString("sv-SE", { day: "numeric", month: "short" }).replace(".", "");
export const long = (iso: string) => d(iso).toLocaleDateString("sv-SE", { weekday: "short", day: "numeric", month: "short" }).replaceAll(".", "");
export const kr = (n: number) => `${Math.round(n).toLocaleString("sv-SE")} kr`;
export const dur = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`);
export const todayIso = () => { const n = new Date(); return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`; };
export const nätter = (n: number) => (n === 1 ? "1 natt" : `${n} nätter`);

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, []);
  return (
    <dialog ref={ref} className="sheet" aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-xl">{title}</h2>
        <button type="button" onClick={onClose} aria-label="Stäng" className="grid size-11 shrink-0 place-items-center rounded-xl border border-border"><X className="size-4" /></button>
      </div>
      {children}
    </dialog>
  );
}

export const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <label className="block min-w-0 text-sm text-muted-foreground"><span className="mb-1 block">{label}</span><span className="block text-foreground">{children}</span></label>
);

export function Segments<T extends string>({ value, options, onChange }: { value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void }) {
  return (
    <div className="flex rounded-xl bg-muted p-1">
      {options.map(([k, label]) => (
        <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)} className={`min-h-10 flex-1 rounded-lg px-1 font-medium ${value === k ? "bg-card shadow-sm" : "text-muted-foreground"}`}>{label}</button>
      ))}
    </div>
  );
}

export function QuickAdd({ placeholder, onAdd }: { placeholder: string; onAdd: (t: string) => Promise<boolean> }) {
  const [text, setText] = useState("");
  return (
    <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); const t = text.trim(); if (t && (await onAdd(t))) setText(""); }}>
      <input value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
      <button className={primary}>Lägg till</button>
    </form>
  );
}
