import Link from "next/link";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { money } from "@/lib/format";
import { LOAN_RULES, loanRulesStale } from "@/lib/loan-rules";
import { payback, rapMonthly, type Payback } from "@/lib/loans";
import { getStudentProfile, householdStudent } from "@/lib/profile";
import { familySupportFor, loadSchoolRows, studentLoanFor } from "@/lib/school-data";
import { Card } from "@/components/ui";
import { PageHeader } from "@/components/brand";
import { SchoolMark } from "../schools/tabs";
import { BeforeYouBorrow, NotAdvice, perDollar } from "@/components/loan-cost";

export const metadata = { title: "Payback · Keep Your Kidneys" };

const pct = (r: number) => `${Math.round(r * 1000) / 10}%`;
const rate = (r: number) => `${Math.round(r * 100000) / 1000}%`; // 6.52%, 1.057%

/**
 * What the loans cost to pay back, for each school whose gap is closed (and only those: until the
 * gap is $0 there's no plan to pay back yet). The student's loan for everyone; Parent PLUS for
 * parents only. With typical pay for the student's major at a school, the payment as a share of
 * pay, and what the income-based plan would charge instead.
 */
export default async function PaybackPage() {
  const me = await requireUser();
  const isParent = me.role === "parent";
  const db = await getDb();
  const student = me.role === "student" ? me : await householdStudent(me.householdId);
  const [rows, support, loan, earnings, profile] = await Promise.all([
    loadSchoolRows(me.householdId, me),
    familySupportFor(me.householdId, me),
    studentLoanFor(me.householdId),
    db.query.programEarnings.findMany({ where: eq(schema.programEarnings.householdId, me.householdId) }),
    student ? getStudentProfile(student.id) : undefined,
  ]);
  const first = profile?.data.preferredName || student?.name.split(" ")[0] || "the student";
  const whose = isParent ? `${first}'s` : "your";

  const live = rows.filter((r) => r.status !== "denied" && r.costOfAttendance != null);
  const unlocked = live.filter((r) => r.gap === 0);
  const locked = live.filter((r) => (r.gap ?? 0) > 0).sort((a, b) => (a.gap ?? 0) - (b.gap ?? 0));

  const { student: sRules, parentPlus: pRules } = LOAN_RULES;
  const studentPb = payback(loan.byYear, sRules.rate, sRules.fee);
  const plusPb = isParent ? payback(support.plusByYear, pRules.rate, pRules.fee) : null;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`Loans · ${LOAN_RULES.awardYear} rules`}
        title="Payback"
        lede={
          <>
            What the loans cost to pay back, for each school whose gap is closed. Until a school&apos;s gap reaches $0 there&apos;s no plan to
            pay back yet, so it waits below.{isParent && (
              <>
                {" "}To try other amounts, use <strong>Play with the numbers</strong> on{" "}
                <Link href="/outlook" className="text-brand underline">
                  Outlook
                </Link>
                .
              </>
            )}
            {isParent && " Parent PLUS shows to parents only."}
          </>
        }
        aside={
          <Link href={isParent && student ? "/profile?view=student" : "/profile"} className="rounded-lg border border-line bg-surface px-4 py-2.5 text-sm font-semibold hover:bg-paper">
            Change {whose} loan
          </Link>
        }
      />

      {isParent && loanRulesStale() && (
        <Card className="border-warn/40 text-sm">
          These use the {LOAN_RULES.awardYear} limits and rates. A new award year started July 1; update <code>src/lib/loan-rules.ts</code>.
        </Card>
      )}

      {unlocked.length === 0 ? (
        <Card className="text-muted">
          No school&apos;s gap is closed yet. Once aid, scholarships{isParent || support.perYear ? ", family support" : ""} and loans cover a
          school&apos;s whole cost, its payback forecast shows here.
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <LoanCard
            title={isParent ? `${first}'s loan` : "Your loan"}
            note={`Federal Direct Loan, ${rate(sRules.rate)} fixed, ${rate(sRules.fee)} fee. Payments start six months after graduation.`}
            pb={studentPb}
            empty={<>No student loan planned. {isParent ? `${first} or you` : "You or your parents"} can set one on {whose} profile.</>}
          />
          {plusPb && (
            <LoanCard
              title="Parent PLUS (yours)"
              note={`${rate(pRules.rate)} fixed, ${rate(pRules.fee)} fee, Tiered Standard only. Assumes payments wait until ${first} graduates; interest builds meanwhile.`}
              pb={plusPb}
              empty={<>No Parent PLUS planned. Set it in your parent profile, if at all.</>}
              plus
            />
          )}
          <div className="lg:col-span-2">
            <BeforeYouBorrow />
          </div>
        </div>
      )}

      {unlocked.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-2xl font-bold tracking-tight">Against typical pay</h2>
          <p className="text-sm text-muted">
            Median pay for graduates of the program at each school, a few years out. A common rule of thumb: loan payments under 10% of pay,
            and total student debt under a year&apos;s pay.{profile?.data.majors ? ` Majors on ${whose} profile: ${profile.data.majors}.` : ""}
          </p>
          {unlocked.map((r) => {
            const programs = earnings.filter((e) => e.schoolId === r.id);
            return (
              <Card key={r.id} padded={false}>
                <div className="flex items-center gap-3 border-b border-line px-5 py-3">
                  <SchoolMark id={r.id} name={r.name} image={r.image} size={28} />
                  <Link href={`/schools/${r.id}`} className="font-semibold hover:text-brand">
                    {r.name}
                  </Link>
                  <span className="ml-auto text-sm font-medium text-good">Gap closed ✓</span>
                </div>
                {programs.length === 0 ? (
                  <p className="px-5 py-3 text-sm text-muted">No pay data for this school yet. It&apos;s loaded per program from College Scorecard.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[560px] text-left text-sm">
                      <thead className="text-muted">
                        <tr>
                          <th className="px-5 py-2 font-medium">Program</th>
                          <th className="px-3 py-2 text-right font-medium">Median pay</th>
                          <th className="px-3 py-2 text-right font-medium">Standard payment</th>
                          <th className="px-3 py-2 text-right font-medium">Income-based</th>
                          <th className="px-5 py-2 font-medium">Rule of thumb</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {programs.map((e) => {
                          const share = studentPb.monthly / (e.medianEarnings / 12);
                          const ok = share <= 0.1 && studentPb.balance <= e.medianEarnings;
                          return (
                            <tr key={e.id}>
                              <td className="px-5 py-2">
                                <span className="font-medium">{e.field}</span>
                                <span className="block text-xs text-muted">
                                  {e.credential} · {e.yearsAfter} yr{e.yearsAfter === 1 ? "" : "s"} after ·{" "}
                                  {e.url ? (
                                    <a href={e.url} className="underline" target="_blank" rel="noreferrer">
                                      {e.source}
                                    </a>
                                  ) : (
                                    e.source
                                  )}
                                </span>
                              </td>
                              <td className="px-3 py-2 text-right tabular-nums">{money(e.medianEarnings)}/yr</td>
                              <td className="px-3 py-2 text-right tabular-nums">
                                {studentPb.monthly ? (
                                  <>
                                    {money(studentPb.monthly)}/mo
                                    <span className="block text-xs text-muted">{pct(share)} of pay</span>
                                  </>
                                ) : (
                                  "—"
                                )}
                              </td>
                              <td className="px-3 py-2 text-right tabular-nums">{studentPb.monthly ? `${money(rapMonthly(e.medianEarnings))}/mo` : "—"}</td>
                              <td className={`px-5 py-2 ${studentPb.monthly ? (ok ? "text-good" : "text-warn") : "text-muted"}`}>
                                {!studentPb.monthly ? "No loan to repay" : ok ? "Within it" : share > 0.1 ? "Payments run high" : "Debt above a year's pay"}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            );
          })}
        </section>
      )}

      {locked.length > 0 && (
        <section>
          <h2 className="mb-2 font-display text-2xl font-bold tracking-tight">Waiting on the gap</h2>
          <Card padded={false} className="divide-y divide-line">
            {locked.map((r) => (
              <Link key={r.id} href={`/schools/${r.id}`} className="flex items-center gap-3 px-5 py-2.5 text-sm hover:bg-paper/60">
                <SchoolMark id={r.id} name={r.name} image={r.image} size={24} />
                <span className="font-medium">{r.name}</span>
                <span className="ml-auto tabular-nums text-muted">{money(r.gap)}/yr left to close</span>
              </Link>
            ))}
          </Card>
        </section>
      )}

      <NotAdvice />
      <p className="text-xs text-muted">
        Estimates, not quotes. Assumes four years with the same plan each year; each year&apos;s loan arrives at the start of that year;
        interest builds from then until six months after graduation and is added to the balance; repayment on the Tiered Standard plan
        (10–25 years by balance). The income-based figure is the Repayment Assistance Plan for a single filer with no dependents whose
        income equals the median pay. Rates are fixed per loan and set each July. Sources:{" "}
        {LOAN_RULES.sources.map((s, i) => (
          <span key={s.url}>
            {i > 0 && " · "}
            <a href={s.url} className="underline" target="_blank" rel="noreferrer">
              {s.title}
            </a>
          </span>
        ))}
        .
      </p>
    </div>
  );
}

function LoanCard({ title, note, pb, empty, plus = false }: { title: string; note: string; pb: Payback; empty: React.ReactNode; plus?: boolean }) {
  return (
    <Card>
      <p className="text-xs font-medium uppercase tracking-wide text-muted">{title}</p>
      {pb.borrowed === 0 ? (
        <p className="mt-2 text-sm text-muted">{empty}</p>
      ) : (
        <>
          <p className="mt-1 font-display text-4xl font-bold tabular-nums">
            {money(pb.monthly)}
            <span className="text-base text-muted">/mo for {pb.years} years</span>
          </p>
          <p className={`mt-2 rounded-lg px-3 py-2 text-sm font-semibold ${plus ? "bg-danger/10 text-danger" : "bg-warn-soft"}`}>
            ${perDollar(pb).toFixed(2)} repaid for every $1 that reaches the school
          </p>
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
            <dt className="text-muted">Borrowed over four years</dt>
            <dd className="text-right tabular-nums">{money(pb.borrowed)}</dd>
            <dt className="text-muted">Reaches the school after fees</dt>
            <dd className="text-right tabular-nums">{money(pb.received)}</dd>
            <dt className="text-muted">Interest before payments start</dt>
            <dd className="text-right tabular-nums">{money(pb.interestInSchool)}</dd>
            <dt className="text-muted">Owed when payments start</dt>
            <dd className="text-right tabular-nums">{money(pb.balance)}</dd>
            <dt className="font-medium">Paid back in all</dt>
            <dd className="text-right font-medium tabular-nums">{money(pb.totalPaid)}</dd>
          </dl>
          <p className="mt-3 text-xs text-muted">{note}</p>
        </>
      )}
    </Card>
  );
}
