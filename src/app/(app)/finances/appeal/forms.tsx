"use client";

import { useActionState, useEffect, useRef } from "react";
import { DOC_TYPES } from "@/lib/appeal-schema";
import { Button, Select } from "@/components/ui";
import { requestAppealAnalysis, saveAppealNotes, uploadAppealFiles, type AppealState } from "./actions";

const area =
  "w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-ink placeholder:text-muted/70 outline-none focus:border-brand focus:ring-2 focus:ring-brand/20";

function Status({ state }: { state: AppealState }) {
  if (state.status === "error") return <p className="text-sm text-danger">{state.message}</p>;
  if (state.status === "saved") return <p className="text-sm text-good">{state.message}</p>;
  return null;
}

export function UploadForm() {
  const [state, action, pending] = useActionState<AppealState, FormData>(uploadAppealFiles, { status: "idle" });
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.status === "saved") ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={action} className="space-y-3">
      <Select name="docType" defaultValue="family_letter" aria-label="What it is">
        {DOC_TYPES.map((d) => (
          <option key={d.key} value={d.key}>
            {d.label}
          </option>
        ))}
      </Select>
      <input
        type="file"
        name="files"
        multiple
        accept="application/pdf,image/png,image/jpeg,image/webp,text/plain"
        className="block w-full text-sm file:mr-3 file:rounded-lg file:border file:border-line file:bg-surface file:px-3 file:py-2 file:text-sm file:font-semibold hover:file:bg-paper"
      />
      <p className="text-xs text-muted">PDF, PNG/JPG or .txt, up to 15 MB per upload. Save Word documents as PDF.</p>
      <Status state={state} />
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? "Uploading…" : "Add to the packet"}
      </Button>
    </form>
  );
}

export function NotesForm({ initial }: { initial: string }) {
  const [state, action, pending] = useActionState<AppealState, FormData>(saveAppealNotes, { status: "idle" });
  return (
    <form action={action} className="space-y-3">
      <textarea
        name="notes"
        rows={4}
        maxLength={8000}
        defaultValue={initial}
        className={area}
        placeholder="Anything the documents don't say: what changed and when, what it costs the family each year, what you'd like each school to reconsider."
      />
      <Status state={state} />
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? "Saving…" : "Save notes"}
      </Button>
    </form>
  );
}

export function RequestButton({ label, auto }: { label: string; auto: boolean }) {
  const [state, action, pending] = useActionState<AppealState>(requestAppealAnalysis, { status: "idle" });
  return (
    <form action={action} className="space-y-2">
      <Button type="submit" disabled={pending}>
        {pending ? (auto ? "Reading the packet… (about a minute)" : "Requesting…") : label}
      </Button>
      <Status state={state} />
    </form>
  );
}
