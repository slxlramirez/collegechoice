"use client";

import { useState, useTransition } from "react";
import { DateTile, DueText } from "@/components/brand";
import { Badge, Button, Input, Select } from "@/components/ui";
import { EXPECT_KINDS } from "@/lib/game-plan-catalog";
import { daysFromToday, shortDate, todayIso } from "@/lib/format";
import { prepWords, type TimelineRow } from "@/lib/school-timeline";
import { addMilestone, saveExpect, saveStep, saveTodo, type SaveResult } from "../../actions";

const WHO = { student: "Student", parent: "Parents", both: "Student and parents" } as const;
const field = "space-y-1 text-xs font-medium text-muted";

function beginWords(r: TimelineRow): string {
  if (!r.start || !r.date || r.start >= r.date) return "";
  const d = daysFromToday(r.start);
  const when = d < 0 ? `Should have begun ${shortDate(r.start)}` : d === 0 ? "Begin today" : d <= 14 ? `Begin in ${d} day${d === 1 ? "" : "s"}, ${shortDate(r.start)}` : `Begin ${shortDate(r.start)}`;
  return `${when} (${prepWords(r.start, r.date)} of prep)`;
}

/** One line of a school's timeline: a milestone to meet, news to wait for, or something that follows a yes. */
export function MilestoneRow({ schoolId, row: r }: { schoolId: string; row: TimelineRow }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [saving, start] = useTransition();
  const run = (go: () => Promise<SaveResult>, close = true) =>
    start(async () => {
      const res = await go();
      setError(res.error ?? "");
      if (!res.error && close) setOpen(false);
    });
  const save = (c: { due?: string | null; start?: string | null; firm?: boolean; owner?: string; done?: boolean }) =>
    run(() => (r.stepKey && r.type === "step" && c.done === undefined ? saveStep(schoolId, r.stepKey, { ...c, state: "todo" }) : saveTodo(r.taskId!, c)));

  const news = r.type === "expect";
  const ahead = r.type === "ahead";
  const done = r.state === "done" || r.state === "heard";
  return (
    <li id={r.id} className={`scroll-mt-6 py-3.5 ${saving ? "opacity-60" : ""}`}>
      <div className="flex items-start gap-3">
        <DateTile date={news && !done ? (r.start ?? r.date) : (r.heardOn ?? r.date)} done={done || ahead || news} />
        <div className="min-w-0 flex-1">
          <p className={`flex flex-wrap items-center gap-x-2 gap-y-1 font-medium leading-snug ${done || ahead ? "text-muted" : ""}`}>
            <span className={done && !news ? "line-through" : ""}>{r.title}</span>
            {r.firm && !done && <Badge tone="danger">Hard deadline</Badge>}
            {r.estimated && !done && <Badge>Estimate</Badge>}
            {news && !done && <Badge tone="accent">Waiting to hear</Badge>}
            {ahead && <Badge>If you say yes</Badge>}
          </p>
          <p className="mt-0.5 text-sm text-muted">
            {r.state === "done" && "Done"}
            {r.state === "heard" && `Heard ${shortDate(r.heardOn)}`}
            {news && !done && (
              <>
                {r.start && r.date && r.start !== r.date ? `Expected between ${shortDate(r.start)} and ${shortDate(r.date)}` : r.date ? `Expected ${shortDate(r.date)}` : "No date yet"}
                {r.state === "overdue_news" && <span className="font-semibold text-danger"> · past its window: worth a call</span>}
              </>
            )}
            {(r.type === "step" || r.type === "todo") && !done && (
              <>
                {r.date ? (
                  <>
                    Due <DueText date={r.date} />
                  </>
                ) : (
                  "No date yet"
                )}
                {r.owner && ` · ${WHO[r.owner]}`}
              </>
            )}
            {ahead && r.date && `Due ${shortDate(r.date)}${r.owner ? ` · ${WHO[r.owner]}` : ""}`}
          </p>
          {(r.type === "step" || r.type === "todo") && !done && beginWords(r) && (
            <p className={`mt-0.5 text-sm ${r.state === "now" || r.state === "late" ? "font-semibold text-ink" : "text-muted"}`}>{beginWords(r)}</p>
          )}
          {ahead && r.start && r.date && <p className="mt-0.5 text-sm text-muted">Begin {shortDate(r.start)}</p>}
          {r.detail && <p className="mt-1 text-sm text-muted">{r.detail}</p>}
          {r.url && (
            <a href={r.url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-sm font-medium text-brand hover:underline">
              {news || ahead || r.estimated ? "Where this comes from ↗" : "The school's page ↗"}
            </a>
          )}
        </div>
        {!ahead && (
          <div className="flex shrink-0 flex-col items-end gap-1.5 text-sm">
            {(r.type === "step" || r.type === "todo") && (
              <button type="button" disabled={saving} onClick={() => save({ done: !done })} className="font-semibold text-good hover:underline">
                {done ? "Undo" : "Mark done"}
              </button>
            )}
            {news && (
              <button type="button" disabled={saving} onClick={() => run(() => saveExpect(schoolId, { id: r.expectId!, heardOn: done ? null : todayIso() }))} className="font-semibold text-good hover:underline">
                {done ? "Undo" : "It came"}
              </button>
            )}
            {!done && (
              <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="font-medium text-brand hover:underline">
                {open ? "Close" : "Change"}
              </button>
            )}
          </div>
        )}
      </div>
      {open && !news && (
        <form
          className="ml-[64px] mt-3 flex flex-wrap items-end gap-3 rounded-xl bg-paper p-4"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            save({ due: String(f.get("due") ?? "") || null, start: String(f.get("start") ?? "") || null, firm: f.get("firm") === "on", owner: String(f.get("owner")) });
          }}
        >
          <label className={field}>
            <span className="block">Begin by</span>
            <Input name="start" type="date" defaultValue={r.start ?? ""} className="!w-auto" />
          </label>
          <label className={field}>
            <span className="block">Due</span>
            <Input name="due" type="date" defaultValue={r.date ?? ""} className="!w-auto" />
          </label>
          <label className={field}>
            <span className="block">Who</span>
            <Select name="owner" defaultValue={r.owner ?? "both"} className="!w-auto">
              <option value="student">Student</option>
              <option value="parent">Parents</option>
              <option value="both">Both</option>
            </Select>
          </label>
          <label className="flex items-center gap-2 pb-2 text-sm">
            <input type="checkbox" name="firm" defaultChecked={r.firm} className="h-4 w-4 accent-[var(--brand)]" /> The school&apos;s hard deadline
          </label>
          <Button type="submit" disabled={saving}>
            Save
          </Button>
          <Button
            type="button"
            variant="ghost"
            disabled={saving}
            onClick={() => run(() => (r.type === "step" && r.stepKey ? saveStep(schoolId, r.stepKey, { state: "not_needed" }) : saveTodo(r.taskId!, { remove: true })))}
          >
            {r.type === "step" ? "Not needed here" : "Remove"}
          </Button>
        </form>
      )}
      {open && news && (
        <form
          className="ml-[64px] mt-3 flex flex-wrap items-end gap-3 rounded-xl bg-paper p-4"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            run(() => saveExpect(schoolId, { id: r.expectId!, from: String(f.get("from") ?? "") || null, to: String(f.get("to") ?? "") || null, basis: String(f.get("basis")) }));
          }}
        >
          <ExpectFields from={r.start} to={r.start === r.date ? null : r.date} basis={r.estimated ? "estimated" : "confirmed"} />
          <Button type="submit" disabled={saving}>
            Save
          </Button>
          <Button type="button" variant="ghost" disabled={saving} onClick={() => run(() => saveExpect(schoolId, { id: r.expectId!, remove: true }))}>
            Remove
          </Button>
        </form>
      )}
      {error && (
        <p role="alert" className="ml-[64px] mt-2 text-sm text-danger">
          {error}
        </p>
      )}
    </li>
  );
}

