import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, KeyRound, LogOut, Mic, Users } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { NotificationsCard } from "@/components/NotificationsCard";
import { usePerson } from "@/lib/person-context";
import { fetchMySettings, newQuickAddToken, updateMySettings } from "@/lib/settings";

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${checked ? "bg-primary" : "bg-muted"}`}
    >
      <span
        className={`absolute left-0 top-0.5 size-6 rounded-full bg-card shadow-soft transition-transform ${checked ? "translate-x-[22px]" : "translate-x-0.5"}`}
      />
    </button>
  );
}

export function SettingsPanel() {
  const { person, email, signOut } = usePerson();
  const queryClient = useQueryClient();
  const [showShortcut, setShowShortcut] = useState(false);
  const other = person === "Hannes" ? "Elvira" : "Hannes";

  const settings = useQuery({
    queryKey: ["settings", person],
    queryFn: () => fetchMySettings(person!),
    enabled: Boolean(person),
  });

  const update = useMutation({
    mutationFn: (patch: Parameters<typeof updateMySettings>[1]) => updateMySettings(person!, patch),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["settings", person] }),
    onError: () => toast.error("Kunde inte spara inställningen"),
  });

  const token = settings.data?.quick_add_token;
  const endpoint = `${window.location.origin}/api/quick-add`;

  const copy = async (value: string, what: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(`${what} kopierad`);
    } catch {
      toast.error("Kunde inte kopiera");
    }
  };

  return (
    <section className="space-y-3">
      <h2 className="text-lg text-foreground">Inställningar</h2>
      <NotificationsCard />

      <div className="rounded-2xl border border-border bg-card p-4 shadow-soft">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 rounded-xl bg-accent p-2 text-accent-foreground">
            <Users className="size-4" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-display text-base text-foreground">När {other} gör något</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Få en samlad notis när {other} lägger till eller bockar av saker, t.ex. ”{other} lade till mjölk, ägg”.
            </p>
          </div>
          <Toggle
            label={`Notiser när ${other} gör något`}
            checked={settings.data?.notify_activity ?? false}
            onChange={(v) => update.mutate({ notify_activity: v })}
          />
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card p-4 shadow-soft">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 rounded-xl bg-accent p-2 text-accent-foreground">
            <Mic className="size-4" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-display text-base text-foreground">Lägg till med Siri</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Säg ”Hej Siri, handla” och sedan vad du vill köpa, så hamnar det på handlarlistan.
            </p>
          </div>
        </div>
        {!token ? (
          <button
            type="button"
            onClick={() => update.mutate({ quick_add_token: newQuickAddToken() })}
            className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary text-sm text-primary-foreground"
          >
            <KeyRound className="size-4" /> Skapa nyckel för Siri
          </button>
        ) : (
          <div className="mt-3 space-y-2">
            <button
              type="button"
              onClick={() => setShowShortcut(!showShortcut)}
              className="h-11 w-full rounded-xl border border-border text-sm"
            >
              {showShortcut ? "Dölj instruktioner" : "Visa hur du skapar genvägen"}
            </button>
            {showShortcut && (
              <div className="space-y-2 rounded-xl bg-muted p-3 text-xs text-foreground">
                <ol className="list-decimal space-y-1.5 pl-4">
                  <li>Öppna appen Genvägar och skapa en ny genväg som heter <b>Handla</b>.</li>
                  <li>Lägg till <b>Diktera text</b> (språk: svenska).</li>
                  <li>
                    Lägg till <b>Hämta innehåll från URL</b> med adressen nedan. Välj metod <b>POST</b>, lägg till
                    rubriken <b>Authorization</b> med värdet nedan, och JSON-fältet <b>text</b> = Dikterad text.
                  </li>
                  <li>Lägg till <b>Hämta ordboksvärde</b> för <b>message</b> och sedan <b>Tala text</b>.</li>
                </ol>
                <CopyRow label="Adress" value={endpoint} onCopy={() => copy(endpoint, "Adressen")} />
                <CopyRow label="Authorization" value={`Bearer ${token}`} onCopy={() => copy(`Bearer ${token}`, "Nyckeln")} />
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm("Skapa ny nyckel? Den gamla genvägen slutar fungera.")) {
                      update.mutate({ quick_add_token: newQuickAddToken() });
                    }
                  }}
                  className="text-xs text-muted-foreground underline"
                >
                  Byt nyckel
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-border bg-card p-4 shadow-soft">
        <p className="text-sm text-foreground">{email}</p>
        <button
          type="button"
          onClick={() => void signOut()}
          className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-border text-sm"
        >
          <LogOut className="size-4" />
          Logga ut
        </button>
      </div>
    </section>
  );
}

function CopyRow({ label, value, onCopy }: { label: string; value: string; onCopy: () => void }) {
  return (
    <div>
      <p className="text-muted-foreground">{label}</p>
      <div className="mt-0.5 flex items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-lg bg-card px-2 py-1.5">{value}</code>
        <button type="button" onClick={onCopy} aria-label={`Kopiera ${label}`} className="flex size-8 items-center justify-center rounded-lg bg-card">
          <Copy className="size-3.5" />
        </button>
      </div>
    </div>
  );
}
