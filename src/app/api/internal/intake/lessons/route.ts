import { addLesson } from "@/lib/intake";
import { internalAllowed } from "@/lib/internal-auth";

export const dynamic = "force-dynamic";

/** Add a lesson after reviewing the reader's work (deploy/intake.sh lesson). Server-local only. */
export async function POST(req: Request) {
  if (!internalAllowed(req)) return new Response("Not found", { status: 404 });
  const body = (await req.json().catch(() => null)) as { text?: string; householdId?: string | null } | null;
  const id = body?.text ? await addLesson({ householdId: body.householdId ?? null, text: body.text, source: "review" }) : null;
  return Response.json({ ok: !!id, id }, { status: id ? 200 : 400 });
}
