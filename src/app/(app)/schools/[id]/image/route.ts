import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getCurrentUser } from "@/lib/auth";

// A school's stored logo or icon. Family members only; served from this site so the page's
// Content-Security-Policy (img-src 'self') never has to allow outside image hosts.
export async function GET(request: Request, ctx: RouteContext<"/schools/[id]/image">) {
  const { id } = await ctx.params;
  const user = await getCurrentUser();
  if (!user) return new Response("Not found", { status: 404 });

  const wanted = new URL(request.url).searchParams.get("kind") === "logo" ? "logo" : "icon";
  const db = await getDb();
  const school = await db.query.schools.findFirst({
    where: and(eq(schema.schools.id, id), eq(schema.schools.householdId, user.householdId)),
  });
  if (!school) return new Response("Not found", { status: 404 });

  const images = await db.query.schoolImages.findMany({ where: eq(schema.schoolImages.schoolId, id) });
  const img = images.find((i) => i.kind === wanted) ?? images[0];
  if (!img) return new Response("Not found", { status: 404 });

  return new Response(new Uint8Array(img.data), {
    headers: {
      "Content-Type": img.contentType,
      "Cache-Control": "private, max-age=86400",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
