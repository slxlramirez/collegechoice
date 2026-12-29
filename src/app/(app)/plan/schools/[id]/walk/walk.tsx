"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Button, Card, Input, Select } from "@/components/ui";
import type { TaskOwner } from "@/db/enums";
import { shortDate } from "@/lib/format";
import type { StepState } from "@/lib/game-plan";
import { EXPECT_KINDS, beginFor, type StepKey } from "@/lib/game-plan-catalog";
import type { TemplateDate } from "@/lib/plan-templates";
import { prepWords } from "@/lib/school-timeline";
import { saveExpect, saveStep, type SaveResult } from "../../../actions";
import { UseDates } from "../use-dates";

// The walkthrough: each standard step in turn (deadline, begin date, who), then the news to wait
// for. Every answer saves on its own, so leaving halfway loses nothing.

export type WalkStep = {
  key: StepKey;
  phase: string;
  title: string;
  what: string;
  state: StepState;
  due: string | null;
  start: string | null; // only a begin date someone chose
  firm: boolean;
  owner: TaskOwner;
  prep: number;
  hint: { date: string; why: string } | null;
  found: TemplateDate | null; // the school's looked-up date
};
type Waiting = { id?: string; title: string; from: string | null; to: string | null };
type Found = { entering: string; extras: { title: string; due: string | null }[]; expects: Waiting[] } | null;

const BASIS = { confirmed: "posted by the school for this class", estimated: "last year's date; this year's isn't posted", target: "the school sets no date" } as const;
const field = "space-y-1 text-sm font-medium";
const windowOf = (w: Waiting) => (!w.from ? "no date yet" : w.to && w.to !== w.from ? `${shortDate(w.from)} to ${shortDate(w.to)}` : shortDate(w.from));

