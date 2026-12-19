import type { FamilyProfileData, ParentGoal } from "./profile-schema";

// The parents' quiz at first sign-in (/welcome) decides two things:
//   - the lean (aidPreference): what the app shows first, merit scholarships or need-based aid.
//     The scholarship list's default filter and the scholarship matcher read it.
//   - the parent's path: a short checklist on Home, ordered by the lean and the goals they picked.
// Plain functions, no database: the welcome page draws the path in the browser as soon as the quiz
// is answered, and Home draws it from the same facts on the server.

export type Lean = "merit_first" | "both" | "need_first";

/**
 * For parents who answer "no idea, you pick". Income is the strongest signal; money that's tighter
 * than the tax return shows, or two in college at once, tips it toward need. 100-150k stays "both":
 * schools with large endowments give need-based aid well into that range.
 */
export function suggestLean(f: Pick<FamilyProfileData, "incomeBand" | "kidsInCollege" | "tighter">): Lean {
  const tight = f.tighter === "yes" || f.tighter === "complicated";
  const twoPlus = (f.kidsInCollege ?? 1) >= 2;
  switch (f.incomeBand) {
    case "under_60k":
      return "need_first";
    case "60_100k":
      return tight ? "need_first" : "both";
    case "100_150k":
      return "both";
    case "150_250k":
      return tight || twoPlus ? "both" : "merit_first";
    case "over_250k":
      return tight ? "both" : "merit_first";
    default:
      return tight ? "need_first" : "both";
  }
}

/** What the parent picked, or our suggestion when they said "you pick". */
export function leanOf(f: FamilyProfileData): Lean {
  if (f.aidChoice && f.aidChoice !== "unsure") return f.aidChoice;
  return f.aidPreference ?? suggestLean(f);
}

export const LEAN_COPY: Record<Lean, { eyebrow: string; title: string; body: (kid: string) => string }> = {
  merit_first: {
    eyebrow: "Merit first",
    title: "We'll lead with merit.",
    body: (kid) =>
      `Scholarships and school awards for what ${kid} does well come first. The FAFSA still gets filed: plenty of schools want it on file before they hand out merit money.`,
  },
  both: {
    eyebrow: "Merit and need",
    title: "We'll chase both.",
    body: (kid) =>
      `Merit scholarships for what ${kid} does well, and need-based aid through the FAFSA and CSS Profile, side by side. A dollar's a dollar.`,
  },
  need_first: {
    eyebrow: "Need first",
    title: "We'll lead with need-based aid.",
    body: () =>
      "Grants, the FAFSA and the CSS Profile come first, so nothing you qualify for goes unclaimed. Merit scholarships stack on top.",
  },
};

/** What the family has done so far, read from the database (src/lib/parent-path-facts.ts). */
export type PathFacts = {
  kid: string | null; // the student's first name, once they're invited
  studentJoined: boolean;
  studentInvited: boolean;
  schools: number;
  tracked: number; // scholarships on the board
  fafsaFiled: boolean; // at any school
  appealStarted: boolean;
  intakeUsed: boolean;
  deeperDone: boolean; // the full family profile's money step
};

export type PathStep = { key: string; title: string; why: string; href: string; done: boolean; note?: string };

export function buildPath(f: FamilyProfileData, facts: PathFacts): PathStep[] {
  const lean = leanOf(f);
  const goals = new Set<ParentGoal>(f.goals ?? []);
  const kid = facts.kid ?? "your student";
  const tight = f.tighter === "yes" || f.tighter === "complicated";

  const invite: PathStep = {
    key: "invite",
    title: facts.kid ? `Bring in ${facts.kid}` : "Bring in your student",
    why: goals.has("on_track")
      ? "Reminders go to them first. You hear about a deadline 3 days out, not the night before."
      : "They build their own profile (a resume does most of it), and that's what scholarships match against.",
    href: "/household",
    done: facts.studentJoined,
    note: !facts.studentJoined && facts.studentInvited ? "Invite sent, waiting on them" : undefined,
  };
  const schools: PathStep = {
    key: "schools",
    title: "Add the schools on the list",
    why: goals.has("real_cost")
      ? "Each one gets researched: real cost of attendance, aid forms, deadlines. Then one number per school: what's left to pay."
      : "We research each one's costs, deadlines and aid forms, and turn them into to-dos with dates.",
    href: "/schools",
    done: facts.schools > 0,
  };
  const scholarships: PathStep = {
    key: "scholarships",
    title: "Pick the scholarships worth the essay",
    why: `Matched to ${kid}'s profile. Track one and it joins the game plan with its deadline.`,
    href: "/scholarships",
    done: facts.tracked > 0,
  };
  const aid: PathStep = {
    key: "aid",
    title: "Get the FAFSA and CSS Profile in",
    why:
      lean === "merit_first"
        ? "Each school's forms and priority dates in one checklist. Some schools want the FAFSA on file even for merit money."
        : "Each school's forms and priority dates in one checklist. Need-based aid starts here.",
    href: "/aid",
    done: facts.fafsaFiled,
  };
  const circumstances: PathStep = {
    key: "circumstances",
    title: "Tell aid offices what the tax return doesn't show",
    why: "Parents only, and private. We help you build the case for a second look, with the documents it needs.",
    href: "/aid/special-circumstances",
    done: facts.appealStarted,
  };
  const inbox: PathStep = {
    key: "inbox",
    title: "Forward school emails here",
    why: "Award letters, portal notices, deadline reminders. Forward them and they turn into numbers and to-dos.",
    href: "/inbox",
    done: facts.intakeUsed,
  };
  const deeper: PathStep = {
    key: "deeper",
    title: goals.has("loans") ? "Set what you'll pay, and what you won't borrow" : "Go deeper: the full family profile",
    why: goals.has("loans")
      ? "The 529, what you can pay each year and any loan, with what each borrowed dollar costs to pay back. Students never see it."
      : "About five minutes: the 529, what you can pay each year, employers and groups that unlock scholarships.",
    href: "/onboarding",
    done: facts.deeperDone,
  };

  const money =
    lean === "need_first"
      ? [aid, ...(tight ? [circumstances] : []), scholarships]
      : lean === "merit_first"
        ? [scholarships, aid, ...(tight ? [circumstances] : [])]
        : [scholarships, aid, ...(tight ? [circumstances] : [])];
  return [invite, schools, ...money, ...(goals.has("deadlines") ? [inbox] : []), deeper];
}
