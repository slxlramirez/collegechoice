import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { ONBOARDING_STEPS, getFamilyProfile, getStudentProfile, householdStudent } from "@/lib/profile";
import { MAX_READS, profileAiEnabled } from "@/lib/profile-ai";
import { CITIZENSHIP_LABEL, ETHNICITY_LABEL, QUIRK_LABEL } from "@/lib/profile-schema";
import { Card } from "@/components/ui";
import { asColorMode, asTheme } from "@/lib/appearance";
import { AppearanceForm } from "./appearance-form";
import { NotifyForm } from "./notify-form";
import { FamilyForm } from "./family-form";
import { GenderPicker } from "./gender-form";
import { StudentLoanForm } from "./loan-form";
import { RefreshRead } from "./refresh-read";
import { PageHeader } from "@/components/brand";

export const metadata = { title: "Profile · Keep Your Kidneys" };

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  if (value === undefined || value === null || value === "" || (Array.isArray(value) && !value.length)) return null;
  return (
    <div className="grid gap-1 py-2 sm:grid-cols-[12rem_1fr]">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="text-sm">{value}</dd>
    </div>
  );
}

/** Parents: their own family profile (with the 529) or the student's. */
function ParentTabs({ on, studentFirst }: { on: "family" | "student"; studentFirst: string | null }) {
  const tab = (href: string, label: string, active: boolean) => (
    <Link href={href} className={`rounded-lg px-3 py-1.5 font-semibold ${active ? "bg-brand text-brand-ink" : "text-muted hover:text-ink"}`}>
      {label}
    </Link>
  );
  return (
    <div className="inline-flex gap-1 rounded-xl border border-line bg-surface p-1 text-sm">
      {tab("/profile", "Parent profile", on === "family")}
      {studentFirst && tab("/profile?view=student", `${studentFirst}'s profile`, on === "student")}
    </div>
  );
}

/** Profile has no sidebar, so every view sits in one centered column (same width, so the parent/student tabs don't jump). */
const COLUMN = "mx-auto w-full max-w-4xl space-y-6";

/** Appearance is per person, so it shows on your own profile page only. */
function AppearanceCard({ theme, colorMode }: { theme: string; colorMode: string }) {
  return (
    <Card>
      <h2 className="font-display text-xl font-bold tracking-tight">Appearance</h2>
      <p className="mb-4 mt-1 text-sm text-muted">Pick a theme, and light or dark.</p>
      <AppearanceForm theme={asTheme(theme)} colorMode={asColorMode(colorMode)} />
    </Card>
  );
}

/** Which emails this person gets beyond the game plan's due-date reminders. Per person, like Appearance. */
function EmailsCard({ notifyScholarships, notifyPlan, isStudent }: { notifyScholarships: boolean; notifyPlan: boolean; isStudent: boolean }) {
  return (
    <Card>
      <h2 className="font-display text-xl font-bold tracking-tight">Emails</h2>
      <p className="mb-4 mt-1 text-sm text-muted">What we email you about.</p>
      <NotifyForm scholarships={notifyScholarships} plan={notifyPlan} isStudent={isStudent} />
    </Card>
  );
}

