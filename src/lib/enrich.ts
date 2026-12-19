import "server-only";
import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { commonsFileUrl, downloadImage, fetchSiteIcon, lookupSchool, type Image } from "./wikidata";
import { researchEnabled, researchSchool } from "./research";

// Background enrichment for a school, one school at a time in this process:
//   1. Wikidata: website, coordinates, IPEDS id, logo/seal; the site's own icon. Fast, no key.
//   2. Claude web research -> schools.profile, plus research tasks in the game plan.
// A research run that is still "running" after 20 minutes (e.g. the server restarted) counts
// as stale and can be started again.

export const STALE_MS = 20 * 60 * 1000;

type Queue = { ids: string[]; running: boolean; current: string | null };
const globalQueue = globalThis as unknown as { __enrichQueue?: Queue };
const queue = (globalQueue.__enrichQueue ??= { ids: [], running: false, current: null });

export function scheduleEnrichment(ids: string[]): void {
  for (const id of ids) if (!queue.ids.includes(id) && queue.current !== id) queue.ids.push(id);
  if (!queue.running) void drain();
}

async function drain(): Promise<void> {
  queue.running = true;
  try {
    while (queue.ids.length) {
      const id = queue.ids.shift()!;
      queue.current = id;
      try {
        await enrichSchool(id);
      } catch (err) {
        console.error(`enrich ${id} failed`, err);
      } finally {
        queue.current = null;
      }
    }
  } finally {
    queue.running = false;
  }
}

async function saveImage(schoolId: string, kind: "logo" | "icon", img: Image): Promise<void> {
  const db = await getDb();
  await db
    .insert(schema.schoolImages)
    .values({ schoolId, kind, ...img })
    .onConflictDoUpdate({
      target: [schema.schoolImages.schoolId, schema.schoolImages.kind],
      set: { contentType: img.contentType, data: img.data, sourceUrl: img.sourceUrl, fetchedAt: new Date() },
    });
}

function todayInCentral(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" }); // YYYY-MM-DD
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export async function enrichSchool(id: string): Promise<void> {
  const db = await getDb();
  const school = await db.query.schools.findFirst({ where: eq(schema.schools.id, id) });
  if (!school) return;

  await db.update(schema.schools).set({ researchStatus: "running", researchStartedAt: new Date(), researchError: null }).where(eq(schema.schools.id, id));

  // ---- 1 · Wikidata facts and images (best effort) ----
  let website = school.website;
  try {
    const wd = await lookupSchool(school.name);
    if (wd) {
      website = website || wd.website || "";
      await db
        .update(schema.schools)
        .set({
          wikidataId: wd.qid,
          ipedsId: wd.ipedsId,
          latitude: school.latitude ?? wd.latitude,
          longitude: school.longitude ?? wd.longitude,
          website,
          city: school.city || wd.city || "",
          state: school.state || wd.state || "",
        })
        .where(eq(schema.schools.id, id));
      const file = wd.logoFile ?? wd.sealFile;
      const logo = file ? await downloadImage(commonsFileUrl(file)) : null;
      if (logo) await saveImage(id, "logo", logo);
    }
    if (website) {
      const icon = await fetchSiteIcon(website);
      if (icon) await saveImage(id, "icon", icon);
    }
  } catch (err) {
    console.error(`wikidata ${school.name}`, err);
  }

  // ---- 2 · Claude research ----
  if (!researchEnabled()) {
    await db.update(schema.schools).set({ researchStatus: "no_key" }).where(eq(schema.schools.id, id));
    return;
  }
  try {
    const profile = await researchSchool({
      name: school.name,
      program: school.program,
      city: school.city || "",
      state: school.state || "",
      website,
      homeState: process.env.FAMILY_HOME_STATE ?? "",
      today: todayInCentral(),
    });

    await db.transaction(async (tx) => {
      // replace this school's open research tasks; keep anything someone already checked off
      const done = await tx.query.tasks.findMany({
        where: and(eq(schema.tasks.schoolId, id), eq(schema.tasks.source, "research"), eq(schema.tasks.done, true)),
      });
      const doneTitles = new Set(done.map((t) => t.title.toLowerCase()));
      await tx
        .delete(schema.tasks)
        .where(and(eq(schema.tasks.schoolId, id), eq(schema.tasks.source, "research"), eq(schema.tasks.done, false)));
      const fresh = profile.tasks.filter((t) => !doneTitles.has(t.title.toLowerCase()));
      if (fresh.length) {
        await tx.insert(schema.tasks).values(
          fresh.map((t) => ({
            id: crypto.randomUUID(),
            householdId: school.householdId,
            schoolId: id,
            title: t.title.slice(0, 200),
            detail: t.detail.slice(0, 2000),
            dueDate: t.dueDate && ISO_DATE.test(t.dueDate) ? t.dueDate : null,
            category: t.category,
            owner: t.owner,
            url: t.url && /^https?:\/\//.test(t.url) ? t.url : "",
            source: "research" as const,
          })),
        );
      }
      // A cost the family reported from their own bill outranks the researched sticker price.
      const now = await tx.query.schools.findFirst({ where: eq(schema.schools.id, id) });
      const kept = now?.profile?.facts.costFromFamily
        ? { ...profile, facts: { ...profile.facts, costOfAttendance: now.profile.facts.costOfAttendance, costOfAttendanceNote: now.profile.facts.costOfAttendanceNote, costFromFamily: true } }
        : profile;
      await tx
        .update(schema.schools)
        .set({ profile: kept, researchStatus: "done", researchedAt: new Date(), researchError: null })
        .where(eq(schema.schools.id, id));
    });
  } catch (err) {
    console.error(`research ${school.name}`, err);
    const message = err instanceof Error ? err.message : String(err);
    await db
      .update(schema.schools)
      .set({ researchStatus: "failed", researchError: message.slice(0, 500) })
      .where(eq(schema.schools.id, id));
  }
}

/** Schools that should be (re)queued: never researched, queued before a restart, or stuck running. */
export function needsEnrichment(s: { researchStatus: string | null; researchStartedAt: Date | null }): boolean {
  if (s.researchStatus === null || s.researchStatus === "pending") return true;
  if (s.researchStatus === "no_key") return researchEnabled();
  return s.researchStatus === "running" && !researchBusy(s);
}

/** True if a run is in progress and not stale. */
export function researchBusy(s: { researchStatus: string | null; researchStartedAt: Date | null }): boolean {
  return s.researchStatus === "running" && !!s.researchStartedAt && Date.now() - s.researchStartedAt.getTime() < STALE_MS;
}
