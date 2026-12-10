import type { NewStop, Leg } from "./plan.ts";

export type Place = { key: string; name: string; country: string; lat: number; lon: number; nights: number; text: string };
const P = (name: string, country: string, lat: number, lon: number, nights: number, text: string): Place => ({ key: name, name, country, lat, lon, nights, text });

export const PLACES: Place[] = [
  P("Interlaken", "Schweiz", 46.6863, 7.8632, 3, "Alptoppar, turkosa sjöar och vandring. Lauterbrunnen ligger 20 minuter bort."),
  P("Gardasjön", "Italien", 45.4713, 10.5379, 3, "Bad, båtturer och små städer. Desenzano har tågstationen."),
  P("Venedig", "Italien", 45.4408, 12.3155, 2, "Kanaler och gränder. Bäst tidigt på morgonen och efter middag."),
  P("Florens", "Italien", 43.7696, 11.2558, 2, "Konst, mat och Toscana runt hörnet. Pisa är en timme bort."),
  P("Rom", "Italien", 41.9028, 12.4964, 3, "Colosseum, Vatikanen och sena middagar. Väldigt varmt i augusti."),
  P("Cinque Terre", "Italien", 44.1457, 9.6546, 3, "Fem byar på klipporna med bad och vandring mellan."),
  P("Comosjön", "Italien", 46.0103, 9.2845, 2, "Varenna och Bellagio. Lugnare än Garda och dyrare."),
  P("Verona", "Italien", 45.4384, 10.9916, 1, "Romersk arena mitt i stan. Opera utomhus på sommaren."),
  P("Dolomiterna", "Italien", 46.4983, 11.3548, 2, "Bolzano som bas för vandring bland vassa toppar."),
  P("Milano", "Italien", 45.4642, 9.19, 1, "Katedralen, shopping och aperitivo. Räcker med en dag."),
  P("Bologna", "Italien", 44.4949, 11.3426, 1, "Italiens bästa matstad, enligt italienarna."),
  P("Neapel", "Italien", 40.8518, 14.2681, 3, "Pizza, Pompeji och båt till Capri."),
  P("Zermatt", "Schweiz", 46.0207, 7.7491, 2, "Matterhorn och bilfri by. Dyrt men svårslaget."),
  P("Luzern", "Schweiz", 47.0502, 8.3093, 1, "Sjö, gamla stan och berg som syns från stationen."),
  P("München", "Tyskland", 48.1372, 11.5756, 1, "Ölträdgårdar, Englischer Garten och surfare i floden."),
  P("Berlin", "Tyskland", 52.52, 13.405, 2, "Historia, klubbar och billig mat."),
  P("Hamburg", "Tyskland", 53.5511, 9.9937, 1, "Hamnen och Miniatur Wunderland. Ligger ändå på vägen."),
  P("Wien", "Österrike", 48.2082, 16.3738, 2, "Slott, kaféer och bad i Donau."),
  P("Salzburg", "Österrike", 47.8095, 13.055, 1, "Barockstad under en borg. Hallstatt som dagstur."),
  P("Innsbruck", "Österrike", 47.2692, 11.4041, 1, "Lift upp till 2 300 meter direkt från centrum."),
  P("Ljubljana och Bled", "Slovenien", 46.0569, 14.5058, 2, "Grön liten huvudstad och sjön med ön. Prisvärt."),
  P("Split", "Kroatien", 43.5081, 16.4402, 3, "Klippbad och öar. Lång tågresa dit."),
  P("Budapest", "Ungern", 47.4979, 19.0402, 2, "Termalbad och ruinbarer. Billigt."),
  P("Prag", "Tjeckien", 50.0755, 14.4378, 2, "Gamla stan och öl. Bra stopp på väg hem."),
  P("Nice", "Frankrike", 43.7102, 7.262, 3, "Rivieran, med Monaco en halvtimme bort."),
  P("Paris", "Frankrike", 48.8566, 2.3522, 3, "Behöver knappast förklaras."),
  P("Barcelona", "Spanien", 41.3874, 2.1686, 3, "Strand och storstad. Kräver minst två veckor för att hinnas med."),
];

const MALMO = { name: "Malmö", country: "Sverige", lat: 55.6091, lon: 13.0007 };
const ZURICH = { name: "Zürich", country: "Schweiz", lat: 47.3779, lon: 8.5403 };
const stop = (p: { name: string; country: string; lat: number; lon: number }, nights: number, leg: Leg = {}, note = ""): NewStop => ({
  name: p.name, country: p.country, lat: p.lat, lon: p.lon, nights, note, stay: {}, leg: { mode: "tåg", ...leg },
});
const at = (name: string, nights: number, leg?: Leg, note?: string) => stop(PLACES.find((p) => p.name === name)!, nights, leg, note);

