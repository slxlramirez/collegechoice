// On server start, queue any school whose background research never ran or was cut off by the
// restart. Runs a few seconds after boot so it never delays the server becoming ready.
export function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  setTimeout(async () => {
    try {
      const { getDb, schema } = await import("@/db");
      const { needsEnrichment, scheduleEnrichment } = await import("@/lib/enrich");
      const db = await getDb();
      const all = await db
        .select({
          id: schema.schools.id,
          researchStatus: schema.schools.researchStatus,
          researchStartedAt: schema.schools.researchStartedAt,
        })
        .from(schema.schools);
      const ids = all.filter(needsEnrichment).map((s) => s.id);
      if (ids.length) {
        console.log(`research: queued ${ids.length} school(s) at startup`);
        scheduleEnrichment(ids);
      }
      const { backfillIntake } = await import("@/lib/intake");
      await backfillIntake();
    } catch (err) {
      console.error("research: startup queue failed", err);
    }
  }, 5_000);
}
