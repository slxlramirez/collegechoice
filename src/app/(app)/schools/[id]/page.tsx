import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { researchBusy } from "@/lib/enrich";
import { researchEnabled } from "@/lib/research";
import { money, shortDate } from "@/lib/format";
import { isLegacySchool, looksLikeLegacyAward } from "@/lib/legacy";
import { getFamilyProfile } from "@/lib/profile";
import { familySupportFor, gapOf, studentLoanFor } from "@/lib/school-data";
import { outsideAidPerYear } from "@/lib/scholarships";
import { STATUS_LABELS, STATUS_TONES, displayHost } from "@/lib/schools";
import { Badge, Card } from "@/components/ui";
import { TaskItem } from "@/components/plan";
import { AddTaskForm } from "@/components/plan-forms";
import { DeleteSchoolButton, EditSchoolForm } from "../school-form";
import { deleteAward, researchAgain } from "../actions";
import { SchoolMark } from "../tabs";
import { AddAwardForm } from "./award-form";
import { People } from "./people";
import { loadGamePlan } from "@/lib/game-plan";
import { SchoolTimeline } from "../../plan/schools/[id]/school-timeline";
import { DueChip } from "@/components/brand";

export const metadata = { title: "School · Keep Your Kidneys" };

const SOURCE_LABEL: Record<string, string> = {
  email: "from a forwarded email",
  paste: "from a pasted email",
  manual: "by hand",
  review: "fixed in review",
  research: "from research",
  chat: "with the plan guide",
};

const AWARD_LABEL = { merit: "Merit", need: "Need-based grant", work_study: "Work-study", loan: "Loan" } as const;

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-muted">{label}</dt>
      <dd className="mt-0.5 font-medium">{value ?? "—"}</dd>
    </div>
  );
}

function Section({ title, children, aside }: { title: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <Card>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="font-display text-xl font-bold tracking-tight">{title}</h2>
        {aside}
      </div>
      {children}
    </Card>
  );
}

function ExtLink({ href, children }: { href: string | null | undefined; children: React.ReactNode }) {
  if (!href || !/^https?:\/\//.test(href)) return <>{children}</>;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="text-brand hover:underline">
      {children}
    </a>
  );
}

