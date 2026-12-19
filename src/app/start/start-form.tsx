"use client";

import { useActionState, useState } from "react";
import { Button, Input, Label } from "@/components/ui";
import { startWithCode, type StartState } from "./actions";

const ROLES = [
  { value: "parent", title: "Parent or guardian", blurb: "You'll handle the money side, privately." },
  { value: "student", title: "Student", blurb: "You're the one going to college." },
] as const;

export function StartForm({ code }: { code: string }) {
  const [state, action, pending] = useActionState<StartState, FormData>(startWithCode, { status: "idle" });
  const [role, setRole] = useState<"parent" | "student" | "">("");

  if (state.status === "sent") {
    return (
      <div className="space-y-4">
        <div className="rounded-xl bg-good-soft p-4 text-sm text-good">
          <p className="font-semibold">Check your email.</p>
          <p className="mt-1">Your link is on its way. It works once and expires in 30 minutes. (Check spam if it&apos;s shy.)</p>
        </div>
        {state.devLink && (
          <div className="rounded-xl border border-dashed border-warn bg-warn-soft p-4 text-sm">
            <p className="font-semibold text-warn">Development mode: email isn&apos;t configured</p>
            <a className="mt-1 block break-all text-brand underline" href={state.devLink}>
              Open the link
            </a>
          </div>
        )}
      </div>
    );
  }

  return (
    <form action={action} className="space-y-5">
      <div>
        <Label htmlFor="code">Invite code</Label>
        <Input id="code" name="code" required defaultValue={code} autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder="BEAN-7K4P" className="font-mono tracking-wider uppercase" />
      </div>
      <fieldset>
        <legend className="mb-1.5 block text-sm font-medium">I&apos;m the…</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {ROLES.map((r) => (
            <label key={r.value} className="cursor-pointer">
              <input type="radio" name="role" value={r.value} checked={role === r.value} onChange={() => setRole(r.value)} className="peer sr-only" required />
              <span className="block h-full rounded-xl border-2 border-line bg-surface p-3 text-left transition peer-checked:border-brand peer-checked:bg-brand-soft peer-focus-visible:ring-2 peer-focus-visible:ring-brand">
                <span className="block font-semibold">{r.title}</span>
                <span className="block text-xs text-muted">{r.blurb}</span>
              </span>
            </label>
          ))}
        </div>
        <p className="mt-1.5 text-xs text-muted">Either one can start. You&apos;ll invite the other from inside.</p>
      </fieldset>
      <div>
        <Label htmlFor="email">Your email</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required placeholder="you@example.com" />
      </div>
      {state.status === "error" && <p className="text-sm text-danger">{state.message}</p>}
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Sending…" : "Email me a link to start"}
      </Button>
    </form>
  );
}
