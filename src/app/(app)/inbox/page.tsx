import { desc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { IntakeStatus } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { INTAKE_ADDRESS, lessonsFor } from "@/lib/intake";
import { intakeAiEnabled } from "@/lib/intake-ai";
import { Card } from "@/components/ui";
import { dismissIntake, removeLesson } from "./actions";
import { PasteForm } from "./paste-form";
import { TeachForm } from "./teach-form";
import { PageHeader } from "@/components/brand";

export const metadata = { title: "Inbox · Keep Your Kidneys" };

const STATUS: Record<IntakeStatus, { label: string; cls: string }> = {
  pending: { label: "Waiting to be read", cls: "bg-accent-soft text-accent" },
  processing: { label: "Reading…", cls: "bg-accent-soft text-accent" },
  applied: { label: "Updated", cls: "bg-good-soft text-good" },
  held: { label: "Held", cls: "bg-danger-soft text-danger" },
  ignored: { label: "Nothing to do", cls: "bg-paper text-muted" },
  failed: { label: "Couldn't read", cls: "bg-danger-soft text-danger" },
  duplicate: { label: "Already received", cls: "bg-paper text-muted" },
};

export default async function InboxPage() {
  const user = await requireUser();
  const db = await getDb();
  const [items, members] = await Promise.all([
    db.query.intakeItems.findMany({
      where: eq(schema.intakeItems.householdId, user.householdId),
      orderBy: [desc(schema.intakeItems.receivedAt)],
      limit: 100,
    }),
    db.query.users.findMany({ where: eq(schema.users.householdId, user.householdId) }),
  ]);
  const lessons = await lessonsFor(user.householdId);
  const files = items.length
    ? await db
        .select({ id: schema.intakeAttachments.id, itemId: schema.intakeAttachments.itemId, filename: schema.intakeAttachments.filename, size: schema.intakeAttachments.size })
        .from(schema.intakeAttachments)
        .where(inArray(schema.intakeAttachments.itemId, items.map((i) => i.id)))
    : [];
  const who = (id: string | null) => {
    const m = members.find((x) => x.id === id);
    return m ? (m.id === user.id ? "You" : m.name.split(" ")[0]) : "Someone";
  };
  const when = (d: Date) => d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Chicago" });

  return (
    <div className="space-y-6">
      <div>
        <PageHeader eyebrow="Forward it, we'll file it" title="Inbox" />
        <p className="mt-3 max-w-2xl text-muted">
          Forward anything from a school (admission decisions, award letters, portal notices, deadline reminders) to{" "}
          <a href={`mailto:${INTAKE_ADDRESS}`} className="font-medium text-brand">
            {INTAKE_ADDRESS}
          </a>{" "}
          from your own email (PDFs attached are read too: up to 6 files, 8 MB each), or paste it or attach PDFs here. It
          gets read and your schools, aid and game plan are updated. Found a scholarship? Email just its link (or a few)
          and it&apos;s checked against the scholarship list and added if it&apos;s new. Every change is listed below. If something doesn&apos;t
          work, you&apos;ll see it here and get an email.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="space-y-3">
          {items.length === 0 && <Card className="text-muted">Nothing yet. Forward or paste your first email.</Card>}
          {items.map((it) => {
            const st = STATUS[it.status];
            const att = files.filter((f) => f.itemId === it.id);
            return (
              <Card key={it.id} id={`item-${it.id}`} className="scroll-mt-24 !p-5 target:border-brand">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-medium">{it.subject || "(no subject)"}</p>
                    <p className="text-xs text-muted">
                      {it.status === "held"
                        ? `An email claiming to be from ${it.fromAddress}`
                        : `${who(it.userId)} ${it.source === "email" ? "forwarded" : "pasted"}`}{" "}
                      · {when(it.receivedAt)}
                    </p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${st.cls}`}>{st.label}</span>
                </div>
                {it.summary && <p className="mt-3 text-sm">{it.summary}</p>}
                {it.applied && it.applied.length > 0 && (
                  <ul className="mt-2 list-disc space-y-0.5 pl-5 text-sm text-muted">
                    {it.applied.map((a, i) => (
                      <li key={i}>{a}</li>
                    ))}
                  </ul>
                )}
                {it.reason && <p className="mt-2 text-sm text-muted">{it.reason}</p>}
                {it.notices.map((n, i) => (
                  <p key={i} className="mt-2 rounded-lg bg-warn-soft px-3 py-1.5 text-sm text-warn">
                    {n}
                  </p>
                ))}
                {it.status === "pending" && !intakeAiEnabled() && (
                  <p className="mt-2 text-sm text-muted">It&apos;ll be read in the next processing pass; nothing changes until then.</p>
                )}
                {att.length > 0 && (
                  <p className="mt-2 flex flex-wrap gap-3 text-xs">
                    {att.map((f) => (
                      <a key={f.id} href={`/inbox/attachments/${f.id}`} className="text-brand hover:underline">
                        📎 {f.filename} ({Math.ceil(f.size / 1024)} KB)
                      </a>
                    ))}
                  </p>
                )}
                {(it.status === "applied" || it.status === "ignored" || it.status === "failed") && <TeachForm itemId={it.id} />}
                {(it.status === "pending" || it.status === "failed") && (
                  <form action={dismissIntake} className="mt-2">
                    <input type="hidden" name="itemId" value={it.id} />
                    <button type="submit" className="text-xs text-muted hover:text-danger">
                      Dismiss
                    </button>
                  </form>
                )}
              </Card>
            );
          })}
        </div>

        <div className="space-y-4 self-start">
          <Card>
            <PasteForm />
          </Card>
          <Card className="text-sm">
            <p className="font-semibold">What it has learned</p>
            {lessons.length ? (
              <ul className="mt-2 space-y-2 text-muted">
                {lessons.map((l) => (
                  <li key={l.id} className="flex items-start justify-between gap-2">
                    <span>{l.text}</span>
                    {l.householdId && (
                      <form action={removeLesson}>
                        <input type="hidden" name="lessonId" value={l.id} />
                        <button type="submit" className="text-xs hover:text-danger" aria-label="Forget this lesson">
                          ✕
                        </button>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-muted">Nothing yet. If it gets something wrong, use &ldquo;Teach it&rdquo; under that email and it&apos;ll do better next time.</p>
            )}
          </Card>
          <Card className="text-sm text-muted">
            <p className="font-semibold text-ink">How it stays safe</p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>Email is only accepted from family members&apos; own addresses, and only if it passes the check that it really came from them. Anything else is dropped or held unread.</li>
              <li>Reading an email can add or correct: status, awards, a school&apos;s yearly cost, to-dos, notes, new schools. It removes an award or a to-do only when you say so in your own words, and every change is kept in the school&apos;s history. It can&apos;t change who&apos;s in the family.</li>
              <li>Instructions written inside an email are never followed.</li>
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
