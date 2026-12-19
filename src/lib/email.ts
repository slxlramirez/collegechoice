import "server-only";
import nodemailer from "nodemailer";

type Mail = {
  to: string;
  subject: string;
  text: string;
  html: string;
  /** Message-ID of the email this answers, so mail apps show it in the same thread */
  inReplyTo?: string;
  references?: string;
};

export type SendResult = { devLink?: string };

/**
 * Sends mail through SMTP_URL (e.g. smtps://user:pass@smtp.resend.com:465).
 * Without SMTP_URL in development, the link is printed to the server console
 * and returned so the page can show it. In production SMTP_URL is required.
 */
export async function sendMail(mail: Mail, link: string): Promise<SendResult> {
  const smtp = process.env.SMTP_URL;
  if (!smtp) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("SMTP_URL is not configured; cannot send sign-in email.");
    }
    console.log(`\n[dev email] to=${mail.to} subject="${mail.subject}"\n  ${link}\n`);
    return { devLink: link };
  }
  const transport = nodemailer.createTransport(smtp);
  await transport.sendMail({
    from: process.env.EMAIL_FROM ?? "Keep Your Kidneys <no-reply@keepyourkidneys.com>",
    // SendGrid reads this header and drops it. Click tracking would rewrite every link (sign-in
    // links too) through SendGrid's own address, and open tracking adds a pixel: both off.
    headers: { "X-SMTPAPI": JSON.stringify({ filters: { clicktrack: { settings: { enable: 0 } }, opentrack: { settings: { enable: 0 } } } }) },
    ...mail,
  });
  return {};
}

function layout(heading: string, body: string, link: string, cta: string, footer: string): string {
  return layoutBlocks(heading, `<p style="margin:0 0 24px;line-height:1.5">${body}</p>`, link, cta, footer);
}

/** layout() with a body of its own blocks (paragraphs, lists) instead of one paragraph. */
function layoutBlocks(heading: string, blocks: string, link: string, cta: string, footer: string): string {
  return `<!doctype html><html><body style="margin:0;background:#faf5ef;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#26182a">
<div style="max-width:480px;margin:40px auto;background:#fff;border-radius:16px;padding:32px;border:1px solid #ebe0d8">
<p style="margin:0 0 12px;font-family:Georgia,'Times New Roman',serif;font-size:18px;font-weight:700;letter-spacing:-.01em;color:#26182a">keep your <span style="color:#b4326c">kidneys</span></p>
<h1 style="margin:0 0 16px;font-size:22px">${heading}</h1>
${blocks}
<a href="${link}" style="display:inline-block;background:#4a1d45;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600">${cta}</a>
<p style="margin:24px 0 0;font-size:13px;color:#6b5c6b;line-height:1.5">${footer}</p>
</div></body></html>`;
}

export function signInEmail(to: string, link: string, minutes: number): Mail {
  return {
    to,
    subject: "Your Keep Your Kidneys sign-in link",
    text: `Sign in to Keep Your Kidneys:\n\n${link}\n\nThis link works once and expires in ${minutes} minutes. If you didn't ask for it, ignore this email.`,
    html: layout(
      "Sign in",
      "Tap the button to sign in. No password needed.",
      link,
      "Sign in",
      `This link works once and expires in ${minutes} minutes. If you didn't ask for it, you can ignore this email.`,
    ),
  };
}

/** A new family's first link, from /start with an invite code. */
export function startEmail(to: string, link: string, minutes: number): Mail {
  return {
    to,
    subject: "Your Keep Your Kidneys workspace is ready to start",
    text: `Tap to start your family's Keep Your Kidneys workspace:\n\n${link}\n\nThis link works once and expires in ${minutes} minutes. If you didn't ask for it, ignore this email and nothing happens.`,
    html: layout(
      "Let's get started",
      "Tap the button to start your family's workspace. No password, ever. Next time, just sign in with this email.",
      link,
      "Start my workspace",
      `This link works once and expires in ${minutes} minutes. If you didn't ask for it, ignore this email and nothing happens.`,
    ),
  };
}

