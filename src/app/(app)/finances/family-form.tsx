"use client";

import { useActionState } from "react";
import type { FamilyProfileData } from "@/lib/profile-schema";
import { Button, Input, Label, Select } from "@/components/ui";
import { saveFamily, type FamilyState } from "./actions";

const area =
  "w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-ink placeholder:text-muted/70 outline-none focus:border-brand focus:ring-2 focus:ring-brand/20";

export function FamilyForm({ initial }: { initial: FamilyProfileData }) {
  const [state, action, pending] = useActionState<FamilyState, FormData>(saveFamily, { status: "idle" });
  return (
    <form action={action} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="aidPreference">What kind of aid matters most?</Label>
          <Select id="aidPreference" name="aidPreference" defaultValue={initial.aidPreference ?? "merit_first"}>
            <option value="merit_first">Merit first: we&apos;re unlikely to qualify for need-based aid</option>
            <option value="both">Both merit and need-based</option>
            <option value="need_first">Need-based first</option>
          </Select>
        </div>
        <div>
          <Label htmlFor="incomeBand">Household income <span className="font-normal text-muted">(rough; drives need-aid estimates)</span></Label>
          <Select id="incomeBand" name="incomeBand" defaultValue={initial.incomeBand ?? ""}>
            <option value="">Pick one</option>
            <option value="under_60k">Under $60k</option>
            <option value="60_100k">$60k–$100k</option>
            <option value="100_150k">$100k–$150k</option>
            <option value="150_250k">$150k–$250k</option>
            <option value="over_250k">Over $250k</option>
            <option value="skip">Rather not say</option>
          </Select>
        </div>
        <div>
          <Label htmlFor="annualBudget">What you plan to pay per year <span className="font-normal text-muted">($, from savings + income)</span></Label>
          <Input id="annualBudget" name="annualBudget" inputMode="numeric" defaultValue={initial.annualBudget ?? ""} placeholder="25000" />
        </div>
        <div>
          <Label htmlFor="savings529">College savings (529 etc.) <span className="font-normal text-muted">($ total)</span></Label>
          <Input id="savings529" name="savings529" inputMode="numeric" defaultValue={initial.savings529 ?? ""} />
        </div>
        <div>
          <Label htmlFor="kidsInCollege">Kids in college at the same time</Label>
          <Input id="kidsInCollege" name="kidsInCollege" inputMode="numeric" defaultValue={initial.kidsInCollege ?? ""} placeholder="1" />
        </div>
        <div>
          <Label htmlFor="parentEmployers">Parents&apos; employers <span className="font-normal text-muted">(many give scholarships to employees&apos; kids)</span></Label>
          <Input id="parentEmployers" name="parentEmployers" maxLength={400} defaultValue={initial.parentEmployers ?? ""} placeholder="USAA, H-E-B…" />
        </div>
      </div>
      <div>
        <Label htmlFor="affiliations">Affiliations <span className="font-normal text-muted">(military/veteran, union, church, Rotary/Lions, alumni of a college, credit union…)</span></Label>
        <textarea id="affiliations" name="affiliations" rows={2} maxLength={1000} defaultValue={initial.affiliations ?? ""} className={area} />
      </div>
      <div>
        <Label htmlFor="notes">Anything else we should weigh</Label>
        <textarea id="notes" name="notes" rows={2} maxLength={2000} defaultValue={initial.notes ?? ""} className={area} placeholder="e.g. we'd stretch for the right engineering school; no loans over $X" />
      </div>
      {state.status === "error" && <p className="text-sm text-danger">{state.message}</p>}
      {state.status === "saved" && <p className="text-sm text-good">{state.message}</p>}
      <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
    </form>
  );
}
