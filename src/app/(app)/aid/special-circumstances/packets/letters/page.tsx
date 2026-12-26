import Link from "next/link";
import { requireParent } from "@/lib/auth";
import { getSender } from "@/lib/appeal-letter";
import { draftedLetter, sharedLetters } from "@/lib/packets";
import { Card } from "@/components/ui";
import { SharedLetterForm, SignerForm } from "../forms";

export const metadata = { title: "Letters · Keep Your Kidneys" };

// Parents only: the two letters every packet starts from, and who signs them.
export default async function LettersPage() {
  const me = await requireParent();
  const [letters, drafted, sender] = await Promise.all([sharedLetters(me.householdId), draftedLetter(me.householdId), getSender(me.householdId)]);
  return (
    <div className="space-y-6">
      <div>
        <Link href="/aid/special-circumstances/packets" className="text-sm font-medium text-muted hover:text-ink">
          ← All packets
        </Link>
        <h2 className="mt-1 font-display text-3xl font-bold tracking-tight">Letters</h2>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          Write each letter once. A packet uses it until you change the wording there. The date, addresses, greeting, signature and enclosure
          list are added for you.
        </p>
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card className="space-y-4">
          <div>
            <h3 className="font-display text-xl font-bold">For schools</h3>
            <p className="mt-1 text-sm text-muted">From you, to the financial aid office.</p>
          </div>
          <SharedLetterForm kind="school" {...letters.school} drafted={drafted} />
        </Card>
        <Card className="space-y-4">
          <div>
            <h3 className="font-display text-xl font-bold">For scholarships</h3>
            <p className="mt-1 text-sm text-muted">Usually the student&apos;s own words. You can switch a packet to come from you.</p>
          </div>
          <SharedLetterForm kind="scholarship" {...letters.scholarship} drafted={null} />
        </Card>
      </div>
      <Card className="space-y-4">
        <h3 className="font-display text-xl font-bold">Who signs</h3>
        <SignerForm signers={sender.signers ?? ""} student={sender.student ?? ""} address={sender.address ?? ""} phone={sender.phone ?? ""} email={sender.email ?? ""} />
      </Card>
    </div>
  );
}
