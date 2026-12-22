import Link from "next/link";
import { asc, eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { Task } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { loadSchoolBadges } from "@/lib/school-data";
import { URGENCY_STYLE, urgencyOf, type Urgency } from "@/lib/urgency";
import { Card } from "@/components/ui";
import { PageHeader, SectionTitle } from "@/components/brand";
import { TaskItem } from "@/components/plan";
import { AddTaskForm } from "@/components/plan-forms";
import { PlanTabs } from "./tabs";

export const metadata = { title: "Game plan · Keep Your Kidneys" };

const WHO = { all: "Everyone", student: "Student", parent: "Parent" } as const;

const GROUPS: { key: Urgency; title: string; blurb: string }[] = [
  { key: "overdue", title: "Overdue", blurb: "Catch these up first." },
  { key: "week", title: "This week", blurb: "The next seven days." },
  { key: "month", title: "This month", blurb: "Coming up in the next 30 days." },
  { key: "later", title: "Later", blurb: "On the calendar, not urgent yet." },
  { key: "none", title: "No date yet", blurb: "Worth doing; nobody has set a deadline." },
];

export default async function PlanPage({ searchParams }: PageProps<"/plan">) {
  const user = await requireUser();
  const sp = await searchParams;
  const who = (typeof sp.who === "string" && sp.who in WHO ? sp.who : "all") as keyof typeof WHO;

  const db = await getDb();
  const [all, badges, schoolRows] = await Promise.all([
    db.query.tasks.findMany({
      where: eq(schema.tasks.householdId, user.householdId),
      orderBy: [sql`${schema.tasks.dueDate} asc nulls last`, asc(schema.tasks.createdAt)],
    }),
    loadSchoolBadges(user.householdId),
    db.query.schools.findMany({ where: eq(schema.schools.householdId, user.householdId), columns: { researchStatus: true } }),
  ]);
  const schools = [...badges.values()];
  const mine = all.filter((t) => who === "all" || t.owner === who || t.owner === "both");

  const open = mine.filter((t) => !t.done);
  const done = mine.filter((t) => t.done);
  const byGroup = new Map<Urgency, Task[]>(GROUPS.map((g) => [g.key, open.filter((t) => urgencyOf(t.dueDate) === g.key)]));
  const count = (k: Urgency) => byGroup.get(k)?.length ?? 0;
  const pctDone = mine.length ? Math.round((done.length / mine.length) * 100) : 0;
  const researching = schoolRows.filter((s) => s.researchStatus === "pending" || s.researchStatus === "running").length;

  const stats: { key: Urgency; label: string }[] = [
    { key: "overdue", label: "Overdue" },
    { key: "week", label: "This week" },
    { key: "month", label: "This month" },
  ];

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Every school, every deadline"
        title="Game plan"
        lede="Every deadline and to-do across all the schools, in date order. Research adds each school's steps; add your own anytime. Check things off and everyone sees it."
        aside={
          <div className="inline-flex gap-1 rounded-xl border border-line bg-surface p-1 text-sm">
            {(Object.keys(WHO) as (keyof typeof WHO)[]).map((k) => (
              <Link
                key={k}
                href={k === "all" ? "/plan" : `/plan?who=${k}`}
                className={`rounded-lg px-3 py-1.5 font-semibold ${who === k ? "bg-brand text-brand-ink" : "text-muted hover:text-ink"}`}
              >
                {WHO[k]}
              </Link>
            ))}
          </div>
        }
      />
      <PlanTabs active="dates" />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map((s) => (
          <a
            key={s.key}
            href={`#${s.key}`}
            className={`rounded-2xl border bg-surface p-4 transition hover:-translate-y-0.5 ${count(s.key) ? URGENCY_STYLE[s.key].ring : "border-line"}`}
          >
            <p className={`text-xs font-semibold uppercase tracking-[0.14em] ${count(s.key) ? URGENCY_STYLE[s.key].text : "text-muted"}`}>{s.label}</p>
            <p className={`mt-1 font-display text-4xl font-bold tabular-nums ${count(s.key) ? URGENCY_STYLE[s.key].text : "text-muted/50"}`}>{count(s.key)}</p>
          </a>
        ))}
        <div className="rounded-2xl border border-line bg-surface p-4">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-good">Done</p>
          <p className="mt-1 font-display text-4xl font-bold tabular-nums">
            {done.length}
            <span className="text-lg font-semibold text-muted"> / {mine.length}</span>
          </p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-paper" role="img" aria-label={`${pctDone}% done`}>
            <div className="h-full rounded-full bg-good" style={{ width: `${pctDone}%` }} />
          </div>
        </div>
      </div>

      {researching > 0 && (
        <p className="rounded-xl border border-line bg-accent-soft px-4 py-2.5 text-sm text-accent">
          Still researching {researching} school{researching > 1 ? "s" : ""}; their steps will show up here when it finishes.
        </p>
      )}

      <div className="grid gap-8 lg:grid-cols-[1fr_340px]">
        <div className="space-y-8">
          {GROUPS.filter((g) => count(g.key)).map((g) => (
            <section key={g.key} id={g.key} className="scroll-mt-6">
              <SectionTitle count={count(g.key)} tone={g.key === "none" ? "" : URGENCY_STYLE[g.key].text}>
                {g.title}
              </SectionTitle>
              <p className="-mt-2 mb-3 text-sm text-muted">{g.blurb}</p>
              <Card padded={false} className={`px-5 ${g.key === "overdue" ? "border-due-overdue/40" : ""}`}>
                <ul className="divide-y divide-line">
                  {byGroup.get(g.key)!.map((t) => (
                    <TaskItem key={t.id} task={t} school={t.schoolId ? badges.get(t.schoolId) : null} />
                  ))}
                </ul>
              </Card>
            </section>
          ))}
          {open.length === 0 && (
            <Card className="text-center">
              <p className="font-display text-2xl font-bold">{all.length ? "All caught up. 🎉" : "No steps yet."}</p>
              <p className="mt-1 text-muted">{all.length ? "Nothing open. Nice work." : "They appear as each school is researched."}</p>
            </Card>
          )}
          {done.length > 0 && (
            <details className="rounded-2xl border border-line bg-surface px-5 py-4">
              <summary className="cursor-pointer font-display text-xl font-bold">
                Done <span className="ml-1 rounded-full bg-good-soft px-2 py-0.5 font-sans text-xs font-semibold text-good">{done.length}</span>
              </summary>
              <ul className="divide-y divide-line">
                {done.map((t) => (
                  <TaskItem key={t.id} task={t} school={t.schoolId ? badges.get(t.schoolId) : null} />
                ))}
              </ul>
            </details>
          )}
        </div>
        <Card className="self-start lg:sticky lg:top-6">
          <h2 className="mb-3 font-display text-xl font-bold">Add a to-do</h2>
          <AddTaskForm schools={schools.map((s) => ({ id: s.id, name: s.name }))} />
        </Card>
      </div>
    </div>
  );
}
