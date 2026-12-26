"use client";

import Link from "next/link";
import { useActionState, useRef, useState, useTransition, type ReactNode } from "react";
import type { FamilyProfileData } from "@/lib/profile-schema";
import { DOC_TYPES, type AppealAnswers, type DocType, type IncomeYear } from "@/lib/appeal-schema";
import { Button, Input, Label, Select } from "@/components/ui";
import { ParentPlusExplainer } from "@/components/parent-plus-explainer";
import { LOAN_RULES } from "@/lib/loan-rules";
import { parentPlusByYear, payback } from "@/lib/loans";
import { BeforeYouBorrow, LoanCostLine, NotAdvice } from "@/components/loan-cost";
import { removeAppealFile, requestAppealAnalysis, uploadAppealFiles, type AppealState } from "../(app)/aid/special-circumstances/actions";
import { saveParentStep } from "./parent-actions";

type StepKey = "family" | "money" | "savings" | "connections" | "story" | "review";
type PacketFile = { id: string; filename: string; docType: string; size: number };

const STEPS: { key: StepKey; emoji: string; title: string; blurb: string }[] = [
  { key: "family", emoji: "👪", title: "Your family", blurb: "A minute. Residency and who's in college at once change what aid and scholarships you qualify for." },
  { key: "money", emoji: "💵", title: "Money basics", blurb: "Rough is fine. This tunes need-aid estimates and which scholarships are worth the essay." },
  { key: "savings", emoji: "🐷", title: "Savings and loans", blurb: "The 529, what you plan to pay and any Parent PLUS loan come off the gap at every school, in your view." },
  { key: "connections", emoji: "🎓", title: "Connections", blurb: "Your colleges, scholarships you won, and groups you belong to. Each one can unlock money." },
  { key: "story", emoji: "🤝", title: "Your story (optional)", blurb: "If something has limited what your family earns, aid offices can take it into account. Only parents ever see this." },
  { key: "review", emoji: "✅", title: "All set", blurb: "Here's what the app does with it." },
];

const area =
  "w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-ink placeholder:text-muted/70 outline-none focus:border-brand focus:ring-2 focus:ring-brand/20";

function Field({ label, hint, children, wide }: { label: string; hint?: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? "sm:col-span-2" : ""}>
      <Label>
        {label} {hint && <span className="font-normal text-muted">{hint}</span>}
      </Label>
      {children}
    </div>
  );
}

/** A yes/no question with a follow-up that opens on yes. */
function YesNo({ value, onChange, question, children }: { value: string | undefined; onChange: (v: string) => void; question: string; children?: ReactNode }) {
  return (
    <div className="space-y-3 rounded-xl border border-line p-4">
      <p className="font-medium">{question}</p>
      <div className="flex flex-wrap gap-2 text-sm">
        {[
          ["yes", "Yes"],
          ["no", "No"],
        ].map(([v, l]) => (
          <button
            key={v}
            type="button"
            onClick={() => onChange(value === v ? "" : v)}
            className={`rounded-full border px-4 py-1.5 font-semibold transition ${value === v ? "border-brand bg-brand text-brand-ink" : "border-line bg-surface text-muted hover:text-ink"}`}
          >
            {l}
          </button>
        ))}
      </div>
      {value === "yes" && children && <div className="grid gap-4 border-t border-line pt-4 sm:grid-cols-2">{children}</div>}
    </div>
  );
}

