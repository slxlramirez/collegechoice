import { after } from "next/server";
import { receiveEmail, type InboundEmail, type InboundFile } from "@/lib/intake";
import { readIntakeWithAI } from "@/lib/intake-ai";
import { secretMatches } from "@/lib/internal-auth";

export const dynamic = "force-dynamic";

/**
 * SendGrid Inbound Parse posts every email to the intake addresses (INTAKE_ADDRESSES) here
 * (multipart: from, to, cc, subject, envelope, SPF, dkim, headers, text, html, attachment1..n).
 * The secret in the path is INTAKE_TOKEN. Answers 200 for any mail we don't want, so SendGrid
 * doesn't retry it; the checks themselves are in receiveEmail().
 */
export async function POST(req: Request, ctx: RouteContext<"/api/intake/[token]">) {
  const { token } = await ctx.params;
  if (!secretMatches(token, "INTAKE_TOKEN")) return new Response("Not found", { status: 404 });

  const fields: InboundEmail = {};
  const files: InboundFile[] = [];
  try {
    const form = await req.formData();
    for (const k of ["from", "to", "cc", "subject", "envelope", "SPF", "dkim", "headers", "text", "html"] as const) {
      const v = form.get(k);
      if (typeof v === "string") fields[k] = v.slice(0, k === "text" || k === "html" ? 200_000 : 20_000);
    }
    for (const [k, v] of form.entries()) {
      if (/^attachment\d+$/.test(k) && typeof v === "object" && "arrayBuffer" in v) {
        files.push({ filename: v.name, contentType: v.type || "application/octet-stream", data: Buffer.from(await v.arrayBuffer()) });
      }
    }
  } catch (err) {
    console.error("[intake] unreadable post", err);
    return Response.json({ ok: true });
  }

  const res = await receiveEmail(fields, files).catch((err) => {
    console.error("[intake]", err);
    return { outcome: "error", itemId: undefined };
  });
  console.log(`[intake] ${res.outcome}`);
  if (res.outcome === "stored" && res.itemId) after(() => readIntakeWithAI(res.itemId!));
  return Response.json({ ok: true });
}
