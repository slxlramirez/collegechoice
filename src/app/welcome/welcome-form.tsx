"use client";

import { useActionState } from "react";
import { saveWelcome, type WelcomeState } from "./actions";
import { Button, Input, Label } from "@/components/ui";

export function WelcomeForm({ isParent, householdName }: { isParent: boolean; householdName: string }) {
  const [state, action, pending] = useActionState<WelcomeState, FormData>(saveWelcome, {});
  return (
    <form action={action} className="space-y-4 text-left">
      <div>
        <Label htmlFor="name">Your name</Label>
        <Input id="name" name="name" required autoFocus autoComplete="name" />
      </div>
      {isParent && (
        <div>
          <Label htmlFor="householdName">Family name</Label>
          <Input
            id="householdName"
            name="householdName"
            defaultValue={householdName === "Our family" ? "" : householdName}
            placeholder="e.g. The Smith family"
          />
          <p className="mt-1 text-xs text-muted">Shown at the top of your shared workspace.</p>
        </div>
      )}
      {state.error && <p className="text-sm text-danger">{state.error}</p>}
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Saving…" : "Get started"}
      </Button>
    </form>
  );
}
