import { toast } from "sonner";
import { db, useSave, useTable } from "./data";
import { diffDays, findIssues, passDays, suggestPass, withDates, type NewStop } from "./plan";

/** Rutten med uträknade datum, och sätt att byta ut den. Används innanför Gate, så datan finns. */
export function useTrip() {
  const settings = useTable("resa_settings").data![0]!;
  const raw = useTable("resa_stops").data!;
  const save = useSave();
  const stops = withDates(raw, settings.start_date);
  const last = stops[stops.length - 1];
  const length = last ? diffDays(settings.start_date, last.depart) : 0;
  const days = passDays(stops);
  const setRoute = async (next: NewStop[], message: string) => {
    const before = raw;
    if (!(await save("resa_stops", () => db.route(next)))) return false;
    toast.success(message, before.length > 1 ? { action: { label: "Ångra", onClick: () => void save("resa_stops", () => db.route(before)) } } : {});
    return true;
  };
  return { settings, raw, stops, length, days, pass: suggestPass(days, length), issues: findIssues(stops), setRoute, save };
}
