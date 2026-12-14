"use client";

import { useMemo, useState, useTransition, type ReactNode } from "react";
import { Card } from "@/components/ui";
import { LoanCostLine, NotAdvice, perDollar } from "@/components/loan-cost";
import { MAX_SAVED_MODELS, borrowingAt, yearOne, type GapFacts, type ModelInputs, type YearOne } from "@/lib/gap-model";
import type { GapModelData, SavedModel } from "@/lib/gap-model-data";
import { LOAN_RULES } from "@/lib/loan-rules";
import { parentPlusByYear, payback, studentLoanByYear } from "@/lib/loans";
import { SchoolMark } from "../schools/tabs";
import { applyModel, deleteModel, saveModel } from "./model-actions";

const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
const k = (n: number) => (n >= 1000 ? `$${Math.round(n / 100) / 10}k` : usd(n));
const shortName = (n: string) => n.replace(/^The /, "").replace(/ \(UTSA\)$/, "");

const SEG = {
  aid: { cls: "bg-good", label: "Aid & scholarships" },
  merit: { cls: "bg-good/60", label: "More merit (guess)" },
  from529: { cls: "bg-brand/70", label: "529" },
  cash: { cls: "bg-brand/40", label: "Cash" },
  family: { cls: "bg-brand/60", label: "Family support" },
  studentLoan: { cls: "bg-warn/50", label: "Student loan" },
  plus: { cls: "bg-danger/45", label: "Parent PLUS" },
} as const;
const HATCH = { background: "repeating-linear-gradient(135deg, var(--good-soft) 0 4px, transparent 4px 8px)" };

function Bar({ y, scale, itemized, name }: { y: YearOne; scale: number; itemized: boolean; name: string }) {
  const pct = (n: number) => `${(n / scale) * 100}%`;
  const parts: { key: keyof typeof SEG | "possible" | "gap"; v: number }[] = [
    { key: "aid", v: y.aid },
    { key: "merit", v: y.merit },
    { key: itemized ? "from529" : "family", v: itemized ? y.from529 : y.from529 + y.cash },
    ...(itemized ? [{ key: "cash" as const, v: y.cash }] : []),
    { key: "studentLoan", v: y.studentLoan },
    { key: "plus", v: y.plus },
    { key: "possible", v: Math.min(y.meritLeft, y.gap) },
    { key: "gap", v: Math.max(0, y.gap - Math.min(y.meritLeft, y.gap)) },
  ];
  const shown = parts.filter((p) => p.v > 0);
  const title = (p: (typeof parts)[number]) =>
    p.key === "possible" ? `Still possible: up to ${usd(p.v)}/yr` : p.key === "gap" ? `Left to go get: ${usd(p.v)}/yr` : `${SEG[p.key].label}: ${usd(p.v)}/yr`;
  return (
    <div className="flex h-3.5 w-full gap-[2px]" role="img" aria-label={`${name}: ${shown.map(title).join(", ")}`}>
      {shown.map((p, i) => (
        <div
          key={p.key}
          title={title(p)}
          className={`h-full ${p.key === "possible" ? "border border-good/60" : p.key === "gap" ? "bg-ink/25" : SEG[p.key].cls} ${i === 0 ? "rounded-l-[4px]" : ""} ${i === shown.length - 1 ? "rounded-r-[4px]" : ""}`}
          style={{ width: pct(p.v), ...(p.key === "possible" ? HATCH : {}) }}
        />
      ))}
    </div>
  );
}

function Slider({ label, value, display, min, max, step, onChange, note, tag }: {
  label: string; value: number; display: string; min: number; max: number; step: number; onChange: (v: number) => void; note?: ReactNode; tag?: "Plan" | "Guess" | "Loan";
}) {
  const tone = tag === "Guess" ? "bg-warn-soft text-warn" : tag === "Loan" ? "bg-danger/10 text-danger" : "bg-brand/10 text-brand";
  return (
    <label className="block">
      <span className="flex items-baseline justify-between gap-2 text-sm">
        <span className="font-medium">
          {label} {tag && <span className={`ml-1 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${tone}`}>{tag}</span>}
        </span>
        <span className="font-semibold tabular-nums">{display}</span>
      </span>
      <input type="range" min={min} max={max} step={step} value={Math.min(value, max)} onChange={(e) => onChange(Number(e.target.value))} className="mt-1.5 w-full accent-[var(--brand)]" />
      {note && <span className="block text-xs text-muted">{note}</span>}
    </label>
  );
}