const NJ = "https://www.nightjet.com";
const ut: NewStop[] = [
  stop(MALMO, 0, {}, "Åk på förmiddagen. Byt i Köpenhamn."),
  at("Hamburg", 0, { minutes: 330, reservation: true, note: "Via Köpenhamn. Platsbiljett krävs på sommaren.", url: "https://www.interrail.com/en/book-reservations" }, "Middag vid hamnen innan nattåget."),
  stop(ZURICH, 0, { minutes: 725, overnight: true, reservation: true, depart: "21:02", arrive: "09:05", note: "Nightjet. Tider från tidigare tidtabell.", url: NJ }, "Bara byte. Frukost på stationen."),
];
const natt: NewStop[] = [
  at("Bologna", 0, { minutes: 40, note: "Snabbtåg kräver plats, regionaltåg tar längre tid men är fria." }, "Lämna väskorna och ät en riktigt lång middag."),
];
const munchen = (nights: number) => at("München", nights, { minutes: 640, overnight: true, reservation: true, depart: "22:54", arrive: "09:33", note: "Nightjet. Tider från tidigare tidtabell.", url: NJ });
const hem: NewStop[] = [
  at("Hamburg", 0, { minutes: 360, note: "ICE. Ingen platsbiljett krävs." }, "Kvällen i Hamburg innan nattåget."),
  stop(MALMO, 0, { minutes: 405, overnight: true, reservation: true, depart: "23:59", arrive: "06:45", note: "Snälltåget. Preliminär tid, kolla att tåget går just den dagen.", url: "https://www.snalltaget.se/interrail" }),
];
const garda = (n: number) => at("Gardasjön", n, { minutes: 345, reservation: true, note: "Via Milano till Desenzano. Schweiz–Milano kräver platsbiljett.", url: "https://www.interrail.com/en/book-reservations" });
const verona = at("Verona", 0, { minutes: 25 }, "Lunch och promenad på vägen.");
const interlaken = (n: number) => at("Interlaken", n, { minutes: 125 });
const FR = { reservation: true, note: "Snabbtåg, platsbiljett ca 13 euro var.", url: "https://www.interrail.com/en/book-reservations" };

export const ROUTES: { key: string; title: string; text: string; stops: NewStop[] }[] = [
  { key: "kort", title: "10 dygn", text: "Alperna, Gardasjön och Venedig. Det ni önskat er, utan omvägar.",
    stops: [...ut, interlaken(2), garda(3), verona, at("Venedig", 2, { minutes: 75 }), ...natt.map((s) => ({ ...s, leg: { mode: "tåg" as const, minutes: 90, ...FR } })), munchen(0), ...hem] },
  { key: "lagom", title: "2 veckor", text: "Som ovan men med Florens, en natt i München och mer tid på varje ställe.",
    stops: [...ut, interlaken(3), garda(3), verona, at("Venedig", 2, { minutes: 75 }), at("Florens", 2, { minutes: 135, ...FR }), ...natt, munchen(1), ...hem] },
  { key: "lang", title: "3 veckor", text: "Lägger till Cinque Terre, Rom och Wien. Aldrig mindre än två nätter per stopp.",
    stops: [...ut, interlaken(3), garda(3), at("Cinque Terre", 3, { minutes: 270 }), at("Florens", 2, { minutes: 160 }), at("Rom", 3, { minutes: 95, ...FR }), at("Venedig", 2, { minutes: 240, ...FR }),
      at("Wien", 2, { minutes: 465, reservation: true, note: "Dagtåg genom Alperna." }),
      at("Hamburg", 0, { minutes: 860, overnight: true, reservation: true, note: "Nightjet.", url: NJ }), stop(MALMO, 0, { minutes: 330, reservation: true, note: "Via Köpenhamn." })] },
];

/** Grova schabloner i kronor per dygn för två personer. Egna uppskattningar, inte hämtade priser. */
export const COSTS: Record<string, { sov: number; dag: number }> = {
  Schweiz: { sov: 1800, dag: 1300 }, Italien: { sov: 1300, dag: 1000 }, Tyskland: { sov: 1200, dag: 900 },
  Österrike: { sov: 1200, dag: 900 }, Frankrike: { sov: 1400, dag: 1100 }, Slovenien: { sov: 900, dag: 700 },
  Kroatien: { sov: 1100, dag: 800 }, Ungern: { sov: 800, dag: 600 }, Tjeckien: { sov: 800, dag: 600 }, Spanien: { sov: 1200, dag: 900 },
};
export const costOf = (country: string) => COSTS[country] ?? { sov: 1200, dag: 900 };
export const RESERVATION_SEK = { natt: 1300, dag: 300 };

export const PHRASES: [string, string, string][] = [
  ["Hej / tack", "Ciao / grazie", "Hallo / danke"],
  ["Två personer, tack", "Siamo in due", "Zwei Personen, bitte"],
  ["Notan, tack", "Il conto, per favore", "Die Rechnung, bitte"],
  ["Var ligger stationen?", "Dov'è la stazione?", "Wo ist der Bahnhof?"],
  ["Är platsen ledig?", "È libero questo posto?", "Ist der Platz frei?"],
  ["Vilket spår?", "Quale binario?", "Welches Gleis?"],
  ["Kan jag betala med kort?", "Posso pagare con la carta?", "Kann ich mit Karte zahlen?"],
];
