"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { Card } from "@/components/ui";
import { LOAN_RULES } from "@/lib/loan-rules";
import { outcomeFor, type Assumptions, type Outcome } from "@/lib/scenario";
import type { WhatIfData } from "@/lib/what-if-data";
import type { Advice, AiStatus } from "@/lib/what-if-ai";
import { askAi } from "./actions";
import { BeforeYouBorrow, LoanCostLine, NotAdvice, perDollar } from "@/components/loan-cost";
import { parentPlusByYear, payback, studentLoanByYear } from "@/lib/loans";

const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
const k = (n: number) => (Math.abs(n) >= 1000 ? `$${Math.round(n / 100) / 10}k` : usd(n));
const pct = (r: number, digits = 0) => `${(r * 100).toFixed(digits)}%`;

type Tag = "plan" | "guess";

function Slider({
  label,
  tag,
  value,
  display,
  min,
  max,
  step,
  onChange,
  note,
}: {
  label: string;
  tag: Tag;
  value: number;
  display: string;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  note?: string;
}) {
  return (
    <label className="block">
      <span className="flex items-baseline justify-between gap-2 text-sm">
        <span className="font-medium">
          {label}{" "}
          <span className={`ml-1 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${tag === "plan" ? "bg-brand/10 text-brand" : "bg-warn-soft text-warn"}`}>
            {tag === "plan" ? "Plan" : "Guess"}
          </span>
        </span>
        <span className="tabular-nums font-semibold">{display}</span>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="mt-1.5 w-full accent-[var(--brand)]" />
      {note && <span className="block text-xs text-muted">{note}</span>}
    </label>
  );
}

