"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import {
  AI_RULE_LABEL,
  COPIED_LIMIT,
  VERDICT_LABEL,
  copiedFromExample,
  wordCount,
  type Brief,
  type CheckStatus,
  type EssayView,
  type HelperAction,
  type HelperEvent,
  type HelperView,
  type Verdict,
} from "@/lib/scholarship-helper-schema";
import { addEssayPrompt, removeEssayPrompt, saveEssayDraft } from "./helper-actions";

// The application helper inside a tracked scholarship's row: does the student qualify, what the
// committee rewards, each essay prompt, framing help, and the student's own draft.
//
// The family's rule shapes the layout: the draft is the student's box and nothing here can put
// words in it. The example sits last, closed, under a notice that it is educational only.

type Who = { role: string; student: string };

const btn = "rounded-md border border-brand/50 px-2.5 py-1 text-xs font-semibold text-brand hover:bg-brand hover:text-brand-ink disabled:opacity-50";
const quiet = "text-xs font-medium text-brand hover:underline disabled:opacity-50";
const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });

/** Runs one helper job and reloads the page's data when it's done. */
function useJob(scholarshipId: string) {
  const router = useRouter();
  const [running, setRunning] = useState<string | null>(null); // "action:promptId"
  const [label, setLabel] = useState("");
  const [error, setError] = useState<{ key: string; message: string } | null>(null);

  async function run(action: HelperAction, promptId: string | null = null) {
    const key = `${action}:${promptId ?? ""}`;
    setRunning(key);
    setLabel("Starting");
    setError(null);
    let failed = "";
    try {
      const res = await fetch("/api/scholarship-helper", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ scholarshipId, action, promptId }) });
      if (!res.ok || !res.body) {
        failed = ((await res.json().catch(() => null)) as { message?: string } | null)?.message ?? "That didn't work. Try again in a minute.";
      } else {
        const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
        let buf = "";
        let finished = false;
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += value;
          const lines = buf.split("\n");
          buf = lines.pop() ?? "";
          for (const l of lines) {
            if (!l.trim()) continue;
            const e = JSON.parse(l) as HelperEvent;
            if (e.t === "working") setLabel(e.label);
            if (e.t === "error") failed = e.message;
            if (e.t === "done") finished = true;
          }
        }
        if (!finished && !failed) failed = "The connection dropped. It may still be finishing: reload in a minute.";
      }
    } catch {
      failed = "The connection dropped. It may still be finishing: reload in a minute.";
    }
    if (failed) setError({ key, message: failed });
    router.refresh();
    setRunning(null);
  }

  return { run, running, label, error };
}
type Job = ReturnType<typeof useJob>;

const VERDICT_CLS: Record<Verdict, string> = {
  qualifies: "bg-good-soft text-good",
  likely: "bg-good-soft text-good",
  uncertain: "bg-accent-soft text-accent",
  does_not_qualify: "bg-danger-soft text-danger",
};
const CHECK: Record<CheckStatus, { mark: string; cls: string; label: string }> = {
  met: { mark: "✓", cls: "text-good", label: "Met" },
  not_met: { mark: "✕", cls: "text-danger", label: "Not met" },
  unclear: { mark: "?", cls: "text-accent", label: "Not sure" },
  ask_parent: { mark: "?", cls: "text-accent", label: "Ask a parent" },
};

/** The scholarship's own rule on AI, in its words. Loud when it bans AI-written essays. */
function AiRule({ b }: { b: Brief }) {
  const strict = b.aiRule === "banned" || b.aiRule === "limited";
  return (
    <div className={`rounded-lg border px-3 py-2 ${b.aiRule === "banned" ? "border-danger/50 bg-danger-soft" : strict ? "border-accent/40 bg-accent-soft/50" : "border-line bg-surface"}`}>
      <p className={`font-medium ${b.aiRule === "banned" ? "text-danger" : ""}`}>{AI_RULE_LABEL[b.aiRule]}</p>
      {b.aiRuleQuote && <p className="mt-1">&ldquo;{b.aiRuleQuote}&rdquo;</p>}
      <p className="mt-1 text-xs text-muted">
        {b.aiRule === "banned"
          ? "Every word you submit has to be yours. Use the framing and the feedback here to think, then write it yourself."
          : b.aiRule === "not_stated"
            ? "Most committees still expect the essay to be the applicant's own work. Write it yourself."
            : "Whatever the rule allows, the essay you submit is yours to write."}
        {b.aiRuleUrl && (
          <>
            {" "}
            <a href={b.aiRuleUrl} target="_blank" rel="noopener noreferrer" className="text-brand hover:underline">
              Read the rule ↗
            </a>
          </>
        )}
      </p>
    </div>
  );
}

