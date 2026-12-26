// On server start, queue any school whose background research never ran or was cut off by the
// restart. Runs a few seconds after boot so it never delays the server becoming ready.
export function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  // To-do reminder emails, checked every 15 minutes, sent once a day (src/lib/reminders.ts).
  setTimeout(async () => {
    try {
      const { startReminderTimer } = await import("@/lib/reminders");
      startReminderTimer();
    } catch (err) {
      console.error("reminders: couldn't start", err);
    }
    // "It's on the board" emails when someone tracks a scholarship (src/lib/scholarship-notices.ts).
    try {
      const { startNoticeTimer } = await import("@/lib/scholarship-notices");
      startNoticeTimer();
    } catch (err) {
      console.error("scholarship notices: couldn't start", err);
    }
    // The family's recap when the game plan changes (src/lib/plan-recap.ts).
    try {
      const { startRecapTimer } = await import("@/lib/plan-recap");
      startRecapTimer();
    } catch (err) {
      console.error("plan recaps: couldn't start", err);
    }
    // Documents: encrypt any older ones, and delete the ones past their date (src/lib/file-vault.ts).
    try {
      const { startVaultTimer } = await import("@/lib/file-vault");
      startVaultTimer();
    } catch (err) {
      console.error("documents: couldn't start", err);
    }
  }, 10_000);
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
