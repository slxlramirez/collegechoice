import Link from "next/link";
import { requireParent } from "@/lib/auth";
import { getAppeal } from "@/lib/appeal";
import { appealAutoEnabled } from "@/lib/appeal-ai";
import { getCase, type SchoolFit } from "@/lib/appeal-case";
import { schoolPackets } from "@/lib/appeal-letter";
import type { FormFit } from "@/lib/aid-catalog";
import type { Likelihood } from "@/lib/appeal-schema";
import { loadSchoolBadges } from "@/lib/school-data";
import { Button, Card, Input } from "@/components/ui";
import { SectionTitle } from "@/components/brand";
import { SchoolMark } from "../../../schools/tabs";
import { saveSchoolAid } from "../actions";
import { startPacket } from "../packets/actions";
import { loadPackets } from "@/lib/packets";
import { RequestButton } from "../forms";
import { BASE, Dots, Kicker, NoCaseYet, when } from "../shared";

const STAGE: Record<SchoolFit["stage"], { label: string; note: string; cls: string }> = {
  forms: { label: "Forms first", note: "The aid forms aren't in yet. A school can't reconsider a need calculation it hasn't made.", cls: "bg-danger-soft text-danger" },
  offer: { label: "Waiting on the offer", note: "Forms are in. Ask the office whether it reviews special circumstances before the first offer.", cls: "bg-accent-soft text-accent" },
  ready: { label: "Time to send", note: "The school has calculated need. Send once the packet below is complete, and before any deposit.", cls: "bg-good-soft text-good" },
  sent: { label: "Sent", note: "Follow up 10 business days after sending.", cls: "bg-brand-soft text-ink" },
  decided: { label: "Decided", note: "Record the new aid on the school's page. Ask again next year: adjustments rarely carry over.", cls: "bg-paper text-muted border border-line" },
};
const FIT: Record<FormFit, { label: string; cls: string }> = {
  yes: { label: "Ask", cls: "bg-good-soft text-good" },
  rarely: { label: "Rarely granted", cls: "bg-accent-soft text-accent" },
  no: { label: "Leave out here", cls: "bg-paper text-muted border border-line" },
};
const LIKELY: Record<Likelihood, string> = { strong: "Most likely to help", possible: "Worth asking", unlikely: "Less likely" };

const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" }); // YYYY-MM-DD
const shortDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const pill = "rounded-lg px-3.5 py-2 text-sm font-semibold";

