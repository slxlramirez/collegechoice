import Link from "next/link";
import type { ReactNode } from "react";
import { requireUser } from "@/lib/auth";
import { OUTLOOK_OPEN_TO_STUDENTS } from "@/lib/outlook-access";
import { Badge, Card } from "@/components/ui";
import { Eyebrow, PageHeader, SectionTitle } from "@/components/brand";

export const metadata = { title: "Workflow · Keep Your Kidneys" };

// How the app works, start to finish: nine steps in three phases. Each step says what the app does
// today, what's next, and which later steps it feeds. Update a step's status as the work lands.

type Phase = "capture" | "think" | "act";
type Status = "live" | "partial" | "idea";
type Access = "all" | "parent" | "outlook";
type PageLink = { href: string; label: string; access?: Access };

type Step = {
  n: number;
  slug: string;
  title: string;
  short: string;
  phase: Phase;
  who: string;
  status: Status;
  why: string;
  today: string[];
  next: string[];
  feeds: number[];
  links: PageLink[];
  extra?: ReactNode;
};

const PHASES: { key: Phase; title: string; tagline: string }[] = [
  { key: "capture", title: "Capture", tagline: "Know everything about the student, the family, the money and the schools." },
  { key: "think", title: "Make sense of it", tagline: "Line it all up and turn it into recommendations." },
  { key: "act", title: "Do the next thing", tagline: "One thing today, a plan for every deadline, the whole arc in view." },
];

const STATUS: Record<Status, { label: string; tone: "good" | "accent" | "neutral" }> = {
  live: { label: "In the app", tone: "good" },
  partial: { label: "Partly built", tone: "accent" },
  idea: { label: "Idea", tone: "neutral" },
};

const LENSES = [
  { name: "Academic", body: "Where the student's numbers land against admitted students. That predicts admission and merit odds." },
  { name: "Money", body: "The gap per year after free money, and how much of what's left would be loans." },
  { name: "Life", body: "The student's own priorities (size, distance, programs, feel) against what the school is like." },
  { name: "Outcome", body: "What graduates in the intended major earn, and how long any loans would take to pay back." },
];

