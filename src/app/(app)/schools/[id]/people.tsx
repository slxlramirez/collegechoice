import type { Contact } from "@/db/schema";
import { AddContactForm } from "./contact-form";
import { removeContact } from "../actions";

// Who's who at one school, grouped by what you'd contact them for. People learned from emails and
// the San Antonio admissions counselor come first: they're the relationships that matter.

const GROUPS: { roles: string[]; title: string; icon: string; blurb: string }[] = [
  { roles: ["admissions_counselor"], title: "Your admissions counselor", icon: "🤝", blurb: "Reads applications from your area. Ask about the offer, merit reconsideration, visits." },
  { roles: ["admissions", "leadership"], title: "Admissions", icon: "🎓", blurb: "Offer of admission, deposits, deadlines." },
  { roles: ["financial_aid", "scholarships"], title: "Money", icon: "💰", blurb: "Aid offers, scholarships, appeals, FAFSA/CSS questions." },
  { roles: ["department", "honors"], title: "Engineering & honors", icon: "🛠️", blurb: "Majors, advising, honors programs, research." },
  { roles: ["housing", "billing", "other"], title: "Everything else", icon: "🏠", blurb: "Housing, bills, the rest." },
];

function initials(name: string) {
  return name
    .replace(/^(dr|mr|ms|mrs)\.?\s+/i, "")
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}

function heard(d: Date | null) {
  if (!d) return null;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/Chicago" });
}

function ContactRow({ c }: { c: Contact }) {
  const person = c.kind === "person";
  return (
    <li className="flex gap-3 py-3">
      <span
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
          person ? (c.source === "email" ? "bg-brand text-brand-ink" : "bg-accent-soft text-accent") : "bg-paper text-muted"
        }`}
        aria-hidden
      >
        {person ? initials(c.name) : "🏛"}
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-medium leading-snug">
          {c.name}
          {c.source === "email" && (
            <span className="ml-2 rounded-full bg-good-soft px-2 py-0.5 align-middle text-[11px] font-medium text-good">
              wrote to us{c.lastHeardAt ? ` ${heard(c.lastHeardAt)}` : ""}
            </span>
          )}
          {c.source === "manual" && <span className="ml-2 rounded-full bg-paper px-2 py-0.5 align-middle text-[11px] text-muted">added by you</span>}
        </p>
        {c.title && <p className="text-xs text-muted">{c.title}</p>}
        {c.contactFor && <p className="mt-0.5 text-sm text-muted">{c.contactFor}</p>}
        <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {c.email && (
            <a href={`mailto:${c.email}`} className="text-brand hover:underline">
              ✉ {c.email}
            </a>
          )}
          {c.phone && (
            <a href={`tel:${c.phone.replace(/[^\d+]/g, "")}`} className="text-brand hover:underline">
              ☎ {c.phone}
            </a>
          )}
          {c.url && /^https?:\/\//.test(c.url) && (
            <a href={c.url} target="_blank" rel="noopener noreferrer" className="text-muted hover:text-brand">
              Page ↗
            </a>
          )}
        </p>
        {c.notes && <p className="mt-1 text-xs text-muted">{c.notes}</p>}
      </div>
      {c.source === "manual" && (
        <form action={removeContact}>
          <input type="hidden" name="contactId" value={c.id} />
          <button type="submit" className="text-xs text-muted hover:text-danger" aria-label={`Remove ${c.name}`}>
            ✕
          </button>
        </form>
      )}
    </li>
  );
}

export function People({ schoolId, contacts }: { schoolId: string; contacts: Contact[] }) {
  const rank = (c: Contact) => (c.kind === "person" ? 0 : 1) + (c.source === "email" ? -1 : 0);
  return (
    <div className="space-y-4">
      {contacts.length === 0 ? (
        <p className="text-sm text-muted">No one yet. People who write to you get added from forwarded emails; offices come from research.</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {GROUPS.map((g) => {
            const list = contacts.filter((c) => g.roles.includes(c.role)).sort((a, b) => rank(a) - rank(b));
            if (!list.length) return null;
            const highlight = g.roles.includes("admissions_counselor");
            return (
              <div key={g.title} className={`rounded-xl border p-4 ${highlight ? "border-brand/50 bg-brand/5 md:col-span-2" : "border-line"}`}>
                <p className="flex items-center gap-2 text-sm font-semibold">
                  <span aria-hidden>{g.icon}</span>
                  {g.title}
                </p>
                <p className="text-xs text-muted">{g.blurb}</p>
                <ul className="divide-y divide-line">
                  {list.map((c) => (
                    <ContactRow key={c.id} c={c} />
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}
      <details className="rounded-xl border border-dashed border-line px-4 py-3">
        <summary className="cursor-pointer text-sm font-medium text-brand">+ Add someone you met or talked to</summary>
        <div className="mt-3">
          <AddContactForm schoolId={schoolId} />
        </div>
      </details>
    </div>
  );
}
