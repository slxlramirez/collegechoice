"use client";

import { useActionState, useEffect, useRef } from "react";
import { Button, Input, Label, Select } from "@/components/ui";
import { addAward, type AwardFormState } from "../actions";

export type AwardDefaults = { kind?: string; name?: string; annualAmount?: number; years?: number; notes?: string; submitLabel?: string };

export function AddAwardForm({ schoolId, defaults = {} }: { schoolId: string; defaults?: AwardDefaults }) {
  const [state, action, pending] = useActionState<AwardFormState, FormData>(addAward.bind(null, schoolId), { status: "idle" });
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.status === "saved") ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={action} className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <div>
          <Label htmlFor="award-kind">Kind</Label>
          <Select id="award-kind" name="kind" defaultValue={defaults.kind ?? "merit"}>
            <option value="merit">Merit scholarship</option>
            <option value="need">Need-based grant</option>
            <option value="work_study">Work-study</option>
            <option value="loan">Loan</option>
          </Select>
        </div>
        <div>
          <Label htmlFor="award-amount">$ per year</Label>
          <Input id="award-amount" name="annualAmount" inputMode="numeric" required placeholder="15000" defaultValue={defaults.annualAmount ?? ""} />
        </div>
      </div>
      <div className="grid grid-cols-[1fr_5rem] gap-2">
        <div>
          <Label htmlFor="award-name">Name</Label>
          <Input id="award-name" name="name" required maxLength={120} placeholder="Presidential Scholarship" defaultValue={defaults.name ?? ""} />
        </div>
        <div>
          <Label htmlFor="award-years">Years</Label>
          <Input id="award-years" name="years" type="number" min={1} max={6} defaultValue={defaults.years ?? 4} />
        </div>
      </div>
      <Input name="notes" maxLength={1000} placeholder="Conditions, e.g. keep a 3.0 GPA (optional)" aria-label="Notes" defaultValue={defaults.notes ?? ""} />
      {state.status === "error" && <p className="text-sm text-danger">{state.message}</p>}
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? "Adding…" : (defaults.submitLabel ?? "Add award")}
      </Button>
    </form>
  );
}