export function GapBoard({
  model,
  itemized,
  canPlay,
  studentFirst,
  actions,
  drawerIds,
  deadlineCard,
  children,
}: {
  model: GapModelData;
  /** parents see the family's money as parts; the student's view sees one combined number */
  itemized: boolean;
  canPlay: boolean;
  studentFirst: string;
  /** the aid outlook's first move at each school, for the "biggest lever" card */
  actions: Record<string, string>;
  /** schools with a drawer on this page; the rest link to their school page */
  drawerIds: string[];
  deadlineCard: ReactNode;
  /** shown between the headline numbers and the bars (the short version) */
  children?: ReactNode;
}) {
  const { schools, start, limits } = model;
  const [playing, setPlaying] = useState(false);
  const [m, setM] = useState<ModelInputs>(start);
  const [saved, setSaved] = useState<SavedModel[]>(model.saved);
  const [name, setName] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [pending, run] = useTransition();
  const set = <K extends keyof ModelInputs>(key: K, v: ModelInputs[K]) => setM((x) => ({ ...x, [key]: v }));
  const inputs = playing ? m : start;

  const scale = Math.max(...schools.map((s) => s.cost), 1);
  // a stable order (by the profile's numbers) so rows don't jump while sliding
  const order = useMemo(() => {
    const best = (s: GapFacts) => yearOne(s, { ...start, meritShare: 1 }).gap;
    return [...schools].sort((a, b) => best(a) - best(b) || yearOne(a, start).gap - yearOne(b, start).gap);
  }, [schools, start]);
  const rows = order.map((s) => ({ s, now: yearOne(s, inputs), best: yearOne(s, { ...inputs, meritShare: 1 }) }));
  const lowest = [...rows].sort((a, b) => a.best.gap - b.best.gap)[0];
  const lever = [...rows].sort((a, b) => b.now.meritLeft - a.now.meritLeft)[0];
  const changed = JSON.stringify(m) !== JSON.stringify(start);
  const anyMerit = schools.some((s) => s.meritPossible > 0);
  const hrefFor = (id: string) => (drawerIds.includes(id) ? `#s-${id}` : `/schools/${id}`);

  const perYr = (v: number) => (v ? `${usd(v)} a year` : "none");
  const diffs = [
    m.from529 !== start.from529 && `529: ${perYr(start.from529)} → ${perYr(m.from529)}`,
    m.cash !== start.cash && `What you pay: ${perYr(start.cash)} → ${perYr(m.cash)}`,
    m.plus !== start.plus && `Parent PLUS: ${perYr(start.plus)} → ${perYr(m.plus)}`,
    m.studentLoan !== start.studentLoan && `${studentFirst}'s loan: ${perYr(start.studentLoan)} → ${perYr(m.studentLoan)}`,
  ].filter(Boolean) as string[];

  function save() {
    setMsg(null);
    run(async () => {
      const res = await saveModel(name, m);
      if (!res.ok) return setMsg({ ok: false, text: res.error });
      setSaved((list) => [...list.filter((x) => x.id !== res.id && x.name !== name.trim()), { id: res.id!, name: name.trim().slice(0, 40), data: m }]);
      setMsg({ ok: true, text: `Saved "${name.trim()}".` });
      setName("");
    });
  }
  function remove(id: string) {
    run(async () => {
      await deleteModel(id);
      setSaved((list) => list.filter((x) => x.id !== id));
    });
  }
  function apply() {
    setMsg(null);
    run(async () => {
      const res = await applyModel(m);
      setConfirming(false);
      setMsg(res.ok ? { ok: true, text: "Done. These are now the family's plan on every page." } : { ok: false, text: res.error });
    });
  }

  const studentPlan = payback(studentLoanByYear("custom", m.studentLoan), LOAN_RULES.student.rate, LOAN_RULES.student.fee);
  const plusPlan = payback(parentPlusByYear(m.plus > 0, m.plus), LOAN_RULES.parentPlus.rate, LOAN_RULES.parentPlus.fee);
  const borrowRows = playing ? rows.map(({ s }) => ({ s, b: borrowingAt(s, m) })).filter(({ b }) => b.student.borrowed || b.plus.borrowed) : [];

  return (
    <div className="space-y-8">
      {/* the three numbers that matter */}
      <div className="grid gap-4 sm:grid-cols-3">
        <a href={lowest ? hrefFor(lowest.s.id) : undefined} className="block rounded-2xl border border-line bg-surface p-6 transition hover:border-brand/40">
          <p className="text-xs font-medium uppercase tracking-wide text-muted">{playing ? "Smallest gap, these numbers" : "Best realistic gap"}</p>
          <p className="mt-1 font-display text-4xl font-bold tabular-nums">
            {k(lowest?.best.gap ?? 0)}
            <span className="text-base text-muted">/yr</span>
          </p>
          <p className="mt-1 truncate text-sm text-muted">
            {lowest ? shortName(lowest.s.name) : ""}
            {lowest && lowest.now.gap !== lowest.best.gap ? ` · ${k(lowest.now.gap)} if no more merit comes` : ""}
          </p>
        </a>
        <a href={lever ? hrefFor(lever.s.id) : undefined} className="block rounded-2xl border border-line bg-surface p-6 transition hover:border-brand/40">
          <p className="text-xs font-medium uppercase tracking-wide text-muted">Biggest lever</p>
          <p className="mt-1 font-display text-4xl font-bold tabular-nums">
            −{k(lever?.now.meritLeft ?? 0)}
            <span className="text-base text-muted">/yr</span>
          </p>
          <p className="mt-1 truncate text-sm text-muted">
            {lever ? shortName(lever.s.name) : ""}
            {lever && actions[lever.s.id] ? `: ${actions[lever.s.id]}` : ""}
          </p>
        </a>
        {deadlineCard}
      </div>

      {children}

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="font-display text-2xl font-bold tracking-tight">{playing ? "What's left to go get" : "The gap, school by school"}</h2>
          {canPlay && (
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              aria-pressed={playing}
              className={`rounded-lg px-4 py-2 text-sm font-semibold ${playing ? "bg-brand text-brand-ink" : "border border-line bg-surface hover:bg-paper"}`}
            >
              {playing ? "Done playing" : "Play with the numbers"}
            </button>
          )}
        </div>

        {playing && (
          <Card className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted">
                Slide to see each school&apos;s gap move. Nothing changes until you choose <strong>Make this our plan</strong>. Aid, scholarships
                and costs are locked to your data.
              </p>
              {changed && (
                <button type="button" onClick={() => setM(start)} className="text-sm font-medium text-brand hover:underline">
                  Reset to our plan
                </button>
              )}
            </div>
            <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
              {limits.from529Max > 0 && (
                <Slider
                  label="529 per year"
                  tag="Plan"
                  value={m.from529}
                  display={usd(m.from529)}
                  min={0}
                  max={limits.from529Max}
                  step={500}
                  onChange={(v) => set("from529", v)}
                  note={limits.balance529 ? `Up to ${usd(limits.from529Max)}: the ${usd(limits.balance529)} balance over four years` : undefined}
                />
              )}
              <Slider label="Cash you pay per year" tag="Plan" value={m.cash} display={usd(m.cash)} min={0} max={limits.cashMax} step={500} onChange={(v) => set("cash", v)} note="From income and other savings" />
              {anyMerit && (
                <Slider
                  label="More merit comes through"
                  tag="Guess"
                  value={m.meritShare}
                  display={`${Math.round(m.meritShare * 100)}%`}
                  min={0}
                  max={1}
                  step={0.25}
                  onChange={(v) => set("meritShare", v)}
                  note="Of what the outlook thinks is still possible. A guess; never saved to your plan."
                />
              )}
              <Slider
                label={`${studentFirst}'s loan per year`}
                tag="Loan"
                value={m.studentLoan}
                display={m.studentLoan ? usd(m.studentLoan) : "None"}
                min={0}
                max={LOAN_RULES.student.annual[3]}
                step={500}
                onChange={(v) => set("studentLoan", v)}
                note={`Federal limit: ${LOAN_RULES.student.annual.map(k).join(" → ")}. Borrowed only as the gap needs.`}
              />
              <Slider
                label="Parent PLUS per year"
                tag="Loan"
                value={m.plus}
                display={m.plus ? usd(m.plus) : "None"}
                min={0}
                max={LOAN_RULES.parentPlus.annualCap}
                step={500}
                onChange={(v) => set("plus", v)}
                note="Last resort: used only after everything else."
              />
            </div>
            {(m.studentLoan > 0 || m.plus > 0) && (
              <div className="space-y-2">
                <LoanCostLine pb={studentPlan} who={`${studentFirst}'s loan, if all of it is borrowed`} />
                <LoanCostLine pb={plusPlan} plus who="Parent PLUS, if all of it is borrowed" />
              </div>
            )}

            {/* saved models */}
            <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4 text-sm">
              {saved.map((s) => (
                <span key={s.id} className="inline-flex items-center overflow-hidden rounded-lg border border-line">
                  <button type="button" onClick={() => setM(s.data)} className="px-3 py-1.5 font-medium hover:bg-paper" title="Load this model">
                    Load: {s.name}
                  </button>
                  <button type="button" onClick={() => remove(s.id)} className="border-l border-line px-2 py-1.5 text-muted hover:text-danger" aria-label={`Delete ${s.name}`}>
                    ×
                  </button>
                </span>
              ))}
              <span className="inline-flex items-center gap-2">
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={40}
                  placeholder={saved.length >= MAX_SAVED_MODELS ? "Name of one to replace" : "Name this model"}
                  className="w-44 rounded-lg border border-line bg-surface px-3 py-1.5"
                />
                <button type="button" onClick={save} disabled={pending || !name.trim()} className="rounded-lg border border-line px-3 py-1.5 font-semibold hover:bg-paper disabled:opacity-50">
                  Save
                </button>
              </span>
              <span className="text-xs text-muted">Up to {MAX_SAVED_MODELS}, just for you.</span>
              <span className="ml-auto">
                {diffs.length > 0 && !confirming && (
                  <button type="button" onClick={() => setConfirming(true)} className="rounded-lg bg-brand px-4 py-2 font-semibold text-brand-ink">
                    Make this our plan
                  </button>
                )}
              </span>
            </div>
            {confirming && (
              <div className="rounded-xl border border-brand/40 bg-paper p-4 text-sm">
                <p className="font-semibold">Make these the family&apos;s plan? They&apos;ll show on every page, including {studentFirst}&apos;s gap numbers where shared.</p>
                <ul className="mt-2 list-disc pl-5">
                  {diffs.map((d) => (
                    <li key={d}>{d}</li>
                  ))}
                </ul>
                {m.meritShare > 0 && <p className="mt-2 text-muted">The merit guess stays a guess; it isn&apos;t saved.</p>}
                <div className="mt-3 flex gap-2">
                  <button type="button" onClick={apply} disabled={pending} className="rounded-lg bg-brand px-4 py-2 font-semibold text-brand-ink disabled:opacity-50">
                    {pending ? "Saving…" : "Yes, make it our plan"}
                  </button>
                  <button type="button" onClick={() => setConfirming(false)} className="rounded-lg border border-line px-4 py-2 font-semibold">
                    Not yet
                  </button>
                </div>
              </div>
            )}
            {msg && <p className={`text-sm ${msg.ok ? "text-good" : "text-danger"}`}>{msg.text}</p>}
          </Card>
        )}

        <div className="flex flex-wrap items-center gap-4 text-xs text-muted">
          <span className="flex items-center gap-1.5"><span className={`h-2.5 w-4 rounded-sm ${SEG.aid.cls}`} />{SEG.aid.label}</span>
          {inputs.meritShare > 0 && <span className="flex items-center gap-1.5"><span className={`h-2.5 w-4 rounded-sm ${SEG.merit.cls}`} />{SEG.merit.label}</span>}
          {itemized ? (
            <>
              {inputs.from529 > 0 && <span className="flex items-center gap-1.5"><span className={`h-2.5 w-4 rounded-sm ${SEG.from529.cls}`} />529</span>}
              {inputs.cash > 0 && <span className="flex items-center gap-1.5"><span className={`h-2.5 w-4 rounded-sm ${SEG.cash.cls}`} />Cash</span>}
            </>
          ) : (
            inputs.cash > 0 && <span className="flex items-center gap-1.5"><span className={`h-2.5 w-4 rounded-sm ${SEG.family.cls}`} />Family support</span>
          )}
          {inputs.studentLoan > 0 && <span className="flex items-center gap-1.5"><span className={`h-2.5 w-4 rounded-sm ${SEG.studentLoan.cls}`} />{studentFirst}&apos;s loan</span>}
          {inputs.plus > 0 && <span className="flex items-center gap-1.5"><span className={`h-2.5 w-4 rounded-sm ${SEG.plus.cls}`} />Parent PLUS</span>}
          {anyMerit && (
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-4 rounded-sm border border-good/60" style={HATCH} />
              Still possible
            </span>
          )}
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-sm bg-ink/25" />Left to go get</span>
        </div>

        <Card padded={false} className="divide-y divide-line">
          {rows.map(({ s, now, best }) => (
            <a
              key={s.id}
              href={hrefFor(s.id)}
              aria-label={`${s.name}: ${drawerIds.includes(s.id) ? "open the outlook" : "open the school page"}`}
              className="group grid items-center gap-x-4 gap-y-2 px-5 py-3.5 transition hover:bg-paper/60 sm:grid-cols-[14rem_1fr_9.5rem_1rem]"
            >
              <span className="flex min-w-0 items-center gap-3">
                <SchoolMark id={s.id} name={s.name} image={s.image} size={28} />
                <span className="truncate text-sm font-medium">{shortName(s.name)}</span>
              </span>
              <Bar y={now} scale={scale} itemized={itemized} name={s.name} />
              <span className={`whitespace-nowrap text-right text-sm font-semibold tabular-nums ${now.gap === 0 ? "text-good" : ""}`}>
                {now.gap === 0 ? "Closed ✓" : best.gap !== now.gap ? `${k(best.gap)}–${k(now.gap)}` : k(now.gap)}
                {now.gap > 0 && <span className="font-normal text-muted">/yr</span>}
              </span>
              <span aria-hidden className="hidden text-muted transition group-hover:translate-x-0.5 group-hover:text-brand sm:block">›</span>
            </a>
          ))}
        </Card>
        <p className="text-xs text-muted">
          Bars share one scale: the whole bar is the yearly cost of attendance. The number is what&apos;s left to go get each year (a range
          when more merit is still possible). Click a school for why, and what to do next.
        </p>

        {borrowRows.length > 0 && (
          <Card padded={false} className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="border-b border-line text-muted">
                <tr>
                  <th className="px-5 py-2.5 font-medium">What the loans cost, four years</th>
                  <th className="px-3 py-2.5 text-right font-medium">{studentFirst} borrows</th>
                  <th className="px-3 py-2.5 text-right font-medium">Repays</th>
                  <th className="px-3 py-2.5 text-right font-medium">Parent PLUS</th>
                  <th className="px-5 py-2.5 text-right font-medium">Repays</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {borrowRows.map(({ s, b }) => (
                  <tr key={s.id}>
                    <td className="px-5 py-2 font-medium">{shortName(s.name)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{b.student.borrowed ? usd(b.student.borrowed) : "—"}</td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {b.student.borrowed ? (
                        <>
                          {usd(b.student.totalPaid)} <span className="text-xs text-muted">(${perDollar(b.student).toFixed(2)} per $1)</span>
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{b.plus.borrowed ? usd(b.plus.borrowed) : "—"}</td>
                    <td className="px-5 py-2 text-right tabular-nums text-danger">
                      {b.plus.borrowed ? (
                        <>
                          {usd(b.plus.totalPaid)} <span className="text-xs">(${perDollar(b.plus).toFixed(2)} per $1)</span>
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
        {playing && <NotAdvice />}
      </section>
    </div>
  );
}
