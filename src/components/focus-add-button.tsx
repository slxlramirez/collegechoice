"use client";

import { useFormStatus } from "react-dom";

/** The submit button for "Add to scholarships" on today's one thing, with a pending state. */
export function FocusAddButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-brand-ink disabled:opacity-70">
      {pending ? "Adding…" : "+ Add to scholarships"}
    </button>
  );
}
