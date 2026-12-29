"use client";

import { useState, useTransition } from "react";
import { DueText } from "@/components/brand";
import { Button, Input, Select } from "@/components/ui";
import type { PlanStep } from "@/lib/game-plan";
import { shortDate } from "@/lib/format";
import { saveStep } from "./actions";

const WHO = { student: "Student", parent: "Parents", both: "Student and parents" } as const;

/** One standard step at one school: check it off, or open it to set its date and owner. */
export function StepRow({ schoolId, step }: { schoolId: string; step: PlanStep }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [saving, start] = useTransition();
  const save = (change: Parameters<typeof saveStep>[2], close = true) =>
    start(async () => {
      const r = await saveStep(schoolId, step.key, change);
      setError(r.error ?? "");
      if (!r.error && close) setOpen(false);
    });

  const done = step.state === "done";
  const skipped = step.state === "skipped";
  const several = step.tasks.filter((t) => !t.done).length > 1;
  return (
    <li className={`py-3 ${saving ? "opacity-60" : ""}`}>
      <div className="flex items-start gap-3">
        <button
          type="button"
          disabled={saving || skipped}
          onClick={() => save({ state: done ? "todo" : "done" })}
          aria-label={done ? `Mark not done: ${step.title}` : `Mark done: ${step.title}`}
          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold transition ${
            done ? "border-good bg-good text-surface" : skipped ? "border-line text-muted" : "border-line bg-surface text-transparent hover:border-good hover:text-good"
          }`}
        >
          {skipped ? "–" : "✓"}
        </button>
        <div className="min-w-0 flex-1">
          <p className={`font-medium leading-snug ${done || skipped ? "text-muted" : ""}`}>{step.title}</p>
          <p className="mt-0.5 text-sm text-muted">
            {done && "Done"}
            {skipped && "Not needed here"}
            {step.state === "open" && (
              <>
                <DueText date={step.due} />
                {step.due && ` · ${shortDate(step.due)}`}
                {step.firm && " · hard deadline"}
                {step.start && step.due && step.start < step.due && ` · begin ${shortDate(step.start)}`} · {WHO[step.owner]}
                {several && ` · ${step.tasks.filter((t) => !t.done).length} to-dos`}
              </>
            )}
            {step.state === "unplanned" && (step.suggested ? `Not planned yet · ${shortDate(step.suggested.date)} is ${step.suggested.why}` : "Not planned yet")}
          </p>
        </div>
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="shrink-0 text-sm font-medium text-brand hover:underline">
          {open ? "Close" : step.state === "unplanned" ? "Plan it" : "Details"}
        </button>
      </div>
      {open && (
        <div className="ml-9 mt-3 space-y-3 rounded-xl bg-paper p-4">
          <p className="text-sm">{step.what}</p>
          {step.tasks
            .filter((t) => t.title !== step.title || (t.detail && t.detail !== step.what) || t.url)
            .map((t) => (
              <div key={t.id} className="text-sm">
                <p className={t.done ? "text-muted line-through" : "font-medium"}>
                  {t.url ? (
                    <a href={t.url} target="_blank" rel="noopener noreferrer" className="hover:text-brand">
                      {t.title} ↗
                    </a>
                  ) : (
                    t.title
                  )}
                </p>
                {t.detail && t.detail !== step.what && <p className="text-muted">{t.detail}</p>}
              </div>
            ))}
          {skipped ? (
            <Button type="button" variant="secondary" disabled={saving} onClick={() => save({ state: "todo" })}>
              Put it back on the plan
            </Button>
          ) : (
            !done && (
              <form
                className="flex flex-wrap items-end gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  const due = String(f.get("due") ?? "") || null;
                  const begin = String(f.get("start") ?? "") || null;
                  save({ due, ...(f.has("start") ? { start: due ? begin : null } : {}), owner: String(f.get("owner")), state: "todo" });
                }}
              >
                {!several && (
                  <>
                    <label className="text-xs font-medium text-muted">
                      <span className="block">Begin by</span>
                      <Input name="start" type="date" defaultValue={step.startSet ? (step.start ?? "") : ""} className="!w-auto" />
                    </label>
                    <label className="text-xs font-medium text-muted">
                      <span className="block">Due</span>
                      <Input name="due" type="date" defaultValue={step.due ?? step.suggested?.date ?? ""} className="!w-auto" />
                    </label>
                    <Select name="owner" aria-label={`Who does: ${step.title}`} defaultValue={step.owner} className="!w-auto">
                      <option value="student">Student</option>
                      <option value="parent">Parents</option>
                      <option value="both">Both</option>
                    </Select>
                    <Button type="submit" disabled={saving}>
                      {step.state === "open" ? "Save" : "Add to plan"}
                    </Button>
                  </>
                )}
                {several && <p className="text-sm text-muted">Change these one at a time on the By date page.</p>}
                <Button type="button" variant="ghost" disabled={saving} onClick={() => save({ state: "not_needed" })}>
                  Not needed here
                </Button>
              </form>
            )
          )}
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
        </div>
      )}
    </li>
  );
}
