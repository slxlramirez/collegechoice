// How the app works, start to finish: nine steps in three phases. Steps 1-4 capture everything,
// 5-6 meet in the center (does a school fit, and can we close the gap?), 7-9 turn that into action.
// The flow chart on /workflow draws from this; flip a step's `status` (and a chip's `next`) as work lands.

export type Phase = "capture" | "think" | "act";
export type Status = "live" | "partial" | "idea";
/** who can open a linked page: everyone, parents only, or whoever can see the aid outlook */
export type Access = "all" | "parent" | "outlook";
/** a small detail on the chart; `next` means it isn't built yet */
export type Chip = { label: string; next?: boolean };

export type Step = {
  n: number;
  slug: string;
  title: string;
  /** the short name on the chart */
  node: string;
  phase: Phase;
  who: string;
  status: Status;
  chips: Chip[];
  why: string;
  today: string[];
  next: string[];
  feeds: number[];
  links: { href: string; label: string; access?: Access }[];
  lenses?: { name: string; body: string; next?: boolean }[];
  note?: { lead: string; body: string };
};

export const PHASES: Record<Phase, { title: string; tagline: string }> = {
  capture: { title: "Capture", tagline: "Know the student, the family, the money and the schools." },
  think: { title: "Make sense of it", tagline: "Where it all meets." },
  act: { title: "Do the next thing", tagline: "Today, every deadline, and the road to May 1." },
};

export const STATUS: Record<Status, { label: string; tone: "good" | "accent" | "neutral" }> = {
  live: { label: "In the app", tone: "good" },
  partial: { label: "Partly built", tone: "accent" },
  idea: { label: "Idea", tone: "neutral" },
};

export const STEPS: Step[] = [
  {
    n: 1,
    slug: "student",
    title: "Student input",
    node: "Student",
    phase: "capture",
    who: "Student",
    status: "live",
    chips: [{ label: "Grades & tests" }, { label: "Activities" }, { label: "Goals" }, { label: "Resume", next: true }],
    why: "Everything about the student. Every match, fit read and recommendation later on is only as good as this.",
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
    slug: "parents",
    title: "Parent input",
    node: "Parents",
    phase: "capture",
    who: "Parents, privately",
    status: "partial",
    chips: [{ label: "Budget" }, { label: "529 & savings" }, { label: "Aid preference" }, { label: "FAFSA & SAI", next: true }],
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
    node: "Scholarships",
    phase: "capture",
    who: "Both, with the app's research",
    status: "live",
    chips: [{ label: "Local first" }, { label: "Matched" }, { label: "Tracked to won" }],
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
    node: "Schools",
    phase: "capture",
    who: "Both, with the app's research",
    status: "live",
    chips: [{ label: "Costs" }, { label: "Deadlines" }, { label: "Award letters" }, { label: "School email" }],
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
    node: "Alignment",
    phase: "think",
    who: "Both, separately first",
    status: "partial",
    chips: [{ label: "Money" }, { label: "Outcome" }, { label: "Academic", next: true }, { label: "Life", next: true }],
    why: "Fit is more than a ranking. A school fits when the student would thrive there and the family can pay for it without selling a kidney.",
    lenses: [
      { name: "Money", body: "The gap per year after free money, and how much of what's left would be loans." },
      { name: "Outcome", body: "What graduates in the intended major earn, and how long any loans would take to pay back." },
      { name: "Academic", body: "Where the student's numbers land against admitted students. That predicts admission and merit odds.", next: true },
      { name: "Life", body: "The student's own priorities (size, distance, programs, feel) against what the school is like.", next: true },
    ],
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
  },
  {
    n: 6,
    slug: "ai",
    title: "Use AI to make recommendations",
    node: "AI recommendations",
    phase: "think",
    who: "The app drafts, you decide",
    status: "partial",
    chips: [{ label: "Aid outlook" }, { label: "Reads email" }, { label: "Appeal letter" }, { label: "Shortlist", next: true }],
    why: "Put all of it together into clear advice: where merit is likely, what to ask for, and where the money really works.",
    note: {
      lead: "AI drafts, people decide.",
      body: "Every recommendation shows its reasons, and nothing about family money reaches the student unless the parents share it.",
    },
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
  },
  {
    n: 7,
    slug: "focus",
    title: "Provide focus",
    node: "Focus",
    phase: "act",
    who: "Each of you",
    status: "live",
    chips: [{ label: "One thing today" }, { label: "The why" }, { label: "Streaks" }],
    why: "A list of sixty to-dos is paralyzing. Each person gets one thing to do today.",
    today: [
      "“If you do nothing else today, do this”: one pick per person per day, ranked by how soon it's due and the dollars at stake.",
      "The reason, in plain words, and what comes after it.",
      "A streak for the days you got it done. It counts once the thing is done, wherever you did it.",
      "A scholarship to decide on: one button puts it on the board and emails the rest of the family.",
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
    node: "Game plan",
    phase: "act",
    who: "Both",
    status: "live",
    chips: [{ label: "Every deadline" }, { label: "By owner" }, { label: "Shared" }],
    why: "Every deadline and to-do across every school and scholarship, in one list, so nothing slips.",
    today: [
      "Research adds each school's steps and tracked scholarships add theirs. Add your own anytime.",
      "In date order, filtered by who owns each one: the student, a parent or everyone.",
      "Check something off and everyone sees it.",
      "By school: the same standard steps at each one, in the student's order, most wanted first.",
      "The plan guide: a chat that walks you through each school and fills in the plan as you talk. Conversations are saved, and the family gets a recap.",
    ],
    next: ["Deadlines synced to your calendar."],
    feeds: [7, 9],
    links: [{ href: "/plan", label: "Game plan" }, { href: "/plan/guide", label: "Plan guide" }],
  },
  {
    n: 9,
    slug: "timeline",
    title: "Timeline",
    node: "Timeline",
    phase: "act",
    who: "Both",
    status: "live",
    chips: [{ label: "Done so far" }, { label: "Today" }, { label: "Road to May 1" }],
    why: "The whole arc, from the family's first day to Decision Day: what's behind you and what's ahead.",
    today: [
      "The road from the family's first day to May 1, with today marked and a countdown.",
      "Five phases (apply, aid and scholarships, decisions and offers, compare and decide, enroll), with progress from real data.",
      "A lane for each school, plus scholarships and family to-dos. What's ahead is listed by month, and to-dos can be checked off right there.",
    ],
    next: ["A junior-year version for families who start early: testing, visits, the PSAT and National Merit."],
    feeds: [],
    links: [{ href: "/timeline", label: "Timeline" }],
  },
];

/** The middle of the chart: what every step is for. */
export const CENTER = {
  slug: "center",
  title: "Close the gap",
  line: "A school that fits, at a price the family can pay.",
  why: "Steps 1 to 4 pour everything the family knows into one picture. Steps 5 and 6 turn that picture into an answer: which schools fit, and where the money works. Steps 7 to 9 turn the answer into what to do today, this month and by May 1.",
};

export const PRINCIPLES = [
  { title: "Close the gap", body: "Cost of attendance minus merit and need aid, per year, for all four years. That's the number that matters." },
  { title: "Free money first", body: "Scholarships and grants before anything else. Borrowing is the last resort, and a loan is always shown as a loan." },
  { title: "Family money stays private", body: "Students see only what their parents choose to share. Family data is never sold or shared for leads." },
  { title: "Local, by hand", body: "Scholarships are researched one area at a time, close to home first, not scraped from everywhere." },
];