export default async function ProfilePage({ searchParams }: PageProps<"/profile">) {
  const user = await requireUser();
  const sp = await searchParams;
  const student = user.role === "student" ? user : await householdStudent(user.householdId);
  const studentFirst = student ? student.name.split(" ")[0] || null : null;

  if (user.role === "parent" && sp.view !== "student") {
    const family = await getFamilyProfile(user.householdId);
    return (
      <div className={COLUMN}>
        <PageHeader
          eyebrow="Parents only"
          title="Parent profile"
          lede="Your family's answers: aid preference, income band, budget, employers and affiliations, and the 529. Students can't open this, and nothing here shows in their view unless you share the 529 below."
          aside={
            <div className="flex flex-wrap items-center gap-3">
              <Link href="/onboarding" className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-brand-ink">
                Walk me through it
              </Link>
              <ParentTabs on="family" studentFirst={studentFirst} />
            </div>
          }
        />
        <Card>
          <FamilyForm initial={family} studentName={studentFirst} />
        </Card>
        <EmailsCard notifyScholarships={user.notifyScholarships} notifyPlan={user.notifyPlan} isStudent={false} />
        <AppearanceCard theme={user.theme} colorMode={user.colorMode} />
      </div>
    );
  }

  if (!student) {
    return (
      <div className={COLUMN}>
        <Card className="text-muted">No student in the family yet. Invite one from the Family page.</Card>
      </div>
    );
  }
  const row = await getStudentProfile(student.id);
  const p = row?.data ?? {};
  const first = p.preferredName || student.name.split(" ")[0];
  const isStudent = user.id === student.id;
  const done = row?.stepsDone.length ?? 0;
  const read = row?.coachRead;

  return (
    <div className={COLUMN}>
      <PageHeader
        eyebrow={`${done} of ${ONBOARDING_STEPS.length} sections${row?.completedAt ? " · complete" : ""}`}
        title={isStudent ? "Your profile" : `${first}'s profile`}
        lede="Scholarship matches and recommendations come from this."
        aside={
          isStudent ? (
            <Link href="/onboarding" className="rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-brand-ink">
              {row?.completedAt ? "Edit in the walkthrough" : "Continue the walkthrough →"}
            </Link>
          ) : (
            <ParentTabs on="student" studentFirst={studentFirst} />
          )
        }
      />

      {read ? (
        <Card className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Coach&apos;s read</p>
            {profileAiEnabled() && (row?.coachReads ?? 0) < MAX_READS && <RefreshRead />}
          </div>
          <p className="font-display text-2xl font-bold leading-snug tracking-tight">{read.headline}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            {[
              ["💪 What stands out", read.strengths],
              ["🧵 The story", read.storyThemes],
              ["💰 Scholarship angles", read.scholarshipAngles],
              ["🤔 Questions to answer next", read.followUps],
            ].map(([t, items]) => (
              <div key={t as string}>
                <p className="text-sm font-semibold">{t as string}</p>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-muted">
                  {(items as string[]).map((x, i) => (
                    <li key={i}>{x}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Card>
      ) : (
        row?.completedAt && profileAiEnabled() && (
          <Card className="flex items-center justify-between gap-3 text-sm">
            <span className="text-muted">No coach&apos;s read yet.</span>
            <RefreshRead label="Get the coach's read" />
          </Card>
        )
      )}

      {!row ? (
        <Card className="text-muted">
          {isStudent ? (
            <>Nothing here yet. <Link href="/onboarding" className="text-brand underline">Start the walkthrough</Link>; it takes about ten minutes.</>
          ) : (
            `${first} hasn't started yet. It starts automatically the next time they sign in.`
          )}
          <dl className="mt-3 border-t border-line">
            <GenderPicker initial={p.gender ?? ""} />
          </dl>
        </Card>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <h2 className="font-display text-xl font-bold tracking-tight">Basics & numbers</h2>
            <dl className="mt-2 divide-y divide-line">
              <Row label="High school" value={[p.highSchool, p.city, p.county && `${p.county} County`].filter(Boolean).join(", ")} />
              <Row label="Graduating" value={p.gradYear} />
              <GenderPicker initial={p.gender ?? ""} />
              <Row label="GPA" value={[p.gpaUnweighted && `${p.gpaUnweighted} unweighted`, p.gpaWeighted && `${p.gpaWeighted} weighted`].filter(Boolean).join(" · ")} />
              <Row label="Class rank" value={p.classRank} />
              <Row label="Tests" value={[p.sat && `SAT ${p.sat}`, p.act && `ACT ${p.act}`, p.psat && `PSAT ${p.psat}`].filter(Boolean).join(" · ")} />
              <Row label="National Merit" value={p.nationalMerit && p.nationalMerit !== "unknown" ? p.nationalMerit : undefined} />
              <Row label="AP / IB" value={p.apCourses} />
              <Row label="Dual credit" value={p.dualCredit} />
            </dl>
          </Card>
          <Card>
            <h2 className="font-display text-xl font-bold tracking-tight">Where they&apos;re headed</h2>
            <dl className="mt-2 divide-y divide-line">
              <Row label="Majors" value={p.majors} />
              <Row label="Career goal" value={p.careerGoal} />
              <Row label="Why" value={p.whyMajor} />
              <Row label="Proud of building" value={p.somethingBuilt} />
              <Row label="In ten years" value={p.dream} />
              <Row label="Three words" value={p.threeWords} />
              <Row label="Wants in a college" value={p.priorities?.join(" · ")} />
            </dl>
          </Card>
          <Card>
            <h2 className="font-display text-xl font-bold tracking-tight">Activities</h2>
            <ul className="mt-2 divide-y divide-line">
              {(p.activities ?? []).map((a, i) => (
                <li key={i} className="py-2 text-sm">
                  <p className="font-medium">{a.name} <span className="font-normal text-muted">· {a.type}{a.role ? ` · ${a.role}` : ""}{a.grades ? ` · ${a.grades}` : ""}{a.hoursPerWeek ? ` · ${a.hoursPerWeek} h/wk` : ""}</span></p>
                  {a.impact && <p className="text-muted">{a.impact}</p>}
                </li>
              ))}
              {!p.activities?.length && <li className="py-2 text-sm text-muted">None yet.</li>}
            </ul>
          </Card>
          <Card>
            <h2 className="font-display text-xl font-bold tracking-tight">Honors & unlockers</h2>
            <ul className="mt-2 divide-y divide-line">
              {(p.honors ?? []).map((h, i) => (
                <li key={i} className="py-2 text-sm">{h.name} <span className="text-muted">· {h.level}{h.year ? ` · ${h.year}` : ""}</span></li>
              ))}
            </ul>
            <dl className="mt-2 divide-y divide-line border-t border-line">
              <Row label="First-generation" value={p.firstGen && p.firstGen !== "skip" ? p.firstGen : undefined} />
              <Row label="Military family" value={p.militaryFamily && p.militaryFamily !== "skip" ? p.militaryFamily : undefined} />
              <Row label="Scouting" value={p.scouting && p.scouting !== "none" ? p.scouting : undefined} />
              <Row label="Race / ethnicity" value={(p.ethnicity ?? []).filter((e) => e !== "skip").map((e) => ETHNICITY_LABEL[e]).join(", ") || undefined} />
              <Row label="Heritage" value={p.heritage} />
              <Row label="Languages" value={p.languages} />
              <Row label="Citizenship" value={p.citizenship && p.citizenship !== "skip" ? CITIZENSHIP_LABEL[p.citizenship] : undefined} />
              <Row label="Disability or learning difference" value={p.disability === "yes" ? "yes" : undefined} />
              <Row label="Foster care" value={p.fosterCare === "yes" ? "yes" : undefined} />
              <Row label="Weird but real" value={(p.quirks ?? []).map((q) => QUIRK_LABEL[q]).join(", ") || undefined} />
              <Row label="Faith community" value={p.faith} />
              <Row label="Other" value={p.otherAffiliations} />
            </dl>
          </Card>
        </div>
      )}
      <Card>
        <h2 className="font-display text-xl font-bold tracking-tight">Student loan</h2>
        <p className="mb-4 mt-1 text-sm text-muted">
          {isStudent ? "Your" : `${first}'s`} own federal loan. It comes off the gap at every school, and both {isStudent ? "you and your parents" : `you and ${first}`} can
          change it. See what paying it back looks like on <Link href="/payback" className="text-brand underline">Payback</Link>.
        </p>
        <StudentLoanForm mode={p.studentLoan ?? "off"} perYear={p.studentLoanPerYear ?? null} whose={isStudent ? "your" : `${first}'s`} />
      </Card>
      {isStudent && <EmailsCard notifyScholarships={user.notifyScholarships} notifyPlan={user.notifyPlan} isStudent />}
      {isStudent && <AppearanceCard theme={user.theme} colorMode={user.colorMode} />}
    </div>
  );
}