function Vetting({ b }: { b: Brief }) {
  return (
    <div className="space-y-2">
      <p>
        <span className={`mr-2 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${VERDICT_CLS[b.verdict]}`}>{VERDICT_LABEL[b.verdict]}</span>
        {b.verdictWhy}
      </p>
      {b.checks.length > 0 && (
        <ul className="space-y-1">
          {b.checks.map((c, i) => (
            <li key={i} className="flex gap-2">
              <span className={`w-4 shrink-0 text-center font-bold ${CHECK[c.status].cls}`} title={CHECK[c.status].label} aria-label={CHECK[c.status].label}>
                {CHECK[c.status].mark}
              </span>
              <span>
                {c.requirement}
                <span className="text-muted">
                  {" "}
                  · {c.status === "ask_parent" ? "Ask a parent: " : ""}
                  {c.why}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
      {b.rewards.length > 0 && (
        <div>
          <p className="font-medium">What the committee appears to reward</p>
          <ul className="ml-5 list-disc">
            {b.rewards.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        </div>
      )}
      {b.donor && (
        <p>
          <span className="font-medium">Who gives it:</span> {b.donor}
        </p>
      )}
      {b.sources.length > 0 && (
        <p className="text-xs text-muted">
          Read from:{" "}
          {b.sources.map((x, i) => (
            <span key={i}>
              {i > 0 && " · "}
              <a href={x.url} target="_blank" rel="noopener noreferrer" className="text-brand hover:underline">
                {x.title || "page"} ↗
              </a>
            </span>
          ))}
        </p>
      )}
    </div>
  );
}

function FramingHelp({ e }: { e: EssayView }) {
  const f = e.framing!;
  return (
    <div className="space-y-2 rounded-lg border border-line bg-surface px-3 py-2">
      <p>
        <span className="font-medium">What it&apos;s really asking:</span> {f.reading}
      </p>
      <div>
        <p className="font-medium">Angles that could work</p>
        <ol className="ml-5 list-decimal space-y-1">
          {f.angles.map((a, i) => (
            <li key={i}>
              <span className="font-medium">{a.title}.</span> {a.why}
              {a.experiences.length > 0 && <span className="text-muted"> Build it on: {a.experiences.join("; ")}.</span>}
            </li>
          ))}
        </ol>
      </div>
      <div>
        <p className="font-medium">A structure</p>
        <ol className="ml-5 list-decimal">
          {f.structure.map((x, i) => (
            <li key={i}>{x}</li>
          ))}
        </ol>
      </div>
      {f.questions.length > 0 && (
        <div>
          <p className="font-medium">Answer these first, in your own words</p>
          <ul className="ml-5 list-disc">
            {f.questions.map((x, i) => (
              <li key={i}>{x}</li>
            ))}
          </ul>
        </div>
      )}
      {f.avoid.length > 0 && (
        <div>
          <p className="font-medium">Avoid</p>
          <ul className="ml-5 list-disc">
            {f.avoid.map((x, i) => (
              <li key={i}>{x}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** The student's own writing. The student types; a parent reads. Saves as they go. */
function Draft({ id, e, who }: { id: string; e: EssayView; who: Who }) {
  const isStudent = who.role === "student";
  const [text, setText] = useState(e.draft);
  const [state, setState] = useState<"saved" | "typing" | "saving" | "error">("saved");
  const [savedAt, setSavedAt] = useState(e.draftSavedAt);
  const [err, setErr] = useState("");
  const latest = useRef(e.draft); // what the server has
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  async function save(value: string) {
    if (value === latest.current) return setState("saved");
    setState("saving");
    const res = await saveEssayDraft(id, e.promptId, value);
    if (res.ok) {
      latest.current = value;
      setSavedAt(res.savedAt ?? null);
      setState("saved");
      setErr("");
    } else {
      setState("error");
      setErr(res.error ?? "Couldn't save.");
    }
  }
  function typed(value: string) {
    setText(value);
    setState("typing");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void save(value), 1500);
  }
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  const words = wordCount(isStudent ? text : e.draft);
  const over = e.wordLimit != null && words > e.wordLimit;
  const copied = copiedFromExample(isStudent ? text : e.draft, e.example) >= COPIED_LIMIT;
  const count = (
    <span className={over ? "font-semibold text-danger" : "text-muted"}>
      {words} {words === 1 ? "word" : "words"}
      {e.wordLimit != null ? ` of ${e.wordLimit}` : e.limitText ? ` · limit: ${e.limitText}` : ""}
    </span>
  );

  return (
    <div>
      <p className="font-medium">{isStudent ? "My draft" : `${who.student}'s draft`}</p>
      <p className="text-xs text-muted">
        {isStudent
          ? "Yours to write, in your own words. Nothing on this page writes in this box. Your parents can read it."
          : `${who.student} writes this. You can read it here; only ${who.student} can change it.`}
      </p>
      {isStudent ? (
        <textarea
          value={text}
          maxLength={30000}
          rows={10}
          onChange={(ev) => typed(ev.target.value)}
          onBlur={() => {
            if (timer.current) clearTimeout(timer.current);
            void save(text);
          }}
          placeholder="Start anywhere. A rough first try is fine."
          aria-label={`My draft for: ${e.prompt.slice(0, 80)}`}
          className="mt-1 w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm leading-relaxed outline-none focus:border-brand"
        />
      ) : e.draft.trim() ? (
        <div className="mt-1 max-h-96 overflow-y-auto whitespace-pre-wrap rounded-lg border border-line bg-surface px-3 py-2 leading-relaxed">{e.draft}</div>
      ) : (
        <p className="mt-1 rounded-lg border border-dashed border-line px-3 py-2 text-muted">Nothing written yet.</p>
      )}
      <p className="mt-1 flex flex-wrap gap-x-3 text-xs">
        {count}
        <span className={state === "error" ? "text-danger" : "text-muted"}>
          {isStudent
            ? state === "error"
              ? err
              : state === "saving"
                ? "Saving…"
                : state === "typing"
                  ? "Not saved yet"
                  : savedAt
                    ? `Saved ${day(savedAt)}`
                    : ""
            : savedAt
              ? `Last saved ${day(savedAt)}`
              : ""}
        </span>
      </p>
      {copied && (
        <p className="mt-1 rounded-md bg-danger-soft px-2 py-1 text-xs text-danger">
          Parts of this draft match the example word for word. The example is only there to show what a finished essay can look like: those parts need to be {isStudent ? "in your own words" : `in ${who.student}'s own words`}.
        </p>
      )}
    </div>
  );
}

function FeedbackNotes({ e }: { e: EssayView }) {
  const f = e.feedback!;
  return (
    <div className="space-y-2 rounded-lg border border-line bg-surface px-3 py-2">
      <p className="text-xs text-muted">
        Feedback from {day(f.at)}, on a {f.words}-word draft
      </p>
      <p>{f.overall}</p>
      <p>
        <span className="font-medium">Does it answer the prompt?</span> {f.promptFit}
      </p>
      {f.working.length > 0 && (
        <div>
          <p className="font-medium">Keep</p>
          <ul className="ml-5 list-disc">
            {f.working.map((x, i) => (
              <li key={i}>{x}</li>
            ))}
          </ul>
        </div>
      )}
      {f.fixes.length > 0 && (
        <div>
          <p className="font-medium">Work on, most important first</p>
          <ol className="ml-5 list-decimal space-y-1">
            {f.fixes.map((x, i) => (
              <li key={i}>
                <span className="text-muted">&ldquo;{x.where}…&rdquo;</span> {x.issue} <span className="font-medium">{x.direction}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

/** The example: last, closed, and always under its notice. It can't be selected or copied. */
function Example({ e, brief, job, who, on }: { e: EssayView; brief: Brief | null; job: Job; who: Who; on: boolean }) {
  const key = `example:${e.promptId}`;
  const banned = brief?.aiRule === "banned";
  const mine = who.role === "student";
  return (
    <details className="rounded-lg border border-line">
      <summary className="cursor-pointer px-3 py-2 text-sm font-medium">An example essay (educational only)</summary>
      <div className="space-y-2 border-t border-line px-3 py-2">
        <div className={`rounded-md px-3 py-2 ${banned ? "bg-danger-soft" : "bg-accent-soft"}`}>
          <p className={`font-semibold ${banned ? "text-danger" : ""}`}>Educational example only. This is not {mine ? "your" : `${who.student}'s`} essay, and it is not something to submit.</p>
          <p className="mt-1">
            Keep Your Kidneys wrote it to show what a finished answer can look like: its shape, its level of detail, how it speaks to this committee. The
            notes in [brackets] mark what only {mine ? "you" : who.student} can supply. {mine ? "You write your own" : `${who.student} writes their own`}, in{" "}
            {mine ? "your" : "their"} own words, in the draft box above.
          </p>
          {banned && (
            <p className="mt-1 font-medium text-danger">
              This scholarship does not accept essays written with AI{brief?.aiRuleQuote ? `: “${brief.aiRuleQuote}”` : "."} Submitting any part of this example could get the application thrown out. Read it for the shape, close it, and write from a blank page.
            </p>
          )}
        </div>
        {e.example ? (
          <div
            onCopy={(ev) => ev.preventDefault()}
            onCut={(ev) => ev.preventDefault()}
            onDragStart={(ev) => ev.preventDefault()}
            className="select-none whitespace-pre-wrap rounded-md border border-dashed border-line bg-paper px-3 py-2 leading-relaxed text-muted"
          >
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em]">Example · educational only · do not submit</p>
            {e.example}
            <p className="mt-2 text-xs font-semibold uppercase tracking-[0.14em]">End of example · write your own</p>
          </div>
        ) : (
          <p className="text-muted">{mine ? "Try the framing and a first draft of your own before you look at one." : "None has been made for this prompt yet."}</p>
        )}
        <p className="flex flex-wrap items-center gap-3">
          <button type="button" disabled={!on || job.running !== null} onClick={() => job.run("example", e.promptId)} className={btn}>
            {job.running === key ? `${job.label}…` : e.example ? "Make a different example" : "Show an example"}
          </button>
          {job.error?.key === key && <span className="text-xs text-danger">{job.error.message}</span>}
        </p>
      </div>
    </details>
  );
}

function Essay({ id, e, brief, job, who, on, n }: { id: string; e: EssayView; brief: Brief | null; job: Job; who: Who; on: boolean; n: number }) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState("");
  const isStudent = who.role === "student";
  const frameKey = `frame:${e.promptId}`;
  const feedbackKey = `feedback:${e.promptId}`;
  return (
    <div className="space-y-3 rounded-xl border border-line bg-paper/60 p-3">
      <div>
        <p className="flex flex-wrap items-baseline justify-between gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-muted">
          <span>
            Prompt {n}
            {e.limitText ? ` · ${e.limitText}` : ""}
            {e.custom ? " · added by hand" : ""}
          </span>
          {e.custom && !e.draft.trim() && (
            <button type="button" disabled={pending} onClick={() => start(async () => setErr((await removeEssayPrompt(id, e.promptId)).error ?? ""))} className="font-medium normal-case tracking-normal text-muted hover:text-danger">
              Remove
            </button>
          )}
        </p>
        <p className="mt-1 whitespace-pre-wrap font-medium">{e.prompt}</p>
        {err && <p className="text-xs text-danger">{err}</p>}
      </div>

      <div className="space-y-2">
        <p className="flex flex-wrap items-center gap-3">
          <span className="font-medium">Framing</span>
          <button type="button" disabled={!on || job.running !== null} onClick={() => job.run("frame", e.promptId)} className={e.framing ? quiet : btn}>
            {job.running === frameKey ? `${job.label}…` : e.framing ? "Frame it again" : isStudent ? "Help me frame this" : "Frame this prompt"}
          </button>
          {job.error?.key === frameKey && <span className="text-xs text-danger">{job.error.message}</span>}
        </p>
        {e.framing ? <FramingHelp e={e} /> : <p className="text-muted">What the prompt is really asking, two or three angles built on {isStudent ? "your" : `${who.student}'s`} own experiences, and a structure. No sentences to copy.</p>}
      </div>

      <Draft id={id} e={e} who={who} />

      <div className="space-y-2">
        <p className="flex flex-wrap items-center gap-3">
          <span className="font-medium">Feedback</span>
          {isStudent && (
            <button type="button" disabled={!on || job.running !== null} onClick={() => job.run("feedback", e.promptId)} className={e.feedback ? quiet : btn}>
              {job.running === feedbackKey ? `${job.label}…` : e.feedback ? "Get feedback on the latest draft" : "Get feedback on my draft"}
            </button>
          )}
          {job.error?.key === feedbackKey && <span className="text-xs text-danger">{job.error.message}</span>}
        </p>
        {e.feedback ? (
          <FeedbackNotes e={e} />
        ) : (
          <p className="text-muted">{isStudent ? "Comments on what you wrote: what works, what to fix, whether it answers the prompt. It never rewrites it for you." : `${who.student} asks for feedback once there's a draft. It comments; it never rewrites.`}</p>
        )}
      </div>

      <Example e={e} brief={brief} job={job} who={who} on={on} />
    </div>
  );
}

function AddPrompt({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [limit, setLimit] = useState("");
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={quiet}>
        + Add a prompt by hand
      </button>
    );
  }
  return (
    <div className="space-y-2 rounded-xl border border-line p-3">
      <p className="font-medium">Add a prompt</p>
      <p className="text-xs text-muted">For applications that only show their prompts once you&apos;ve started. Paste it exactly as the application words it.</p>
      <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={3} maxLength={1500} aria-label="Essay prompt" className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-brand" />
      <p className="flex flex-wrap items-center gap-2 text-xs">
        <label className="flex items-center gap-2">
          Word limit, if there is one
          <input type="number" min={1} max={10000} value={limit} onChange={(e) => setLimit(e.target.value)} className="w-24 rounded-md border border-line bg-surface px-2 py-1" />
        </label>
        <button
          type="button"
          disabled={pending || prompt.trim().length < 10}
          onClick={() =>
            start(async () => {
              const res = await addEssayPrompt(id, prompt, limit ? Number(limit) : null);
              setErr(res.error ?? "");
              if (res.ok) {
                setPrompt("");
                setLimit("");
                setOpen(false);
              }
            })
          }
          className={btn}
        >
          {pending ? "Adding…" : "Add prompt"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="text-muted hover:text-ink">
          Cancel
        </button>
        {err && <span className="text-danger">{err}</span>}
      </p>
    </div>
  );
}

/** Where the application helper stands, so the row says there's something to open. */
export function HelperChip({ h }: { h: HelperView }) {
  const drafted = h.essays.filter((e) => e.draft.trim()).length;
  const label = !h.brief && !h.essays.length ? "Open for essay help" : h.essays.length ? `${drafted} of ${h.essays.length} ${h.essays.length === 1 ? "essay" : "essays"} drafted` : "No essay";
  return <span className="whitespace-nowrap rounded-full bg-brand-soft px-2 py-0.5 text-xs font-medium text-brand">{label}</span>;
}

export function ApplicationHelper({ id, name, helper, role, student }: { id: string; name: string; helper: HelperView; role: string; student: string }) {
  const job = useJob(id);
  const who: Who = { role, student };
  const b = helper.brief;
  const isStudent = role === "student";
  const researching = job.running === "research:";

  return (
    <div className="space-y-3 rounded-xl border border-brand/30 bg-surface p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-display text-lg font-bold">Application helper</p>
        {b && helper.researchedAt && (
          <p className="text-xs text-muted">
            Official page read {day(helper.researchedAt)} ·{" "}
            <button type="button" disabled={!helper.on || job.running !== null} onClick={() => job.run("research")} className={quiet}>
              {researching ? `${job.label}…` : "Read it again"}
            </button>
          </p>
        )}
      </div>

      {!b && (
        <div className="space-y-2">
          <p>
            Keep Your Kidneys reads the official page for {name} and tells you plainly whether {isStudent ? "you qualify" : `${student} qualifies`}, what the
            committee rewards, what each essay asks, and what the scholarship says about AI. Then it helps {isStudent ? "you" : student} frame each essay.{" "}
            <strong>{isStudent ? "You write it." : `${student} writes it.`}</strong>
          </p>
          <p className="flex flex-wrap items-center gap-3">
            <button type="button" disabled={!helper.on || job.running !== null} onClick={() => job.run("research")} className={btn}>
              {researching ? `${job.label}…` : "Read the official page"}
            </button>
            {researching && <span className="text-xs text-muted">This takes a minute or two. You can leave the page; it keeps going.</span>}
            {!helper.on && <span className="text-xs text-muted">The helper isn&apos;t turned on yet. You can still add prompts by hand and write here.</span>}
          </p>
        </div>
      )}
      {job.error?.key === "research:" && <p className="text-xs text-danger">{job.error.message}</p>}

      {b && (
        <>
          <AiRule b={b} />
          <div>
            <p className="mb-1 font-medium">{isStudent ? "Do you qualify?" : `Does ${student} qualify?`}</p>
            <Vetting b={b} />
          </div>
        </>
      )}

      <div className="space-y-3">
        <p className="font-medium">
          Essays{helper.essays.length ? ` (${helper.essays.length})` : ""}
          {b?.essayNote && <span className="font-normal text-muted"> · {b.essayNote}</span>}
        </p>
        {b && helper.essays.length === 0 && !b.essayNote && <p className="text-muted">No essay prompt was found on the official page.</p>}
        {helper.essays.map((e, i) => (
          <Essay key={e.promptId} id={id} e={e} brief={b} job={job} who={who} on={helper.on} n={i + 1} />
        ))}
        <AddPrompt id={id} />
      </div>
    </div>
  );
}
