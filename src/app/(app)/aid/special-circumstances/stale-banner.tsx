import { Card } from "@/components/ui";
import { BuildCaseButton } from "./forms";
import { when } from "./shared";

/**
 * Shown when the family has added to their story, answers or documents since the case was built:
 * the button to rebuild it, or, once they've asked and it waits for a review, when they asked.
 */
export function StaleBanner({ builtAt, requested, auto }: { builtAt: Date; requested: Date | null; auto: boolean }) {
  if (requested && !auto) {
    return (
      <Card className="border-accent/40 text-sm">
        <strong>Update requested {when(requested)}.</strong> Your case is rebuilt in the next review, with everything you&apos;ve added since.
      </Card>
    );
  }
  return (
    <Card className="flex flex-wrap items-center justify-between gap-4 border-accent/40">
      <p className="max-w-xl text-sm">
        <strong>Your case is out of date.</strong> You&apos;ve added to your story, answers or documents since it was built on {when(builtAt)}.
        Build it again to take that in. New questions may follow; most cases settle in two or three rounds.
      </p>
      <BuildCaseButton auto={auto} label="Update my case" />
    </Card>
  );
}
