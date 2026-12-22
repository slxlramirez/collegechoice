import Link from "next/link";

const TABS = [
  { key: "schools", href: "/plan/schools", label: "By school" },
  { key: "dates", href: "/plan", label: "By date" },
  { key: "guide", href: "/plan/guide", label: "Plan guide" },
  { key: "conversations", href: "/plan/conversations", label: "Conversations" },
] as const;

export function PlanTabs({ active }: { active: (typeof TABS)[number]["key"] }) {
  return (
    <nav aria-label="Game plan" className="max-w-full overflow-x-auto [scrollbar-width:none]">
      <div className="inline-flex gap-1 rounded-xl border border-line bg-paper p-1">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={t.href}
            aria-current={active === t.key ? "page" : undefined}
            className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition ${active === t.key ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink"}`}
          >
            {t.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