export function WhatIf({
  data,
  ai,
  aiInfo,
  awardYear,
}: {
  data: WhatIfData;
  ai: AiStatus;
  aiInfo: { model: string; weekly: number; typicalCents: number };
  awardYear: string;
}) {
  const { viewer, schools, fields, start } = data;
  const [a, setA] = useState<Assumptions>(start);
  const set = <K extends keyof Assumptions>(key: K, v: Assumptions[K]) => setA((x) => ({ ...x, [key]: v }));
  const outcomes = useMemo(() => schools.map((s) => outcomeFor(s, a)).sort((x, y) => x.totalCost - y.totalCost), [schools, a]);
  const anyMerit = schools.some((s) => s.meritPossible > 0);
  const familyLabel = viewer.isParent ? "Family pays per year (529 + you)" : viewer.familySource === "shared" ? "Family support per year" : "If family helps per year";
  const familyTag: Tag = viewer.familySource === "guess" ? "guess" : "plan";
  const changed = JSON.stringify(a) !== JSON.stringify(start);

  return (
    <div className="grid gap-6 lg:grid-cols-[20rem_1fr]">
      {/* the controls */}
      <Card className="space-y-5 self-start lg:sticky lg:top-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-bold">Your what-ifs</h2>
          {changed && (
            <button type="button" onClick={() => setA(start)} className="text-sm font-medium text-brand hover:underline">
              Reset
            </button>
          )}
        </div>
        <Slider
          label={viewer.isParent ? `${viewer.studentFirst}'s loan per year` : "Your loan per year"}
          tag="plan"
          value={a.studentLoanPerYear}
          display={usd(a.studentLoanPerYear)}
          min={0}
          max={LOAN_RULES.student.annual[3]}
          step={500}
          onChange={(v) => set("studentLoanPerYear", v)}
          note={`Federal limit: ${LOAN_RULES.student.annual.map(k).join(" → ")}. Borrowed only as needed.`}
        />
        <LoanCostLine who="If all of it is borrowed" pb={payback(studentLoanByYear("custom", a.studentLoanPerYear), a.rate, LOAN_RULES.student.fee)} />
        <Slider
          label={familyLabel}
          tag={familyTag}
          value={a.familyPerYear}
          display={usd(a.familyPerYear)}
          min={0}
          max={Math.max(100000, Math.ceil(start.familyPerYear / 10000) * 10000)}
          step={1000}
          onChange={(v) => set("familyPerYear", v)}
          note={
            viewer.familySource === "guess"
              ? "Your parents haven't shared their plan, so this is your guess. It isn't saved or shown to anyone."
              : viewer.familySource === "shared"
                ? "What your parents shared, as one number."
                : undefined
          }
        />
        {viewer.isParent && (
          <Slider
            label="Parent PLUS per year"
            tag="plan"
            value={a.plusPerYear}
            display={usd(a.plusPerYear)}
            min={0}
            max={LOAN_RULES.parentPlus.annualCap}
            step={500}
            onChange={(v) => set("plusPerYear", v)}
            note={`${pct(LOAN_RULES.parentPlus.rate, 2)} plus a ${pct(LOAN_RULES.parentPlus.fee, 3)} fee, capped at ${k(LOAN_RULES.parentPlus.aggregateCap)} in total. Last resort: used only after everything else.`}
          />
        )}
        {viewer.isParent && a.plusPerYear > 0 && (
          <LoanCostLine plus who="If all of it is borrowed" pb={payback(parentPlusByYear(true, a.plusPerYear), LOAN_RULES.parentPlus.rate, LOAN_RULES.parentPlus.fee)} />
        )}
        {anyMerit && (
          <Slider
            label="Extra merit comes through"
            tag="guess"
            value={a.meritShare}
            display={pct(a.meritShare)}
            min={0}
            max={1}
            step={0.25}
            onChange={(v) => set("meritShare", v)}
            note="Of what the aid outlook thinks is still possible at each school. 0% = nothing more comes."
          />
        )}
        {fields.length > 0 && (
          <label className="block text-sm">
            <span className="font-medium">Program</span>
            <select
              value={a.field ?? ""}
              onChange={(e) => set("field", e.target.value || null)}
              className="mt-1.5 w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm"
            >
              {fields.map((f) => (
                <option key={f} value={f}>
                  {f} ({schools.filter((s) => s.programs.some((p) => p.field === f)).length} of {schools.length} schools)
                </option>
              ))}
            </select>
            {viewer.major && <span className="block text-xs text-muted">Majors on the profile: {viewer.major}</span>}
          </label>
        )}
        <Slider
          label="Pay vs the typical graduate"
          tag="guess"
          value={a.payAdjust}
          display={`${a.payAdjust > 0 ? "+" : ""}${pct(a.payAdjust)}`}
          min={-0.3}
          max={0.3}
          step={0.05}
          onChange={(v) => set("payAdjust", v)}
          note="0% = the program's median at that school (College Scorecard)."
        />
        <Slider label="Raises per year" tag="guess" value={a.payGrowth} display={pct(a.payGrowth, 1)} min={0} max={0.08} step={0.005} onChange={(v) => set("payGrowth", v)} />
        <Slider
          label="Student loan rate"
          tag="guess"
          value={a.rate}
          display={pct(a.rate, 2)}
          min={0.03}
          max={0.1}
          step={0.0025}
          onChange={(v) => set("rate", v)}
          note={`${pct(LOAN_RULES.student.rate, 2)} for loans made in ${awardYear}; each later year's rate is set that July.`}
        />
      </Card>

      {/* the results */}
      <div className="space-y-6">
        <div className="space-y-3">
          {outcomes.map((o, i) => (
            <SchoolResult key={o.id} o={o} rank={i + 1} isParent={viewer.isParent} first={viewer.studentFirst} />
          ))}
        </div>
        <p className="text-xs text-muted">
          <strong>How this is figured.</strong> 🔒 cost, aid in hand and scholarships won come from your data, and aid is assumed to renew
          each year. Family help is used first, then {viewer.isParent ? `${viewer.studentFirst}'s` : "your"} loan, then
          {viewer.isParent ? " Parent PLUS" : " nothing else"}; loans are borrowed only as needed, at the yearly limits. Interest builds from
          each loan until six months after graduation; repayment is the Tiered Standard plan. Pay starts from the program&apos;s median at
          that school, measured a few years out, and moves with the raise rate. <strong>Total cost</strong> is four years of family cash,
          plus every loan dollar repaid, plus any gap still unfunded (someone still has to pay it). Schools are compared with each other: there&apos;s no honest &ldquo;versus not going&rdquo; number,
          so we don&apos;t show one.
        </p>
        <BeforeYouBorrow />
        <NotAdvice />
        <AskAi a={a} ai={ai} info={aiInfo} viewer={viewer} />
      </div>
    </div>
  );
}