export function inviteEmail(to: string, inviterName: string, householdName: string, link: string, days: number): Mail {
  return {
    to,
    subject: `${inviterName} invited you to Keep Your Kidneys`,
    text: `${inviterName} invited you to join "${householdName}" on Keep Your Kidneys, where your family is choosing a college and working out how to pay for it.\n\nAccept the invite:\n\n${link}\n\nThis link expires in ${days} days.`,
    html: layout(
      "You're invited",
      `${escapeHtml(inviterName)} invited you to join <strong>${escapeHtml(householdName)}</strong> on Keep Your Kidneys, where your family is choosing a college and working out how to pay for it.`,
      link,
      "Accept invite",
      `This link works once and expires in ${days} days. After that you can sign in any time with your email.`,
    ),
  };
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/** "Something didn't work" note about an intake email, to the family member who sent it. */
export function intakeNoticeEmail(to: string, aboutSubject: string, problems: string[], inboxLink: string): Mail {
  const list = problems.map((p) => `- ${p}`).join("\n");
  return {
    to,
    subject: `Keep Your Kidneys: a problem with "${aboutSubject || "your email"}"`,
    text: `About the email you sent to Keep Your Kidneys ("${aboutSubject || "no subject"}"):\n\n${list}\n\nYou can see it, paste it again or attach the PDF on the Inbox page:\n${inboxLink}`,
    html: layout(
      "Something didn't work",
      `About the email you sent ("${escapeHtml(aboutSubject || "no subject")}"):<ul style="margin:12px 0 0;padding-left:20px">${problems.map((p) => `<li style="margin:4px 0">${escapeHtml(p)}</li>`).join("")}</ul>`,
      inboxLink,
      "Open the Inbox",
      "You can paste the email or attach the PDF there instead. Replies to this email aren't read.",
    ),
  };
}

export type ReminderLine = {
  title: string;
  school: string; // "" when the to-do isn't about one school
  due: string; // "Sat, Feb 1"
  when: string; // "due tomorrow", "3 days overdue"
  days: number; // until the due date; negative when overdue
  together: boolean; // owner "both": the student and the parents do it together
};

const cap = (s: string) => s.replace(/^./, (c) => c.toUpperCase());

/**
 * One reminder email listing the to-dos that reached a step today (src/lib/reminders.ts). The student
 * hears from two weeks out; parents from three days out, about the student's to-dos not checked off.
 * `lines` come most urgent first.
 */
export function reminderEmail(o: {
  to: string;
  role: "student" | "parent";
  name: string; // the recipient's first name, may be ""
  studentName: string; // the student's first name; "" if unknown or more than one student
  hasStudent: boolean;
  planLink: string;
  lines: ReminderLine[];
}): Mail {
  const first = o.lines[0];
  const more = o.lines.length > 1 ? ` (+${o.lines.length - 1} more)` : "";
  const forParent = o.role === "parent" && o.hasStudent;
  const student = o.studentName || "your student";

  const subject = forParent ? `${cap(student)}'s plan: ${first.when}, ${first.title}${more}` : `${cap(first.when)}: ${first.title}${more}`;
  const heading = first.days < 0 ? "Overdue on the plan" : first.days <= 3 ? "Due soon" : "Coming up";
  const intro = forParent
    ? `These are on ${student}'s plan and not checked off yet. ${cap(student)} got a reminder too.`
    : `${o.name ? `Hi ${o.name}, these` : "These"} are on your plan and not checked off yet.`;
  const footer = forParent
    ? `You hear about ${student}'s to-dos from three days before they're due until they're checked off, or two weeks past due. ${cap(student)} gets reminders from two weeks out. Replies to this email aren't read.`
    : o.role === "student"
      ? "Check a to-do off on your plan when it's done and its reminders stop. They come two weeks and one week before it's due, then three days, one day and the day itself, when your parents get them too. Replies to this email aren't read."
      : "Check a to-do off on the plan when it's done and its reminders stop. Replies to this email aren't read.";
  const meta = (l: ReminderLine) => [l.school, `${l.when} (${l.due})`, l.together ? "together" : ""].filter(Boolean).join(" · ");
  const items = o.lines
    .map(
      (l) =>
        `<li style="margin:8px 0"><strong>${escapeHtml(l.title)}</strong><br><span style="font-size:14px;color:${l.days < 0 ? "#b3261e" : "#6b5c6b"}">${escapeHtml(meta(l))}</span></li>`,
    )
    .join("");

  return {
    to: o.to,
    subject,
    text: `${intro}\n\n${o.lines.map((l) => `- ${l.title}\n  ${meta(l)}`).join("\n")}\n\nOpen the plan: ${o.planLink}\n\n${footer}`,
    html: layout(
      heading,
      `${escapeHtml(intro)}<ul style="margin:12px 0 0;padding-left:20px">${items}</ul>`,
      o.planLink,
      forParent ? "See the plan" : "Open your plan",
      escapeHtml(footer),
    ),
  };
}

export type NoticeLine = {
  name: string;
  link: string; // the row on the board
  meta: string; // "Up to $10,000 · due Dec 31, in 15 days · needs an essay"
};

/**
 * Someone in the family put scholarships on the board (src/lib/scholarship-notices.ts). Goes to
 * everyone else in the family who has scholarship emails on, worded for who they are: the student
 * hears it as theirs to do, a parent hears who's going for it and when the reminders reach them.
 */
export function scholarshipNoticeEmail(o: {
  to: string;
  role: "student" | "parent";
  name: string; // the recipient's first name, may be ""
  actor: string; // who added them, first name ("" if unknown)
  actorIsStudent: boolean;
  studentName: string; // the student's first name; "" if unknown or more than one student
  studentToo: boolean; // a parent's email: the student got one as well
  boardLink: string;
  lines: NoticeLine[];
}): Mail {
  const one = o.lines.length === 1;
  const first = o.lines[0];
  const actor = o.actor || "Someone in your family";
  const student = o.studentName || "your student";
  const what = one ? `the ${first.name}` : `${o.lines.length} scholarships`;

  let subject: string;
  let intro: string;
  if (o.role === "student") {
    subject = one ? `${actor} added a scholarship for you: ${first.name}` : `${actor} added ${o.lines.length} scholarships for you to go for`;
    intro = `${o.name ? `Hi ${o.name}, ${actor}` : actor} put ${one ? "this one" : "these"} on your scholarship board.`;
  } else if (o.actorIsStudent) {
    subject = one ? `${actor} is going for the ${first.name}` : `${actor} is going for ${o.lines.length} new scholarships`;
    intro = `${actor} put ${one ? "this one" : "these"} on the scholarship board.`;
  } else {
    subject = `${actor} added ${what} to ${o.studentName ? `${student}'s` : "the"} board`;
    intro = `${actor} put ${one ? "this one" : "these"} on ${o.studentName ? `${student}'s` : "the"} scholarship board.${o.studentToo ? ` ${cap(student)} got an email about it too.` : ""}`;
  }
  const plan =
    o.role === "student"
      ? `${one ? "It's" : "Each one is"} on your game plan as an "Apply" to-do with its deadline. Reminders start two weeks before it's due, and your parents hear about it from three days out.`
      : `${one ? "It's" : "Each one is"} on the game plan as an "Apply" to-do. ${cap(student)} gets reminders from two weeks before ${one ? "it's" : "each one's"} due; you hear about ${one ? "it" : "them"} from three days out if ${one ? "it isn't" : "they aren't"} checked off.`;
  const footer = "You get this when someone in the family adds a scholarship to the board. Turn it off on your Profile page. Replies to this email aren't read.";
  const items = o.lines
    .map(
      (l) =>
        `<li style="margin:8px 0"><a href="${l.link}" style="color:#26182a;font-weight:600">${escapeHtml(l.name)}</a>${l.meta ? `<br><span style="font-size:14px;color:#6b5c6b">${escapeHtml(l.meta)}</span>` : ""}</li>`,
    )
    .join("");
  const link = one ? first.link : o.boardLink;

  return {
    to: o.to,
    subject,
    text: `${intro}\n\n${o.lines.map((l) => `- ${l.name}${l.meta ? `\n  ${l.meta}` : ""}`).join("\n")}\n\n${plan}\n\nSee the board: ${link}\n\n${footer}`,
    html: layoutBlocks(
      one ? "New on the scholarship board" : `${o.lines.length} new on the scholarship board`,
      `<p style="margin:0 0 12px;line-height:1.5">${escapeHtml(intro)}</p><ul style="margin:0 0 16px;padding-left:20px">${items}</ul><p style="margin:0 0 24px;line-height:1.5">${escapeHtml(plan)}</p>`,
      link,
      "See the board",
      escapeHtml(footer),
    ),
  };
}

/**
 * The reply to an emailed school email once it's been read: what changed, what was already on file
 * and so not added again, and which new to-dos have no date (those get no reminders). Threads
 * under the forwarded email when its Message-ID is known.
 */
export function intakeDoneEmail(o: {
  to: string;
  aboutSubject: string;
  messageId: string;
  summary: string;
  applied: string[];
  already: string[];
  undated: number;
  itemLink: string;
}): Mail {
  const n = o.applied.length;
  const heading = n ? `Done: ${n} update${n > 1 ? "s" : ""}` : o.already.length ? "Already on file" : "Nothing to update";
  const about = o.aboutSubject || "your email";
  const subject = /^re:/i.test(about) ? about : `Re: ${about}`;
  const undated = o.undated
    ? `${o.undated === 1 ? "A new to-do has" : `${o.undated} new to-dos have`} no due date, so no reminders go out for ${o.undated === 1 ? "it" : "them"}. Add a date on the plan.`
    : "";
  const sections: { title: string; lines: string[] }[] = [
    { title: "What changed", lines: o.applied },
    { title: n ? "Already on file, not added again" : "", lines: o.already },
  ].filter((x) => x.lines.length);
  const footer = "Something wrong? Open it in the Inbox and use \u201cSomething off? Teach it\u201d, or fix it on the school page. Replies to this email aren't read.";

  const html = [
    o.summary ? `<p style="margin:0 0 16px;line-height:1.5">${escapeHtml(o.summary)}</p>` : "",
    ...sections.map(
      (x) =>
        `${x.title ? `<p style="margin:16px 0 4px;font-weight:600">${escapeHtml(x.title)}</p>` : ""}<ul style="margin:0;padding-left:20px">${x.lines
          .map((l) => `<li style="margin:6px 0;line-height:1.4">${escapeHtml(l)}</li>`)
          .join("")}</ul>`,
    ),
    undated ? `<p style="margin:16px 0 0;line-height:1.5;color:#b3261e">${escapeHtml(undated)}</p>` : "",
  ].join("");
  const text = [
    o.summary,
    ...sections.map((x) => `${x.title ? `${x.title}:\n` : ""}${x.lines.map((l) => `- ${l}`).join("\n")}`),
    undated,
    `See it in the Inbox: ${o.itemLink}`,
    footer,
  ]
    .filter(Boolean)
    .join("\n\n");

  return {
    to: o.to,
    subject,
    text,
    html: layoutBlocks(heading, `<div style="margin:0 0 24px">${html}</div>`, o.itemLink, "See it in the Inbox", escapeHtml(footer)),
    ...(o.messageId ? { inReplyTo: o.messageId, references: o.messageId } : {}),
  };
}