export default async function SchoolPage({ params }: PageProps<"/schools/[id]">) {
  const { id } = await params;
  const user = await requireUser();
  const db = await getDb();
  const school = await db.query.schools.findFirst({
    where: and(eq(schema.schools.id, id), eq(schema.schools.householdId, user.householdId)),
  });
  if (!school) notFound();

  const [people, images, awards, tasks, history, contacts] = await Promise.all([
    db.query.users.findMany({ where: eq(schema.users.householdId, user.householdId) }),
    db.select({ kind: schema.schoolImages.kind }).from(schema.schoolImages).where(eq(schema.schoolImages.schoolId, id)),
    db.query.awards.findMany({ where: eq(schema.awards.schoolId, id), orderBy: [asc(schema.awards.createdAt)] }),
    db.query.tasks.findMany({
      where: eq(schema.tasks.schoolId, id),
      orderBy: [asc(schema.tasks.done), sql`${schema.tasks.dueDate} asc nulls last`, asc(schema.tasks.createdAt)],
    }),
    db.query.changeLog.findMany({
      where: and(eq(schema.changeLog.schoolId, id), eq(schema.changeLog.householdId, user.householdId)),
      orderBy: [desc(schema.changeLog.createdAt)],
      limit: 100,
    }),
    db.query.contacts.findMany({ where: and(eq(schema.contacts.schoolId, id), eq(schema.contacts.householdId, user.householdId)) }),
  ]);
  const who = (uid: string | null) => {
    const p = people.find((m) => m.id === uid);
    return p ? (p.id === user.id ? "you" : p.name || p.email) : "someone";
  };
  const fmt = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Chicago" });
  const kinds = images.map((i) => i.kind);
  const p = school.profile;
  const busy = researchBusy(school) || school.researchStatus === "pending";
  const sum = (k: string[]) => awards.filter((a) => k.includes(a.kind)).reduce((t, a) => t + a.annualAmount, 0);
  const merit = sum(["merit"]);
  const need = sum(["need", "work_study"]);
  const loans = sum(["loan"]);
  const coa = p?.facts.costOfAttendance ?? null;
  const [outside, support, family, studentLoan] = await Promise.all([
    outsideAidPerYear(user.householdId),
    familySupportFor(user.householdId, user),
    getFamilyProfile(user.householdId),
    studentLoanFor(user.householdId),
  ]);
  // Legacy: a parent graduated here. Offer the school's legacy award (from research) as aid to add.
  const legacy = isLegacySchool(school.name, family.parentColleges);
  const legacyAward = legacy ? p?.scholarships.find((s) => looksLikeLegacyAward(`${s.name} ${s.howToApply} ${s.amount}`)) : undefined;
  const legacyAmount = legacyAward ? Number(/\$\s?([\d,]+)/.exec(legacyAward.amount)?.[1]?.replace(/,/g, "") ?? NaN) : NaN;
  const legacyOneTime = legacyAward ? /one[- ]time|once/i.test(`${legacyAward.amount} ${legacyAward.howToApply}`) : false;
  const legacyRecorded = awards.some((a) => looksLikeLegacyAward(a.name));
  // four years, counting each award only for the years it pays (a one-time award counts once)
  const aidOverFour = awards.filter((a) => a.kind !== "loan").reduce((t, a) => t + a.annualAmount * Math.min(a.years, 4), 0);
  const gapOverFour = coa == null ? null : Math.max(0, coa * 4 - aidOverFour - outside * 4 - support.overFour - studentLoan.overFour);
  const gap = gapOf(coa, merit, need, outside + support.perYear + studentLoan.year1);
  // The school's game plan in time. A school that said no has none; its old to-dos stay listed below.
  const plan = (await loadGamePlan(user.householdId)).find((x) => x.id === id);

  return (
    <div className="space-y-6">
      <Link href="/schools" className="text-sm text-muted hover:text-ink">
        ← All schools
      </Link>

      <div className="flex flex-wrap items-start gap-4">
        {kinds.includes("logo") ? (
          // eslint-disable-next-line @next/next/no-img-element -- served by our own route
          <img src={`/schools/${id}/image?kind=logo`} alt={`${school.name} logo`} className="h-16 max-w-[220px] rounded-lg bg-white object-contain p-1.5" />
        ) : (
          <SchoolMark id={id} name={school.name} image={kinds.includes("icon") ? "icon" : null} size={64} />
        )}
        <div className="min-w-[15rem] flex-1">
          <h1 className="font-display text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl">{school.name}</h1>
          {school.program && <p className="mt-1.5 text-lg font-semibold text-ink">{school.program}</p>}
          <p className="mt-1 text-muted">
            {[school.city, school.state].filter(Boolean).join(", ")}
            {school.website && (school.city || school.state) && " · "}
            {school.website && <ExtLink href={school.website}>{displayHost(school.website)}</ExtLink>}
          </p>
        </div>
        <Badge tone={STATUS_TONES[school.status]}>{STATUS_LABELS[school.status]}</Badge>
      </div>

      {/* research status */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface px-4 py-2.5 text-sm">
        {busy ? (
          <span className="text-accent">
            Researching deadlines, aid and scholarships… this takes a few minutes. Refresh to see it.
          </span>
        ) : school.researchStatus === "failed" ? (
          <span className="text-danger">Research didn&apos;t finish: {school.researchError}</span>
        ) : school.researchStatus === "done" && school.researchedAt ? (
          <span className="text-muted">
            Researched {fmt(school.researchedAt)} from the school&apos;s own pages. Check dates on the linked pages before you rely
            on them.
          </span>
        ) : school.researchStatus === "no_key" || !researchEnabled() ? (
          <span className="text-muted">
            Logo and location are in. Deadlines, aid and scholarships haven&apos;t been researched yet; they&apos;ll show up here
            once they are.
          </span>
        ) : (
          <span className="text-muted">Not researched yet.</span>
        )}
        {!busy && researchEnabled() && (
          <form action={researchAgain} className="ml-auto">
            <input type="hidden" name="schoolId" value={id} />
            <button type="submit" className="font-medium text-brand hover:underline">
              {school.researchedAt ? "Research again" : "Research now"}
            </button>
          </form>
        )}
      </div>

      {plan && <SchoolTimeline plan={plan} />}

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-6">
          {p && (
            <Card>
              <p className="leading-relaxed">{p.summary}</p>
              <dl className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3">
                <Fact label="Acceptance rate" value={p.facts.acceptanceRatePercent != null ? `${p.facts.acceptanceRatePercent}%` : null} />
                <Fact label="Undergrads" value={p.facts.undergradEnrollment?.toLocaleString("en-US")} />
                <Fact label="Cost of attendance" value={coa != null ? `${money(coa)}/yr` : null} />
                <Fact label="Tuition & fees" value={p.facts.tuition != null ? `${money(p.facts.tuition)}/yr` : null} />
                <Fact label="Avg. net price" value={p.facts.averageNetPrice != null ? `${money(p.facts.averageNetPrice)}/yr` : null} />
                <Fact label="Testing" value={p.facts.testPolicy} />
              </dl>
              {(p.facts.setting || p.facts.costOfAttendanceNote) && (
                <p className="mt-4 text-xs text-muted">{[p.facts.setting, p.facts.costOfAttendanceNote].filter(Boolean).join(" · ")}</p>
              )}
            </Card>
          )}

          <Section title={`People at ${school.name.replace(/^The /, "").replace(/ \(.*\)$/, "")}`} aside={<span className="text-xs text-muted">{contacts.length} {contacts.length === 1 ? "contact" : "contacts"}</span>}>
            <People schoolId={id} contacts={contacts} />
          </Section>

          {!plan && (
            <Section title="To-dos for this school">
              {tasks.length ? (
                <ul className="divide-y divide-line">
                  {tasks.map((t) => (
                    <TaskItem key={t.id} task={t} />
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted">{busy ? "The checklist appears when research finishes." : "Nothing here yet."}</p>
              )}
              <div className="mt-4 border-t border-line pt-4">
                <AddTaskForm schoolId={id} />
              </div>
            </Section>
          )}

          {p && p.applicationDeadlines.length > 0 && (
            <Section title="Application deadlines">
              <ul className="divide-y divide-line text-sm">
                {p.applicationDeadlines.map((d, i) => (
                  <li key={i} className="py-3">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <p className="font-semibold">{d.round}</p>
                      {d.date ? <DueChip date={d.date} /> : <span className="text-muted">No date</span>}
                    </div>
                    {(d.decisionBy || d.notes) && (
                      <p className="mt-1 text-muted">
                        {d.decisionBy && <>Decision by {shortDate(d.decisionBy)}. </>}
                        {d.notes}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </Section>
          )}

          {p && (
            <Section title="Financial aid">
              <dl className="grid grid-cols-2 gap-4">
                <Fact label="Forms" value={p.financialAid.formsRequired.join(", ") || null} />
                <Fact label="Priority deadline" value={p.financialAid.priorityDeadline ? <DueChip date={p.financialAid.priorityDeadline} /> : null} />
              </dl>
              {p.financialAid.notes && <p className="mt-3 text-sm text-muted">{p.financialAid.notes}</p>}
              <p className="mt-3 flex flex-wrap gap-4 text-sm">
                {p.financialAid.aidUrl && <ExtLink href={p.financialAid.aidUrl}>Financial aid office ↗</ExtLink>}
                {p.financialAid.netPriceCalculatorUrl && <ExtLink href={p.financialAid.netPriceCalculatorUrl}>Net price calculator ↗</ExtLink>}
              </p>
            </Section>
          )}

          {p && p.scholarships.length > 0 && (
            <Section title="Scholarships">
              <ul className="divide-y divide-line">
                {p.scholarships.map((s, i) => (
                  <li key={i} className="py-3">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="font-medium">
                        <ExtLink href={s.url}>{s.name}</ExtLink>
                      </p>
                      <span className="text-sm font-semibold text-good">{s.amount}</span>
                    </div>
                    {s.deadline && (
                      <p className="mt-1">
                        <DueChip date={s.deadline} />
                      </p>
                    )}
                    <p className="mt-1 text-sm text-muted">
                      {s.automatic ? "Automatic with admission. " : ""}
                      {s.howToApply}
                    </p>
                  </li>
                ))}
              </ul>
            </Section>
          )}

          {p?.programNotes && (
            <Section title={school.program || "Program notes"}>
              <p className="text-sm leading-relaxed">{p.programNotes}</p>
            </Section>
          )}

          {p && p.sources.length > 0 && (
            <details className="rounded-2xl border border-line bg-surface px-6 py-4 text-sm">
              <summary className="cursor-pointer font-semibold">Sources ({p.sources.length})</summary>
              <ul className="mt-3 space-y-1">
                {p.sources.map((s, i) => (
                  <li key={i} className="truncate">
                    <ExtLink href={s.url}>{s.title || s.url}</ExtLink>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>

        <div className="space-y-6 self-start">
          <Card className="border-brand/40">
            <p className="text-xs font-medium uppercase tracking-wide text-muted">Gap to close</p>
            <p className="mt-1 font-display text-5xl font-bold tabular-nums">{gap != null ? money(gap) : "—"}<span className="text-base text-muted">{gap != null ? "/yr" : ""}</span></p>
            <p className="mt-2 text-sm text-muted">
              {coa != null ? (
                <>
                  {money(coa)} cost of attendance − {money(merit)} merit − {money(need)} financial aid
                  {outside > 0 && <> − {money(outside)} outside scholarships</>}
                  {support.itemized ? (
                    <>
                      {support.from529 > 0 && <> − {money(support.from529)} from the {support.planName || "529"}</>}
                      {support.planned > 0 && <> − {money(support.planned)} you plan to pay</>}
                      {support.plus > 0 && <> − {money(support.plus)} Parent PLUS</>}
                    </>
                  ) : (
                    support.perYear > 0 && <> − {money(support.perYear)} family support</>
                  )}
                  {studentLoan.year1 > 0 && <> − {money(studentLoan.year1)} student loan</>}
                  {gapOverFour != null && <> · about {money(gapOverFour)} over four years</>}
                </>
              ) : (
                "Shows once the school's cost of attendance is researched."
              )}
            </p>
          </Card>

          {legacy && (
            <Card className="space-y-3 border-accent/40 bg-accent-soft/40">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Legacy</p>
                <p className="mt-1 text-sm">
                  A parent graduated from {school.name.replace(/^The /, "")}. Say so on the application (there&apos;s usually a legacy question);
                  many schools give admitted legacies an award.
                </p>
              </div>
              {legacyAward && (
                <p className="text-sm">
                  <strong>{legacyAward.name}</strong>: {legacyAward.amount}
                  {legacyAward.howToApply && <span className="text-muted"> · {legacyAward.howToApply}</span>}
                </p>
              )}
              {legacyRecorded ? (
                <p className="text-sm text-good">✓ The legacy award is in the aid below.</p>
              ) : (
                <details className="text-sm">
                  <summary className="cursor-pointer font-semibold text-brand">Add the legacy award to the aid</summary>
                  <div className="mt-3">
                    <AddAwardForm
                      schoolId={id}
                      defaults={{
                        kind: "merit",
                        name: (legacyAward?.name ?? `${school.name.replace(/^The /, "")} Legacy Scholarship`).slice(0, 120),
                        annualAmount: Number.isFinite(legacyAmount) ? legacyAmount : undefined,
                        years: legacyOneTime ? 1 : legacyAward ? 4 : 1,
                        notes: "Legacy award: mark legacy on the application. Confirm it on the award letter.",
                        submitLabel: "Add legacy award",
                      }}
                    />
                  </div>
                </details>
              )}
            </Card>
          )}

          <Section title="Aid offered">
            {awards.length ? (
              <>
                <ul className="divide-y divide-line text-sm">
                  {awards.map((a) => (
                    <li key={a.id} className="flex items-start justify-between gap-3 py-2">
                      <div className="min-w-0">
                        <p className="font-medium">{a.name}</p>
                        <p className="text-xs text-muted">
                          {AWARD_LABEL[a.kind]} · {a.years} yr{a.years > 1 ? "s" : ""}
                          {a.notes && ` · ${a.notes}`}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className={`tabular-nums ${a.kind === "loan" ? "text-muted" : "text-good"}`}>{money(a.annualAmount)}</p>
                        <form action={deleteAward}>
                          <input type="hidden" name="awardId" value={a.id} />
                          <button type="submit" className="text-xs text-muted hover:text-danger">
                            Remove
                          </button>
                        </form>
                      </div>
                    </li>
                  ))}
                </ul>
                <dl className="mt-3 space-y-1 border-t border-line pt-3 text-sm">
                  <div className="flex justify-between"><dt>Merit aid</dt><dd className="tabular-nums">{money(merit)}/yr</dd></div>
                  <div className="flex justify-between"><dt>Financial aid</dt><dd className="tabular-nums">{money(need)}/yr</dd></div>
                  {loans > 0 && <div className="flex justify-between text-muted"><dt>Loans offered{studentLoan.year1 > 0 ? " (the gap uses the planned loan)" : " (plan one on the student's profile)"}</dt><dd className="tabular-nums">{money(loans)}/yr</dd></div>}
                </dl>
              </>
            ) : (
              <p className="mb-3 text-sm text-muted">When an award letter comes in, add each scholarship, grant or loan here.</p>
            )}
            <div className="mt-4 border-t border-line pt-4">
              <AddAwardForm schoolId={id} />
            </div>
          </Section>

          <details className="rounded-2xl border border-line bg-surface px-6 py-4">
            <summary className="cursor-pointer font-semibold">Details & notes</summary>
            <div className="mt-4">
              <EditSchoolForm school={school} />
            </div>
          </details>

          <details className="rounded-2xl border border-line bg-surface px-6 py-4">
            <summary className="cursor-pointer font-semibold">History ({history.length})</summary>
            {history.length ? (
              <ol className="mt-3 space-y-2.5 text-sm">
                {history.map((h) => (
                  <li key={h.id}>
                    <p>{h.summary}</p>
                    <p className="text-xs text-muted">
                      {fmt(h.createdAt)} · {who(h.userId) === "someone" ? "" : `${who(h.userId)}, `}
                      {SOURCE_LABEL[h.source] ?? h.source}
                    </p>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-2 text-sm text-muted">Changes to this school, its aid and its to-dos are listed here.</p>
            )}
          </details>

          <div className="px-1 text-sm text-muted">
            <p>
              Added by {who(school.addedById)} on {fmt(school.createdAt)}.
              {school.updatedAt.getTime() - school.createdAt.getTime() > 1000 && <> Last edited by {who(school.updatedById)}.</>}
            </p>
            <div className="mt-2">
              <DeleteSchoolButton schoolId={school.id} name={school.name} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
