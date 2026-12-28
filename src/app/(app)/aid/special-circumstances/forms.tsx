"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { DOC_TYPES } from "@/lib/appeal-schema";
import { Button, Input, Select } from "@/components/ui";
import {
  answerQuestion,
  requestAppealAnalysis,
  requestCase,
  requestLetter,
  saveAppealNotes,
  saveLetterText,
  saveSenderDetails,
  uploadAppealFiles,
  type AppealState,
} from "./actions";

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
      {docType ? (
        <label className="flex items-start gap-2 text-xs text-muted">
          <input type="checkbox" name="readable" value="1" className="mt-0.5" />
          <span>Also read it to build my case. Unticked, it only goes in packets and nobody reads it.</span>
        </label>
      ) : (
        <input type="hidden" name="readable" value="1" />
      )}
      {!docType && <p className="text-xs text-muted">Files added here are read to build your case. PDF, PNG/JPG or .txt, up to 15 MB per upload. Save Word documents as PDF.</p>}
      <Status state={state} />
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? "Uploading…" : label}
      </Button>
    </form>
  );
}

/**
 * The story in the family's own words: everything, unedited. Deciding what's worth saying is the
 * case's job. "Save and continue" saves and goes on to Sort it out, building the case first when
 * there isn't one yet (`hasCase` false); plain "Save" stays on the page.
 */
export function StoryForm({ initial, hasCase, auto }: { initial: string; hasCase: boolean; auto: boolean }) {
  const [state, action, pending] = useActionState<AppealState, FormData>(saveAppealNotes, { status: "idle" });
  const [going, setGoing] = useState(false);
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
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" name="intent" value="continue" disabled={pending} onClick={() => setGoing(true)}>
          {pending && going ? (!hasCase && auto ? "Building your case… (about a minute)" : "Saving…") : hasCase ? "Save and continue →" : "Save and build my case →"}
        </Button>
        <Button type="submit" variant="secondary" name="intent" value="save" disabled={pending} onClick={() => setGoing(false)}>
          {pending && !going ? "Saving…" : "Save"}
        </Button>
        <Status state={state} />
      </div>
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
      {!auto && state.status === "idle" && <p className="max-w-64 text-xs text-muted">Done by hand in a review, so not on the spot. We&apos;ll email you.</p>}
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

export function DraftLetterButton({ label, auto, secondary = false }: { label: string; auto: boolean; secondary?: boolean }) {
  const [state, action, pending] = useActionState<AppealState>(requestLetter, { status: "idle" });
  return (
    <form action={action} className="space-y-2">
      <Button type="submit" variant={secondary ? "secondary" : undefined} disabled={pending}>
        {pending ? (auto ? "Writing your letter… (about a minute)" : "Requesting…") : label}
      </Button>
      {!auto && state.status === "idle" && <p className="max-w-64 text-xs text-muted">Done by hand in a review, so not on the spot. We&apos;ll email you.</p>}
      <Status state={state} />
    </form>
  );
}

const fieldLabel = "mb-1 block text-xs font-semibold uppercase tracking-[0.14em] text-muted";

/**
 * The letter's wording, part by part. The story goes to every school; each request paragraph goes
 * only where `sentTo` says, so it has to read on its own.
 */
export function LetterForm({
  subject,
  opening,
  body,
  closing,
  requests,
}: {
  subject: string;
  opening: string;
  body: string;
  closing: string;
  requests: { key: string; label: string; sentTo: string; paragraph: string }[];
}) {
  const [state, action, pending] = useActionState<AppealState, FormData>(saveLetterText, { status: "idle" });
  return (
    <form action={action} className="space-y-5">
      <label className="block">
        <span className={fieldLabel}>Reference line</span>
        <Input name="subject" defaultValue={subject} maxLength={200} />
      </label>
      <label className="block">
        <span className={fieldLabel}>Opening</span>
        <textarea name="opening" rows={3} defaultValue={opening} className={area} />
      </label>
      <label className="block">
        <span className={fieldLabel}>What happened</span>
        <textarea name="body" rows={12} defaultValue={body} className={area} />
        <span className="mt-1 block text-xs text-muted">Leave a blank line between paragraphs.</span>
      </label>
      {requests.map((r) => (
        <label key={r.key} className="block">
          <span className={fieldLabel}>Request: {r.label}</span>
          <textarea name={`request:${r.key}`} rows={4} defaultValue={r.paragraph} className={area} />
          <span className="mt-1 block text-xs text-muted">{r.sentTo}</span>
        </label>
      ))}
      <label className="block">
        <span className={fieldLabel}>Closing</span>
        <textarea name="closing" rows={3} defaultValue={closing} className={area} />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save the letter"}
        </Button>
        <Status state={state} />
      </div>
    </form>
  );
}

/** Who signs the letter and how the office reaches them. */
export function SenderForm({ signers, student, address, phone, email }: { signers: string; student: string; address: string; phone: string; email: string }) {
  const [state, action, pending] = useActionState<AppealState, FormData>(saveSenderDetails, { status: "idle" });
  return (
    <form action={action} className="space-y-3">
      <label className="block text-sm">
        <span className="mb-1 block">Signed by</span>
        <Input name="signers" defaultValue={signers} maxLength={120} placeholder="Both parents' names, as you'd sign" />
      </label>
      <label className="block text-sm">
        <span className="mb-1 block">Student&apos;s name, as on the applications</span>
        <Input name="student" defaultValue={student} maxLength={120} />
      </label>
      <label className="block text-sm">
        <span className="mb-1 block">Mailing address</span>
        <textarea name="address" rows={2} maxLength={300} defaultValue={address} className={area} placeholder={"Street\nCity, State ZIP"} />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="mb-1 block">Phone</span>
          <Input name="phone" defaultValue={phone} maxLength={40} />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block">Email</span>
          <Input name="email" type="email" defaultValue={email} maxLength={200} />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="secondary" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </Button>
        <Status state={state} />
      </div>
    </form>
  );
}
