import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { BookOpen, Heart, ListChecks, Moon, Route, Sun, Wallet } from "lucide-react";
import { AppSwitch } from "@/components/AppSwitch";
import { LoginScreen, NewPasswordScreen, NotMemberScreen } from "@/components/LoginScreen";
import { supabase } from "@/integrations/supabase";
import { usePerson } from "@/lib/person-context";
import { useTheme } from "@/lib/theme";
import { TABLES, useTable } from "./data";
import { Plan } from "./Plan";
import { Places } from "./Places";
import { Prepare } from "./Prepare";
import { Budget } from "./Budget";
import { DiaryView } from "./Diary";
import { ghost } from "./ui";

const tabs = [["resan", "Resan", Route], ["stallen", "Ställen", Heart], ["fixa", "Fixa", ListChecks], ["pengar", "Pengar", Wallet], ["dagbok", "Dagbok", BookOpen]] as const;
type Tab = (typeof tabs)[number][0];
const fromHash = (): Tab => tabs.find(([k]) => `#${k}` === location.hash)?.[0] ?? "resan";

export default function App() {
  const { status, person } = usePerson();
  const { theme, toggle } = useTheme();
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>(fromHash);
  const [online, setOnline] = useState(navigator.onLine);

  useEffect(() => {
    const hash = () => setTab(fromHash());
    const net = () => setOnline(navigator.onLine);
    addEventListener("hashchange", hash); addEventListener("online", net); addEventListener("offline", net);
    return () => { removeEventListener("hashchange", hash); removeEventListener("online", net); removeEventListener("offline", net); };
  }, []);

  useEffect(() => {
    if (status === "signedOut" || status === "notMember") { qc.clear(); return; }
    if (status !== "ready") return;
    const ch = supabase.channel("resa-sync");
    for (const t of TABLES) ch.on("postgres_changes", { event: "*", schema: "public", table: t }, () => void qc.invalidateQueries({ queryKey: ["resa", t] }));
    ch.subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [qc, status]);

  if (status === "loading") return <div className="min-h-screen bg-background" />;
  if (status === "signedOut") return <LoginScreen />;
  if (status === "recovery") return <NewPasswordScreen />;
  if (status === "notMember" || !person) return <NotMemberScreen />;

  return (
    <div className="mx-auto min-h-dvh w-full max-w-lg">
      <header className="sticky top-0 z-20 mb-4 flex items-center justify-between border-b border-border bg-background px-4 pb-3 pt-[max(.75rem,env(safe-area-inset-top))]">
        <AppSwitch current="resa" />
        <button type="button" onClick={toggle} aria-label="Växla mörkt läge" className="grid size-11 place-items-center rounded-xl">{theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}</button>
      </header>
      {!online && <p role="status" className="mx-4 mb-3 rounded-xl bg-honey px-3 py-2 text-sm text-black">Offline. Ni ser det som sparades senast och kan inte ändra.</p>}
      <main className="px-4 pb-32"><Gate>{tab === "resan" ? <Plan /> : tab === "stallen" ? <Places person={person} /> : tab === "fixa" ? <Prepare person={person} /> : tab === "pengar" ? <Budget person={person} /> : <DiaryView person={person} />}</Gate></main>
      <nav aria-label="Meny" className="fixed inset-x-0 bottom-0 z-20 mx-auto flex max-w-lg border-t border-border bg-background px-1 pb-[max(.4rem,env(safe-area-inset-bottom))] pt-1">
        {tabs.map(([k, label, Icon]) => (
          <button key={k} type="button" aria-current={tab === k ? "page" : undefined} onClick={() => { location.hash = k; scrollTo(0, 0); }} className={`flex min-h-14 flex-1 flex-col items-center justify-center gap-1 rounded-xl ${tab === k ? "text-primary" : "text-muted-foreground"}`}>
            <Icon className="size-5" /><span className="text-xs font-medium">{label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}

/** Väntar in rutt och inställningar innan vyerna visas. */
function Gate({ children }: { children: React.ReactNode }) {
  const s = useTable("resa_settings");
  const r = useTable("resa_stops");
  if (s.data?.[0] && r.data) return children;
  if (s.isError || r.isError || (s.data && !s.data[0]))
    return <div className="space-y-3 py-10"><h1 className="text-2xl">Resan kunde inte hämtas</h1><p className="text-muted-foreground">Kolla täckningen och försök igen.</p><button className={ghost} onClick={() => { void s.refetch(); void r.refetch(); }}>Försök igen</button></div>;
  return <p className="py-10 text-muted-foreground">Hämtar resan…</p>;
}
