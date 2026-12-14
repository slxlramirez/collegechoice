"use client";

import { useActionState, useState } from "react";
import type { FamilyProfileData } from "@/lib/profile-schema";
import { Button, Input, Label, Select } from "@/components/ui";
import { saveFamily, type FamilyState } from "./family-actions";

const area =
  "w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-ink placeholder:text-muted/70 outline-none focus:border-brand focus:ring-2 focus:ring-brand/20";

const dollars = (s: string) => Number(s.replace(/[$,\s]/g, "")) || 0;
const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;

export function FamilyForm({ initial, studentName }: { initial: FamilyProfileData; studentName: string | null }) {
  const [state, action, pending] = useActionState<FamilyState, FormData>(saveFamily, { status: "idle" });
  // live preview of the 529's yearly amount
  const [balance, setBalance] = useState(initial.savings529 != null ? String(initial.savings529) : "");
  const [perYear, setPerYear] = useState(initial.use529PerYear != null ? String(initial.use529PerYear) : "");
  const yearly = perYear.trim() ? dollars(perYear) : Math.round(dollars(balance) / 4);
  const who = studentName ?? "the student";

  return (
    <form action={action} className="space-y-8">
      <section className="space-y-4">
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
            <Label htmlFor="incomeBand">
              Household income <span className="font-normal text-muted">(rough; drives need-aid estimates)</span>
            </Label>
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
            <Label htmlFor="annualBudget">
              What you plan to pay per year <span className="font-normal text-muted">(from income and other savings, not the 529)</span>
            </Label>
            <Input id="annualBudget" name="annualBudget" inputMode="numeric" defaultValue={initial.annualBudget ?? ""} placeholder="25000" />
          </div>
          <div>
            <Label htmlFor="kidsInCollege">Kids in college at the same time</Label>
            <Input id="kidsInCollege" name="kidsInCollege" inputMode="numeric" defaultValue={initial.kidsInCollege ?? ""} placeholder="1" />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="parentEmployers">
              Parents&apos; employers <span className="font-normal text-muted">(many give scholarships to employees&apos; kids)</span>
            </Label>
            <Input id="parentEmployers" name="parentEmployers" maxLength={400} defaultValue={initial.parentEmployers ?? ""} placeholder="USAA, H-E-B…" />
          </div>
        </div>
        <div>
          <Label htmlFor="affiliations">
            Affiliations <span className="font-normal text-muted">(military/veteran, union, church, Rotary/Lions, alumni of a college, credit union…)</span>
          </Label>
          <textarea id="affiliations" name="affiliations" rows={2} maxLength={1000} defaultValue={initial.affiliations ?? ""} className={area} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="parentColleges">
              Colleges you graduated from <span className="font-normal text-muted">(legacy awards; comma between)</span>
            </Label>
            <Input id="parentColleges" name="parentColleges" maxLength={400} defaultValue={initial.parentColleges ?? ""} placeholder="Trinity University, UTSA" />
          </div>
          <div>
            <Label htmlFor="parentScholarships">
              Scholarships you won yourselves <span className="font-normal text-muted">(some favor past scholars&apos; kids)</span>
            </Label>
            <Input id="parentScholarships" name="parentScholarships" maxLength={400} defaultValue={initial.parentScholarships ?? ""} placeholder="Baumberger Endowment" />
          </div>
        </div>
        <div>
          <Label htmlFor="notes">Anything else we should weigh</Label>
          <textarea
            id="notes"
            name="notes"
            rows={2}
            maxLength={2000}
            defaultValue={initial.notes ?? ""}
            className={area}
            placeholder="e.g. we'd stretch for the right engineering school; no loans over $X"
          />
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border border-line bg-paper/60 p-5">
        <div>
          <h3 className="font-display text-xl font-bold">529 college savings</h3>
          <p className="mt-1 text-sm text-muted">
            The yearly amount comes off the gap at every school in your view. {who} only sees it if you tick the box below.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <Label htmlFor="plan529Name">Plan</Label>
            <Input id="plan529Name" name="plan529Name" maxLength={120} defaultValue={initial.plan529Name ?? ""} placeholder="Texas College Savings Plan" />
          </div>
          <div>
            <Label htmlFor="savings529">Balance today ($)</Label>
            <Input id="savings529" name="savings529" inputMode="numeric" value={balance} onChange={(e) => setBalance(e.target.value)} placeholder="60000" />
          </div>
          <div>
            <Label htmlFor="use529PerYear">
              Use per year ($) <span className="font-normal text-muted">(blank = balance ÷ 4)</span>
            </Label>
            <Input
              id="use529PerYear"
              name="use529PerYear"
              inputMode="numeric"
              value={perYear}
              onChange={(e) => setPerYear(e.target.value)}
              placeholder={dollars(balance) ? String(Math.round(dollars(balance) / 4)) : "15000"}
            />
          </div>
        </div>
        <p className="text-sm">
          {yearly > 0 ? (
            <>
              Closes <strong className="tabular-nums text-good">{usd(yearly)}/yr</strong> of the gap
              {!perYear.trim() && dollars(balance) ? " (balance spread over four years)" : ""}.
            </>
          ) : (
            <span className="text-muted">Add a balance to see what it covers each year.</span>
          )}
        </p>
        <label className="flex items-start gap-3 rounded-xl border border-line bg-surface p-3 text-sm">
          <input type="checkbox" name="share529" defaultChecked={initial.share529 === true} className="mt-0.5 h-4 w-4 accent-[var(--brand)]" />
          <span>
            <span className="font-medium">Share the 529 with {who}</span>
            <span className="block text-muted">
              Their gap numbers will include the yearly amount, so they see what&apos;s really left to close. They never see the balance,
              income or anything else on this page.
            </span>
          </span>
        </label>
      </section>

      {state.status === "error" && <p className="text-sm text-danger">{state.message}</p>}
      {state.status === "saved" && <p className="text-sm text-good">{state.message}</p>}
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save"}
      </Button>
    </form>
  );
}
