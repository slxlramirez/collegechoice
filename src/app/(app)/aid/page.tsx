import Link from "next/link";
import { requireParent } from "@/lib/auth";
import { loadAidRows, type AidRow } from "@/lib/aid-status";
import { caseProgress } from "@/lib/appeal-case";
import { money, shortDate } from "@/lib/format";
import { loadSchoolBadges } from "@/lib/school-data";
import { Button, Card, Input, Label, Select } from "@/components/ui";
import { DueChip, PageHeader, SectionTitle } from "@/components/brand";
import { SchoolMark } from "../schools/tabs";
import { saveSchoolAid } from "./special-circumstances/actions";

export const metadata = { title: "Financial aid · Keep Your Kidneys" };

function Check({ on, label, detail }: { on: boolean; label: string; detail?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${on ? "bg-good-soft text-good" : "border border-line bg-paper text-muted"}`}>
      <span aria-hidden>{on ? "✓" : "○"}</span>
      {label}
      {detail && <span className="font-normal">· {detail}</span>}
    </span>
  );
}

function SchoolAid({ r, image }: { r: AidRow; image: "icon" | "logo" | null }) {
  const offer = Boolean(r.needOfferOn) || r.needAid > 0;
  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <SchoolMark id={r.id} name={r.name} image={image} size={36} />
          <div className="min-w-0">
            <Link href={`/schools/${r.id}`} className="font-semibold hover:text-brand">
              {r.name}
            </Link>
            <p className="text-xs text-muted">{r.forms.length ? r.forms.join(" + ") : "Aid forms not researched yet"}</p>
          </div>
        </div>
        {r.priorityDeadline && (
          <span className="text-xs text-muted">
            Priority date <DueChip date={r.priorityDeadline} />
          </span>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <Check on={Boolean(r.fafsaFiledOn)} label="FAFSA" detail={r.fafsaFiledOn ? shortDate(r.fafsaFiledOn) : undefined} />
        {r.css && <Check on={Boolean(r.cssFiledOn)} label="CSS Profile" detail={r.cssFiledOn ? shortDate(r.cssFiledOn) : undefined} />}
        <Check on={offer} label="Need-based offer" detail={r.needAid ? `${money(r.needAid)}/yr` : r.needOfferOn ? shortDate(r.needOfferOn) : undefined} />
        <Check
          on={r.appealStatus !== "not_started"}
          label="Special circumstances"
          detail={r.appealStatus === "decided" ? "decided" : r.appealStatus === "sent" ? `sent${r.appealSentOn ? ` ${shortDate(r.appealSentOn)}` : ""}` : undefined}
        />
      </div>

      <p className="text-sm">
        <span className="font-medium">Next: </span>
        {r.next}
      </p>

      <details className="rounded-xl border border-line">
        <summary className="cursor-pointer px-3 py-2 text-sm font-medium text-muted hover:text-ink">Update</summary>
        <form action={saveSchoolAid} className="grid gap-3 border-t border-line p-3 sm:grid-cols-2">
          <input type="hidden" name="schoolId" value={r.id} />
          <div>
            <Label htmlFor={`fafsa-${r.id}`}>FAFSA filed, school listed</Label>
            <Input id={`fafsa-${r.id}`} type="date" name="fafsaFiledOn" defaultValue={r.fafsaFiledOn ?? ""} />
          </div>
          {r.css && (
            <div>
              <Label htmlFor={`css-${r.id}`}>CSS Profile filed</Label>
              <Input id={`css-${r.id}`} type="date" name="cssFiledOn" defaultValue={r.cssFiledOn ?? ""} />
            </div>
          )}
          <div>
            <Label htmlFor={`offer-${r.id}`}>Need-based offer received</Label>
            <Input id={`offer-${r.id}`} type="date" name="needOfferOn" defaultValue={r.needOfferOn ?? ""} />
          </div>
          <div>
            <Label htmlFor={`appeal-${r.id}`}>Special circumstances request</Label>
            <Select id={`appeal-${r.id}`} name="appealStatus" defaultValue={r.appealStatus}>
              <option value="not_started">Not sent</option>
              <option value="sent">Sent</option>
              <option value="decided">Decided</option>
            </Select>
          </div>
          <div>
            <Label htmlFor={`sent-${r.id}`}>Sent on</Label>
            <Input id={`sent-${r.id}`} type="date" name="appealSentOn" defaultValue={r.appealSentOn ?? ""} />
          </div>
          <div className="flex items-end justify-between gap-3 sm:col-span-2">
            <Button type="submit" variant="secondary">
              Save
            </Button>
            <span className="flex gap-4 text-sm">
              {r.netPriceCalculatorUrl && (
                <a href={r.netPriceCalculatorUrl} target="_blank" rel="noreferrer" className="font-medium text-brand hover:underline">
                  Net price calculator ↗
                </a>
              )}
              {r.aidUrl && (
                <a href={r.aidUrl} target="_blank" rel="noreferrer" className="font-medium text-brand hover:underline">
                  Aid office ↗
                </a>
              )}
            </span>
          </div>
        </form>
      </details>
    </Card>
  );
}

// Parents only: where each school's aid stands, and the way into Special circumstances.
export default async function AidPage() {
  const me = await requireParent();
  const [rows, badges, p] = await Promise.all([loadAidRows(me.householdId), loadSchoolBadges(me.householdId), caseProgress(me.householdId)]);
  const waiting = rows.filter((r) => !r.fafsaFiledOn || (r.css && !r.cssFiledOn)).length;
  const sc = !p.told
    ? "Not started. Tell your story and the steps build the case."
    : !p.hasCase
      ? p.requested
        ? "Your story is in. The case is being built, and we'll email you when it's ready."
        : "Your story is in. Build your case next."
      : [p.openQuestions ? `${p.openQuestions} to sort out` : "Everything sorted out", p.proofsTotal ? `${p.proofsDone} of ${p.proofsTotal} documents settled` : null, p.stale ? "case out of date" : null]
          .filter(Boolean)
          .join(" · ");

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Parents only"
        title="Financial aid"
        lede="Need-based aid starts with the forms. Each school works out what your family can pay from them, and only then is there an offer to accept, compare or ask to have reconsidered."
      />

      <Link href="/aid/special-circumstances" className="flex flex-col gap-1 rounded-2xl border border-line bg-surface p-5 transition hover:border-brand/40 sm:flex-row sm:items-center sm:justify-between">
        <span>
          <span className="block font-semibold">Special circumstances</span>
          <span className="block text-sm text-muted">An illness, a job change or caregiving the forms can&apos;t show. {sc}</span>
        </span>
        <span className="shrink-0 text-sm font-semibold text-brand">{p.told ? "Continue →" : "Start →"}</span>
      </Link>

      <Link href="/aid/packets" className="flex flex-col gap-1 rounded-2xl border border-line bg-surface p-5 transition hover:border-brand/40 sm:flex-row sm:items-center sm:justify-between">
        <span>
          <span className="block font-semibold">Packets</span>
          <span className="block text-sm text-muted">A letter worded for one school or scholarship, the documents you pick for it, and one PDF to send.</span>
        </span>
        <span className="shrink-0 text-sm font-semibold text-brand">Open →</span>
      </Link>

      <section>
        <SectionTitle count={rows.length}>Forms and offers</SectionTitle>
        {waiting > 0 && (
          <p className="mb-3 max-w-2xl text-sm text-muted">
            {waiting} school{waiting === 1 ? " is" : "s are"} still waiting on a form. Merit aid can arrive without them; need-based aid can&apos;t, and a school
            can&apos;t reconsider a calculation it hasn&apos;t made.
          </p>
        )}
        {rows.length === 0 ? (
          <Card className="text-sm">
            No schools on your list yet. <Link href="/schools" className="font-semibold text-brand hover:underline">Add one →</Link>
          </Card>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {rows.map((r) => (
              <SchoolAid key={r.id} r={r} image={badges.get(r.id)?.image ?? null} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