function SchoolResult({ o, rank, isParent, first }: { o: Outcome; rank: number; isParent: boolean; first: string }) {
  const stat = (label: string, value: string, sub?: string, tone = "") => (
    <div>
      <p className="text-[11px] font-medium uppercase tracking-wide text-muted">{label}</p>
      <p className={`font-display text-lg font-bold tabular-nums ${tone}`}>{value}</p>
      {sub && <p className="text-xs text-muted">{sub}</p>}
    </div>
  );
  const share = o.paymentShare ?? 0;
  return (
    <Card className="!p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <Link href={`/schools/${o.id}`} className="font-semibold hover:text-brand">
          <span className="mr-2 text-muted tabular-nums">{rank}.</span>
          {o.name}
        </Link>
        <span className="text-xs text-muted">
          🔒 {k(o.perYear.cost)} cost · {k(o.perYear.aid)} aid{o.perYear.outside ? ` · ${k(o.perYear.outside)} scholarships` : ""}
          {o.perYear.moreMerit ? ` · +${k(o.perYear.moreMerit)} merit (guess)` : ""} per year
        </span>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stat(
          "Gap left",
          o.closed ? "Closed ✓" : `${k(o.perYear.gapLeft)}/yr`,
          o.closed ? undefined : `${k(o.fourYear.gapLeft)} over four years`,
          o.closed ? "text-good" : "text-danger",
        )}
        {stat(
          isParent ? `${first} borrows` : "You borrow",
          o.fourYear.studentBorrowed ? k(o.fourYear.studentBorrowed) : "Nothing",
          o.student.monthly ? `${usd(o.student.monthly)}/mo for ${o.student.years} yrs · repay $${perDollar(o.student).toFixed(2)} per $1` : undefined,
        )}
        {isParent
          ? stat("Parent PLUS", o.fourYear.plusBorrowed ? k(o.fourYear.plusBorrowed) : "Nothing", o.plus.monthly ? `${usd(o.plus.monthly)}/mo for ${o.plus.years} yrs · repay $${perDollar(o.plus).toFixed(2)} per $1` : undefined, o.plus.borrowed ? "text-danger" : "")
          : stat("Payment vs pay", o.program ? (o.student.monthly ? pct(share, 1) : "—") : "No pay data", o.rapMonthly ? `Income-based: ${usd(o.rapMonthly)}/mo` : undefined, share > 0.1 ? "text-warn" : "")}
        {stat("Total cost", k(o.totalCost), o.costInYearsOfPay ? `${o.costInYearsOfPay.toFixed(1)} years of first-year pay` : "Cash, loans repaid, and any gap")}
      </div>
      {o.program && (
        <p className="mt-3 text-xs text-muted">
          {o.program.field}: median {usd(o.program.medianEarnings)}, {o.program.yearsAfter} yrs out ({o.program.source}). First-year pay about{" "}
          {usd(o.pay1 ?? 0)}; ten years of pay after {isParent ? `${first}'s` : "your"} loan payments about {k(o.tenYearAfterLoan ?? 0)}
          {isParent && o.student.monthly ? `; the payment is ${pct(share, 1)} of pay${share > 0.1 ? ", above the 10% rule of thumb" : ""}` : ""}.
        </p>
      )}
    </Card>
  );
}

