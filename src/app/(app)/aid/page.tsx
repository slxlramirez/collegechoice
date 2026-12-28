import Link from "next/link";
import { requireParent } from "@/lib/auth";
import { loadAidRows, type AidRow } from "@/lib/aid-status";
import { caseProgress } from "@/lib/appeal-case";
import { caseAutoEnabled } from "@/lib/appeal-case-ai";
import { letterProgress } from "@/lib/appeal-letter";
import { packetProgress } from "@/lib/packets";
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
  const [rows, badges, p, packets, letter] = await Promise.all([
    loadAidRows(me.householdId),
    loadSchoolBadges(me.householdId),
    caseProgress(me.householdId),
    packetProgress(me.householdId),
    letterProgress(me.householdId),
  ]);
  const waiting = rows.filter((r) => !r.fafsaFiledOn || (r.css && !r.cssFiledOn)).length;
  // the one next thing to do in Special circumstances
  const next = !p.told
    ? { step: "tell", cta: "Start with your story", where: "Not started yet." }
    : !p.hasCase
      ? p.requested
        ? { step: "packets", cta: "Get your packets ready", where: "Your case is being built, and we'll email you when it's ready." }
        : { step: "tell", cta: "Build your case", where: "Your story is in." }
      : p.openQuestions
        ? { step: "interview", cta: "Sort it out", where: `${p.openQuestions} thing${p.openQuestions === 1 ? "" : "s"} left to sort out in your case.` }
        : p.requiredOpen
          ? { step: "proof", cta: "Gather your documents", where: `${p.requiredOpen} required document${p.requiredOpen === 1 ? "" : "s"} still to get.` }
          : { step: "packets", cta: packets.total ? "Finish your packets" : "Put together a packet", where: "Your case and documents are ready." };
  const auto = caseAutoEnabled();
  const waitingFor = auto ? [] : [p.hasCase && p.requested && "your updated case", letter.requested && "your letter"].filter(Boolean);
  const onUs = waitingFor.length ? `Waiting on us for ${waitingFor.join(" and ")}.` : null;
  const allSent = packets.total > 0 && packets.sent === packets.total;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Parents only"
        title="Financial aid"
        lede="Need-based aid starts with the forms. Each school works out what your family can pay from them, and only then is there an offer to accept, compare or ask to have reconsidered."
      />

      <section className="flex flex-col gap-5 rounded-2xl border border-brand/40 bg-brand-soft/50 p-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="max-w-xl">
          <h2 className="font-display text-2xl font-bold tracking-tight">{p.told || packets.total ? "Your special circumstances" : "Is there something the forms can't show?"}</h2>
          <p className="mt-2 text-sm">
            An illness, a job change or caregiving can change what your family can pay. You can ask a school to look again, or tell a scholarship
            why it matters, with a letter and documents to back it up.
          </p>
          <p className="mt-2 text-sm font-medium">
            {next.where}
            {onUs && ` ${onUs}`}
            {packets.total > 0 && ` ${packets.sent} of ${packets.total} packet${packets.total === 1 ? "" : "s"} sent.`}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-3">
          <Link href={`/aid/special-circumstances/${allSent ? "packets" : next.step}`} className="rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-brand-ink hover:opacity-90">
            {allSent ? "See your packets" : next.cta} →
          </Link>
          {!allSent && next.step !== "packets" && (
            <Link href="/aid/special-circumstances/packets" className="rounded-lg border border-line bg-surface px-4 py-2.5 text-sm font-semibold hover:bg-paper">
              Go to packets
            </Link>
          )}
        </div>
      </section>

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