// Step 6: each school's packet (the letter, the snapshot and the proof its requests rest on), what
// to ask its aid office first, and where it stands.
export default async function SchoolsStepPage() {
  const me = await requireParent();
  const [appeal, row, badges] = await Promise.all([getAppeal(me.householdId), getCase(me.householdId), loadSchoolBadges(me.householdId)]);
  if (!row) return <NoCaseYet requested={appeal.caseRequestedAt} />;
  const [packets, tailored] = await Promise.all([schoolPackets(me.householdId), loadPackets(me.householdId)]);
  const fits = packets.map((p) => p.school);
  const plan = appeal.plan?.data;
  const planFor = (name: string) => plan?.schools.find((s) => s.school.toLowerCase() === name.toLowerCase());
  const auto = appealAutoEnabled();

  return (
    <div className="space-y-8">
      <Link href={`${BASE}/packets`} className="text-sm font-medium text-muted hover:text-ink">
        ← Packets
      </Link>
      <p className="max-w-2xl text-sm text-muted">
        The same story goes to every school. The requests differ: schools that use the CSS Profile count your home and savings, so only they
        can act on those. Each packet below is one PDF: your letter with that school&apos;s requests, a one-page snapshot of the figures, then
        the proof. Ask each office its questions before you send, and write down what it says.
      </p>

      {fits.length === 0 && (
        <Card className="text-sm">
          No schools on your list yet. <Link href="/schools" className="font-semibold text-brand hover:underline">Add one →</Link>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {packets.map((pk) => {
          const s = pk.school;
          const badge = badges.get(s.id);
          const own = tailored.find((t) => t.row.schoolId === s.id);
          const complete = pk.problems.length === 0;
          const st = STAGE[s.stage];
          const p = planFor(s.name);
          return (
            <Card key={s.id} className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  {badge && <SchoolMark id={badge.id} name={badge.name} image={badge.image} size={32} />}
                  <div className="min-w-0">
                    <Link href={`/schools/${s.id}`} className="font-semibold hover:text-brand">
                      {s.name}
                    </Link>
                    <p className="text-xs text-muted">{s.forms.length ? s.forms.join(" + ") : "Aid forms not researched yet"}</p>
                  </div>
                </div>
                <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${st.cls}`}>{st.label}</span>
              </div>
              <p className="text-sm text-muted">
                {st.note}{" "}
                {(s.stage === "forms" || s.stage === "offer") && (
                  <Link href="/aid" className="font-medium text-brand hover:underline">
                    Update on Financial aid →
                  </Link>
                )}
              </p>

              <div>
                <Kicker>Requests here</Kicker>
                <ul className="mt-2 space-y-2 text-sm">
                  {s.requests.map((r) => (
                    <li key={r.key} className="flex items-start justify-between gap-3">
                      <span className={r.fit === "no" ? "text-muted" : ""}>
                        {r.label}
                        {r.fit !== "no" && <span className="block text-xs text-muted">{r.figure}</span>}
                      </span>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${FIT[r.fit].cls}`}>{FIT[r.fit].label}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {p && (
                <div className="rounded-xl bg-paper p-3 text-sm">
                  <Kicker>{LIKELY[p.likelihood]}</Kicker>
                  <p className="mt-1 text-muted">{p.why}</p>
                  <p className="mt-2">
                    <span className="font-medium">How: </span>
                    {p.howToAsk}
                  </p>
                </div>
              )}

              <div className="space-y-3 border-t border-line pt-3">
                <div className="flex items-center justify-between gap-3">
                  <Kicker>The packet</Kicker>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${complete ? "bg-good-soft text-good" : "bg-accent-soft text-accent"}`}>
                    {complete ? "Complete" : `${pk.problems.length} to settle`}
                  </span>
                </div>
                <ol className="space-y-1.5 text-sm">
                  <li className="flex items-start justify-between gap-3">
                    <span>Your letter{pk.letter ? `, with ${s.requests.filter((r) => r.fit !== "no").length} of ${s.requests.length} requests` : ""}</span>
                    <span className={`shrink-0 text-xs font-semibold ${pk.letter ? "text-good" : "text-danger"}`}>{pk.letter ? "In" : "Not drafted"}</span>
                  </li>
                  {(pk.snapshot.income.length > 0 || pk.snapshot.requests.length > 0) && (
                    <li className="flex items-start justify-between gap-3">
                      <span>Financial snapshot</span>
                      <span className="shrink-0 text-xs font-semibold text-good">In</span>
                    </li>
                  )}
                  {pk.enclosures.map((e) => (
                    <li key={e.key} className="flex items-start justify-between gap-3">
                      <span className={e.files.length ? "" : "text-muted"}>
                        {e.label}
                        {!e.required && <span className="text-xs text-muted"> · optional</span>}
                      </span>
                      <span className={`shrink-0 text-xs font-semibold ${e.files.length ? "text-good" : e.required ? "text-danger" : "text-muted"}`}>
                        {e.files.length ? (e.files.length > 1 ? `${e.files.length} files` : "In") : e.state === "requested" ? "Requested" : e.required ? "To get" : "Not added"}
                      </span>
                    </li>
                  ))}
                </ol>
                {(pk.problems.length > 0 || pk.notes.length > 0) && (
                  <ul className="space-y-1 rounded-xl bg-paper p-3 text-sm">
                    {pk.problems.map((x) => (
                      <li key={x}>
                        <span className="font-semibold text-accent">Before sending: </span>
                        {x}
                      </li>
                    ))}
                    {pk.notes.map((x) => (
                      <li key={x} className="text-muted">
                        {x}
                      </li>
                    ))}
                  </ul>
                )}
                {pk.letter ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <a href={`${BASE}/packet/${s.id}`} className={`${pill} ${complete ? "bg-brand text-brand-ink hover:opacity-90" : "border border-line bg-surface hover:bg-paper"}`}>
                      {complete ? "Download the packet (PDF)" : "Download a draft (PDF)"}
                    </a>
                    <a href={`${BASE}/packet/${s.id}?only=letter`} className={`${pill} border border-line bg-surface hover:bg-paper`}>
                      Letter only
                    </a>
                  </div>
                ) : (
                  <Link href={`${BASE}/letter`} className="inline-block text-sm font-semibold text-brand hover:underline">
                    Draft the letter →
                  </Link>
                )}
                {own ? (
                  <p className="rounded-xl bg-paper p-3 text-sm">
                    You also have a tailored packet for this school, with its own letter and documents.{" "}
                    <Link href={`/aid/special-circumstances/packets/${own.row.id}`} className="font-semibold text-brand hover:underline">
                      Open it →
                    </Link>
                  </p>
                ) : (
                  <form action={startPacket}>
                    <input type="hidden" name="kind" value="school" />
                    <input type="hidden" name="target" value={s.id} />
                    <button type="submit" className="text-sm font-semibold text-brand hover:underline">
                      Word the letter and pick the documents yourself →
                    </button>
                  </form>
                )}
                <p className="text-xs text-muted">
                  Read it through, sign the letter, and send it the way this office asks (its portal, form or email). Nothing is sent from here.
                </p>
                {s.stage === "sent" || s.stage === "decided" ? (
                  <p className="text-sm">
                    <span className="font-semibold text-good">Sent{s.sentOn ? ` ${shortDate(s.sentOn)}` : ""}.</span>{" "}
                    <Link href="/aid" className="font-medium text-brand hover:underline">
                      Record the answer on Financial aid →
                    </Link>
                  </p>
                ) : (
                  pk.letter && (
                    <form action={saveSchoolAid}>
                      <input type="hidden" name="schoolId" value={s.id} />
                      <input type="hidden" name="appealStatus" value="sent" />
                      <input type="hidden" name="appealSentOn" value={today()} />
                      <button type="submit" className="text-sm font-semibold text-brand hover:underline">
                        I sent it today ✓
                      </button>
                    </form>
                  )
                )}
              </div>

              <form action={saveSchoolAid} className="space-y-3 border-t border-line pt-3">
                <input type="hidden" name="schoolId" value={s.id} />
                <label className="block text-sm">
                  <span className="mb-1 block">Student&apos;s ID at this school</span>
                  <Input name="studentId" defaultValue={s.studentId} maxLength={40} placeholder="From the applicant portal" className="!py-2 text-sm" />
                </label>
                <Kicker>Ask the aid office first</Kicker>
                {s.questions.map((q) => (
                  <label key={q.key} className="block text-sm">
                    <span className="mb-1 block">{q.question}</span>
                    <Input name={`office:${q.key}`} defaultValue={q.answer} maxLength={1000} placeholder="What they said" className="!py-2 text-sm" />
                  </label>
                ))}
                <div className="flex items-center justify-between gap-3">
                  <Button type="submit" variant="secondary">
                    Save
                  </Button>
                  {s.aidUrl && (
                    <a href={s.aidUrl} target="_blank" rel="noreferrer" className="text-sm font-medium text-brand hover:underline">
                      Aid office page ↗
                    </a>
                  )}
                </div>
              </form>
            </Card>
          );
        })}
      </div>

      <Card className="flex flex-wrap items-center justify-between gap-4">
        <div className="max-w-xl">
          <p className="font-semibold">How likely each school is to help</p>
          <p className="mt-1 text-sm text-muted">
            {appeal.requestedAt && !auto
              ? `Requested ${when(appeal.requestedAt)}. It's read in the next review.`
              : appeal.plan
                ? `Read against your schools and need-based scholarships on ${when(appeal.plan.createdAt)}.`
                : "A second read weighs your packet against each school's aid policy and your need-based scholarships."}
          </p>
        </div>
        <RequestButton auto={auto} label={appeal.plan ? "Read it again" : "Read against my schools"} />
      </Card>

      {plan && plan.scholarships.length > 0 && (
        <section>
          <SectionTitle count={plan.scholarships.length}>Need-based scholarships to try</SectionTitle>
          <div className="grid gap-4 md:grid-cols-2">
            {plan.scholarships.map((x) => (
              <Card key={x.name} className="space-y-2 !p-5">
                <p className="font-semibold">{x.name}</p>
                <p className="text-sm text-muted">{x.why}</p>
                <p className="text-sm">
                  <span className="font-medium">How: </span>
                  {x.approach}
                </p>
              </Card>
            ))}
          </div>
        </section>
      )}

      {plan && plan.timing.length > 0 && (
        <Card className="space-y-3">
          <Kicker>When</Kicker>
          <Dots items={plan.timing} />
        </Card>
      )}

    </div>
  );
}
