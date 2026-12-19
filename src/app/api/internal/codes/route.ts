import { createCode, displayCode, listCodes, revokeCode } from "@/lib/access-codes";
import { appUrl } from "@/lib/auth";
import { internalAllowed } from "@/lib/internal-auth";

export const dynamic = "force-dynamic";

/** Invite codes for new families (deploy/codes.sh list). Server-local only. */
export async function GET(req: Request) {
  if (!internalAllowed(req)) return new Response("Not found", { status: 404 });
  const codes = await listCodes();
  return Response.json({
    ok: true,
    codes: codes.map((c) => ({
      code: displayCode(c.code),
      note: c.note,
      uses: `${c.uses}/${c.maxUses}`,
      expires: c.expiresAt?.toISOString().slice(0, 10) ?? "never",
      live: c.uses < c.maxUses && (!c.expiresAt || c.expiresAt > new Date()),
      families: c.families,
    })),
  });
}

/** Make a code ({ note, uses, days, code? }) or end one ({ revoke: "CODE" }). */
export async function POST(req: Request) {
  if (!internalAllowed(req)) return new Response("Not found", { status: 404 });
  const body = (await req.json().catch(() => null)) as { note?: string; uses?: number; days?: number; code?: string; revoke?: string } | null;
  if (!body) return Response.json({ ok: false, error: "JSON body required" }, { status: 400 });
  try {
    if (body.revoke) return Response.json({ ok: await revokeCode(body.revoke) });
    const row = await createCode({ note: body.note, maxUses: body.uses, days: body.days, code: body.code });
    const code = displayCode(row.code);
    return Response.json({ ok: true, code, link: `${appUrl()}/start?code=${code}`, uses: row.maxUses, expires: row.expiresAt?.toISOString().slice(0, 10) ?? "never" });
  } catch (err) {
    return Response.json({ ok: false, error: err instanceof Error ? err.message : String(err) }, { status: 400 });
  }
}