/** One line of the document checklist: what it is, what's uploaded, and an upload that sends on pick. */
function DocRow({ doc, files }: { doc: (typeof DOC_TYPES)[number]; files: PacketFile[] }) {
  const [state, action, pending] = useActionState<AppealState, FormData>(uploadAppealFiles, { status: "idle" });
  const form = useRef<HTMLFormElement>(null);
  return (
    <li className="space-y-2 py-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium">
            {files.length > 0 && <span className="mr-1.5 text-good">✓</span>}
            {doc.label}
          </p>
          <p className="text-xs text-muted">{doc.hint}</p>
        </div>
        <form ref={form} action={action}>
          <input type="hidden" name="docType" value={doc.key} />
          <input type="hidden" name="readable" value="1" />
          <label className={`inline-flex cursor-pointer items-center rounded-lg border border-line bg-surface px-3 py-1.5 text-sm font-semibold hover:bg-paper ${pending ? "opacity-50" : ""}`}>
            {pending ? "Uploading…" : files.length ? "Add more" : "Upload"}
            <input
              type="file"
              name="files"
              multiple
              accept="application/pdf,image/png,image/jpeg,image/webp,text/plain"
              className="sr-only"
              disabled={pending}
              onChange={() => form.current?.requestSubmit()}
            />
          </label>
        </form>
      </div>
      {files.length > 0 && (
        <ul className="space-y-1 text-sm">
          {files.map((f) => (
            <li key={f.id} className="flex items-center justify-between gap-3 rounded-lg bg-paper px-3 py-1.5">
              <span className="min-w-0 truncate">{f.filename}</span>
              <form action={removeAppealFile}>
                <input type="hidden" name="id" value={f.id} />
                <button type="submit" className="text-xs text-muted hover:text-danger">
                  Remove
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
      {state.status === "error" && <p className="text-sm text-danger">{state.message}</p>}
    </li>
  );
}

function ReadButton() {
  const [state, action, pending] = useActionState<AppealState>(requestAppealAnalysis, { status: "idle" });
  return (
    <form action={action} className="space-y-2">
      <Button type="submit" disabled={pending}>
        {pending ? "Requesting…" : "Read my documents and write the plan"}
      </Button>
      {state.status !== "idle" && <p className={`text-sm ${state.status === "error" ? "text-danger" : "text-good"}`}>{state.message}</p>}
    </form>
  );
}

export function ParentWizard({
  initial,
  story: initialStory,
  files,
  firstName,
  studentName,
}: {
  initial: FamilyProfileData;
  story: AppealAnswers;
  files: PacketFile[];
  firstName: string;
  studentName: string | null;
}) {
  const [data, setData] = useState<FamilyProfileData>(initial);
  const [story, setStory] = useState<AppealAnswers>(initialStory);
  const done = initial.walkthroughDone ?? [];
  const firstOpen = STEPS.findIndex((s) => s.key !== "review" && !done.includes(s.key));
  const [i, setI] = useState(firstOpen === -1 ? 0 : firstOpen);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const step = STEPS[i];
  const kid = studentName ?? "your student";

  const set = <K extends keyof FamilyProfileData>(k: K, v: FamilyProfileData[K]) => setData((d) => ({ ...d, [k]: v }));
  const txt = (k: keyof FamilyProfileData) => ({
    value: (data[k] as string | number | undefined) ?? "",
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => set(k, e.target.value as never),
  });
  const setS = <K extends keyof AppealAnswers>(k: K, v: AppealAnswers[K]) => setStory((d) => ({ ...d, [k]: v }));
  const stxt = (k: keyof AppealAnswers) => ({
    value: (story[k] as string | number | undefined) ?? "",
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setS(k, e.target.value as never),
  });
  const years: IncomeYear[] = story.incomeByYear ?? [];
  const setYear = (n: number, patch: Partial<IncomeYear>) => setS("incomeByYear", years.map((y, j) => (j === n ? { ...y, ...patch } : y)));

  function fields(key: StepKey): { family: Record<string, unknown>; story?: Record<string, unknown> } {
    const pick = (...ks: (keyof FamilyProfileData)[]) => Object.fromEntries(ks.map((k) => [k, data[k] === "" ? undefined : data[k]]));
    switch (key) {
      case "family":
        return { family: pick("parentsInHousehold", "kidsInCollege", "texasYears", "homeCounty", "otherDependents") };
      case "money":
        return { family: pick("incomeBand", "aidPreference", "annualBudget", "parentEmployers") };
      case "savings":
        // send the switch only once it's been set, so an earlier 529-only share isn't silently undone
        return {
          family: {
            ...pick("savings529", "plan529Name", "use529PerYear", "otherCollegeSavings"),
            ...(data.shareSupport != null ? { shareSupport: data.shareSupport } : {}),
            parentPlus: data.parentPlus === true,
            parentPlusPerYear: data.parentPlus === true ? pick("parentPlusPerYear").parentPlusPerYear : undefined,
          },
        };
      case "connections":
        return { family: pick("parentColleges", "parentScholarships", "affiliations") };
      case "story": {
        const s = { ...story };
        const keys: (keyof AppealAnswers)[] = [
          "healthLimitsWork", "whoAffected", "condition", "since", "workImpact", "medicalCostsPerYear",
          "caregiving", "caregivingDetail", "incomeDrop", "incomeDropDetail", "otherCircumstances", "incomeByYear",
        ];
        const out: Record<string, unknown> = {};
        for (const k of keys) out[k] = s[k] === "" ? undefined : s[k];
        out.incomeByYear = years.filter((y) => y.year && (y.agi != null || y.note)).map((y) => ({ ...y, agi: (y.agi as unknown) === "" ? undefined : y.agi }));
        return { family: {}, story: out };
      }
      case "review":
        return { family: {} };
    }
  }

  function go(to: number) {
    setError("");
    if (step.key === "review") return setI(to);
    start(async () => {
      const f = fields(step.key);
      const res = await saveParentStep(step.key, f.family, f.story);
      if (!res.ok) return setError(res.error ?? "Something's off with that step.");
      setI(to);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center justify-between text-xs text-muted">
          <span>
            Step {i + 1} of {STEPS.length}
          </span>
          <span>{Math.round((i / (STEPS.length - 1)) * 100)}% done</span>
        </div>
        <div className="mt-2 flex gap-1.5">
          {STEPS.map((s, n) => (
            <button
              key={s.key}
              type="button"
              onClick={() => go(n)}
              aria-label={s.title}
              className={`h-2 flex-1 rounded-full transition ${n < i || done.includes(s.key) ? "bg-good" : n === i ? "bg-brand" : "bg-line"}`}
            />
          ))}
        </div>
      </div>

      <div>
        <p className="text-4xl">{step.emoji}</p>
        <h1 className="mt-2 font-display text-4xl font-bold leading-tight tracking-tight">{i === 0 ? `Hi ${firstName}. ${step.title}` : step.title}</h1>
        <p className="mt-1 text-muted">{step.blurb}</p>
      </div>

      <div className="space-y-4 rounded-2xl border border-line bg-surface p-6">
        {step.key === "family" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Parents in the household">
              <Select {...txt("parentsInHousehold")}>
                <option value="">Pick one</option>
                <option value="two">Two parents</option>
                <option value="one">One parent</option>
                <option value="other">Other (guardian, shared custody…)</option>
              </Select>
            </Field>
            <Field label="Kids in college at the same time" hint="(counting this one)">
              <Input {...txt("kidsInCollege")} inputMode="numeric" placeholder="1" />
            </Field>
            <Field label="Years lived in Texas" hint="(Baumberger asks for 10)">
              <Input {...txt("texasYears")} inputMode="numeric" placeholder="18" />
            </Field>
            <Field label="County" hint="(local scholarships go by county)">
              <Input {...txt("homeCounty")} maxLength={80} placeholder="Bexar" />
            </Field>
            <Field label="Anyone else you support?" hint="(a grandparent, a relative)" wide>
              <Input {...txt("otherDependents")} maxLength={400} placeholder="e.g. we help support my mother" />
            </Field>
          </div>
        )}

        {step.key === "money" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Household income" hint="(rough)">
              <Select {...txt("incomeBand")}>
                <option value="">Pick one</option>
                <option value="under_60k">Under $60k</option>
                <option value="60_100k">$60k–$100k</option>
                <option value="100_150k">$100k–$150k</option>
                <option value="150_250k">$150k–$250k</option>
                <option value="over_250k">Over $250k</option>
                <option value="skip">Rather not say</option>
              </Select>
            </Field>
            <Field label="What kind of aid matters most?">
              <Select {...txt("aidPreference")}>
                <option value="">Pick one</option>
                <option value="merit_first">Merit first: we&apos;re unlikely to get need-based aid</option>
                <option value="both">Both merit and need-based</option>
                <option value="need_first">Need-based first</option>
              </Select>
            </Field>
            <Field label="What you can pay per year" hint="(income and other savings, not the 529; it closes the gap)">
              <Input {...txt("annualBudget")} inputMode="numeric" placeholder="25000" />
            </Field>
            <Field label="Parents' employers" hint="(many give scholarships)">
              <Input {...txt("parentEmployers")} maxLength={400} placeholder="USAA, H-E-B…" />
            </Field>
          </div>
        )}

        {step.key === "savings" && (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="529 plan">
                <Input {...txt("plan529Name")} maxLength={120} placeholder="Texas College Savings Plan" />
              </Field>
              <Field label="529 balance ($)">
                <Input {...txt("savings529")} inputMode="numeric" placeholder="60000" />
              </Field>
              <Field label="Use per year ($)" hint="(blank = ÷ 4)">
                <Input {...txt("use529PerYear")} inputMode="numeric" />
              </Field>
            </div>
            <label className="flex items-start gap-3 rounded-xl border border-line p-3 text-sm">
              <input type="checkbox" checked={data.shareSupport === true} onChange={(e) => set("shareSupport", e.target.checked)} className="mt-0.5 h-4 w-4 accent-[var(--brand)]" />
              <span>
                <span className="font-medium">Share family support with {kid}</span>
                <span className="block text-muted">
                  Off by default. When on, their gap numbers and outlook include one combined amount: the 529, what you plan to pay and
                  any Parent PLUS loan. They never see the split, the balance or anything else here.
                </span>
              </span>
            </label>
            <Field label="Other savings set aside for college ($)" hint="(outside the 529)">
              <Input {...txt("otherCollegeSavings")} inputMode="numeric" />
            </Field>
            <div className="space-y-3 rounded-xl border border-line p-3">
              <label className="flex items-start gap-3 text-sm">
                <input type="checkbox" checked={data.parentPlus === true} onChange={(e) => set("parentPlus", e.target.checked)} className="mt-0.5 h-4 w-4 accent-[var(--brand)]" />
                <span>
                  <span className="font-medium">Borrow a Parent PLUS loan</span> <span className="text-xs font-semibold uppercase text-danger">last resort</span>
                  <span className="block text-muted">
                    In your name, up to ${LOAN_RULES.parentPlus.annualCap.toLocaleString("en-US")} a year. {kid} can set their own, cheaper loan
                    in their walkthrough.
                  </span>
                </span>
              </label>
              {data.parentPlus === true && (
                <Field label="Parent PLUS per year ($)">
                  <Input {...txt("parentPlusPerYear")} inputMode="numeric" placeholder="10000" />
                </Field>
              )}
              {data.parentPlus === true && (
                <LoanCostLine
                  plus
                  who="Parent PLUS"
                  pb={payback(
                    parentPlusByYear(true, Number(String(data.parentPlusPerYear ?? "").replace(/[$,\s]/g, "")) || 0),
                    LOAN_RULES.parentPlus.rate,
                    LOAN_RULES.parentPlus.fee,
                  )}
                />
              )}
              <ParentPlusExplainer studentFirst={kid} />
              <BeforeYouBorrow />
              <NotAdvice />
            </div>
          </div>
        )}

        {step.key === "connections" && (
          <div className="grid gap-4">
            <Field label="Colleges you graduated from" hint="(legacy awards; comma between)">
              <Input {...txt("parentColleges")} maxLength={400} placeholder="Trinity University" />
            </Field>
            <Field label="Scholarships you won yourselves" hint="(some foundations favor past scholars' kids)">
              <Input {...txt("parentScholarships")} maxLength={400} placeholder="Baumberger Endowment" />
            </Field>
            <Field label="Groups you belong to" hint="(military/veteran, union, church, Rotary/Lions, credit union…)">
              <textarea {...txt("affiliations")} rows={2} maxLength={1000} className={area} />
            </Field>
          </div>
        )}

        {step.key === "story" && (
          <div className="space-y-4">
            <p className="rounded-xl bg-brand-soft/60 px-4 py-3 text-sm">
              <strong>Private.</strong> Only parents see this. It isn&apos;t shown to {kid}, isn&apos;t in the timeline, and is only used to write your
              aid-review plan. Skip anything you&apos;d rather not say.
            </p>
            <YesNo value={story.healthLimitsWork} onChange={(v) => setS("healthLimitsWork", (v || undefined) as AppealAnswers["healthLimitsWork"])} question="Has a health condition or disability limited a parent's ability to work?">
              <Field label="Who">
                <Input {...stxt("whoAffected")} maxLength={80} placeholder="Mom" />
              </Field>
              <Field label="Since" hint="(year)">
                <Input {...stxt("since")} maxLength={20} placeholder="2003" />
              </Field>
              <Field label="Effect on work">
                <Select {...stxt("workImpact")}>
                  <option value="">Pick one</option>
                  <option value="cannot_work">Can&apos;t work</option>
                  <option value="part_time">Part-time only</option>
                  <option value="reduced">Reduced hours or role</option>
                  <option value="other">Other</option>
                </Select>
              </Field>
              <Field label="Medical costs per year ($)" hint="(out of pocket)">
                <Input {...stxt("medicalCostsPerYear")} inputMode="numeric" />
              </Field>
              <Field label="The condition" hint="(optional; as much or as little as you like)" wide>
                <Input {...stxt("condition")} maxLength={200} placeholder="e.g. multiple sclerosis" />
              </Field>
            </YesNo>
            <YesNo value={story.caregiving} onChange={(v) => setS("caregiving", (v || undefined) as AppealAnswers["caregiving"])} question="Does someone in the family give care that limits their work?">
              <Field label="What it involves" wide>
                <Input {...stxt("caregivingDetail")} maxLength={600} />
              </Field>
            </YesNo>
            <YesNo value={story.incomeDrop} onChange={(v) => setS("incomeDrop", (v || undefined) as AppealAnswers["incomeDrop"])} question="Has income dropped recently (job loss, reduced hours, a business closing)?">
              <Field label="What changed, and when" wide>
                <Input {...stxt("incomeDropDetail")} maxLength={600} />
              </Field>
            </YesNo>

            <div className="space-y-3 rounded-xl border border-line p-4">
              <div>
                <p className="font-medium">Income by year</p>
                <p className="text-sm text-muted">
                  Adjusted gross income from each year&apos;s 1040 (line 11). Exact numbers make the strongest case. Upload the returns below and they can be read for you.
                </p>
              </div>
              {years.length > 0 && (
                <div className="space-y-2">
                  {years.map((y, n) => (
                    <div key={n} className="grid grid-cols-[5.5rem_8rem_1fr_auto] items-center gap-2">
                      <Input aria-label="Year" inputMode="numeric" value={y.year ?? ""} onChange={(e) => setYear(n, { year: e.target.value as unknown as number })} placeholder="2023" />
                      <Input aria-label="Adjusted gross income" inputMode="numeric" value={y.agi ?? ""} onChange={(e) => setYear(n, { agi: e.target.value as unknown as number })} placeholder="AGI $" />
                      <Input aria-label="Note" value={y.note ?? ""} maxLength={200} onChange={(e) => setYear(n, { note: e.target.value })} placeholder="Note (optional)" />
                      <button type="button" onClick={() => setS("incomeByYear", years.filter((_, j) => j !== n))} className="px-2 text-sm text-muted hover:text-danger" aria-label="Remove year">
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <Button
                type="button"
                variant="secondary"
                onClick={() => setS("incomeByYear", [...years, { year: (years.length ? Math.min(...years.map((y) => Number(y.year) || 2026)) - 1 : 2025) as number }])}
              >
                + Add a year
              </Button>
            </div>

            <Field label="Anything else an aid office should know">
              <textarea {...stxt("otherCircumstances")} rows={3} maxLength={2000} className={area} />
            </Field>

            <div className="rounded-xl border border-line p-4">
              <p className="font-medium">Documents, if you have them</p>
              <p className="text-sm text-muted">They go into your Special circumstances packet. PDF, PNG/JPG or .txt; save Word files as PDF.</p>
              <ul className="mt-1 divide-y divide-line">
                {DOC_TYPES.map((d) => (
                  <DocRow key={d.key} doc={d} files={files.filter((f) => f.docType === (d.key as DocType))} />
                ))}
              </ul>
            </div>
          </div>
        )}

        {step.key === "review" && (
          <div className="space-y-4 text-sm">
            <ul className="space-y-2">
              <li>
                <strong>The gap:</strong>{" "}
                {data.savings529 || data.use529PerYear || data.annualBudget
                  ? `every school's gap now counts family support (the 529 and what you plan to pay)${data.shareSupport ? `, and ${kid} sees it as one combined amount` : `, in your view only; ${kid} doesn't see it`}.`
                  : "add a 529 or what you plan to pay any time and it comes off every gap."}
              </li>
              <li>
                <strong>Legacy:</strong> {data.parentColleges ? `schools matching ${data.parentColleges} get a Legacy flag and their legacy award.` : "no parent colleges listed."}
              </li>
              <li>
                <strong>Scholarships:</strong> your employers, groups, colleges and past scholarships feed the matching.
              </li>
              <li>
                <strong>Your story:</strong>{" "}
                {files.length || story.healthLimitsWork === "yes" || story.caregiving === "yes" || story.incomeDrop === "yes" || years.length
                  ? `${files.length} document${files.length === 1 ? "" : "s"} and your answers are ready to be read into a school-by-school aid-review plan.`
                  : "nothing to review. That's fine."}
              </li>
            </ul>
            {(files.length > 0 || story.healthLimitsWork === "yes" || story.caregiving === "yes" || story.incomeDrop === "yes" || years.length > 0) && <ReadButton />}
            <div className="flex flex-wrap gap-4 pt-2">
              <Link href="/aid/special-circumstances" className="font-semibold text-brand hover:underline">
                Special circumstances →
              </Link>
              <Link href="/profile" className="font-semibold text-brand hover:underline">
                Parent profile →
              </Link>
              <Link href="/" className="font-semibold text-brand hover:underline">
                Home →
              </Link>
            </div>
          </div>
        )}
      </div>

      {error && <p className="text-sm text-danger">{error}</p>}
      {step.key !== "review" && (
        <div className="flex items-center justify-between">
          <Button type="button" variant="ghost" disabled={pending || i === 0} onClick={() => go(i - 1)}>
            ← Back
          </Button>
          <Button type="button" disabled={pending} onClick={() => go(i + 1)}>
            {pending ? "Saving…" : step.key === "story" ? "Save and review" : "Next →"}
          </Button>
        </div>
      )}
    </div>
  );
}
