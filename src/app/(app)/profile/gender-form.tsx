"use client";

import { useState, useTransition } from "react";
import { GENDERS, GENDER_LABEL } from "@/lib/profile-schema";
import { saveStudentGender } from "./gender-actions";

/** Saves as soon as it changes. Lives in the profile's Basics card so a parent can set it too. */
export function GenderPicker({ initial }: { initial: string }) {
  const [value, setValue] = useState(initial);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="grid gap-1 py-2 sm:grid-cols-[12rem_1fr]">
      <dt className="text-sm text-muted">
        <label htmlFor="student-gender">Gender</label>
      </dt>
      <dd className="text-sm">
        <select
          id="student-gender"
          value={value}
          disabled={pending}
          onChange={(e) => {
            const next = e.target.value;
            setValue(next);
            setMsg(null);
            start(async () => {
              const res = await saveStudentGender(next);
              setMsg({ ok: res.ok, text: res.message });
            });
          }}
          className={`rounded-lg border bg-surface px-2 py-1 text-sm ${value ? "border-line" : "border-accent text-accent"}`}
        >
          <option value="">Not set</option>
          {GENDERS.map((g) => (
            <option key={g} value={g}>
              {GENDER_LABEL[g]}
            </option>
          ))}
        </select>
        {msg ? (
          <span className={`ml-2 text-xs ${msg.ok ? "text-good" : "text-danger"}`}>{msg.text}</span>
        ) : (
          !value && <span className="ml-2 text-xs text-muted">Some scholarships are only for women, or only for men.</span>
        )}
      </dd>
    </div>
  );
}
