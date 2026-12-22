import { Card } from "@/components/ui";
import { BuildCaseButton } from "./forms";
import { when } from "./shared";

/**
 * Shown when the family has added to their story, answers or documents since the case was built:
 * the button to rebuild it, or, once they've asked and it waits for a review, when they asked.
 */
export function StaleBanner({ builtAt, requested, auto, sorted = false }: { builtAt: Date; requested: Date | null; auto: boolean; sorted?: boolean }) {
  if (requested && !auto) {
    return (
      <Card className="border-accent/40 text-sm">
        <strong>Your case is being rewritten.</strong> Asked {when(requested)}, with everything you&apos;ve settled and added since it was
        built. It&apos;s done in a review, not on the spot, and we&apos;ll email you when it&apos;s ready.
      </Card>
    );
  }
  return (
    <Card className="flex flex-wrap items-center justify-between gap-4 border-accent/40">
      <p className="max-w-xl text-sm">
        {sorted ? (
          <>
            <strong>That&apos;s everything.</strong> Rebuild your case so it, and the letter, use what you just settled. A few new items may
            follow; most cases settle in two or three rounds.
          </>
        ) : (
          <>
            <strong>Your case is out of date.</strong> You&apos;ve added to your story, answers or documents since it was built on{" "}
            {when(builtAt)}. Build it again to take that in. New questions may follow; most cases settle in two or three rounds.
          </>
        )}
      </p>
      <BuildCaseButton auto={auto} label="Update my case" />
    </Card>
  );
}
