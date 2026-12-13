import Link from "next/link";
import { and, asc, eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { Badge, Card } from "@/components/ui";
import { TaskItem } from "@/components/plan";

// National College Decision Day: most schools' enrollment-deposit deadline.
const DECISION_DAY = new Date("2027-05-01T23:59:59-05:00");

function daysUntil(date: Date): number {
  return Math.max(0, Math.ceil((date.getTime() - Date.now()) / 86_400_000));
}

type Step = { n: number; title: string; blurb: string; who: "both" | "student" | "parent"; href?: string };

const STEPS: Step[] = [
  {
    n: 1,
    title: "Student profile",
    blurb: "Basics, GPA and test scores, activities, and a resume that gets parsed for you. Also the athletic profile.",
    who: "student",
  },
  {
    n: 2,
    title: "Schools",
    blurb: "Add a school and we research its deadlines, costs, aid forms and scholarships, and add the steps to your game plan.",
    who: "both",
    href: "/schools",
  },
  {
    n: 3,
    title: "Aid by school",
    blurb: "A FAFSA and CSS checklist with completeness for each school, merit and need awards, and award letter parsing.",
    who: "both",
  },
  {
    n: 4,
    title: "Funding & the gap",
    blurb: "Four-year cost for each school, with free money, family budget and loans each shown separately.",
    who: "parent",
  },
  {
    n: 5,
    title: "Scholarships",
    blurb: "Outside scholarships matched to the student profile, with deadlines tracked.",
    who: "both",
  },
  {
    n: 6,
    title: "Fit & decision",
    blurb: "Each of you scores fit privately, then you compare side by side.",
    who: "both",
  },
];

export default async function HomePage() {
  const user = await requireUser();
  const db = await getDb();
  const [members, openTasks, schools] = await Promise.all([
    db.query.users.findMany({ where: eq(schema.users.householdId, user.householdId) }),
    db.query.tasks.findMany({
      where: and(eq(schema.tasks.householdId, user.householdId), eq(schema.tasks.done, false)),
      orderBy: [sql`${schema.tasks.dueDate} asc nulls last`, asc(schema.tasks.createdAt)],
      limit: 6,
    }),
    db.query.schools.findMany({ where: eq(schema.schools.householdId, user.householdId) }),
  ]);
  const schoolOf = new Map(schools.map((s) => [s.id, { id: s.id, name: s.name }]));
  const isParent = user.role === "parent";
  const hasStudent = members.some((m) => m.role === "student");

  const daysLeft = daysUntil(DECISION_DAY);
  const steps = STEPS.filter((s) => isParent || s.who !== "parent");

  return (
    <div className="space-y-8">
      <section className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-sm font-medium uppercase tracking-widest text-accent">
            {isParent ? "Parent" : "Student"}
          </p>
          <h1 className="mt-1 font-display text-4xl tracking-tight">Hi, {user.name.split(" ")[0]}.</h1>
          <p className="mt-2 max-w-xl text-muted">
            {isParent
              ? "This is your family's shared workspace for choosing a school on fit and on finances."
              : "This is where we'll figure out which school fits you best, and how to pay for it."}
          </p>
        </div>
        <Card className="shrink-0 md:w-64">
          <p className="text-sm text-muted">Decision Day · May 1</p>
          <p className="mt-1 font-display text-4xl">{daysLeft}</p>
          <p className="text-sm text-muted">days to commit</p>
        </Card>
      </section>

      {isParent && !hasStudent && (
        <Card className="flex flex-col gap-3 border-accent/40 bg-accent-soft sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-semibold">Invite your student</p>
            <p className="text-sm text-muted">They fill in their own profile, activities and resume.</p>
          </div>
          <Link
            href="/household"
            className="rounded-lg bg-brand px-4 py-2.5 text-center text-sm font-semibold text-brand-ink"
          >
            Send invite
          </Link>
        </Card>
      )}

      {openTasks.length > 0 && (
        <section>
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="font-display text-2xl">Up next</h2>
            <Link href="/plan" className="text-sm font-medium text-brand hover:underline">
              Full game plan →
            </Link>
          </div>
          <Card padded={false} className="px-6">
            <ul className="divide-y divide-line">
              {openTasks.map((t) => (
                <TaskItem key={t.id} task={t} school={t.schoolId ? schoolOf.get(t.schoolId) : null} />
              ))}
            </ul>
          </Card>
        </section>
      )}

      <section>
        <h2 className="mb-4 font-display text-2xl">The road to May 1</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {steps.map((s) => {
            const body = (
              <>
                <div className="flex items-center justify-between">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-paper font-display text-sm">
                    {s.n}
                  </span>
                  {s.href ? (
                    <Badge tone="good">Open</Badge>
                  ) : s.who === "parent" ? (
                    <Badge tone="accent">Parents only</Badge>
                  ) : (
                    <Badge>Coming soon</Badge>
                  )}
                </div>
                <h3 className="mt-4 font-semibold">{s.title}</h3>
                <p className="mt-1 text-sm text-muted">{s.blurb}</p>
              </>
            );
            return s.href ? (
              <Link
                key={s.n}
                href={s.href}
                className="flex flex-col rounded-2xl border border-line bg-surface p-6 transition hover:border-brand/50"
              >
                {body}
              </Link>
            ) : (
              <Card key={s.n} className="flex flex-col">
                {body}
              </Card>
            );
          })}
        </div>
      </section>
    </div>
  );
}
