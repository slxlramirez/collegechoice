import { requireUser } from "@/lib/auth";
import { OUTLOOK_OPEN_TO_STUDENTS } from "@/lib/outlook-access";
import { PageHeader } from "@/components/brand";
import { WorkflowChart } from "./workflow-chart";

export const metadata = { title: "Workflow · Keep Your Kidneys" };

// The steps themselves live in ./steps.ts; the chart and its detail drawer in ./workflow-chart.tsx.
export default async function WorkflowPage() {
  const user = await requireUser();
  const isParent = user.role === "parent";

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="How it works"
        title="Workflow"
        lede="Everything the family knows flows into one question: does this school fit, and can we close the gap? The answer flows back out as what to do next."
      />
      <WorkflowChart access={{ all: true, parent: isParent, outlook: isParent || OUTLOOK_OPEN_TO_STUDENTS }} />
    </div>
  );
}
