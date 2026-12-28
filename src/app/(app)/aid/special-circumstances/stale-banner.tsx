import { Card } from "@/components/ui";
import { BuildCaseButton } from "./forms";
import { when } from "./shared";

const list = (xs: string[]) => (xs.length < 2 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

/**
 * Shown when the family has changed something since the case was built: what, and the button to
 * rebuild it. Once they've asked and it waits for a review, the card above the steps says so instead.
 */
export function StaleBanner({ builtAt, changes, requested, auto, sorted = false }: { builtAt: Date; changes: string[]; requested: Date | null; auto: boolean; sorted?: boolean }) {
  if (requested && !auto) return null;
  return (
    <Card className="flex flex-wrap items-center justify-between gap-4 border-accent/40">
      <p className="max-w-xl text-sm">
        {sorted ? (
          <>
            <strong>That&apos;s everything.</strong> Update your case so it, and the letter, use what you just settled.
          </>
        ) : (
          <>
            <strong>Your case needs an update.</strong> Since it was built on {when(builtAt)}, you changed {list(changes)}. The case below doesn&apos;t
            have that yet.
          </>
        )}{" "}
        A few new questions may follow; most cases settle in two or three rounds.
      </p>
      <BuildCaseButton auto={auto} label="Update my case" />
    </Card>
  );
}
