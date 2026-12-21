import { requireParent } from "@/lib/auth";
import { getAppeal } from "@/lib/appeal";
import { getCase, schoolFits } from "@/lib/appeal-case";
import { caseAutoEnabled } from "@/lib/appeal-case-ai";
import { getLetter, getSender, letterProgress } from "@/lib/appeal-letter";
import { letterDraftsLeft } from "@/lib/appeal-letter-ai";
import { requestDef } from "@/lib/aid-catalog";
import { Card } from "@/components/ui";
import { DraftLetterButton, LetterForm, SenderForm } from "../forms";
import { BASE, Dots, Kicker, NextStep, NoCaseYet, when } from "../shared";

/** Double-bracketed gaps stand out in the preview so none goes out unfilled. */
function Marked({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\[\[[^\]]*\]\])/).map((part, i) =>
        part.startsWith("[[") ? (
          <mark key={i} className="rounded bg-accent-soft px-1 font-sans text-sm font-semibold text-accent">
            {part.slice(2, -2) || "missing"}
          </mark>
        ) : (
          part
        ),
      )}
    </>
  );
}

// Step 4: the case, told professionally. One story for every school, one paragraph per request.
export default async function LetterPage() {
  const me = await requireParent();
  const [appeal, caseRow, row, progress, sender] = await Promise.all([
    getAppeal(me.householdId),
    getCase(me.householdId),
    getLetter(me.householdId),
    letterProgress(me.householdId),
    getSender(me.householdId),
  ]);
  if (!caseRow) return <NoCaseYet requested={appeal.caseRequestedAt} />;
  const auto = caseAutoEnabled();
  const left = auto ? await letterDraftsLeft(me.householdId) : null;
  const waiting = Boolean(progress.requested) && !auto;

  if (!row) {
    return (
      <div className="space-y-6">
        <Card className="flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-xl">
            <p className="font-display text-xl font-bold">{waiting ? "Your letter is being written" : "Turn your case into the letter"}</p>
            <p className="mt-1 text-sm text-muted">
              {waiting
                ? `Requested ${when(progress.requested!)}. It's drafted in a review, not on the spot. We'll email you when it's ready to read.`
                : "The letter leads with your strongest evidence, states each figure once, and asks for each adjustment in its own paragraph. It leaves out what your case marked to cut. You edit every word before anything goes out."}
            </p>
          </div>
          {!waiting && <DraftLetterButton auto={auto} label="Draft my letter" />}
        </Card>
        <Card className="space-y-3">
          <Kicker>It will argue</Kicker>
          <p className="font-display text-lg font-bold leading-snug">{caseRow.data.argument}</p>
        </Card>
      </div>
    );
  }

  const l = row.data;
  const fits = await schoolFits(me.householdId, caseRow.data);
  const sentTo = (key: string) => {
    const yes = fits.filter((s) => s.requests.some((r) => r.key === key && r.fit !== "no")).map((s) => s.name);
    if (!fits.length) return "Goes to every school whose forms can act on it.";
    if (yes.length === fits.length) return "Goes to every school on your list.";
    if (!yes.length) return "None of your schools' forms count this, so it stays out of every packet.";
    return `Goes only to ${yes.join(", ")}. The others' forms don't count it.`;
  };
  const said = (c: string) => progress.gaps.some((g) => c.toLowerCase().includes(g.toLowerCase()));
  const check = [...progress.gaps.map((g) => `Fill in, where it's highlighted in the letter: ${g}.`), ...l.check.filter((c) => !said(c))];

  return (
    <div className="space-y-6">
      {(progress.mismatch || progress.stale) && (
        <Card className="flex flex-wrap items-center justify-between gap-4 border-accent/40">
          <p className="max-w-xl text-sm">
            <strong>{progress.mismatch ? "Your case's requests have changed." : "Your case was rebuilt after this draft."}</strong>{" "}
            {waiting
              ? `A new draft was requested ${when(progress.requested!)}.`
              : progress.mismatch
                ? "Draft the letter again so it asks for what the case now supports."
                : "Read the letter against the case once more, or draft it again. A new draft keeps your wording where it's still true."}
          </p>
          {!waiting && <DraftLetterButton auto={auto} label="Draft it again" />}
        </Card>
      )}

      {check.length > 0 && (
        <Card className="space-y-3 border-accent/40">
          <Kicker className="text-accent">Check before it goes out</Kicker>
          <Dots items={check} />
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <Card className="space-y-4">
          <div>
            <Kicker>The wording</Kicker>
            <p className="mt-1 text-sm text-muted">
              {row.editedAt ? `You edited this ${when(row.editedAt)}.` : `Drafted ${when(row.createdAt)}.`} It&apos;s your letter: change anything
              that doesn&apos;t sound like you, and keep every statement true as written.
            </p>
          </div>
          <LetterForm
            key={row.id}
            subject={l.subject}
            opening={l.opening}
            body={l.body.join("\n\n")}
            closing={l.closing}
            requests={l.requests.map((r) => ({ key: r.key, label: requestDef(r.key)?.label ?? r.key, sentTo: sentTo(r.key), paragraph: r.paragraph }))}
          />
        </Card>

        <div className="space-y-6">
          <Card className="space-y-3">
            <div>
              <Kicker>Who&apos;s writing</Kicker>
              <p className="mt-1 text-sm text-muted">Goes at the top of the letter and under the signature. The student&apos;s ID at each school is added on the Send step.</p>
            </div>
            <SenderForm signers={sender.signers ?? ""} student={sender.student ?? ""} address={sender.address ?? ""} phone={sender.phone ?? ""} email={sender.email ?? ""} />
          </Card>

          <Card className="space-y-3">
            <Kicker>How it reads</Kicker>
            <div className="space-y-3 rounded-xl border border-line bg-white p-5 font-serif text-[15px] leading-relaxed text-neutral-900">
              <p className="font-semibold">Re: {l.subject}</p>
              <p>To the Financial Aid Office:</p>
              {[l.opening, ...l.body, ...l.requests.map((r) => r.paragraph), l.closing].map((p, i) => (
                <p key={i}>
                  <Marked text={p} />
                </p>
              ))}
              <p>Sincerely,</p>
              <p>{sender.signers || <Marked text="[[your names]]" />}</p>
            </div>
            <p className="text-xs text-muted">Shown with every request. Each school&apos;s copy carries only the requests its forms can act on, plus the date, your address and the list of what&apos;s enclosed.</p>
          </Card>

          <Card className="flex flex-wrap items-center justify-between gap-4">
            <p className="max-w-xs text-sm text-muted">
              {waiting ? `A new draft was requested ${when(progress.requested!)}.` : "Start over from the case. Your edits guide the new draft but aren't kept word for word."}
              {left != null && ` ${left} draft${left === 1 ? "" : "s"} left this month.`}
            </p>
            {!waiting && <DraftLetterButton auto={auto} label="Draft it again" secondary />}
          </Card>
        </div>
      </div>

      <NextStep href={`${BASE}/proof`}>Next: the proof →</NextStep>
    </div>
  );
}
