import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  BellOff,
  Check,
  Minus,
  Pencil,
  Plus,
  Repeat,
  ShoppingCart,
  Sparkles,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import {
  QUICK_ITEMS,
  addShoppingMany,
  fetchShoppingHistory,
  forgetShoppingHistory,
  splitShoppingInput,
  clearDoneShopping,
  cleanPurpose,
  shoppingPurposes,
  deleteShopping,
  fetchShopping,
  formatDeadline,
  restoreShopping,
  fromLocalInput,
  toLocalInput,
  updateShopping,
  type ShoppingItem,
} from "@/lib/hemma";
import { EditableText } from "@/components/EditableText";
import { notifyOthers } from "@/lib/notify";
import { usePerson } from "@/lib/person-context";
import { CATEGORY_LABEL, categoryIndex, guessCategory, normalizeCategory } from "@/lib/store-order";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";

export function ShoppingList() {
  const { person } = usePerson();
  const queryClient = useQueryClient();
  const [text, setText] = useState("");
  const [reminderFor, setReminderFor] = useState<string | null>(null);
  const [storeMode, setStoreMode] = useState(false);
  const [sorting, setSorting] = useState(false);
  // "Till vad?" – fylls i när man lägger till och ligger kvar tills man rensar det.
  const [purpose, setPurpose] = useState("");
  const [showPurpose, setShowPurpose] = useState(false);
  const [purposeFilter, setPurposeFilter] = useState<string | null>(null);
  const [purposeFor, setPurposeFor] = useState<string | null>(null);

  const { data: items = [] } = useQuery({ queryKey: ["shopping"], queryFn: fetchShopping });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["shopping"] });

  const { data: history = [] } = useQuery({
    queryKey: ["shoppingHistory"],
    queryFn: fetchShoppingHistory,
    staleTime: 60_000,
  });

  const add = useMutation({
    mutationFn: ({ values, purpose: forWhat }: { values: string[]; purpose: string | null }) =>
      addShoppingMany(
        values.map((value) => {
          const category = guessCategory(value);
          return { text: value, category, sort_order: categoryIndex(category), purpose: forWhat };
        }),
        person ?? "Hannes",
      ),
    onSuccess: (_data, { values, purpose: forWhat }) => {
      invalidate();
      if (values.length > 1) toast.success(`${values.length} varor tillagda`);
      const till = forWhat ? ` till ${forWhat}` : "";
      notifyOthers(person, `${person ?? "Någon"} lade till "${values.join(", ")}"${till} i handlarlistan`);
    },
    onError: () => toast.error("Kunde inte lägga till varan"),
  });

  const forget = useMutation({
    mutationFn: forgetShoppingHistory,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["shoppingHistory"] }),
  });

  // Förslag: det ni brukar köpa och som inte redan står på listan. Fasta förslag fyller ut i början.
  const onList = new Set(items.filter((i) => !i.done).map((i) => i.text.trim().toLowerCase()));
  const suggestions = [
    ...history.map((h) => ({ key: h.key, text: h.text, fromHistory: true })),
    ...QUICK_ITEMS.map((q) => ({ key: q.toLowerCase(), text: q, fromHistory: false })),
  ]
    .filter((s, index, all) => all.findIndex((o) => o.key === s.key) === index)
    .filter((s) => !onList.has(s.key))
    .slice(0, 16);

  // Ändringar syns direkt (även med dålig täckning i affären) och skickas när nätet finns.
  const update = useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Partial<ShoppingItem> }) =>
      updateShopping(id, patch),
    onMutate: async ({ id, patch }) => {
      await queryClient.cancelQueries({ queryKey: ["shopping"] });
      const previous = queryClient.getQueryData<ShoppingItem[]>(["shopping"]);
      queryClient.setQueryData<ShoppingItem[]>(["shopping"], (old) =>
        old?.map((item) => (item.id === id ? { ...item, ...patch } : item)),
      );
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) queryClient.setQueryData(["shopping"], context.previous);
      toast.error("Kunde inte spara ändringen");
    },
    onSettled: (_data, _error, { patch }) => {
      invalidate();
      // Avbockning uppdaterar köphistoriken i databasen.
      if (patch.done) queryClient.invalidateQueries({ queryKey: ["shoppingHistory"] });
    },
  });

  const remove = useMutation({
    mutationFn: (item: ShoppingItem) => deleteShopping(item.id),
    onSuccess: (_data, item) => {
      invalidate();
      toast(`”${item.text}” borttagen`, {
        action: {
          label: "Ångra",
          onClick: () =>
            void restoreShopping(item)
              .then(invalidate)
              .catch(() => toast.error("Kunde inte ångra")),
        },
      });
    },
    onError: () => toast.error("Kunde inte ta bort varan"),
  });

  const clear = useMutation({
    mutationFn: () => clearDoneShopping(items),
    onSuccess: () => {
      invalidate();
      toast.success("Avklarade varor rensade");
    },
  });

  const submit = (value: string) => {
    const values = splitShoppingInput(value);
    if (!values.length) return;
    add.mutate({ values, purpose: cleanPurpose(purpose) });
    setText("");
  };

  // Håll skärmen tänd i butiksläget.
  useEffect(() => {
    if (!storeMode || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const request = async () => {
      try {
        lock = await navigator.wakeLock.request("screen");
        if (cancelled) void lock.release();
      } catch {
        /* t.ex. låg batterinivå – inte kritiskt */
      }
    };
    void request();
    const onVisible = () => {
      if (document.visibilityState === "visible") void request();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      void lock?.release();
    };
  }, [storeMode]);

  const check = (item: ShoppingItem, checked: boolean) => {
    update.mutate({
      id: item.id,
      patch: { done: checked, completed_by: checked ? (person ?? null) : null },
    });
    if (checked) {
      notifyOthers(person, `${person ?? "Någon"} bockade av "${item.text}"`, `shop-${item.id}`);
    }
  };

  const sortByStore = async () => {
    if (!items.length) return;
    setSorting(true);
    try {
      const result = { items: items.map((item) => ({ id: item.id, category: guessCategory(item.text) })) };
      await Promise.all(
        result.items.map((row) =>
          updateShopping(row.id, {
            category: normalizeCategory(row.category),
            sort_order: categoryIndex(row.category),
          }),
        ),
      );
      invalidate();
      toast.success("Listan är sorterad i butiksordning");
    } catch {
      toast.error("Kunde inte sortera listan just nu");
    } finally {
      setSorting(false);
    }
  };

  const doneCount = items.filter((i) => i.done).length;

  const purposes = shoppingPurposes(items);
  const activeFilter =
    purposeFilter && purposes.some((p) => p.purpose.toLowerCase() === purposeFilter.toLowerCase())
      ? purposeFilter
      : null;
  const visible = activeFilter
    ? items.filter((i) => cleanPurpose(i.purpose)?.toLowerCase() === activeFilter.toLowerCase())
    : items;

  const purposeChips =
    purposes.length > 0 ? (
      <div className="-mx-4 overflow-x-auto px-4 no-scrollbar">
        <div className="flex w-max gap-2 pb-1" role="group" aria-label="Visa varor till">
          <button
            type="button"
            onClick={() => setPurposeFilter(null)}
            aria-pressed={!activeFilter}
            className={`rounded-full px-4 py-2 text-sm ${
              !activeFilter ? "bg-primary text-primary-foreground" : "border border-border bg-card text-secondary-foreground"
            }`}
          >
            Allt
          </button>
          {purposes.map((p) => {
            const on = activeFilter?.toLowerCase() === p.purpose.toLowerCase();
            return (
              <button
                key={p.purpose.toLowerCase()}
                type="button"
                onClick={() => setPurposeFilter(on ? null : p.purpose)}
                aria-pressed={on}
                className={`flex items-center gap-1.5 rounded-full px-4 py-2 text-sm ${
                  on ? "bg-primary text-primary-foreground" : "border border-border bg-card text-secondary-foreground"
                }`}
              >
                <Tag className="size-3.5" />
                {p.purpose}
                <span className="opacity-70">{p.open}</span>
              </button>
            );
          })}
        </div>
      </div>
    ) : null;

  const groups = Array.from(
    visible.reduce((map, item) => {
      const key = normalizeCategory(item.category);
      const list = map.get(key) ?? [];
      list.push(item);
      map.set(key, list);
      return map;
    }, new Map<string, ShoppingItem[]>()),
  ).sort((a, b) => categoryIndex(a[0]) - categoryIndex(b[0]));

  if (storeMode) {
    return (
      <div className="space-y-5">
        <button
          type="button"
          onClick={() => setStoreMode(false)}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary text-sm font-medium text-primary-foreground"
        >
          <Pencil className="size-4" />
          Lämna butiksläget
        </button>
        <p className="text-center text-xs text-muted-foreground">
          Butiksläge: bocka av varor – avbockade hamnar sist och skärmen hålls tänd.
        </p>

        {purposeChips}

        {groups.map(([key, list]) => (
          <section key={key}>
            <h2 className="mb-2 text-sm font-medium uppercase tracking-wide text-muted-foreground">
              {CATEGORY_LABEL[key as keyof typeof CATEGORY_LABEL] ?? "Övrigt"}
            </h2>
            <ul className="space-y-2">
              {[...list].sort((a, b) => Number(a.done) - Number(b.done)).map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => check(item, !item.done)}
                    className={`flex w-full items-center gap-3 rounded-2xl border border-border p-4 text-left shadow-soft ${
                      item.done ? "bg-muted" : "bg-card"
                    }`}
                  >
                    <span
                      aria-hidden
                      className={`flex size-7 shrink-0 items-center justify-center rounded-md border-2 ${
                        item.done
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-primary"
                      }`}
                    >
                      {item.done ? <Check className="size-4" /> : null}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span
                        className={`block text-lg ${
                          item.done ? "text-muted-foreground line-through" : "text-foreground"
                        }`}
                      >
                        {item.text}
                      </span>
                      {item.purpose ? (
                        <span className="block text-xs text-muted-foreground">Till {item.purpose}</span>
                      ) : null}
                    </span>
                    {item.qty > 1 ? (
                      <span className="rounded-lg bg-muted px-2 py-1 text-sm font-medium">
                        {item.qty} st
                      </span>
                    ) : null}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}

        {visible.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">Listan är tom.</p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit(text);
        }}
        className="flex gap-2"
      >
        <Input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Lägg till vara, t.ex. mjölk, ägg, bröd"
          className="h-12 rounded-xl bg-card"
          aria-label="Ny vara"
        />
        <Button
          type="button"
          size="icon"
          variant={cleanPurpose(purpose) ? "default" : "outline"}
          onClick={() => setShowPurpose((v) => !v)}
          className="h-12 w-12 shrink-0 rounded-xl"
          aria-label="Ange vad varorna handlas till"
          aria-expanded={showPurpose}
        >
          <Tag className="size-5" />
        </Button>
        <Button type="submit" size="icon" className="h-12 w-12 shrink-0 rounded-xl">
          <Plus className="size-5" />
          <span className="sr-only">Lägg till</span>
        </Button>
      </form>

      {showPurpose || cleanPurpose(purpose) ? (
        <div className="-mt-3 flex items-center gap-2">
          <Input
            value={purpose}
            onChange={(e) => setPurpose(e.target.value)}
            placeholder="Till vad? T.ex. Nyårsefterrätt (valfritt)"
            className="h-11 rounded-xl bg-card"
            aria-label="Vad varorna handlas till"
            list="shopping-purposes"
          />
          {cleanPurpose(purpose) ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-11 w-11 shrink-0 rounded-xl"
              onClick={() => {
                setPurpose("");
                setShowPurpose(false);
              }}
              aria-label="Rensa vad varorna handlas till"
            >
              <X className="size-4" />
            </Button>
          ) : null}
        </div>
      ) : null}
      <datalist id="shopping-purposes">
        {purposes.map((p) => (
          <option key={p.purpose.toLowerCase()} value={p.purpose} />
        ))}
      </datalist>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setStoreMode(true)}
          className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-primary text-sm font-medium text-primary-foreground active:opacity-90"
        >
          <ShoppingCart className="size-4" />
          Jag är i affären
        </button>
        <button
          type="button"
          onClick={sortByStore}
          disabled={sorting || items.length === 0}
          className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl border border-border bg-card text-sm text-secondary-foreground active:bg-accent disabled:opacity-50"
        >
          <Sparkles className="size-4" />
          {sorting ? "Sorterar…" : "Sortera i butiksordning"}
        </button>
      </div>

      <div className="-mx-4 overflow-x-auto px-4 no-scrollbar">
        <div className="flex w-max gap-2 pb-1">
          {suggestions.map((suggestion) => (
            <span
              key={suggestion.key}
              className="flex items-center rounded-full border border-border bg-card text-sm text-secondary-foreground shadow-soft"
            >
              <button
                type="button"
                onClick={() => submit(suggestion.text)}
                className="rounded-full py-2 pl-4 pr-3 active:bg-accent"
              >
                {suggestion.text}
              </button>
              {suggestion.fromHistory ? (
                <button
                  type="button"
                  onClick={() => forget.mutate(suggestion.key)}
                  aria-label={`Sluta föreslå ${suggestion.text}`}
                  className="-ml-1 mr-1 flex size-7 items-center justify-center rounded-full text-muted-foreground active:bg-accent"
                >
                  <X className="size-3" />
                </button>
              ) : null}
            </span>
          ))}
        </div>
      </div>

      {purposeChips}

      {groups.map(([key, list]) => (
        <section key={key}>
          {groups.length > 1 ? (
            <h2 className="mb-2 text-sm font-medium uppercase tracking-wide text-muted-foreground">
              {CATEGORY_LABEL[key as keyof typeof CATEGORY_LABEL] ?? "Övrigt"}
            </h2>
          ) : null}
          <ul className="space-y-2">
            {list.map((item) => (
              <li key={item.id} className="rounded-2xl border border-border bg-card p-3 shadow-soft">
                <div className="flex items-start gap-3">
                  <Checkbox
                    checked={item.done}
                    onCheckedChange={(checked) => check(item, Boolean(checked))}
                    className="mt-1 size-6 rounded-md"
                    aria-label={`Bocka av ${item.text}`}
                  />
                  <div className="min-w-0 flex-1">
                    <EditableText
                      value={item.text}
                      label={`namnet på ${item.text}`}
                      onSave={(next) => update.mutate({ id: item.id, patch: { text: next } })}
                      className={`truncate text-base ${item.done ? "text-muted-foreground line-through" : "text-foreground"}`}
                    />
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Tillagd av {item.added_by ?? "okänd"}
                      {item.completed_by ? ` · bockad av ${item.completed_by}` : ""}
                    </p>
                    {item.purpose ? (
                      <button
                        type="button"
                        onClick={() => setPurposeFilter(item.purpose)}
                        className="mt-1 inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs text-secondary-foreground"
                      >
                        <Tag className="size-3" />
                        Till {item.purpose}
                      </button>
                    ) : null}
                    {item.reminder ? (
                      <p className="mt-1 text-xs text-clay">
                        Påminnelse {formatDeadline(item.reminder)}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 items-center gap-1 rounded-xl bg-muted p-1">
                    <button
                      type="button"
                      aria-label="Minska antal"
                      onClick={() =>
                        update.mutate({ id: item.id, patch: { qty: Math.max(1, item.qty - 1) } })
                      }
                      className="flex size-8 items-center justify-center rounded-lg text-foreground active:bg-accent"
                    >
                      <Minus className="size-4" />
                    </button>
                    <span className="w-6 text-center text-sm font-medium">{item.qty}</span>
                    <button
                      type="button"
                      aria-label="Öka antal"
                      onClick={() => update.mutate({ id: item.id, patch: { qty: item.qty + 1 } })}
                      className="flex size-8 items-center justify-center rounded-lg text-foreground active:bg-accent"
                    >
                      <Plus className="size-4" />
                    </button>
                  </div>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      update.mutate({ id: item.id, patch: { recurring: !item.recurring } })
                    }
                    className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs ${
                      item.recurring
                        ? "bg-primary text-primary-foreground"
                        : "border border-border text-muted-foreground"
                    }`}
                  >
                    <Repeat className="size-3.5" />
                    Återkommande
                  </button>
                  <button
                    type="button"
                    onClick={() => setReminderFor(reminderFor === item.id ? null : item.id)}
                    className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs ${
                      item.reminder
                        ? "bg-accent text-accent-foreground"
                        : "border border-border text-muted-foreground"
                    }`}
                  >
                    {item.reminder ? (
                      <Bell className="size-3.5" />
                    ) : (
                      <BellOff className="size-3.5" />
                    )}
                    Påminnelse
                  </button>
                  <button
                    type="button"
                    onClick={() => setPurposeFor(purposeFor === item.id ? null : item.id)}
                    className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs ${
                      item.purpose
                        ? "bg-accent text-accent-foreground"
                        : "border border-border text-muted-foreground"
                    }`}
                  >
                    <Tag className="size-3.5" />
                    Till
                  </button>
                  <button
                    type="button"
                    onClick={() => remove.mutate(item)}
                    aria-label={`Ta bort ${item.text}`}
                    className="ml-auto flex size-9 items-center justify-center rounded-full text-muted-foreground active:bg-accent"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>

                {reminderFor === item.id ? (
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Input
                      type="datetime-local"
                      defaultValue={toLocalInput(item.reminder)}
                      onChange={(e) =>
                        update.mutate({
                          id: item.id,
                          patch: { reminder: fromLocalInput(e.target.value), notified_at: null },
                        })
                      }
                      className="h-11 flex-1 rounded-xl"
                      aria-label="Påminnelsetid"
                    />
                    {item.reminder ? (
                      <Button
                        variant="ghost"
                        className="h-11 rounded-xl"
                        onClick={() => update.mutate({ id: item.id, patch: { reminder: null } })}
                      >
                        Ta bort
                      </Button>
                    ) : null}
                  </div>
                ) : null}

                {purposeFor === item.id ? (
                  <form
                    className="mt-2 flex flex-wrap gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const value = new FormData(e.currentTarget).get("purpose");
                      update.mutate({ id: item.id, patch: { purpose: cleanPurpose(String(value ?? "")) } });
                      setPurposeFor(null);
                    }}
                  >
                    <Input
                      name="purpose"
                      defaultValue={item.purpose ?? ""}
                      placeholder="Till vad? T.ex. Nyårsefterrätt"
                      className="h-11 flex-1 rounded-xl"
                      aria-label={`Vad ${item.text} handlas till`}
                      list="shopping-purposes"
                      autoFocus
                    />
                    <Button type="submit" className="h-11 rounded-xl">
                      Spara
                    </Button>
                    {item.purpose ? (
                      <Button
                        type="button"
                        variant="ghost"
                        className="h-11 rounded-xl"
                        onClick={() => {
                          update.mutate({ id: item.id, patch: { purpose: null } });
                          setPurposeFor(null);
                        }}
                      >
                        Ta bort
                      </Button>
                    ) : null}
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ))}

      {activeFilter && visible.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          Inga varor till {activeFilter}.
        </p>
      ) : null}

      {items.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          Listan är tom — lägg till något ovan.
        </p>
      ) : null}

      {doneCount > 0 ? (
        <Button
          variant="secondary"
          className="h-12 w-full rounded-xl"
          onClick={() => clear.mutate()}
        >
          Rensa {doneCount} avklarade (återkommande nollställs)
        </Button>
      ) : null}
    </div>
  );
}
