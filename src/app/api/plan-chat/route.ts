import { z } from "zod";
import { hasAgreed } from "@/lib/agreements";
import { getCurrentUser } from "@/lib/auth";
import { planChatEnabled, reply } from "@/lib/plan-chat";
import { MAX_MESSAGE, type ChatEvent } from "@/lib/plan-chat-format";

// One message to the plan guide; the reply streams back as one JSON object per line (ChatEvent).

const Body = z.object({ chatId: z.string().max(64).nullable(), schoolId: z.string().max(64).nullable(), text: z.string().trim().min(1).max(MAX_MESSAGE) });

const problem = (status: number, message: string) => Response.json({ message }, { status });

export async function POST(req: Request) {
  // Another site can't send this content type with the person's cookie attached.
  if (!req.headers.get("content-type")?.startsWith("application/json")) return problem(415, "Send JSON.");
  const user = await getCurrentUser();
  if (!user) return problem(401, "You've been signed out. Sign in again to keep going.");
  // The app's layout checks these for pages; a route has to check for itself.
  if (!user.welcomedAt || !(await hasAgreed(user))) return problem(403, "Finish getting set up first: open Home.");
  if (!planChatEnabled()) return problem(503, "The plan guide isn't turned on yet.");
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return problem(400, `Type a message of up to ${MAX_MESSAGE.toLocaleString("en-US")} characters.`);

  const enc = new TextEncoder();
  let open = true;
  const stream = new ReadableStream<Uint8Array>({
    async start(c) {
      const emit = (e: ChatEvent) => {
        if (!open) return;
        try {
          c.enqueue(enc.encode(`${JSON.stringify(e)}\n`));
        } catch {
          open = false; // they left; the reply still finishes and is saved
        }
      };
      try {
        await reply(user, body.data, emit);
      } catch (err) {
        console.error("plan chat: reply failed", err);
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
