"use client";

import { useActionState, useEffect, useRef } from "react";
import { DOC_TYPES } from "@/lib/appeal-schema";
import { Button, Select } from "@/components/ui";
import { answerQuestion, requestAppealAnalysis, requestCase, saveAppealNotes, uploadAppealFiles, type AppealState } from "./actions";

const area =
  "w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-ink placeholder:text-muted/70 outline-none focus:border-brand focus:ring-2 focus:ring-brand/20";
const filePick =
  "block w-full text-sm file:mr-3 file:rounded-lg file:border file:border-line file:bg-surface file:px-3 file:py-2 file:text-sm file:font-semibold hover:file:bg-paper";

function Status({ state }: { state: AppealState }) {
  if (state.status === "error") return <p className="text-sm text-danger">{state.message}</p>;
  if (state.status === "saved") return <p className="text-sm text-good">{state.message}</p>;
  return null;
}

/** Adds files to the packet. With `docType` it files them under that checklist item; without, the parent picks what they are. */
export function UploadForm({ docType, label = "Add to the packet" }: { docType?: string; label?: string }) {
  const [state, action, pending] = useActionState<AppealState, FormData>(uploadAppealFiles, { status: "idle" });
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.status === "saved") ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={action} className="space-y-3">
      {docType ? (
        <input type="hidden" name="docType" value={docType} />
      ) : (
        <Select name="docType" defaultValue="other" aria-label="What it is">
          {DOC_TYPES.map((d) => (
            <option key={d.key} value={d.key}>
              {d.label}
            </option>
          ))}
        </Select>
      )}
      <input type="file" name="files" multiple accept="application/pdf,image/png,image/jpeg,image/webp,text/plain" className={filePick} />
      {!docType && <p className="text-xs text-muted">PDF, PNG/JPG or .txt, up to 15 MB per upload. Save Word documents as PDF.</p>}
      <Status state={state} />
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? "Uploading…" : label}
      </Button>
    </form>
  );
}

/** The story in the family's own words: everything, unedited. Deciding what's worth saying is the case's job. */
export function StoryForm({ initial }: { initial: string }) {
  const [state, action, pending] = useActionState<AppealState, FormData>(saveAppealNotes, { status: "idle" });
  return (
    <form action={action} className="space-y-3">
      <textarea
        name="notes"
        rows={12}
        maxLength={20000}
        defaultValue={initial}
        className={area}
        placeholder="Say all of it, in any order: what happened and when, who works and how much, what it costs each year, what you've given up, how you live, what worries you. Don't edit yourself. Working out what belongs in the letter comes next."
      />
      <Status state={state} />
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? "Saving…" : "Save"}
      </Button>
    </form>
  );
}

export function BuildCaseButton({ label, auto }: { label: string; auto: boolean }) {
  const [state, action, pending] = useActionState<AppealState>(requestCase, { status: "idle" });
  return (
    <form action={action} className="space-y-2">
      <Button type="submit" disabled={pending}>
        {pending ? (auto ? "Building your case… (about a minute)" : "Requesting…") : label}
      </Button>
      <Status state={state} />
    </form>
  );
}

/** One open question from the case, with its answer if there is one. */
export function AnswerForm({ id, question, why, initial }: { id: string; question: string; why: string; initial: string }) {
  const [state, action, pending] = useActionState<AppealState, FormData>(answerQuestion, { status: "idle" });
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="question" value={question} />
      <input type="hidden" name="why" value={why} />
      <textarea name="answer" rows={2} maxLength={2000} defaultValue={initial} className={area} aria-label={question} placeholder="A sentence or a number is enough." />
      <div className="flex items-center gap-3">
        <Button type="submit" variant="secondary" disabled={pending}>
          {pending ? "Saving…" : initial ? "Update" : "Save answer"}
        </Button>
        <Status state={state} />
      </div>
    </form>
  );
}

export function RequestButton({ label, auto }: { label: string; auto: boolean }) {
  const [state, action, pending] = useActionState<AppealState>(requestAppealAnalysis, { status: "idle" });
  return (
    <form action={action} className="space-y-2">
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? (auto ? "Reading against your schools… (about a minute)" : "Requesting…") : label}
      </Button>
      <Status state={state} />
    </form>
  );
}
