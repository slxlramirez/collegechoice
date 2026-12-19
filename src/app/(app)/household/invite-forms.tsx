"use client";

import { useActionState, useEffect, useRef } from "react";
import { inviteMember, resendInvite, type InviteState } from "./actions";
import { Button, Input, Label, Select } from "@/components/ui";

function DevLink({ href }: { href?: string }) {
  if (!href) return null;
  return (
    <p className="mt-2 rounded-lg border border-dashed border-warn bg-warn-soft p-2 text-xs">
      <span className="font-semibold text-warn">Dev mode, no email sent:</span>{" "}
      <a href={href} className="break-all text-brand underline">
        invite link
      </a>
    </p>
  );
}

/** Invite someone. `fixedRole` hides the role picker (a student can only invite a parent). */
export function InviteForm({ fixedRole }: { fixedRole?: "parent" | "student" } = {}) {
  const [state, action, pending] = useActionState<InviteState, FormData>(inviteMember, { status: "idle" });
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.status === "sent") formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="invite-name">Name</Label>
          <Input id="invite-name" name="name" required />
        </div>
        {fixedRole ? (
          <input type="hidden" name="role" value={fixedRole} />
        ) : (
          <div>
            <Label htmlFor="invite-role">Role</Label>
            <Select id="invite-role" name="role" defaultValue="student">
              <option value="student">Student</option>
              <option value="parent">Parent / guardian</option>
            </Select>
          </div>
        )}
      </div>
      <div>
        <Label htmlFor="invite-email">Email</Label>
        <Input id="invite-email" name="email" type="email" required />
      </div>
      {state.status === "error" && <p className="text-sm text-danger">{state.message}</p>}
      {state.status === "sent" && <p className="text-sm text-good">{state.message}</p>}
      <DevLink href={state.devLink} />
      <Button type="submit" disabled={pending}>
        {pending ? "Sending…" : "Send invite"}
      </Button>
    </form>
  );
}

export function ResendButton({ userId }: { userId: string }) {
  const [state, action, pending] = useActionState<InviteState>(resendInvite.bind(null, userId), { status: "idle" });
  return (
    <div>
      <form action={action}>
        <button type="submit" disabled={pending} className="text-sm font-medium text-brand hover:underline">
          {pending ? "Sending…" : state.status === "sent" ? "Sent ✓" : "Resend"}
        </button>
      </form>
      <DevLink href={state.devLink} />
    </div>
  );
}
