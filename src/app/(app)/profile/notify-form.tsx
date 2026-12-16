"use client";

import { useState, useTransition } from "react";
import { saveNotifyScholarships } from "./notify-actions";

/** Profile → Emails: the "someone added a scholarship" switch. Saves as soon as it's flipped. */
export function NotifyForm({ scholarships: initial, isStudent }: { scholarships: boolean; isStudent: boolean }) {
  const [on, setOn] = useState(initial);
  const [saving, start] = useTransition();
  return (
    <div className="space-y-2">
      <label className="flex cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          checked={on}
          onChange={(e) => {
            const next = e.target.checked;
            setOn(next);
            start(() => saveNotifyScholarships(next));
          }}
          className="mt-0.5 h-4 w-4 accent-[var(--brand)]"
        />
        <span className="text-sm">
          <span className="font-semibold">When someone adds a scholarship to the board</span>
          <span className="block text-muted">
            {isStudent ? "Your parents" : "Anyone else in the family"} putting one on the board, from Scholarships or today&apos;s one thing. Adding a few at once
            sends one email.
          </span>
        </span>
      </label>
      <p className="text-xs text-muted" aria-live="polite">
        {saving ? "Saving…" : "Just for you. Due-date reminders for the game plan's to-dos come either way."}
      </p>
    </div>
  );
}
