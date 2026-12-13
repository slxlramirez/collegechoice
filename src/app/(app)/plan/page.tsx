import Link from "next/link";
import { asc, eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { Task } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { daysFromToday } from "@/lib/format";
import { Card } from "@/components/ui";
import { TaskItem } from "@/components/plan";
import { AddTaskForm } from "@/components/plan-forms";

export const metadata = { title: "Game plan · College Choice" };

const WHO = { all: "Everyone", student: "Student", parent: "Parent" } as const;

export default async function PlanPage({ searchParams }: PageProps<"/plan">) {
  const user = await requireUser();
  const sp = await searchParams;
  const who = (typeof sp.who === "string" && sp.who in WHO ? sp.who : "all") as keyof typeof WHO;

  const db = await getDb();
  const [all, schools] = await Promise.all([
    db.query.tasks.findMany({
      where: eq(schema.tasks.householdId, user.householdId),
      orderBy: [sql`${schema.tasks.dueDate} asc nulls last`, asc(schema.tasks.createdAt)],
    }),
    db.query.schools.findMany({ where: eq(schema.schools.householdId, user.householdId), orderBy: [asc(schema.schools.name)] }),
  ]);
  const schoolOf = new Map(schools.map((s) => [s.id, { id: s.id, name: s.name }]));
  const mine = all.filter((t) => who === "all" || t.owner === who || t.owner === "both");

  const open = mine.filter((t) => !t.done);
  const groups: { title: string; tasks: Task[]; tone?: string }[] = [
    { title: "Overdue", tasks: open.filter((t) => t.dueDate && daysFromToday(t.dueDate) < 0), tone: "text-danger" },
    { title: "Next 30 days", tasks: open.filter((t) => t.dueDate && daysFromToday(t.dueDate) >= 0 && daysFromToday(t.dueDate) <= 30) },
    { title: "Later", tasks: open.filter((t) => t.dueDate && daysFromToday(t.dueDate) > 30) },
    { title: "No date yet", tasks: open.filter((t) => !t.dueDate) },
  ];
  const done = mine.filter((t) => t.done);
  const researching = schools.filter((s) => s.researchStatus === "pending" || s.researchStatus === "running").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl">Game plan</h1>
          <p className="mt-1 max-w-2xl text-muted">
            Every deadline and to-do across all the schools, in date order. Research adds each school&apos;s steps
            automatically; add your own anytime. Check things off as you go and everyone sees it.
          </p>
        </div>
        <div className="inline-flex gap-1 rounded-xl border border-line bg-paper p-1 text-sm">
          {(Object.keys(WHO) as (keyof typeof WHO)[]).map((k) => (
            <Link
              key={k}
              href={k === "all" ? "/plan" : `/plan?who=${k}`}
              className={`rounded-lg px-3 py-1.5 font-medium ${who === k ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink"}`}
            >
              {WHO[k]}
            </Link>
          ))}
        </div>
      </div>

      {researching > 0 && (
        <p className="rounded-xl border border-line bg-accent-soft px-4 py-2.5 text-sm text-accent">
          Still researching {researching} school{researching > 1 ? "s" : ""}; their steps will show up here when it finishes.
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          {groups
            .filter((g) => g.tasks.length)
            .map((g) => (
              <Card key={g.title}>
                <h2 className={`font-semibold ${g.tone ?? ""}`}>
                  {g.title} <span className="font-normal text-muted">({g.tasks.length})</span>
                </h2>
                <ul className="divide-y divide-line">
                  {g.tasks.map((t) => (
                    <TaskItem key={t.id} task={t} school={t.schoolId ? schoolOf.get(t.schoolId) : null} />
                  ))}
                </ul>
              </Card>
            ))}
          {open.length === 0 && (
            <Card className="text-muted">
              {all.length ? "Nothing open. Nice work." : "No steps yet. They appear as each school is researched."}
            </Card>
          )}
          {done.length > 0 && (
            <details className="rounded-2xl border border-line bg-surface px-6 py-4">
              <summary className="cursor-pointer font-semibold">Done ({done.length})</summary>
              <ul className="divide-y divide-line">
                {done.map((t) => (
                  <TaskItem key={t.id} task={t} school={t.schoolId ? schoolOf.get(t.schoolId) : null} />
                ))}
              </ul>
            </details>
          )}
        </div>
        <Card className="self-start">
          <h2 className="mb-3 font-semibold">Add a to-do</h2>
          <AddTaskForm schools={schools.map((s) => ({ id: s.id, name: s.name }))} />
        </Card>
      </div>
    </div>
  );
}
