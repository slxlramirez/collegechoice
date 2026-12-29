import { redirect } from "next/navigation";

/** A school's timeline lives on the school's own page now. */
export default async function SchoolTimelineRedirect({ params }: PageProps<"/plan/schools/[id]">) {
  const { id } = await params;
  redirect(`/schools/${encodeURIComponent(id)}#game-plan`);
}
