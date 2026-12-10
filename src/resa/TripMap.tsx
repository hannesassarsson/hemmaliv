import { useEffect, useRef } from "react";
import L from "leaflet";
import type { Dated } from "./plan";

export default function TripMap({ stops, onOpen }: { stops: Dated[]; onOpen: (id: string) => void }) {
  const el = useRef<HTMLDivElement>(null);
  const cb = useRef(onOpen);
  cb.current = onOpen;
  const sig = stops.map((s) => `${s.id}${s.nights}${s.leg.overnight}`).join();
  useEffect(() => {
    const map = L.map(el.current!, { scrollWheelZoom: false });
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 18, attribution: "© OpenStreetMap" }).addTo(map);
    stops.forEach((s, i) => {
      const prev = stops[i - 1];
      if (prev) L.polyline([[prev.lat, prev.lon], [s.lat, s.lon]], { color: s.leg.overnight ? "#14202c" : "#16508f", weight: 3, ...(s.leg.overnight ? { dashArray: "2 7" } : {}) }).addTo(map);
    });
    const done = new Set<string>();
    stops.forEach((s, i) => {
      if (done.has(s.name)) return;
      done.add(s.name);
      const size = s.nights ? 28 : 20;
      L.marker([s.lat, s.lon], { title: s.name, icon: L.divIcon({ className: `pin${s.nights ? "" : " day"}`, html: s.nights ? String(s.nights) : "", iconSize: [size, size] }) }).addTo(map).bindTooltip(s.name).on("click", () => cb.current(stops[i]!.id));
    });
    map.fitBounds(L.latLngBounds(stops.map((s) => [s.lat, s.lon])), { padding: [28, 28] });
    return () => { map.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);
  return <div><div ref={el} className="h-[60vh] overflow-hidden rounded-2xl border border-border" /><p className="mt-2 text-sm text-muted-foreground">Siffran är antal nätter. Streckad linje är nattåg.</p></div>;
}
