import Link from "next/link";
import { requireParent } from "@/lib/auth";
import { caseProgress } from "@/lib/appeal-case";
import { caseAutoEnabled } from "@/lib/appeal-case-ai";
import { letterProgress } from "@/lib/appeal-letter";
import { packetProgress } from "@/lib/packets";
import { Card } from "@/components/ui";
import { PageHeader } from "@/components/brand";
import { StepNav, type Step } from "./step-nav";
import { WaitingCard } from "./waiting-card";

export const metadata = { title: "Special circumstances · Keep Your Kidneys" };

const BASE = "/aid/special-circumstances";

// Parents only: the packet is about the family's health and income. Every step shares this frame.
export default async function SpecialCircumstancesLayout({ children }: LayoutProps<"/aid/special-circumstances">) {
  const me = await requireParent();
  const [p, packets, letter] = await Promise.all([caseProgress(me.householdId), packetProgress(me.householdId), letterProgress(me.householdId)]);
  const letterOpen = letter.gaps.length + letter.senderMissing.length;
  // without the API a request sits in a queue until someone reviews it, so say whose turn it is
  const auto = caseAutoEnabled();
  const caseWaiting = Boolean(p.requested) && !auto;
  const letterWaiting = Boolean(letter.requested) && !auto;
  const steps: Step[] = [
    { href: `${BASE}/tell`, label: "Tell it", note: p.told ? "Saved" : "Start here", done: p.told },
    {
      href: `${BASE}/interview`,
      label: "Sort it out",
      note: !p.hasCase ? "After your story" : p.openQuestions ? `${p.openQuestions} open` : "Nothing open",
      done: p.hasCase && p.openQuestions === 0,
    },
    {
      href: `${BASE}/case`,
      label: "The case",
      note: caseWaiting ? "Waiting on us" : !p.hasCase ? "Not built yet" : p.stale ? "Needs an update" : "Ready",
      done: p.hasCase && !p.stale && !caseWaiting,
      state: caseWaiting ? "waiting" : p.stale ? "attention" : undefined,
    },
    {
      href: `${BASE}/letter`,
      label: "The letter",
      note: letterWaiting
        ? "Waiting on us"
        : !p.hasCase
          ? "After your case"
          : !letter.hasLetter
            ? "Not drafted yet"
            : letter.mismatch
              ? "Needs a new draft"
              : letterOpen
                ? `${letterOpen} to fill in`
                : "Ready",
      done: letter.hasLetter && !letter.mismatch && letterOpen === 0 && !letterWaiting,
      state: letterWaiting ? "waiting" : letter.hasLetter && letter.mismatch ? "attention" : undefined,
    },
    {
      href: `${BASE}/proof`,
      label: "Proof",
      note: !p.proofsTotal ? "After your case" : p.requiredOpen ? `${p.requiredOpen} required to get` : `${p.proofsDone} of ${p.proofsTotal} settled`,
      done: p.proofsTotal > 0 && p.requiredOpen === 0,
    },
    {
      href: `${BASE}/packets`,
      also: `${BASE}/schools`, // what to ask each aid office, reached from Packets
      label: "Packets",
      note: packets.total ? `${packets.sent} of ${packets.total} sent` : "Put one together",
      done: packets.total > 0 && packets.sent === packets.total,
    },
  ];
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Financial aid · Parents only"
        title="Special circumstances"
        lede={
          <>
            When an illness, a job change or caregiving limits what your family earns, a college&apos;s aid office can use{" "}
            <em>professional judgment</em> to reconsider. Tell the whole story here. The steps find its strongest angle, write the letter, list the
            documents that prove it, and put together a packet for each school or scholarship.
          </>
        }
        aside={
          <Link href="/aid" className="text-sm font-medium text-muted hover:text-ink">
            ← Financial aid
          </Link>
        }
      />
      <StepNav steps={steps} />
      {(caseWaiting || letterWaiting) && (
        <WaitingCard
          caseAt={caseWaiting ? p.requested : null}
          letterAt={letterWaiting ? letter.requested : null}
          hasCase={p.hasCase}
          oldCase={letterWaiting && p.stale && !caseWaiting ? p.builtAt : null}
        />
      )}
      <Card className="border-brand/30 bg-brand-soft/40 text-sm">
        <strong>Private.</strong> Only parents can open these pages. Students never see your story, the documents or the case, and none of it
        is in the shared timeline. Your story, and the documents you choose to have read, are read only to build your case{auto ? " (through Claude, Anthropic's AI)" : " (in a review session)"}. A document marked &ldquo;Packets only&rdquo; is never read.
      </Card>
      {children}
    </div>
  );
}
