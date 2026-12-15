import { planReminders, runReminders } from "@/lib/reminders";
import { internalAllowed } from "@/lib/internal-auth";

export const dynamic = "force-dynamic";

const dayOf = (req: Request) => {
  const d = new URL(req.url).searchParams.get("date");
  return d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : undefined;
};

/**
 * The reminder emails a run would send now, or on ?date=YYYY-MM-DD, without sending anything
 * (deploy/reminders.sh preview). Server-local only.
 */
export async function GET(req: Request) {
  if (!internalAllowed(req)) return new Response("Not found", { status: 404 });
  const digests = await planReminders(dayOf(req));
  return Response.json({
    emails: digests.map((d) => ({
      to: d.user.email,
      role: d.user.role,
      subject: d.mail.subject,
      items: d.items.map((p) => ({ task: p.task.title, owner: p.task.owner, due: p.task.dueDate, step: p.step, days: p.days })),
      text: d.mail.text,
    })),
  });
}

/** Sends today's reminders now instead of waiting for the afternoon run (deploy/reminders.sh run). */
export async function POST(req: Request) {
  if (!internalAllowed(req)) return new Response("Not found", { status: 404 });
  return Response.json(await runReminders());
}