function ExpectFields({ from, to, basis }: { from?: string | null; to?: string | null; basis?: string }) {
  return (
    <>
      <label className={field}>
        <span className="block">Earliest</span>
        <Input name="from" type="date" defaultValue={from ?? ""} className="!w-auto" />
      </label>
      <label className={field}>
        <span className="block">Latest (if it&apos;s a window)</span>
        <Input name="to" type="date" defaultValue={to ?? ""} className="!w-auto" />
      </label>
      <label className={field}>
        <span className="block">How sure</span>
        <Select name="basis" defaultValue={basis ?? "estimated"} className="!w-auto">
          <option value="estimated">Our best guess</option>
          <option value="confirmed">The school said so</option>
        </Select>
      </label>
    </>
  );
}

/** Two small forms under the timeline: a milestone only this school has, and news to wait for. */
export function AddToTimeline({ schoolId }: { schoolId: string }) {
  const [which, setWhich] = useState<"" | "milestone" | "news">("");
  const [error, setError] = useState("");
  const [saving, start] = useTransition();
  const run = (go: () => Promise<SaveResult>) =>
    start(async () => {
      const res = await go();
      setError(res.error ?? "");
      if (!res.error) setWhich("");
    });
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="secondary" onClick={() => setWhich(which === "milestone" ? "" : "milestone")}>
          + A milestone
        </Button>
        <Button type="button" variant="secondary" onClick={() => setWhich(which === "news" ? "" : "news")}>
          + Something we&apos;re waiting to hear
        </Button>
      </div>
      {which === "milestone" && (
        <form
          className="flex flex-wrap items-end gap-3 rounded-xl bg-paper p-4"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            run(() => addMilestone(schoolId, { title: String(f.get("title") ?? ""), due: String(f.get("due") ?? "") || null, start: String(f.get("start") ?? "") || null, firm: f.get("firm") === "on", owner: String(f.get("owner")) }));
          }}
        >
          <label className={`${field} min-w-56 flex-1`}>
            <span className="block">What has to happen</span>
            <Input name="title" required maxLength={200} placeholder="Honors program application" />
          </label>
          <label className={field}>
            <span className="block">Begin by</span>
            <Input name="start" type="date" className="!w-auto" />
          </label>
          <label className={field}>
            <span className="block">Due</span>
            <Input name="due" type="date" className="!w-auto" />
          </label>
          <label className={field}>
            <span className="block">Who</span>
            <Select name="owner" defaultValue="student" className="!w-auto">
              <option value="student">Student</option>
              <option value="parent">Parents</option>
              <option value="both">Both</option>
            </Select>
          </label>
          <label className="flex items-center gap-2 pb-2 text-sm">
            <input type="checkbox" name="firm" className="h-4 w-4 accent-[var(--brand)]" /> Hard deadline
          </label>
          <Button type="submit" disabled={saving}>
            Add
          </Button>
        </form>
      )}
      {which === "news" && (
        <form
          className="flex flex-wrap items-end gap-3 rounded-xl bg-paper p-4"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            run(() => saveExpect(schoolId, { kind: String(f.get("kind")), title: String(f.get("title") ?? ""), from: String(f.get("from") ?? "") || null, to: String(f.get("to") ?? "") || null, basis: String(f.get("basis")) }));
          }}
        >
          <label className={field}>
            <span className="block">What kind</span>
            <Select name="kind" defaultValue="aid_offer" className="!w-auto">
              {EXPECT_KINDS.map((k) => (
                <option key={k.key} value={k.key}>
                  {k.label}
                </option>
              ))}
            </Select>
          </label>
          <label className={`${field} min-w-48 flex-1`}>
            <span className="block">Its name (optional)</span>
            <Input name="title" maxLength={200} placeholder="President's Endowed Scholarship" />
          </label>
          <ExpectFields />
          <Button type="submit" disabled={saving}>
            Add
          </Button>
        </form>
      )}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
