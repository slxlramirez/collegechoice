import { requireParent } from "@/lib/auth";
import { Card } from "@/components/ui";

export const metadata = { title: "Finances · College Choice" };

export default async function FinancesPage() {
  await requireParent();

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-medium uppercase tracking-widest text-accent">Parents only</p>
        <h1 className="mt-1 font-display text-3xl">Family finances</h1>
        <p className="mt-1 max-w-2xl text-muted">
          Students can&apos;t open this page, and nothing on it appears anywhere in their view.
        </p>
      </div>
      <Card className="max-w-2xl">
        <h2 className="font-semibold">Coming in step 4</h2>
        <ul className="mt-3 space-y-2 text-sm text-muted">
          <li>• Your yearly budget for college, and how it holds up over four years</li>
          <li>• Each school&apos;s full cost of attendance, minus free money, compared with your budget, so you see the gap</li>
          <li>• Loans shown separately from grants and scholarships, never counted as &ldquo;funded&rdquo;</li>
          <li>• Each aid award&apos;s renewal conditions and yearly tuition increases built into the four-year cost</li>
        </ul>
      </Card>
    </div>
  );
}
