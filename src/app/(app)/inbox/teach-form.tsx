"use client";

import { useActionState } from "react";
import { teachIntake, type TeachState } from "./actions";

/** "Something off?" under a read item: the correction becomes a lesson for the reader. */
export function TeachForm({ itemId }: { itemId: string }) {
  const [state, action, pending] = useActionState<TeachState, FormData>(teachIntake.bind(null, itemId), { status: "idle" });
  if (state.status === "saved") return <p className="mt-2 text-xs text-good">{state.message}</p>;
  return (
    <details className="mt-2 text-xs">
      <summary className="cursor-pointer text-muted hover:text-ink">Something off? Teach it</summary>
      <form action={action} className="mt-2 flex gap-2">
        <input
          name="lesson"
          maxLength={400}
          required
          placeholder="e.g. Award letters from Tulsa list the total for 4 years, not per year"
          aria-label="What should it do differently"
          className="min-w-0 flex-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-sm outline-none focus:border-brand"
        />
        <button type="submit" disabled={pending} className="rounded-lg border border-line px-3 py-1.5 font-medium hover:bg-paper">
          {pending ? "Saving…" : "Save"}
        </button>
      </form>
      {state.status === "error" && <p className="mt-1 text-danger">{state.message}</p>}
    </details>
  );
}
