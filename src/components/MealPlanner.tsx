import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, ChevronLeft, ChevronRight, CornerDownLeft, ExternalLink, Loader2, ShoppingBasket, Wand2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import {
  DAYS,
  addDays,
  addShoppingMany,
  fetchShopping,
  fetchMealIdeas,
  fetchMealPlan,
  formatWeekLabel,
  isoDate,
  mondayOf,
  saveMeal,
  saveMealIdea,
  saveMealIdeaDetails,
  type MealIdea,
} from "@/lib/hemma";
import { notifyOthers } from "@/lib/notify";
import { authFetch, usePerson } from "@/lib/person-context";
import { CATEGORY_LABEL, categoryIndex, normalizeCategory } from "@/lib/store-order";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

function DishDetails({ dish, idea }: { dish: string; idea: MealIdea | undefined }) {
  const queryClient = useQueryClient();
  const [url, setUrl] = useState(idea?.recipe_url ?? "");
  const [notes, setNotes] = useState(idea?.notes ?? "");

  const save = useMutation({
    mutationFn: () => {
      const trimmed = url.trim();
      const recipe = trimmed && !/^https?:\/\//i.test(trimmed) ? `https://${trimmed}` : trimmed;
      return saveMealIdeaDetails(dish, { recipe_url: recipe || null, notes: notes.trim() || null });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["mealIdeas"] }),
    onError: () => toast.error("Kunde inte spara receptet"),
  });

  const changed = (url.trim() || null) !== (idea?.recipe_url ?? null) || (notes.trim() || null) !== (idea?.notes ?? null);

  return (
    <div className="mt-2 space-y-2 rounded-xl bg-muted p-2">
      <Input
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        onBlur={() => changed && save.mutate()}
        inputMode="url"
        placeholder="Länk till recept"
        className="h-11 rounded-xl bg-card"
        aria-label={`Receptlänk för ${dish}`}
      />
      <textarea
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        onBlur={() => changed && save.mutate()}
        rows={2}
        placeholder="Anteckning, t.ex. dubbel sats och frys hälften"
        className="w-full rounded-xl border border-border bg-card px-3 py-2 text-sm text-foreground"
        aria-label={`Anteckning för ${dish}`}
      />
      <p className="px-1 text-xs text-muted-foreground">Sparas på rätten och syns varje gång ni planerar den.</p>
    </div>
  );
}