const STEPS: Step[] = [
  {
    n: 1,
    slug: "student",
    title: "Student input",
    short: "Student",
    phase: "capture",
    who: "Student",
    status: "live",
    why: "Everything about the student. Every match, fit score and recommendation later on is only as good as this.",
    today: [
      "A ten-minute walkthrough: basics, grades and test scores, activities, honors, goals, what they want in a college, and their own loan choice.",
      "Scholarship unlockers like first-gen, heritage, languages, faith, scouting and military family. All optional, and each one opens doors.",
      "An AI read of the profile: a headline, strengths, story themes and scholarship angles, plus questions worth answering next.",
    ],
    next: [
      "Upload a resume or transcript and have it read for you.",
      "Athletic profile: sport, level, stats, film and recruiting contacts.",
      "Essays and short answers kept in one place, so they can be reused across applications.",
    ],
    feeds: [3, 5, 6],
    links: [{ href: "/profile", label: "Profile" }],
  },
  {
    n: 2,
    slug: "parent",
    title: "Parent input",
    short: "Parents",
    phase: "capture",
    who: "Parents, privately",
    status: "partial",
    why: "The money side: what the family can pay, what it has saved, and what makes it eligible for help. It stays out of the student's view unless you choose to share it.",
    today: [
      "Merit or need preference, income band, what you plan to pay each year, the 529 balance and yearly draw, and Parent PLUS.",
      "Household facts the aid formulas use: parents in the household, kids in college, other dependents.",
      "Residency, employers, affiliations and the colleges you went to, for local, employer and legacy awards.",
      "Special circumstances, for an aid appeal if something changed (a job loss, medical bills).",
    ],
    next: [
      "Get the FAFSA done: a FAFSA and CSS Profile checklist with each school's deadline and the forms it needs.",
      "Upload the FAFSA Submission Summary and read the Student Aid Index (SAI) from it, so need-aid estimates use your real number instead of an income band.",
      "Tax-year reminders: which year's return each form asks for.",
    ],
    feeds: [5, 6, 8],
    links: [
      { href: "/profile", label: "Profile" },
      { href: "/finances", label: "Finances", access: "parent" },
    ],
  },
  {
    n: 3,
    slug: "scholarships",
    title: "Capture scholarships",
    short: "Scholarships",
    phase: "capture",
    who: "Both, with the app's research",
    status: "live",
    why: "Free money from outside the schools. We research one area at a time, starting close to home, instead of burying you in a national database.",
    today: [
      "Researched by area (local, county, state), then the national awards that are worth the effort.",
      "Each one is matched to the student profile, with a fit and the reason for it.",
      "Track the ones you're going for, from applying to won. Going for one adds its steps to the game plan, and a win closes the gap at every school.",
    ],
    next: [
      "Renewal rules checked every year, so an award you've won stays won.",
      "Show which scholarships can share an essay.",
      "Link out to the big national search sites instead of rebuilding them.",
    ],
    feeds: [6, 7, 8],
    links: [{ href: "/scholarships", label: "Scholarships" }],
  },
  {
    n: 4,
    slug: "schools",
    title: "Capture schools",
    short: "Schools",
    phase: "capture",
    who: "Both, with the app's research",
    status: "live",
    why: "Each school the student is considering, researched once and kept current, so costs and deadlines are facts, not guesses.",
    today: [
      "Add a school and research fills in its cost of attendance, aid forms, deadlines, its own scholarships and the people to know.",
      "Award letters entered for each school, with merit, need and loans kept apart.",
      "Forward or paste school email, and it's read into updates on the right school.",
      "Each school moves from considering to applied, admitted and committed. There's a map of them all, too.",
    ],
    next: ["Save each school's net price calculator result.", "Campus visits and impressions, from each of you."],
    feeds: [5, 6, 8, 9],
    links: [
      { href: "/schools", label: "Schools" },
      { href: "/schools/map", label: "Map" },
    ],
  },
  {
    n: 5,
    slug: "alignment",
    title: "Find alignment",
    short: "Alignment",
    phase: "think",
    who: "Both, separately first",
    status: "partial",
    why: "Fit is more than a ranking. A school fits when the student would thrive there and the family can pay for it without selling a kidney.",
    today: [
      "The gap for each school (cost of attendance minus free money), per year.",
      "Payback: what graduates earn by program, from College Scorecard, and what any loans would cost.",
      "The student's college priorities from the walkthrough.",
    ],
    next: [
      "A fit read for each school across all four lenses, with the reason for each.",
      "Student and parents each score fit privately, then compare side by side.",
    ],
    feeds: [6, 7],
    links: [{ href: "/payback", label: "Payback" }],
    extra: (
      <div className="grid gap-3 sm:grid-cols-2">
        {LENSES.map((l) => (
          <div key={l.name} className="rounded-xl border border-line bg-paper p-3">
            <p className="text-sm font-semibold">{l.name} fit</p>
            <p className="mt-0.5 text-sm text-muted">{l.body}</p>
          </div>
        ))}
      </div>
    ),
  },
  {
    n: 6,
    slug: "ai",
    title: "Use AI to make recommendations",
    short: "AI recommendations",
    phase: "think",
    who: "The app drafts, you decide",
    status: "partial",
    why: "Put all of it together into clear advice: where merit is likely, what to ask for, and where the money really works.",
    today: [
      "The aid outlook: for each school, where merit and need aid are likely and what to do about it.",
      "School email read into updates, learning from each correction.",
      "A drafted special-circumstances appeal letter.",
      "What if: try different loans, majors and pay, and ask AI about it once a week.",
    ],
    next: [
      "A ranked shortlist that weighs fit and the gap together, with the reasons in plain words.",
      "Recommendations that update themselves when something changes: a new award letter, a scholarship won, a real SAI.",
    ],
    feeds: [7, 8],
    links: [{ href: "/outlook", label: "Aid outlook", access: "outlook" }],
    extra: (
      <p className="rounded-xl border border-line bg-paper p-3 text-sm text-muted">
        <span className="font-semibold text-ink">AI drafts, people decide.</span> Every recommendation shows its reasons, and nothing about
        family money reaches the student unless the parents share it.
      </p>
    ),
  },
  {
    n: 7,
    slug: "focus",
    title: "Provide focus",
    short: "Focus",
    phase: "act",
    who: "Each of you",
    status: "live",
    why: "A list of sixty to-dos is paralyzing. Each person gets one thing to do today.",
    today: [
      "“If you do nothing else today, do this”: one pick per person per day, ranked by how soon it's due and the dollars at stake.",
      "The reason, in plain words, and what comes after it.",
      "A streak for the days you got it done.",
      "No AI here, so it's instant, free and easy to explain.",
    ],
    next: ["A short weekly note: what got done and what's next."],
    feeds: [8],
    links: [{ href: "/", label: "Home" }],
  },
  {
    n: 8,
    slug: "game-plan",
    title: "Game plan",
    short: "Game plan",
    phase: "act",
    who: "Both",
    status: "live",
    why: "Every deadline and to-do across every school and scholarship, in one list, so nothing slips.",
    today: [
      "Research adds each school's steps and tracked scholarships add theirs. Add your own anytime.",
      "In date order, filtered by who owns each one: the student, a parent or everyone.",
      "Check something off and everyone sees it.",
    ],
    next: ["Deadlines synced to your calendar.", "Reminders a few days before something's due."],
    feeds: [7, 9],
    links: [{ href: "/plan", label: "Game plan" }],
  },
  {
    n: 9,
    slug: "timeline",
    title: "Timeline",
    short: "Timeline",
    phase: "act",
    who: "Both",
    status: "partial",
    why: "The whole arc, from now to Decision Day and move-in: what's behind you and what's ahead.",
    today: [
      "Everything the family has done, newest first: to-dos checked off, applications, decisions, aid and scholarships.",
      "Updates read from school email show up here too.",
    ],
    next: [
      "The road ahead, month by month: applications, the FAFSA and CSS Profile, admission decisions, award letters, appeals, May 1 Decision Day, then deposits, housing and orientation.",
      "A junior-year version for families who start early: testing, visits, the PSAT and National Merit.",
    ],
    feeds: [],
    links: [{ href: "/timeline", label: "Timeline" }],
  },
];

