"use client";

import { useState, useTransition } from "react";
import { addResearchedDates } from "../../actions";

/** Puts every looked-up date on the plan at once; what the family already set stays. */
export function UseDates({ schoolId, label = "Use them all", extrasOnly = false }: { schoolId: string; label?: string; extrasOnly?: boolean }) {
  const [msg, setMsg] = useState("");
  const [saving, start] = useTransition();
  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        disabled={saving}
        onClick={() =>
          start(async () => {
            const r = await addResearchedDates(schoolId, extrasOnly);
            setMsg(r.error ?? (r.count ? `Added ${r.count}.` : "Nothing new to add."));
          })
        }
        className="font-semibold text-brand hover:underline disabled:opacity-60"
      >
        {saving ? "Adding…" : label}
      </button>
      {msg && (
        <span role="status" className="text-muted">
          {msg}
        </span>
      )}
    </span>
  );
}
