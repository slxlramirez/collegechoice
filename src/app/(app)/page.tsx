import Link from "next/link";
import { and, asc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { Badge, Card } from "@/components/ui";
import { TaskItem } from "@/components/plan";
import { loadSchoolBadges, loadSchoolRows } from "@/lib/school-data";
import { money, todayIso } from "@/lib/format";
import { STATUS_LABELS } from "@/lib/schools";
import { SchoolMark } from "./schools/tabs";
import { FocusCard, type ScholarshipPick } from "@/components/focus-card";
import { noticeRecipientsOf } from "@/lib/scholarship-notices";
import { todaysFocus } from "@/lib/focus";
import { BigRocks } from "@/components/big-rocks";
import { pickRocks } from "@/lib/big-rocks";
import { loadRockItems } from "@/lib/big-rocks-data";
import { ONBOARDING_STEPS, getFamilyProfile, getStudentProfile, householdStudent } from "@/lib/profile";
import { LEAN_COPY, buildPath, leanOf } from "@/lib/parent-path";
import { pathFacts } from "@/lib/parent-path-facts";
import { PathList } from "@/components/path-list";
import { DueChip, PageHeader } from "@/components/brand";
import { IN_PROGRESS, SCHOLARSHIP_LABEL, TRACKED } from "@/lib/scholarship-status";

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
    blurb: "Outside scholarships matched to the student profile. Track the ones you're going for and they join the game plan.",
    who: "both",
    href: "/scholarships",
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
  const [members, openTasks, trackedScholarships] = await Promise.all([
    db.query.users.findMany({ where: eq(schema.users.householdId, user.householdId) }),
    db.query.tasks.findMany({
      where: and(eq(schema.tasks.householdId, user.householdId), eq(schema.tasks.done, false)),
      orderBy: [sql`${schema.tasks.dueDate} asc nulls last`, asc(schema.tasks.createdAt)],
      limit: 6,
    }),
    db.query.scholarships.findMany({
      where: and(eq(schema.scholarships.householdId, user.householdId), inArray(schema.scholarships.status, [...TRACKED])),
      orderBy: [sql`${schema.scholarships.deadline} asc nulls last`],
    }),
  ]);
  const working = trackedScholarships.filter((s) => IN_PROGRESS.includes(s.status));
  const waiting = trackedScholarships.filter((s) => s.status === "submitted");
  const wonPerYear = trackedScholarships.reduce((t, s) => t + (s.status === "won" ? (s.wonAnnualAmount ?? 0) : 0), 0);
  const schoolOf = await loadSchoolBadges(user.householdId);
  const student = user.role === "student" ? user : await householdStudent(user.householdId);
  const studentProfile = student ? await getStudentProfile(student.id) : undefined;
  const rockItems = await loadRockItems(user.householdId);
  const [rows, today] = await Promise.all([loadSchoolRows(user.householdId, user), todaysFocus(user, rockItems)]);
  // The three biggest things ahead of the family, apart from the to-do that is already today's one thing.
  const focusTaskId = today.focus && !today.focus.doneAt && today.focus.key.startsWith("task:") ? today.focus.key.slice("task:".length) : null;
  const rocks = pickRocks(rockItems, todayIso(), { skipTaskId: focusTaskId });
  const inHand = (st: string) => st === "admitted" || st === "committed";
  const gapRows = rows
    .filter((r) => r.status !== "denied")
    .sort((a, b) => Number(inHand(b.status)) - Number(inHand(a.status)) || (a.gap ?? Infinity) - (b.gap ?? Infinity));
  const best = gapRows.find((r) => inHand(r.status) && r.gap != null);
  const isParent = user.role === "parent";
  const hasParent = members.some((m) => m.role === "parent");
  // the parent's path from the first-sign-in quiz: shown until every step is done
  const family = isParent ? await getFamilyProfile(user.householdId) : null;
  const path = family ? buildPath(family, await pathFacts(user.householdId, family)) : [];
  const pathLeft = path.filter((s) => !s.done).length;
  // A "Decide on X" pick gets "Add to scholarships", which emails the rest of the family (if they have it on)
  const pickId = today.focus?.key.startsWith("scholarship:") ? today.focus.key.slice("scholarship:".length) : null;
  const pick = pickId
    ? await db.query.scholarships.findFirst({ where: and(eq(schema.scholarships.id, pickId), eq(schema.scholarships.householdId, user.householdId)) })
    : undefined;
  const scholarshipPick: ScholarshipPick | null = pickId
    ? {
        notify: noticeRecipientsOf(members, user.id),
        addedByMe: !!pick && pick.trackedById === user.id,
        emailSent: !!pick?.trackedNoticeAt,
      }
    : null;

  // Until the schools are in order, Home points at the per-school plan.
  const planStarted = await db.query.schoolPlans.findFirst({ where: and(eq(schema.schoolPlans.householdId, user.householdId), isNotNull(schema.schoolPlans.rank)) });

  const daysLeft = daysUntil(DECISION_DAY);
  const steps = STEPS.filter((s) => isParent || s.who !== "parent");

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={isParent ? "Parent" : "Student"}
        title={`Hi, ${user.name.split(" ")[0]}.`}
        lede={
          isParent
            ? "This is your family's shared workspace for choosing a school on fit and on finances."
            : "This is where we'll figure out which school fits you best, and how to pay for it."
        }
        aside={
          <Card className="w-full shrink-0 !p-5 sm:w-60">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand">Decision Day · May 1</p>
            <p className="mt-1 font-display text-5xl font-bold tabular-nums">{daysLeft}</p>
            <p className="text-sm text-muted">days to commit</p>
          </Card>
        }
      />

      {!isParent && !hasParent && (
        <Card className="flex flex-col gap-3 border-accent/40 bg-accent-soft sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-semibold">Bring in a parent</p>
            <p className="text-sm text-muted">They handle the money side (budget, savings, the FAFSA), privately. You handle being impressive.</p>
          </div>
          <Link href="/household" className="rounded-lg bg-brand px-4 py-2.5 text-center text-sm font-semibold text-brand-ink">
            Send invite
          </Link>
        </Card>
      )}

      <FocusCard focus={today.focus} next={today.next} streak={today.streak} scholarship={scholarshipPick} />

      <BigRocks rocks={rocks} role={user.role} />

      {family && pathLeft > 0 && (
        <section>
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-display text-2xl font-bold tracking-tight">Your path</h2>
            <p className="text-sm text-muted">
              {path.length - pathLeft} of {path.length} done · lean: {LEAN_COPY[leanOf(family)].eyebrow.toLowerCase()} ·{" "}
              <Link href="/welcome?step=quiz" className="font-medium text-brand hover:underline">
                {(family.walkthroughDone ?? []).includes("quiz") ? "change answers" : "tune it (six quick taps)"}
              </Link>
            </p>
          </div>
          <PathList steps={path} />
        </section>
      )}

      {student && !studentProfile?.completedAt && (
        <Card className="flex flex-col gap-3 border-brand/40 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-semibold">
              {isParent ? `${student.name.split(" ")[0]}'s profile` : "Your profile"}: {studentProfile?.stepsDone.length ?? 0} of {ONBOARDING_STEPS.length} done
            </p>
            <p className="text-sm text-muted">
              {isParent
                ? "Scholarship matches and the aid outlook get much better once it's filled in. It starts when they sign in."
                : "About ten minutes. It's how we find scholarships that fit you."}
            </p>
          </div>
          {!isParent && (
            <Link href="/onboarding" className="rounded-lg bg-brand px-4 py-2.5 text-center text-sm font-semibold text-brand-ink">
              Keep going →
            </Link>
          )}
        </Card>
      )}

      {gapRows.length > 0 && !planStarted && (
        <Card className="flex flex-col gap-3 border-brand/40 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-semibold">{isParent ? "A game plan for every school" : "Build your game plan"}</p>
            <p className="text-sm text-muted">
              {isParent && student
                ? `${student.name.split(" ")[0]} puts the schools in order and plans each one. You can add to it, and you'll get a recap when it changes.`
                : "Put the schools in order, then work out what each one needs and by when."}
            </p>
          </div>
          <Link href={isParent ? "/plan/schools" : "/plan/guide"} className="shrink-0 rounded-lg bg-brand px-4 py-2.5 text-center text-sm font-semibold text-brand-ink">
            {isParent ? "See the plan" : "Start"}
          </Link>
        </Card>
      )}

      {gapRows.length > 0 && (
        <section>
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-display text-2xl font-bold tracking-tight">Close the gap</h2>
            <p className="text-sm text-muted">
              {best ? (
                <>
                  Smallest gap so far: <strong className="text-ink">{best.name}</strong>, {money(best.gap)}/yr
                </>
              ) : (
                "Cost per year minus merit and financial aid"
              )}
            </p>
          </div>
          <Card padded={false} className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="border-b border-line text-muted">
                <tr>
                  <th className="px-4 py-2.5 font-medium">School</th>
                  <th className="px-4 py-2.5 text-right font-medium">Cost / yr</th>
                  <th className="px-4 py-2.5 text-right font-medium">Aid / yr</th>
                  <th className="px-4 py-2.5 text-right font-medium">Gap / yr</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {gapRows.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-2">
                      <Link href={`/schools/${r.id}`} className="flex items-center gap-3 hover:text-brand">
                        <SchoolMark id={r.id} name={r.name} image={r.image} size={28} />
                        <span>
                          <span className="font-medium">{r.name}</span>
                          <span className={`ml-2 text-xs ${inHand(r.status) ? "text-good" : "text-muted"}`}>{STATUS_LABELS[r.status]}</span>
                        </span>
                      </Link>
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums text-muted">{money(r.costOfAttendance)}</td>
                    <td className={`px-4 py-2 text-right tabular-nums ${r.merit + r.needAid ? "text-good" : "text-muted"}`}>
                      {r.merit + r.needAid ? `− ${money(r.merit + r.needAid)}` : "—"}
                    </td>
                    <td className="px-4 py-2 text-right font-semibold tabular-nums">{money(r.gap)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <p className="mt-2 text-xs text-muted">
            Forward award letters to the Inbox and the aid lands here. Loans offered in letters are shown on each school&apos;s page; the gap counts
            the student&apos;s planned loan instead.
            {gapRows[0]?.support ? (
              <>
                {" "}
                The gap also counts {money(gapRows[0].support)}/yr of family support{user.role === "parent" ? " (the 529, what you plan to pay and any Parent PLUS)" : ""}.
              </>
            ) : null}
            {gapRows[0]?.studentLoan ? <> And {money(gapRows[0].studentLoan)}/yr of the student&apos;s planned loan.</> : null}
          </p>
        </section>
      )}

      <section>
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-2xl font-bold tracking-tight">Scholarships we&apos;re going for</h2>
          <Link href="/scholarships" className="text-sm font-medium text-brand hover:underline">
            {trackedScholarships.length ? "All scholarships →" : "Pick some →"}
          </Link>
        </div>
        {trackedScholarships.length ? (
          <Card padded={false} className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <tbody className="divide-y divide-line">
                {[...working, ...waiting].slice(0, 6).map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-2.5">
                      <Link href={`/scholarships#s-${s.id}`} className="font-medium hover:text-brand">
                        {s.name}
                      </Link>
                      <span className="ml-2 text-xs text-muted">{SCHOLARSHIP_LABEL[s.status]}</span>
                    </td>
                    <td className="px-4 py-2.5 text-right text-muted">
                      <span className="ml-auto line-clamp-1 max-w-[16rem]" title={s.amountText}>
                        {s.amountText || "—"}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right">{s.deadline ? <DueChip date={s.deadline} /> : <span className="text-xs text-muted">no date</span>}</td>
                  </tr>
                ))}
                {working.length + waiting.length === 0 && (
                  <tr>
                    <td colSpan={3} className="px-4 py-3 text-muted">Nothing open right now.</td>
                  </tr>
                )}
              </tbody>
            </table>
            <p className="border-t border-line px-4 py-2.5 text-xs text-muted">
              {working.length} in the works · {waiting.length} submitted
              {wonPerYear ? (
                <>
                  {" "}
                  · <strong className="text-good">won {money(wonPerYear)}/yr</strong>, already off every gap above
                </>
              ) : null}
            </p>
          </Card>
        ) : (
          <Card className="text-sm text-muted">
            None tracked yet. Track the ones worth applying for on{" "}
            <Link href="/scholarships" className="font-medium text-brand hover:underline">
              Scholarships
            </Link>
            , and they join the game plan and today&apos;s one thing.
          </Card>
        )}
      </section>

      {openTasks.length > 0 && (
        <section>
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="font-display text-2xl font-bold tracking-tight">Up next</h2>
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
        <h2 className="mb-4 font-display text-2xl font-bold tracking-tight">The road to May 1</h2>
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