function AskAi({ a, ai, info, viewer }: { a: Assumptions; ai: AiStatus; info: { model: string; weekly: number; typicalCents: number }; viewer: WhatIfData["viewer"] }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [answer, setAnswer] = useState<{ advice: Advice; at: string; costCents: number } | null>(ai.last);
  const [nextAt, setNextAt] = useState<string | null>(ai.nextAt);
  const when = (iso: string) => new Date(iso).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });

  function ask() {
    setError("");
    start(async () => {
      const res = await askAi(a);
      if (!res.ok) return setError(res.error);
      setAnswer({ advice: res.advice, at: new Date().toISOString(), costCents: res.costCents });
      setNextAt(res.nextAt);
    });
  }

  return (
    <Card className="space-y-4 border-brand/30">
      <div>
        <h2 className="font-display text-xl font-bold">Ask AI what to look at</h2>
        <p className="mt-1 text-sm text-muted">
          One answer per person per week, for the sliders exactly as they are now. Not a chat (yet).
        </p>
      </div>

      <div className="rounded-xl bg-paper p-3 text-sm">
        <p className="font-semibold">Before you ask: what it sends and what it costs</p>
        <ul className="mt-1.5 list-disc space-y-1 pl-5 text-muted">
          <li>
            <strong className="text-ink">Sent to Anthropic&apos;s {info.model}</strong> (an outside AI service): each school&apos;s cost, aid
            and scholarships, the slider values, the results on this page, and the majors on the profile.{" "}
            {viewer.isParent
              ? "Includes the family numbers on your sliders (family pays, Parent PLUS), not your income, balances or anything else from your profile."
              : viewer.familySource === "shared"
                ? "Includes the one family support number your parents shared; nothing else about family money."
                : "No family money: your parents' plan isn't shared, so only your own guess on the slider goes."}{" "}
            No names or emails. Under Anthropic&apos;s API terms it isn&apos;t used to train their models.
          </li>
          <li>
            <strong className="text-ink">It costs the app about {info.typicalCents}¢</strong> per answer, which is why it&apos;s limited to{" "}
            {info.weekly} a week each. The exact cost is shown with the answer and logged.
          </li>
          <li>
            <strong className="text-ink">It isn&apos;t financial advice.</strong> It&apos;s ideas to consider, drawn from the numbers on this
            page, and it can be wrong. Check anything important with the school&apos;s aid office or a licensed advisor.
          </li>
        </ul>
      </div>

      {!ai.enabled ? (
        <p className="text-sm text-muted">AI answers aren&apos;t switched on for this app yet.</p>
      ) : nextAt ? (
        <p className="text-sm text-muted">You&apos;ve used this week&apos;s answer. The next one is available {when(nextAt)}.</p>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={ask} disabled={pending} className="rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-brand-ink disabled:opacity-50">
            {pending ? "Thinking… (about a minute)" : `Ask AI · uses this week's answer (~${info.typicalCents}¢)`}
          </button>
          {error && <p className="text-sm text-danger">{error}</p>}
        </div>
      )}

      {answer && (
        <div className="space-y-3 border-t border-line pt-4">
          <p className="text-xs text-muted">
            Answer from {when(answer.at)} · cost about {answer.costCents}¢ · based on the sliders as they were then
          </p>
          <p className="font-display text-lg font-bold leading-snug">{answer.advice.headline}</p>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">Ideas to consider</p>
          <ol className="space-y-2.5">
            {answer.advice.recommendations.map((r, i) => (
              <li key={i} className="flex gap-2.5 text-sm">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand text-[11px] font-bold text-brand-ink">{i + 1}</span>
                <span>
                  <span className="font-semibold">{r.title}</span>
                  <span className="block text-muted">{r.detail}</span>
                </span>
              </li>
            ))}
          </ol>
          {answer.advice.cautions.length > 0 && (
            <div className="text-sm">
              <p className="font-semibold">Depends on</p>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-muted">
                {answer.advice.cautions.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </div>
          )}
          <NotAdvice />
        </div>
      )}
    </Card>
  );
}
