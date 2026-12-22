"use client";

import { useState, useTransition, type ReactNode } from "react";
import { saveNotifyPlan, saveNotifyScholarships } from "./notify-actions";

/** Profile → Emails: one switch per kind of family email. Each saves as soon as it's flipped. */
export function NotifyForm({ scholarships, plan, isStudent }: { scholarships: boolean; plan: boolean; isStudent: boolean }) {
  const [saving, start] = useTransition();
  const others = isStudent ? "Your parents" : "Anyone else in the family";
  return (
    <div className="space-y-4">
      <Switch initial={scholarships} save={(on) => start(() => saveNotifyScholarships(on))} title="When someone adds a scholarship to the board">
        {others} putting one on the board, from Scholarships or today&apos;s one thing. Adding a few at once sends one email.
      </Switch>
      <Switch initial={plan} save={(on) => start(() => saveNotifyPlan(on))} title="When the game plan changes">
        {others} changing the plan, and a copy of your own sessions with the plan guide. One recap for each round of changes.
      </Switch>
      <p className="text-xs text-muted" aria-live="polite">
        {saving ? "Saving…" : "Just for you. Due-date reminders for the game plan's to-dos come either way."}
      </p>
    </div>
  );
}

function Switch({ initial, save, title, children }: { initial: boolean; save: (on: boolean) => void; title: string; children: ReactNode }) {
  const [on, setOn] = useState(initial);
  return (
    <label className="flex cursor-pointer items-start gap-3">
      <input
        type="checkbox"
        checked={on}
        onChange={(e) => {
          setOn(e.target.checked);
          save(e.target.checked);
        }}
        className="mt-0.5 h-4 w-4 accent-[var(--brand)]"
      />
      <span className="text-sm">
        <span className="font-semibold">{title}</span>
        <span className="block text-muted">{children}</span>
      </span>
    </label>
  );
}
