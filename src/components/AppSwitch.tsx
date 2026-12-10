/** Byter mellan apparna i samma projekt. Ligger överst i båda. */
const APPS = [["hemma", "Hemma", "/"], ["resa", "Tågluff", "/resa"]] as const;

export function AppSwitch({ current }: { current: (typeof APPS)[number][0] }) {
  return (
    <nav aria-label="Byt app" className="flex rounded-xl bg-muted p-1">
      {APPS.map(([key, label, href]) => (
        <a
          key={key}
          href={href}
          aria-current={key === current ? "page" : undefined}
          onClick={(e) => { if (key === current) e.preventDefault(); }}
          className={`flex min-h-11 items-center rounded-lg px-4 font-medium ${key === current ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"}`}
        >
          {label}
        </a>
      ))}
    </nav>
  );
}
