import type { SchoolTemplate } from "../plan-templates";

// Texas A&M University (College Station), freshmen entering Fall 2027. Read from tamu.edu pages on
// 2026-12-28. "confirmed" = the page shows the 2027 date; "estimated" = last year's date or an
// undated "typically"; "target" = A&M sets no date and this is a sensible one.

const AID = "https://aggie.tamu.edu/paying-for-college/apply-for-financial-aid";
const ADMITTED = "https://admissions.tamu.edu/apply/admitted-students";
const PRE_NSC = "https://newaggie.tamu.edu/resources/pre-nsc-resources/";

export const TEXAS_AM: SchoolTemplate = {
  name: "Texas A&M University",
  host: "tamu.edu",
  entering: "Fall 2027",
  checkedOn: "2026-12-28",
  steps: {
    portal: { due: "2027-01-05", basis: "target", detail: "Two sites: AIS (the Applicant Information System, where you accept the offer) and Howdy (aid, billing, housing links). Read every checklist item in both.", url: ADMITTED },
    fafsa: { due: "2027-01-15", start: "2026-12-28", firm: true, basis: "confirmed", detail: "A&M's priority date for 2027-28 aid; school code 003632. The same date counts for Aggie Assurance, which covers tuition and required fees for families at or under its income limit.", url: `${AID}/fafsa.html` },
    aid_checklist: { due: "2027-02-10", basis: "target", detail: "About 3 in 10 students are picked for verification. Answer any request in Howdy within a week; A&M takes 5 to 7 business days after the papers are in, and offers start mid-February.", url: "https://aggie.tamu.edu/paying-for-college/accept-and-maintain-aid/verification.html" },
    scholarships: { due: null, basis: "confirmed", detail: "The freshman scholarship application closed Dec 1 with the admission application, and it covers the university, college and engineering awards. If it went in, there's nothing more to send: mark this done and watch for offers in February.", url: `${AID}/financial-aid-important-dates.html` },
    offer: { due: "2027-03-15", basis: "target", detail: "Offers to new freshmen start mid-February in Howdy. If nothing has come by this date, call Scholarships & Financial Aid and ask what's missing.", url: `${AID}/financial-aid-important-dates.html` },
    review_offer: { due: "2027-04-01", start: "2027-03-15", basis: "target", detail: "Done by Apr 1, there is a month left before May 1 to compare offers and to ask A&M about more.", url: "" },
    visit: { due: "2027-02-27", start: "2027-01-25", basis: "confirmed", detail: "Aggieland Saturday, the campus-wide open house. Free, but you have to register.", url: "https://www.tamu.edu/visit/aggieland-saturday.html" },
    program: { due: null, basis: "confirmed", detail: "University Honors closed Dec 15; decisions come by the end of March. Engineering admits start in general engineering and enter a major after freshman year (ETAM).", url: "https://honors.tamu.edu/apply/applications.html" },
    housing: { due: "2027-01-15", start: "2026-12-28", basis: "estimated", detail: "Apply now: housing usually goes to a wait list in February. $75 fee, not refundable, no deposit. You can cancel with no penalty before May 1 if you choose another school. Joining the Corps of Cadets is its own housing.", url: "https://reslife.tamu.edu/housing-application-phases/" },
    decision: { due: "2027-05-01", start: "2027-04-01", firm: true, basis: "confirmed", detail: "At A&M you say yes by registering for a New Student Conference in AIS and paying its $225 fee (not refundable). There is no separate deposit. Accepting aid or housing does not accept admission, and missing the date cancels it. Check the date in your own admission letter.", url: ADMITTED },
    accept_aid: { due: "2027-07-15", basis: "target", detail: "Accept in Howdy. Aid pays out about 10 days before the first class day.", url: "https://aggie.tamu.edu/paying-for-college/accept-and-maintain-aid/verification.html" },
    transcript: { due: "2027-08-15", start: "2027-06-01", firm: true, basis: "estimated", detail: "Final transcript showing the graduation date, plus a college transcript from every school that gave dual credit. Ask the counselor at graduation. Send AP scores before your conference so advising counts the credit.", url: ADMITTED },
    orientation: { due: "2027-05-13", start: "2027-04-15", basis: "estimated", detail: "Everything due before your New Student Conference: TSI satisfied (2 weeks before), the Math Placement Exam (opens a month before), online orientation part 1 (3 business days before), an Aggie Card photo. May 13 is two weeks before the earliest conference, May 27; yours may be later.", url: PRE_NSC },
    health: { due: "2027-05-13", start: "2027-04-01", firm: true, basis: "estimated", detail: "Proof of the bacterial meningitis vaccine, sent through Med+Proctor at least 2 weeks before your conference. Start 6 weeks ahead in case a shot is needed. May 13 is for the earliest conference.", url: PRE_NSC },
  },
  extras: [
    { title: "Rank your halls and learning communities (housing, part 2)", category: "housing", owner: "student", step: "housing", from: "admitted", due: "2027-01-22", basis: "estimated", detail: "Opens about 5 days after the housing application. Rank up to 3 Living Learning Communities.", url: "https://reslife.tamu.edu/living-on-campus/living-learning-communities/" },
    { title: "Engineering Honors application (engineering admits)", category: "application", owner: "student", step: "program", from: "admitted", due: "2027-01-31", start: "2027-01-04", firm: true, basis: "confirmed", detail: "Decisions come Mar 31. Remove this if you aren't in engineering.", url: "https://engineering.tamu.edu/academics/eh/about/admission.html" },
    { title: "Cancel A&M housing free of charge if you're going elsewhere", category: "housing", owner: "both", from: "admitted", due: "2027-04-30", start: "2027-04-15", firm: true, basis: "confirmed", detail: "No penalty before May 1. Then $500 through May 31, $1,000 through Aug 14. Corps housing: no penalty only before Mar 1.", url: "https://reslife.tamu.edu/before-you-apply/" },
    { title: "Pick the tuition plan: locked or variable rate", category: "enrollment", owner: "both", from: "committed", due: "2027-05-13", basis: "estimated", detail: "Due before your conference. A&M's pages disagree on whether it can be changed later, so treat it as final.", url: "https://sbs.tamu.edu/tuition-fees/locked-variable-rate-plans/index.html" },
    { title: "Register for Fish Camp", category: "enrollment", owner: "student", from: "committed", due: "2027-05-15", start: "2027-04-15", basis: "estimated", detail: "Sessions run Jul 8 to Aug 13, 2027. Registration opens in spring (Apr 15 last year) and popular sessions fill.", url: "https://fishcamp.tamu.edu/fish-camp-2027/" },
    { title: "Buy a parking permit, if bringing a car", category: "enrollment", owner: "both", from: "committed", due: "2027-06-30", start: "2027-04-10", basis: "estimated", detail: "Last year's window ran early April to early July. Freshman lots are limited.", url: "https://transport.tamu.edu/Parking/faqpermit/info.aspx" },
    { title: "Give a parent access to the bill (authorized payer)", category: "enrollment", owner: "both", from: "committed", due: "2027-07-15", basis: "target", detail: "The student sets it up; without it a parent can't see or pay the bill.", url: "https://sbs.tamu.edu/info-for/incoming-students/index.html" },
    { title: "Pay the fall bill, or set up installments", category: "enrollment", owner: "parent", from: "committed", due: "2027-08-20", start: "2027-08-01", firm: true, basis: "estimated", detail: "The fall 2027 date isn't posted yet; this is from the last posted fall. Check Howdy in July.", url: "https://sbs.tamu.edu/billing-payments/due-dates/index.html" },
    { title: "Move in", category: "housing", owner: "both", from: "committed", due: "2027-08-17", start: "2027-07-15", basis: "estimated", detail: "Last year move-in ran Aug 18 to 23, with Howdy Week alongside. Classes should begin about Aug 23.", url: "https://reslife.tamu.edu/movein/" },
  ],
  expects: [
    { kind: "merit", title: "University merit scholarships", from: "2027-02-01", to: "2027-02-28", basis: "estimated", note: "A&M says early February for President's Endowed, Lechner, McFadden and similar. Brown Foundation finalists hear by mid-February; Terry nominees hear from the foundation in March.", url: "https://aggie.tamu.edu/paying-for-college/apply-for-scholarships/national-scholars.html" },
    { kind: "aid_offer", title: "Financial aid offer", from: "2027-02-15", to: "2027-03-31", basis: "confirmed", note: "A&M's 2027-28 timeline says offers to new freshmen begin mid-February, in Howdy and by TAMU email. Later if the FAFSA came after Jan 15 or verification is open.", url: `${AID}/financial-aid-important-dates.html` },
    { kind: "other", title: "University Honors decision", from: "2027-03-01", to: "2027-03-31", basis: "confirmed", note: "By the end of March, for those who applied by Dec 15. Alternates can wait past May 1.", url: "https://honors.tamu.edu/resources/faq.html" },
    { kind: "housing", title: "Room assignment", from: "2027-05-01", to: "2027-06-30", basis: "estimated", note: "Roommate groups form around April; assignments start in May.", url: "https://reslife.tamu.edu/housing-application-phases/" },
  ],
};
