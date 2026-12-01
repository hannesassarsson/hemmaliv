import webpush from "web-push";

import { adminClient } from "./_auth.js";
import { importFromHomeAssistant } from "./_homeassistant.js";

const json = (response, status, body) => response.status(status).json(body);

const LIST_OWNER = { hannes: "Hannes", elvira: "Elvira" };

const clock = (iso) =>
  new Date(iso).toLocaleString("sv-SE", {
    timeZone: "Europe/Stockholm",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

const DAYS = ["måndag", "tisdag", "onsdag", "torsdag", "fredag", "lördag", "söndag"];

/** Datum och klockslag i svensk tid. */
function stockholmNow(date = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Europe/Stockholm",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      weekday: "short",
      hourCycle: "h23",
    })
      .formatToParts(date)
      .map((p) => [p.type, p.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour), weekday: parts.weekday };
}

const addDaysIso = (iso, days) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/** Söndag kväll: en sammanfattning av kommande vecka, en gång per vecka. */
async function weeklyDigest(supabase, subscriptions, send) {
  const local = stockholmNow();
  if (!local.weekday.startsWith("sön") || local.hour < 18) return 0;

  const nextMonday = addDaysIso(local.date, 1);
  const { data: already } = await supabase.from("hemma_digest").select("week_start").eq("week_start", nextMonday).maybeSingle();
  if (already) return 0;

  // Markera först så att två samtidiga körningar inte skickar dubbelt.
  const { error: claimError } = await supabase.from("hemma_digest").insert({ week_start: nextMonday });
  if (claimError) return 0;

  const weekEnd = `${addDaysIso(nextMonday, 7)}T00:00:00`;
  const [{ data: meals }, { data: todos }, { data: shopping }] = await Promise.all([
    supabase.from("meal_plan").select("day, dish_text").eq("week_start", nextMonday),
    supabase.from("todo_items").select("deadline").eq("done", false),
    supabase.from("shopping_items").select("id").eq("done", false),
  ]);

  const planned = (meals ?? []).filter((m) => m.dish_text?.trim());
  const monday = planned.find((m) => m.day === DAYS[0])?.dish_text;
  const dueThisWeek = (todos ?? []).filter((t) => t.deadline && t.deadline < weekEnd).length;
  const openTodos = (todos ?? []).length;

  const lines = [
    planned.length === 7
      ? `Alla middagar är planerade${monday ? ` – måndag: ${monday}` : ""}.`
      : `${planned.length} av 7 middagar planerade.`,
    `${openTodos} saker att göra${dueThisWeek ? `, ${dueThisWeek} med deadline i veckan` : ""}.`,
    `${(shopping ?? []).length} varor på handlarlistan.`,
  ];

  await send(subscriptions, { title: "Inför veckan", body: lines.join(" "), tag: `digest-${nextMonday}` });
  return 1;
}

const OTHER = { Hannes: "Elvira", Elvira: "Hannes" };
const VERBS = {
  shopping_added: "lade till",
  shopping_done: "handlade",
  todo_added: "lade till uppgiften",
  todo_done: "klarade",
};

/** Samlar den andras aktivitet till en notis per person. Väntar två minuter så att flera ändringar hamnar i samma notis. */
async function activityDigest(supabase, subscriptions, send) {
  const cutoff = new Date(Date.now() - 2 * 60_000).toISOString();
  const stale = new Date(Date.now() - 60 * 60_000).toISOString();
  const { data: events } = await supabase
    .from("hemma_events")
    .select("id, actor, kind, text, created_at")
    .is("notified_at", null)
    .lte("created_at", cutoff)
    .order("created_at")
    .limit(200);
  if (!events?.length) return 0;

  const { data: settings } = await supabase.from("hemma_settings").select("person, notify_activity");
  const wants = new Set((settings ?? []).filter((s) => s.notify_activity).map((s) => s.person));

  let notified = 0;
  for (const actor of ["Hannes", "Elvira"]) {
    const recipient = OTHER[actor];
    const mine = events.filter((e) => e.actor === actor && e.created_at >= stale);
    const targets = subscriptions.filter((s) => s.person === recipient);
    if (!mine.length || !wants.has(recipient) || !targets.length) continue;

    const parts = Object.entries(VERBS)
      .map(([kind, verb]) => {
        const texts = mine.filter((e) => e.kind === kind).map((e) => e.text);
        if (!texts.length) return null;
        const shown = texts.slice(0, 4).join(", ") + (texts.length > 4 ? ` +${texts.length - 4}` : "");
        return `${verb} ${shown}`;
      })
      .filter(Boolean);
    await send(targets, { title: `${actor} i Hemma`, body: `${actor} ${parts.join(" · ")}`, tag: `activity-${actor}` });
    notified += 1;
  }

  // Allt behandlat markeras, även sådant som ingen ville ha, så att inget skickas i efterhand.
  await supabase.from("hemma_events").update({ notified_at: new Date().toISOString() }).in("id", events.map((e) => e.id));
  return notified;
}

