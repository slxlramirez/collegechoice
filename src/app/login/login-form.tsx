"use client";

import { useActionState } from "react";
import { requestSignIn, type LoginState } from "./actions";
import { Button, Input, Label } from "@/components/ui";

export function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(requestSignIn, { status: "idle" });

  if (state.status === "sent") {
    return (
      <div className="space-y-4">
        <div className="rounded-xl bg-good-soft p-4 text-sm text-good">
          <p className="font-semibold">Check your email.</p>
          <p className="mt-1">
            If that address belongs to a family member, a sign-in link is on its way. It works once and expires in 30
            minutes.
          </p>
        </div>
        {state.devLink && (
          <div className="rounded-xl border border-dashed border-accent bg-accent-soft p-4 text-sm">
            <p className="font-semibold text-accent">Development mode: email isn&apos;t configured</p>
            <a className="mt-1 block break-all text-brand underline" href={state.devLink}>
              Open the sign-in link
            </a>
          </div>
        )}
      </div>
    );
  }

  return (
    <form action={action} className="space-y-4">
      <div>
        <Label htmlFor="email">Email</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required placeholder="you@example.com" />
      </div>
      {state.status === "error" && <p className="text-sm text-danger">{state.message}</p>}
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Sending…" : "Email me a sign-in link"}
      </Button>
    </form>
  );
}