function DayField({
  day,
  date,
  value,
  ideas,
  ideaFor,
  onSave,
}: {
  day: string;
  date: string;
  value: string;
  ideas: string[];
  ideaFor: (dish: string) => MealIdea | undefined;
  onSave: (dish: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  const [focused, setFocused] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const idea = value ? ideaFor(value) : undefined;

  const shown = dirty ? draft : value;

  const matches = useMemo(() => {
    const q = shown.trim().toLowerCase();
    if (!focused || q.length < 1) return [];
    return ideas.filter((i) => i.toLowerCase().includes(q) && i.toLowerCase() !== q).slice(0, 5);
  }, [focused, ideas, shown]);

  const commit = (next: string) => {
    setDirty(false);
    setFocused(false);
    if (next.trim() !== value.trim()) onSave(next.trim());
  };

  return (
    <div className="rounded-2xl border border-border bg-card p-3 shadow-soft">
      <div className="flex items-center justify-between gap-2">
        <span className="font-display text-base capitalize text-foreground">{day}</span>
        <div className="flex items-center gap-1">
          {idea?.recipe_url ? (
            <a
              href={idea.recipe_url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-8 items-center gap-1 rounded-lg px-2 text-xs text-primary"
            >
              Recept <ExternalLink className="size-3" />
            </a>
          ) : null}
          {value ? (
            <button
              type="button"
              onClick={() => setShowDetails(!showDetails)}
              aria-label={`Recept och anteckning för ${value}`}
              aria-expanded={showDetails}
              className={`flex size-8 items-center justify-center rounded-lg ${idea?.notes || idea?.recipe_url ? "text-primary" : "text-muted-foreground"}`}
            >
              <BookOpen className="size-4" />
            </button>
          ) : null}
          <span className="text-xs text-muted-foreground">{date}</span>
        </div>
      </div>
      <div className="relative mt-2">
        <Input
          value={shown}
          onChange={(e) => {
            setDraft(e.target.value);
            setDirty(true);
          }}
          onFocus={() => {
            setDraft(value);
            setFocused(true);
          }}
          onBlur={() => window.setTimeout(() => commit(dirty ? draft : value), 120)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.currentTarget.blur();
            }
          }}
          placeholder="Vad äter vi?"
          className="h-12 rounded-xl"
          aria-label={`Middag ${day}`}
        />
        {matches.length > 0 ? (
          <ul className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-xl border border-border bg-popover shadow-soft">
            {matches.map((m) => (
              <li key={m}>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setDraft(m);
                    setDirty(true);
                    commit(m);
                  }}
                  className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-sm text-popover-foreground active:bg-accent"
                >
                  {m}
                  <CornerDownLeft className="size-3.5 opacity-50" />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      {idea?.notes && !showDetails ? (
        <p className="mt-1.5 px-1 text-xs text-muted-foreground">{idea.notes}</p>
      ) : null}
      {showDetails && value ? <DishDetails key={value} dish={value} idea={idea} /> : null}
    </div>
  );
}

type Ingredient = { text: string; category: string; dishes: string[] };

function ShoppingFromMenu({ dishes, trigger }: { dishes: string[]; trigger: number }) {
  const { person } = usePerson();
  const queryClient = useQueryClient();
  const [suggestions, setSuggestions] = useState<Ingredient[] | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());

  const suggest = useMutation({
    mutationFn: async () => {
      const shopping = await queryClient.fetchQuery({ queryKey: ["shopping"], queryFn: fetchShopping });
      const res = await authFetch("/api/meal-ingredients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dishes,
          existing: shopping.filter((s) => !s.done).map((s) => s.text),
        }),
      });
      const body = (await res.json().catch(() => ({}))) as { items?: Ingredient[]; error?: string };
      if (!res.ok) throw new Error(body.error ?? "Kunde inte ta fram ingredienser");
      return body.items ?? [];
    },
    onSuccess: (items) => {
      setSuggestions(items);
      setSelected(new Set(items.map((_, i) => i)));
      if (!items.length) toast.info("Allt som behövs verkar redan stå på listan");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Något gick fel"),
  });

  const add = useMutation({
    mutationFn: () =>
      addShoppingMany(
        (suggestions ?? [])
          .filter((_, i) => selected.has(i))
          .map((item) => {
            const category = normalizeCategory(item.category);
            return { text: item.text, category, sort_order: categoryIndex(category) };
          }),
        person ?? "Hannes",
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["shopping"] });
      toast.success(`${selected.size} varor tillagda i handlarlistan`);
      setSuggestions(null);
    },
    onError: () => toast.error("Kunde inte lägga till varorna"),
  });

  // Startas från notisen "Veckan är planerad". Värdet vid montering räknas inte (t.ex. vid veckobyte).
  const handledTrigger = useRef(trigger);
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (trigger === handledTrigger.current) return;
    handledTrigger.current = trigger;
    suggest.mutate();
    container.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trigger]);

  if (!dishes.length) return null;

  if (!suggestions) {
    return (
      <div ref={container}>
        <Button
          variant="secondary"
          className="h-12 w-full rounded-xl"
          disabled={suggest.isPending}
          onClick={() => suggest.mutate()}
        >
          {suggest.isPending ? (
            <Loader2 className="mr-2 size-4 animate-spin" />
          ) : (
            <ShoppingBasket className="mr-2 size-4" />
          )}
          {suggest.isPending ? "Tar fram ingredienser…" : "Handla till veckans middagar"}
        </Button>
      </div>
    );
  }

  const toggle = (index: number) => {
    const next = new Set(selected);
    if (next.has(index)) next.delete(index);
    else next.add(index);
    setSelected(next);
  };

  return (
    <div ref={container} className="space-y-3 rounded-2xl border border-border bg-card p-4 shadow-soft">
      <div>
        <p className="font-display text-base text-foreground">Förslag till handlarlistan</p>
        <p className="text-xs text-muted-foreground">Bocka ur det ni redan har hemma.</p>
      </div>
      <ul className="space-y-1">
        {suggestions.map((item, index) => (
          <li key={`${item.text}-${index}`}>
            <label className="flex items-start gap-3 rounded-xl px-1 py-2">
              <input
                type="checkbox"
                checked={selected.has(index)}
                onChange={() => toggle(index)}
                className="mt-0.5 size-5 accent-primary"
              />
              <span className="min-w-0 flex-1">
                <span className="block text-sm text-foreground">{item.text}</span>
                <span className="block text-xs text-muted-foreground">
                  {CATEGORY_LABEL[normalizeCategory(item.category)]}
                  {item.dishes.length ? ` · ${item.dishes.join(", ")}` : ""}
                </span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      <div className="flex gap-2">
        <Button variant="ghost" className="h-11 rounded-xl" onClick={() => setSuggestions(null)}>
          Avbryt
        </Button>
        <Button
          className="h-11 flex-1 rounded-xl"
          disabled={!selected.size || add.isPending}
          onClick={() => add.mutate()}
        >
          <ShoppingBasket className="mr-2 size-4" />
          Lägg till {selected.size} varor
        </Button>
      </div>
    </div>
  );
}

type MealSuggestion = { day: string; dish: string; isNew: boolean };

function WeekSuggest({
  emptyDays,
  planned,
  favorites,
  recent,
  onAccept,
}: {
  emptyDays: string[];
  planned: string[];
  favorites: string[];
  recent: string[];
  onAccept: (accepted: MealSuggestion[]) => Promise<void>;
}) {
  const [suggestions, setSuggestions] = useState<MealSuggestion[] | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const suggest = useMutation({
    mutationFn: async () => {
      const res = await authFetch("/api/meal-suggest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ emptyDays, planned, favorites, recent }),
      });
      const body = (await res.json().catch(() => ({}))) as { suggestions?: MealSuggestion[]; error?: string };
      if (!res.ok) throw new Error(body.error ?? "Kunde inte ta fram förslag");
      return (body.suggestions ?? []).sort((a, b) => DAYS.indexOf(a.day as never) - DAYS.indexOf(b.day as never));
    },
    onSuccess: (items) => {
      setSuggestions(items);
      setSelected(new Set(items.map((i) => i.day)));
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Något gick fel"),
  });

  const accept = useMutation({
    mutationFn: () => onAccept((suggestions ?? []).filter((s) => selected.has(s.day))),
    onSuccess: () => setSuggestions(null),
    onError: () => toast.error("Kunde inte spara förslagen"),
  });

  if (!emptyDays.length) return null;

  if (!suggestions) {
    return (
      <Button
        variant="secondary"
        className="h-12 w-full rounded-xl"
        disabled={suggest.isPending}
        onClick={() => suggest.mutate()}
      >
        {suggest.isPending ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Wand2 className="mr-2 size-4" />}
        {suggest.isPending
          ? "Tänker ut middagar…"
          : emptyDays.length === 7
            ? "Föreslå veckans middagar"
            : `Föreslå middagar för ${emptyDays.length} tomma dagar`}
      </Button>
    );
  }

  return (
    <div className="space-y-3 rounded-2xl border border-border bg-card p-4 shadow-soft">
      <div>
        <p className="font-display text-base text-foreground">Förslag på middagar</p>
        <p className="text-xs text-muted-foreground">Mest från era sparade rätter, utan det ni ätit nyligen.</p>
      </div>
      <ul className="space-y-1">
        {suggestions.map((s) => (
          <li key={s.day}>
            <label className="flex items-center gap-3 rounded-xl px-1 py-2">
              <input
                type="checkbox"
                checked={selected.has(s.day)}
                onChange={() => {
                  const next = new Set(selected);
                  if (next.has(s.day)) next.delete(s.day);
                  else next.add(s.day);
                  setSelected(next);
                }}
                className="size-5 accent-primary"
              />
              <span className="w-16 shrink-0 text-xs capitalize text-muted-foreground">{s.day}</span>
              <span className="min-w-0 flex-1 text-sm text-foreground">
                {s.dish}
                {s.isNew ? <span className="ml-1.5 rounded-full bg-accent px-1.5 py-0.5 text-[10px] text-accent-foreground">ny</span> : null}
              </span>
            </label>
          </li>
        ))}
      </ul>
      <div className="flex gap-2">
        <Button variant="ghost" className="h-11 rounded-xl" onClick={() => suggest.mutate()} disabled={suggest.isPending}>
          {suggest.isPending ? <Loader2 className="size-4 animate-spin" /> : "Nya förslag"}
        </Button>
        <Button
          className="h-11 flex-1 rounded-xl"
          disabled={!selected.size || accept.isPending}
          onClick={() => accept.mutate()}
        >
          Använd {selected.size} förslag
        </Button>
      </div>
      <button type="button" onClick={() => setSuggestions(null)} className="h-9 w-full text-xs text-muted-foreground">
        Avbryt
      </button>
    </div>
  );
}

export function MealPlanner() {
  const queryClient = useQueryClient();
  const { person } = usePerson();
  const [weekStart, setWeekStart] = useState(() => mondayOf(new Date()));
  const currentWeek = isoDate(weekStart);

  const { data: plan = [] } = useQuery({ queryKey: ["mealPlan"], queryFn: fetchMealPlan });
  const { data: ideas = [] } = useQuery({ queryKey: ["mealIdeas"], queryFn: fetchMealIdeas });
  const [shopTrigger, setShopTrigger] = useState(0);

  const save = useMutation({
    mutationFn: async ({ day, dish }: { day: string; dish: string }) => {
      await saveMeal(currentWeek, day, dish);
      if (dish) await saveMealIdea(dish);
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["mealPlan"] });
      queryClient.invalidateQueries({ queryKey: ["mealIdeas"] });
      const wasLastEmpty =
        variables.dish && DAYS.every((d) => d === variables.day || dishFor(d));
      if (wasLastEmpty) nudgeShopping();
      notifyOthers(
        person,
        variables.dish
          ? `${person ?? "Någon"} satte ${variables.dish} på ${variables.day}`
          : `${person ?? "Någon"} rensade middagen på ${variables.day}`,
        `meal-${currentWeek}-${variables.day}`,
      );
    },
    onError: () => toast.error("Kunde inte spara middagen"),
  });

  const reuse = useMutation({
    mutationFn: async (week: string) => {
      const rows = plan.filter((p) => p.week_start === week && p.dish_text);
      for (const row of rows) {
        await saveMeal(currentWeek, row.day, row.dish_text);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["mealPlan"] });
      toast.success("Veckan återanvänd");
    },
  });

  const dishFor = (day: string) =>
    plan.find((p) => p.week_start === currentWeek && p.day === day)?.dish_text ?? "";

  const ideaFor = (dish: string) =>
    ideas.find((i) => i.text.trim().toLowerCase() === dish.trim().toLowerCase());

  const nudgeShopping = () =>
    toast.success("Veckan är planerad!", {
      action: { label: "Handla till veckan", onClick: () => setShopTrigger((n) => n + 1) },
      duration: 10_000,
    });

  // Rätter från de tre senaste veckorna före den här, så att förslagen varieras.
  const recentDishes = plan
    .filter((p) => p.week_start < currentWeek && p.week_start >= isoDate(addDays(weekStart, -21)) && p.dish_text)
    .map((p) => p.dish_text);

  const acceptSuggestions = async (accepted: MealSuggestion[]) => {
    for (const s of accepted) {
      await saveMeal(currentWeek, s.day, s.dish);
      await saveMealIdea(s.dish);
    }
    await queryClient.invalidateQueries({ queryKey: ["mealPlan"] });
    queryClient.invalidateQueries({ queryKey: ["mealIdeas"] });
    const filled = new Set([...DAYS.filter((d) => dishFor(d)), ...accepted.map((s) => s.day)]);
    if (filled.size === DAYS.length) nudgeShopping();
    else toast.success(`${accepted.length} middagar inlagda`);
  };

  const archive = useMemo(() => {
    const weeks = Array.from(new Set(plan.map((p) => p.week_start)))
      .filter((w) => w !== currentWeek)
      .sort()
      .reverse();
    return weeks.map((w) => ({
      week: w,
      dishes: plan.filter((p) => p.week_start === w && p.dish_text).map((p) => p.dish_text),
    }));
  }, [plan, currentWeek]);

  const ideaTexts = ideas.map((i) => i.text);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-2 rounded-2xl border border-border bg-card p-2 shadow-soft">
        <Button
          variant="ghost"
          size="icon"
          className="size-11 rounded-xl"
          aria-label="Föregående vecka"
          onClick={() => setWeekStart(addDays(weekStart, -7))}
        >
          <ChevronLeft className="size-5" />
        </Button>
        <div className="text-center">
          <p className="font-display text-base text-foreground">{formatWeekLabel(currentWeek)}</p>
          <p className="text-xs text-muted-foreground">
            {currentWeek === isoDate(mondayOf(new Date())) ? "Denna vecka" : "Vecka"}
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="size-11 rounded-xl"
          aria-label="Nästa vecka"
          onClick={() => setWeekStart(addDays(weekStart, 7))}
        >
          <ChevronRight className="size-5" />
        </Button>
      </div>

      <WeekSuggest
        key={`suggest-${currentWeek}`}
        emptyDays={DAYS.filter((d) => !dishFor(d))}
        planned={DAYS.map(dishFor).filter(Boolean)}
        favorites={ideaTexts}
        recent={recentDishes}
        onAccept={acceptSuggestions}
      />

      <div className="space-y-2">
        {DAYS.map((day, index) => (
          <DayField
            key={`${currentWeek}-${day}`}
            day={day}
            date={addDays(weekStart, index).toLocaleDateString("sv-SE", {
              day: "numeric",
              month: "short",
            })}
            value={dishFor(day)}
            ideas={ideaTexts}
            ideaFor={ideaFor}
            onSave={(dish) => save.mutate({ day, dish })}
          />
        ))}
      </div>

      <ShoppingFromMenu
        key={currentWeek}
        dishes={DAYS.map(dishFor).filter(Boolean)}
        trigger={shopTrigger}
      />

      <section className="space-y-2 pt-2">
        <h2 className="text-lg text-foreground">Arkiv</h2>
        {archive.length === 0 ? (
          <p className="text-sm text-muted-foreground">Inga tidigare veckor sparade än.</p>
        ) : (
          <ul className="space-y-2">
            {archive.map(({ week, dishes }) => (
              <li
                key={week}
                className="rounded-2xl border border-border bg-card p-3 shadow-soft"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-display text-sm text-foreground">
                      {formatWeekLabel(week)}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {dishes.join(" · ") || "Tom vecka"}
                    </p>
                  </div>
                  <Button
                    variant="secondary"
                    className="h-10 shrink-0 rounded-xl px-3 text-xs"
                    onClick={() => reuse.mutate(week)}
                  >
                    Återanvänd
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
