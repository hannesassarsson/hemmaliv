import { useState } from "react";

/** Text som blir ett textfält när man trycker på den. Enter eller klick utanför sparar, Escape avbryter. */
export function EditableText({
  value,
  onSave,
  className,
  label,
}: {
  value: string;
  onSave: (next: string) => void;
  className?: string;
  label: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => {
          setDraft(value);
          setEditing(true);
        }}
        aria-label={`Ändra ${label}`}
        className={`block w-full text-left ${className ?? ""}`}
      >
        {value}
      </button>
    );
  }

  const commit = () => {
    setEditing(false);
    const next = draft.trim();
    if (next && next !== value) onSave(next);
  };

  return (
    <input
      autoFocus
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          setDraft(value);
          setEditing(false);
        }
      }}
      aria-label={label}
      className="h-9 w-full rounded-lg border border-border bg-background px-2 text-base text-foreground"
    />
  );
}