function StepCard({ schoolId, step, onNext, onBack, n, of }: { schoolId: string; step: WalkStep; onNext: () => void; onBack: (() => void) | null; n: number; of: number }) {
  const f = step.found;
  const [due, setDue] = useState(step.due ?? f?.due ?? step.hint?.date ?? "");
  const [start, setStart] = useState(step.start ?? (step.due ? "" : (f?.start ?? "")));
  const [firm, setFirm] = useState(step.due ? step.firm : (f?.firm ?? false));
  const [owner, setOwner] = useState<string>(step.due ? step.owner : (f?.owner ?? step.owner));
  const [error, setError] = useState("");
  const [saving, go] = useTransition();
  const usual = due ? beginFor(step.key, due) : "";
  const run = (act: () => Promise<SaveResult>) =>
    go(async () => {
      const r = await act();
      setError(r.error ?? "");
      if (!r.error) onNext();
    });
  const fresh = !step.due && f;
  return (
    <Card className="space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">
          Step {n} of {of} · {step.phase}
        </p>
        <h2 className="mt-1 font-display text-2xl font-bold leading-tight">{step.title}</h2>
        <p className="mt-1 text-muted">{step.what}</p>
        {step.state === "done" && <p className="mt-1 text-sm font-semibold text-good">Already checked off.</p>}
        {step.state === "skipped" && <p className="mt-1 text-sm font-semibold text-muted">Marked not needed here.</p>}
      </div>
      {f && (
        <div className="rounded-xl bg-paper p-4 text-sm">
          <p className="font-semibold">
            {f.basis === "target" ? "Our suggestion" : "What we found"}
            {f.due ? `: ${shortDate(f.due)}` : ""}
            {f.due && <span className="font-normal text-muted"> ({BASIS[f.basis]})</span>}
          </p>
          <p className="mt-1">{f.detail}</p>
          {f.url && (
            <a href={f.url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block font-medium text-brand hover:underline">
              Read it on the school&apos;s site ↗
            </a>
          )}
        </div>
      )}
      {!f && step.hint && !step.due && (
        <p className="rounded-xl bg-paper p-4 text-sm">
          {shortDate(step.hint.date)} is {step.hint.why}. Check the portal for the school&apos;s own date.
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={field}>
          <span className="block">When is it due?</span>
          <Input type="date" value={due} onChange={(e) => setDue(e.target.value)} />
          <span className="block text-xs font-normal text-muted">Leave empty if you don&apos;t know yet; it stays on the plan without a date.</span>
        </label>
        <label className={field}>
          <span className="block">When should you begin?</span>
          <Input type="date" value={start || usual} max={due || undefined} onChange={(e) => setStart(e.target.value)} disabled={!due} />
          <span className="block text-xs font-normal text-muted">
            {!due ? "Set the due date first." : (start || usual) < due ? `${prepWords(start || usual, due)} of prep.` : "Same day."}
            {due && !start && ` That's the usual for this step.`}
          </span>
        </label>
        <label className={field}>
          <span className="block">Who does it?</span>
          <Select value={owner} onChange={(e) => setOwner(e.target.value)}>
            <option value="student">Student</option>
            <option value="parent">Parents</option>
            <option value="both">Student and parents</option>
          </Select>
        </label>
        <label className="flex items-start gap-2.5 self-end pb-2 text-sm">
          <input type="checkbox" checked={firm} onChange={(e) => setFirm(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[var(--brand)]" />
          <span>
            <span className="font-medium">It&apos;s the school&apos;s hard deadline</span>
            <span className="block text-xs text-muted">Miss it and something is lost. Leave off for a date you picked yourselves.</span>
          </span>
        </label>
      </div>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
        <Button type="button" disabled={saving} onClick={() => run(() => saveStep(schoolId, step.key, { state: "todo", due: due || null, start: due ? start || (fresh ? (f.start ?? null) : null) : null, firm: Boolean(due) && firm, owner }))}>
          {saving ? "Saving…" : "Save and next"}
        </Button>
        {step.state !== "done" && (
          <Button type="button" variant="secondary" disabled={saving} onClick={() => run(() => saveStep(schoolId, step.key, { state: "done" }))}>
            Already done
          </Button>
        )}
        {step.state !== "skipped" && (
          <Button type="button" variant="ghost" disabled={saving} onClick={() => run(() => saveStep(schoolId, step.key, { state: "not_needed" }))}>
            Not needed here
          </Button>
        )}
        <span className="flex-1" />
        {onBack && (
          <Button type="button" variant="ghost" disabled={saving} onClick={onBack}>
            Back
          </Button>
        )}
        <Button type="button" variant="ghost" disabled={saving} onClick={onNext}>
          Skip for now
        </Button>
      </div>
    </Card>
  );
}

export function Walk({ schoolId, school, steps, expects, found }: { schoolId: string; school: string; steps: WalkStep[]; expects: Waiting[]; found: Found }) {
  const first = steps.findIndex((s) => s.state === "unplanned" || (s.state === "open" && !s.due));
  const [i, setI] = useState(first < 0 ? 0 : first);
  const [error, setError] = useState("");
  const [saving, go] = useTransition();
  const total = steps.length + 1;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex gap-1" role="progressbar" aria-valuemin={1} aria-valuemax={total} aria-valuenow={Math.min(i + 1, total)} aria-label="How far through">
        {Array.from({ length: total }, (_, n) => (
          <button key={n} type="button" onClick={() => setI(n)} aria-label={n < steps.length ? steps[n].title : "What we're waiting to hear"} className={`h-1.5 flex-1 rounded-full ${n < i ? "bg-good" : n === i ? "bg-brand" : "bg-line"}`} />
        ))}
      </div>

      {i < steps.length && <StepCard key={steps[i].key} schoolId={schoolId} step={steps[i]} n={i + 1} of={total} onNext={() => setI(i + 1)} onBack={i > 0 ? () => setI(i - 1) : null} />}

      {i === steps.length && (
        <Card className="space-y-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">
              Step {total} of {total} · Waiting to hear
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold leading-tight">When do you expect to hear about money?</h2>
            <p className="mt-1 text-muted">Nothing to do for these but watch for them. Putting a date on each one tells you when to stop waiting and call.</p>
          </div>
          {expects.length > 0 && (
            <ul className="space-y-1.5 text-sm">
              {expects.map((e) => (
                <li key={e.id} className="flex justify-between gap-3">
                  <span className="font-medium">{e.title}</span>
                  <span className="shrink-0 text-muted">{windowOf(e)}</span>
                </li>
              ))}
            </ul>
          )}
          {found && (found.expects.length > 0 || found.extras.length > 0) && (
            <div className="space-y-2 rounded-xl bg-paper p-4 text-sm">
              <p className="font-semibold">What we found for {found.entering}</p>
              <ul className="space-y-1">
                {found.expects.map((e) => (
                  <li key={e.title} className="flex justify-between gap-3">
                    <span>Hear back: {e.title}</span>
                    <span className="shrink-0 text-muted">{windowOf(e)}</span>
                  </li>
                ))}
                {found.extras.map((x) => (
                  <li key={x.title} className="flex justify-between gap-3">
                    <span>{x.title}</span>
                    <span className="shrink-0 text-muted">{x.due ? `due ${shortDate(x.due)}` : ""}</span>
                  </li>
                ))}
              </ul>
              <UseDates schoolId={schoolId} label="Add these to the plan" extrasOnly />
            </div>
          )}
          <form
            className="grid gap-3 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const f = new FormData(form);
              go(async () => {
                const r = await saveExpect(schoolId, { kind: String(f.get("kind")), title: String(f.get("title") ?? ""), from: String(f.get("from") ?? "") || null, to: String(f.get("to") ?? "") || null, basis: String(f.get("basis")) });
                setError(r.error ?? "");
                if (!r.error) form.reset();
              });
            }}
          >
            <label className={field}>
              <span className="block">Add one: what kind?</span>
              <Select name="kind" defaultValue="aid_offer">
                {EXPECT_KINDS.map((k) => (
                  <option key={k.key} value={k.key}>
                    {k.label}
                  </option>
                ))}
              </Select>
            </label>
            <label className={field}>
              <span className="block">Its name (optional)</span>
              <Input name="title" maxLength={200} />
            </label>
            <label className={field}>
              <span className="block">Earliest it could come</span>
              <Input name="from" type="date" required />
            </label>
            <label className={field}>
              <span className="block">Latest</span>
              <Input name="to" type="date" />
            </label>
            <label className={field}>
              <span className="block">How sure</span>
              <Select name="basis" defaultValue="estimated">
                <option value="estimated">Our best guess</option>
                <option value="confirmed">The school said so</option>
              </Select>
            </label>
            <div className="self-end">
              <Button type="submit" variant="secondary" disabled={saving}>
                Add to the waiting list
              </Button>
            </div>
          </form>
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
            <Link href={`/schools/${schoolId}#game-plan`} className="rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-brand-ink">
              See {school}&apos;s timeline
            </Link>
            <span className="flex-1" />
            <Button type="button" variant="ghost" onClick={() => setI(i - 1)}>
              Back
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}
