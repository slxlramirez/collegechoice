import { z } from "zod";
import { revalidatePath } from "next/cache";
import { hasAgreed } from "@/lib/agreements";
import { getCurrentUser } from "@/lib/auth";
import { helperEnabled, runHelper } from "@/lib/scholarship-helper";
import { HELPER_ACTIONS, type HelperEvent } from "@/lib/scholarship-helper-schema";

// One job for the application helper (research a scholarship, frame an essay, feedback on a draft,
// an example). These take from a few seconds to a couple of minutes, so progress streams back as
// one JSON object per line (HelperEvent) and the page reloads its data on "done".

const Body = z.object({ scholarshipId: z.string().max(64), action: z.enum(HELPER_ACTIONS), promptId: z.string().max(64).nullable() });

const problem = (status: number, message: string) => Response.json({ message }, { status });

export async function POST(req: Request) {
  // Another site can't send this content type with the person's cookie attached.
  if (!req.headers.get("content-type")?.startsWith("application/json")) return problem(415, "Send JSON.");
  const user = await getCurrentUser();
  if (!user) return problem(401, "You've been signed out. Sign in again to keep going.");
  // The app's layout checks these for pages; a route has to check for itself.
  if (!user.welcomedAt || !(await hasAgreed(user))) return problem(403, "Finish getting set up first: open Home.");
  if (!helperEnabled()) return problem(503, "The application helper isn't turned on yet.");
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return problem(400, "That request didn't make sense. Reload the page and try again.");

  const enc = new TextEncoder();
  let open = true;
  const stream = new ReadableStream<Uint8Array>({
    async start(c) {
      const emit = (e: HelperEvent) => {
        if (e.t === "done") revalidatePath("/scholarships");
        if (!open) return;
        try {
          c.enqueue(enc.encode(`${JSON.stringify(e)}\n`));
        } catch {
          open = false; // they left; the job still finishes and is saved
        }
      };
      try {
        await runHelper(user, body.data, emit);
      } catch (err) {
        console.error("scholarship helper: job failed", err);
        emit({ t: "error", message: "Something went wrong on our side. Try again in a minute." });
      }
      if (open) c.close();
      open = false;
    },
    cancel() {
      open = false;
    },
  });
  // X-Accel-Buffering: nginx passes each line on as it comes instead of holding the reply.
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no" } });
}
