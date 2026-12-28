import Link from "next/link";
import { Card } from "@/components/ui";
import { cancelRequest } from "./actions";
import { BASE, when } from "./shared";

function Item({ kind, title, at, children }: { kind: "case" | "letter"; title: string; at: Date; children?: string }) {
  return (
    <li className="flex flex-wrap items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
      <span className="max-w-xl">
        <span className="font-semibold">{title}</span> <span className="text-muted">Asked {when(at)}.</span>
        {children && <span className="block text-muted">{children}</span>}
      </span>
      <form action={cancelRequest}>
        <input type="hidden" name="kind" value={kind} />
        <button type="submit" className="font-semibold text-brand hover:underline">
          Cancel this request
        </button>
      </form>
    </li>
  );
}

/** On every step while a request waits for a review: what's waiting, that it isn't on them, and what they can do meanwhile. */
export function WaitingCard({ caseAt, letterAt, hasCase, oldCase }: { caseAt: Date | null; letterAt: Date | null; hasCase: boolean; oldCase: Date | null }) {
  return (
    <Card className="space-y-3 border-accent/50 text-sm">
      <div>
        <p className="font-display text-xl font-bold">Waiting on us, not on you</p>
        <p className="mt-1 max-w-2xl text-muted">
          This part is done by hand in a review, so it isn&apos;t instant and we can&apos;t promise a time. We&apos;ll email you when it&apos;s ready.
        </p>
      </div>
      <ul className="divide-y divide-line">
        {caseAt && <Item kind="case" title={hasCase ? "Your case is being updated." : "Your case is being built."} at={caseAt} />}
        {letterAt && (
          <Item kind="letter" title="Your letter is being written." at={letterAt}>
            {oldCase ? `It will use your case as it was on ${when(oldCase)}. If what you changed since matters, update the case too.` : undefined}
          </Item>
        )}
      </ul>
      <p>
        <span className="font-medium">You don&apos;t have to wait.</span> {hasCase && "You can gather documents under Proof. "}If you already have a letter, paste it in under{" "}
        <Link href={`${BASE}/packets/letters`} className="font-semibold text-brand hover:underline">
          Packets
        </Link>{" "}
        and make your packet there.
      </p>
    </Card>
  );
}