/** Garantier, försäkringar och kontrakt som går ut inom 30 dagar. */
async function expiringDocuments(supabase, subscriptions, send) {
  const today = new Date().toISOString().slice(0, 10);
  const limit = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
  const { data: docs } = await supabase
    .from("documents")
    .select("id, title, original_filename, category, expires_on")
    .is("expiry_notified_at", null)
    .gte("expires_on", today)
    .lte("expires_on", limit);
  let count = 0;
  for (const doc of docs ?? []) {
    const name = doc.title ?? doc.original_filename ?? "Ett dokument";
    const date = new Date(`${doc.expires_on}T12:00:00Z`).toLocaleDateString("sv-SE", { day: "numeric", month: "long" });
    const delivered = await send(subscriptions, {
      title: "Går snart ut",
      body: `${name} går ut ${date}.`,
      tag: `expiry-${doc.id}`,
    });
    if (delivered) {
      await supabase.from("documents").update({ expiry_notified_at: new Date().toISOString() }).eq("id", doc.id);
      count += 1;
    }
  }
  return count;
}

export default async function handler(request, response) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret || request.headers.authorization !== `Bearer ${cronSecret}`) {
    return json(response, 401, { error: "Unauthorized" });
  }

  const supabase = adminClient();
  const vapidPublicKey = process.env.VAPID_PUBLIC_KEY || process.env.VITE_VAPID_PUBLIC_KEY;
  const vapidPrivateKey = process.env.VAPID_PRIVATE_KEY;
  const vapidSubject = process.env.VAPID_SUBJECT;

  if (!supabase || !vapidPublicKey || !vapidPrivateKey || !vapidSubject) {
    return json(response, 500, { error: "Missing push-notification configuration" });
  }

  webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);
  const now = new Date().toISOString();

  // En uppgift är aktuell när påminnelsetiden har passerat, eller deadline om ingen påminnelse är satt.
  const [{ data: subscriptions, error: subscriptionsError }, { data: todos, error: todosError }, { data: shopping, error: shoppingError }] = await Promise.all([
    supabase.from("push_subscriptions").select("id, endpoint, p256dh, auth, person"),
    supabase
      .from("todo_items")
      .select("id, text, list_type, deadline, reminder")
      .eq("done", false)
      .is("notified_at", null)
      .or(`reminder.lte.${now},and(reminder.is.null,deadline.lte.${now})`),
    supabase.from("shopping_items").select("id, text").eq("done", false).is("notified_at", null).not("reminder", "is", null).lte("reminder", now),
  ]);

  if (subscriptionsError || todosError || shoppingError) {
    console.error({ subscriptionsError, todosError, shoppingError });
    return json(response, 500, { error: "Could not fetch notification data" });
  }

  // Röstinkorgen från Home Assistant körs oavsett om någon har notiser påslagna.
  let homeAssistant = null;
  try {
    homeAssistant = await importFromHomeAssistant(supabase);
  } catch (error) {
    console.error("Home Assistant-import misslyckades", error);
    homeAssistant = { error: String(error?.message ?? error) };
  }

  if (!subscriptions?.length) {
    return json(response, 200, { ok: true, sent: 0, pending: (todos?.length ?? 0) + (shopping?.length ?? 0) });
  }

  // Personliga listor går bara till ägarens enheter. Enheter utan person (äldre prenumerationer) får allt.
  const recipientsFor = (owner) =>
    owner ? subscriptions.filter((s) => !s.person || s.person === owner) : subscriptions;

  let sent = 0;
  // Returnerar antal lyckade leveranser så att posten bara markeras som notifierad när något gick fram.
  const send = async (targets, message) => {
    const payload = JSON.stringify({ ...message, url: "/" });
    const attempts = await Promise.allSettled(
      targets.map((subscription) =>
        webpush.sendNotification(
          { endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } },
          payload,
          { TTL: 3600 },
        ),
      ),
    );
    let delivered = 0;
    for (let index = 0; index < attempts.length; index += 1) {
      const attempt = attempts[index];
      if (attempt.status === "fulfilled") {
        sent += 1;
        delivered += 1;
        continue;
      }
      const statusCode = attempt.reason?.statusCode;
      if (statusCode === 404 || statusCode === 410) {
        await supabase.from("push_subscriptions").delete().eq("id", targets[index].id);
      }
      console.error("Push delivery failed", attempt.reason);
    }
    return delivered;
  };

  for (const todo of todos ?? []) {
    const owner = LIST_OWNER[todo.list_type] ?? null;
    const targets = recipientsFor(owner);
    if (!targets.length) continue;
    const early = todo.deadline && todo.deadline > now;
    const delivered = await send(targets, {
      title: early ? "Påminnelse: att göra" : "Dags nu: att göra",
      body: early ? `${todo.text} – deadline ${clock(todo.deadline)}` : `${todo.text} (${todo.list_type})`,
      tag: `todo-${todo.id}`,
    });
    if (delivered) await supabase.from("todo_items").update({ notified_at: now }).eq("id", todo.id);
  }
  for (const item of shopping ?? []) {
    const delivered = await send(subscriptions, { title: "Påminnelse: handla", body: item.text, tag: `shopping-${item.id}` });
    if (delivered) await supabase.from("shopping_items").update({ notified_at: now }).eq("id", item.id);
  }

  const digest = await weeklyDigest(supabase, subscriptions, send);
  const activity = await activityDigest(supabase, subscriptions, send);
  const expiring = await expiringDocuments(supabase, subscriptions, send);

  return json(response, 200, { ok: true, sent, digest, activity, expiring, homeAssistant });
}
