"use client";

import { useActionState, useEffect, useRef } from "react";
import { Button, Input, Label } from "@/components/ui";
import { pasteIntake, type PasteState } from "./actions";

export function PasteForm() {
  const [state, action, pending] = useActionState<PasteState, FormData>(pasteIntake, { status: "idle" });
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.status === "saved") ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={action} className="space-y-3">
      <div>
        <Label htmlFor="intake-body">Paste an email</Label>
        <textarea
          id="intake-body"
          name="body"
          rows={8}
          maxLength={100_000}
          placeholder="Paste the whole email, including who it's from and the subject"
          className="w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-sm text-ink outline-none placeholder:text-muted/70 focus:border-brand focus:ring-2 focus:ring-brand/20"
        />
      </div>
      <div>
        <Label htmlFor="intake-files">
          Attachments <span className="font-normal text-muted">(PDF or image, e.g. an award letter)</span>
        </Label>
        <input id="intake-files" name="files" type="file" multiple accept="application/pdf,image/png,image/jpeg,image/webp,text/plain" className="block w-full text-sm text-muted file:mr-3 file:rounded-lg file:border file:border-line file:bg-surface file:px-3 file:py-1.5 file:text-ink" />
      </div>
      <Input name="note" maxLength={2000} placeholder="Anything to add? (optional)" aria-label="Note" />
      {state.status === "error" && <p className="text-sm text-danger">{state.message}</p>}
      {state.status === "saved" && <p className="text-sm text-good">{state.message}</p>}
      <Button type="submit" disabled={pending}>
        {pending ? "Sending…" : "Add to inbox"}
      </Button>
    </form>
  );
}
