"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui";
import { agree, type AgreeState } from "./actions";

export function AgreeForm({ statement }: { statement: string }) {
  const [state, action, pending] = useActionState<AgreeState, FormData>(agree, {});
  return (
    <form action={action} className="space-y-4">
      <label className="flex items-start gap-3 rounded-xl border border-line bg-surface p-4 text-sm">
        <input type="checkbox" name="agree" required className="mt-0.5 h-4 w-4 accent-[var(--brand)]" />
        <span>{statement}</span>
      </label>
      {state.error && <p className="text-sm text-danger">{state.error}</p>}
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Agree and continue"}
      </Button>
    </form>
  );
}
