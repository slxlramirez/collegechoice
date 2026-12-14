"use client";

import { useActionState, useState } from "react";
import type { FamilyProfileData } from "@/lib/profile-schema";
import { Button, Input, Label, Select } from "@/components/ui";
import { ParentPlusExplainer } from "@/components/parent-plus-explainer";
import { LOAN_RULES } from "@/lib/loan-rules";
import { afterFee, parentPlusByYear, payback } from "@/lib/loans";
import { BeforeYouBorrow, LoanCostLine, NotAdvice } from "@/components/loan-cost";
import { saveFamily, type FamilyState } from "./family-actions";

const area =
  "w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-ink placeholder:text-muted/70 outline-none focus:border-brand focus:ring-2 focus:ring-brand/20";

const dollars = (s: string) => Number(s.replace(/[$,\s]/g, "")) || 0;
const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;

export function FamilyForm({ initial, studentName }: { initial: FamilyProfileData; studentName: string | null }) {
  const [state, action, pending] = useActionState<FamilyState, FormData>(saveFamily, { status: "idle" });
  // live preview of family support: the 529's yearly amount plus what the parents plan to pay
  const [balance, setBalance] = useState(initial.savings529 != null ? String(initial.savings529) : "");
  const [perYear, setPerYear] = useState(initial.use529PerYear != null ? String(initial.use529PerYear) : "");
  const [budget, setBudget] = useState(initial.annualBudget != null ? String(initial.annualBudget) : "");
  const [plusOn, setPlusOn] = useState(initial.parentPlus === true);
  const [plusPerYear, setPlusPerYear] = useState(initial.parentPlusPerYear != null ? String(initial.parentPlusPerYear) : "");
  const yearly = perYear.trim() ? dollars(perYear) : Math.round(dollars(balance) / 4);
  const plusPlan = parentPlusByYear(plusOn, dollars(plusPerYear));
  const plusFirst = plusPlan[0];
  const plusPb = payback(plusPlan, LOAN_RULES.parentPlus.rate, LOAN_RULES.parentPlus.fee);
  const plusNet = afterFee(plusFirst, LOAN_RULES.parentPlus.fee);
  const total = yearly + dollars(budget) + plusNet;
  const parts = [
    yearly > 0 && `${usd(yearly)} from the 529`,
    dollars(budget) > 0 && `${usd(dollars(budget))} you pay`,
    plusNet > 0 && `${usd(plusNet)} Parent PLUS after its fee`,
  ].filter(Boolean);
  // shared the 529 alone before family support had its own switch
  const legacyShare = initial.shareSupport == null && initial.share529 === true;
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
          <h3 className="font-display text-xl font-bold">Family support</h3>
          <p className="mt-1 text-sm text-muted">
            What you put toward each year: the 529, what you plan to pay, and a Parent PLUS loan if you take one. It comes off the gap at every
            school in your view. {who} doesn&apos;t see any of it unless you tick the box below.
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
        <div className="sm:max-w-sm">
          <Label htmlFor="annualBudget">
            What you plan to pay per year ($) <span className="font-normal text-muted">(from income and other savings, not the 529)</span>
          </Label>
          <Input id="annualBudget" name="annualBudget" inputMode="numeric" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="25000" />
        </div>
        <div className="space-y-3 rounded-xl border border-line bg-surface p-3">
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" name="parentPlus" checked={plusOn} onChange={(e) => setPlusOn(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[var(--brand)]" />
            <span>
              <span className="font-medium">Borrow a Parent PLUS loan</span> <span className="text-xs font-semibold uppercase text-danger">last resort</span>
              <span className="block text-muted">
                A federal loan in your name, up to {usd(LOAN_RULES.parentPlus.annualCap)} a year and {usd(LOAN_RULES.parentPlus.aggregateCap)} in
                total.
              </span>
            </span>
          </label>
          {plusOn && (
            <div className="sm:max-w-xs">
              <Label htmlFor="parentPlusPerYear">Per year ($)</Label>
              <Input id="parentPlusPerYear" name="parentPlusPerYear" inputMode="numeric" value={plusPerYear} onChange={(e) => setPlusPerYear(e.target.value)} placeholder="10000" />
              {dollars(plusPerYear) > LOAN_RULES.parentPlus.annualCap && (
                <p className="mt-1 text-xs text-warn">Capped at {usd(LOAN_RULES.parentPlus.annualCap)} a year.</p>
              )}
            </div>
          )}
          {plusOn && <LoanCostLine pb={plusPb} plus who="Parent PLUS" />}
          <ParentPlusExplainer studentFirst={who} />
          <BeforeYouBorrow />
          <NotAdvice />
        </div>
        <p className="text-sm">
          {total > 0 ? (
            <>
              Closes <strong className="tabular-nums text-good">{usd(total)}/yr</strong> of the gap
              {parts.length > 1 ? ` (${parts.join(" + ")})` : ""}
              {!perYear.trim() && dollars(balance) ? "; the 529 is spread over four years" : ""}.
            </>
          ) : (
            <span className="text-muted">Add a 529 balance, what you plan to pay or a Parent PLUS loan to see what it covers each year.</span>
          )}
        </p>
        <label className="flex items-start gap-3 rounded-xl border border-line bg-surface p-3 text-sm">
          <input type="checkbox" name="shareSupport" defaultChecked={initial.shareSupport === true} className="mt-0.5 h-4 w-4 accent-[var(--brand)]" />
          <span>
            <span className="font-medium">Share family support with {who}</span>
            <span className="block text-muted">
              Off by default. When on, their gap numbers and outlook include one combined &ldquo;family covers&rdquo; amount per year, so
              they see what&apos;s really left to close. They never see the split, the 529 balance, income or anything else on this page.
            </span>
            {legacyShare && (
              <span className="mt-1 block text-warn">
                Right now {who} sees the 529&apos;s yearly amount only (you shared it earlier). Tick to share all family support, or save
                unticked to stop sharing.
              </span>
            )}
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