const PRINCIPLES = [
  { title: "Close the gap", body: "Cost of attendance minus merit and need aid, per year, for all four years. That's the number that matters." },
  { title: "Free money first", body: "Scholarships and grants before anything else. Borrowing is the last resort, and a loan is always shown as a loan." },
  { title: "Family money stays private", body: "Students see only what their parents choose to share. Family data is never sold or shared for leads." },
  { title: "Local, by hand", body: "Scholarships are researched one area at a time, close to home first, not scraped from everywhere." },
];

const BY_N = new Map(STEPS.map((s) => [s.n, s]));

function StepCard({ step, canOpen }: { step: Step; canOpen: (l: PageLink) => boolean }) {
  const status = STATUS[step.status];
  const links = step.links.filter(canOpen);
  return (
    <Card id={step.slug} className="scroll-mt-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand font-display text-lg font-bold text-brand-ink">
            {step.n}
          </span>
          <div>
            <h3 className="font-display text-xl font-bold tracking-tight">{step.title}</h3>
            <p className="text-sm text-muted">{step.who}</p>
          </div>
        </div>
        <Badge tone={status.tone}>{status.label}</Badge>
      </div>

      <p className="max-w-3xl">{step.why}</p>

      {step.extra}

      <div className="grid gap-5 md:grid-cols-2">
        <div>
          <Eyebrow className="text-good">In the app today</Eyebrow>
          <ul className="mt-2 space-y-1.5 text-sm text-muted">
            {step.today.map((t) => (
              <li key={t} className="flex gap-2">
                <span aria-hidden className="text-good">✓</span>
                <span>{t}</span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <Eyebrow className="text-accent">Next</Eyebrow>
          <ul className="mt-2 space-y-1.5 text-sm text-muted">
            {step.next.map((t) => (
              <li key={t} className="flex gap-2">
                <span aria-hidden className="text-accent">○</span>
                <span>{t}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {(step.feeds.length > 0 || links.length > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-sm">
          {step.feeds.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-muted">Feeds</span>
              {step.feeds.map((n) => {
                const to = BY_N.get(n)!;
                return (
                  <a key={n} href={`#${to.slug}`} className="rounded-full border border-line bg-paper px-2.5 py-0.5 text-xs font-medium text-ink hover:border-brand">
                    {n} · {to.short}
                  </a>
                );
              })}
            </div>
          ) : (
            <span className="text-muted">Where it all lands</span>
          )}
          {links.length > 0 && (
            <div className="flex flex-wrap gap-3">
              {links.map((l) => (
                <Link key={l.href} href={l.href} className="font-semibold text-brand hover:underline">
                  Open {l.label} →
                </Link>
              ))}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

export default async function WorkflowPage() {
  const user = await requireUser();
  const isParent = user.role === "parent";
  const canOpen = (l: PageLink) =>
    l.access === "parent" ? isParent : l.access === "outlook" ? isParent || OUTLOOK_OPEN_TO_STUDENTS : true;

  return (
    <div className="space-y-10">
      <PageHeader
        eyebrow="How it works"
        title="Workflow"
        lede="Nine steps from “who is this student?” to “here's what we do today.” Each step feeds the ones after it, and all of them serve one goal: close the gap between what college costs and what your family can pay."
      />

      <nav aria-label="Workflow steps" className="grid gap-3 md:grid-cols-3">
        {PHASES.map((p, i) => (
          <div key={p.key} className="relative rounded-2xl border border-line bg-surface p-4">
            <Eyebrow>
              Phase {i + 1} · {p.title}
            </Eyebrow>
            <p className="mt-1 text-sm text-muted">{p.tagline}</p>
            <ol className="mt-3 space-y-1">
              {STEPS.filter((s) => s.phase === p.key).map((s) => (
                <li key={s.n}>
                  <a href={`#${s.slug}`} className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm font-medium hover:bg-paper">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-soft font-display text-xs font-bold text-brand">
                      {s.n}
                    </span>
                    {s.title}
                  </a>
                </li>
              ))}
            </ol>
            {i < PHASES.length - 1 && (
              <span
                aria-hidden
                className="absolute -right-3 top-1/2 z-10 hidden h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-surface text-xs text-muted md:flex"
              >
                →
              </span>
            )}
          </div>
        ))}
      </nav>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted">
        <span>Status:</span>
        {(Object.keys(STATUS) as Status[]).map((k) => (
          <Badge key={k} tone={STATUS[k].tone}>
            {STATUS[k].label}
          </Badge>
        ))}
      </div>

      {PHASES.map((p, i) => (
        <section key={p.key}>
          <SectionTitle>
            <span className="text-accent">{i + 1}.</span> {p.title}
          </SectionTitle>
          <div className="space-y-4">
            {STEPS.filter((s) => s.phase === p.key).map((s) => (
              <StepCard key={s.n} step={s} canOpen={canOpen} />
            ))}
          </div>
        </section>
      ))}

      <section>
        <SectionTitle>What holds it together</SectionTitle>
        <div className="grid gap-3 sm:grid-cols-2">
          {PRINCIPLES.map((p) => (
            <Card key={p.title} className="!p-5">
              <p className="font-semibold">{p.title}</p>
              <p className="mt-1 text-sm text-muted">{p.body}</p>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
