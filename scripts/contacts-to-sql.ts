/**
 * Loads researched contacts (JSON arrays matching ContactFindingSchema) into each school's
 * People list, matched by school name within the household:
 *
 *   npx tsx scripts/contacts-to-sql.ts [--dry-run] <household-id> texas.json out-of-state.json | \
 *     ssh do02 'cd / && sudo -u postgres psql -d collegechoice -v ON_ERROR_STOP=1'
 *
 * A contact already there (same email, or same name when there's no email) keeps everything it
 * has and only gains the fields it was missing; contacts learned from emails or added by hand are
 * never overwritten. Unknown school names are reported and skipped.
 */
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { ContactFindingSchema } from "../src/lib/contact-schema";

const dryRun = process.argv.includes("--dry-run");
const [householdId, ...files] = process.argv.slice(2).filter((a) => a !== "--dry-run");
if (!householdId || !files.length) {
  console.error("usage: tsx scripts/contacts-to-sql.ts [--dry-run] <household-id> <file.json>...");
  process.exit(2);
}
const rows = [];
for (const file of files) {
  const list: unknown[] = JSON.parse(readFileSync(file, "utf8"));
  let ok = 0;
  for (const [i, item] of list.entries()) {
    const p = ContactFindingSchema.safeParse(item);
    if (!p.success) {
      console.error(`${file}[${i}] skipped: ${p.error.issues.map((x) => `${x.path.join(".")}: ${x.message}`).join("; ")}`);
      continue;
    }
    const c = p.data;
    rows.push({
      school: c.school.trim(),
      kind: c.kind,
      name: c.name.trim().slice(0, 120),
      title: c.title.slice(0, 160),
      role: c.role,
      email: (c.email ?? "").trim().toLowerCase().slice(0, 200),
      phone: (c.phone ?? "").trim().slice(0, 60),
      url: c.url && /^https?:\/\//.test(c.url) ? c.url : "",
      contact_for: c.contactFor.slice(0, 300),
      notes: c.notes.slice(0, 500),
    });
    ok++;
  }
  console.error(`${file}: ${ok} ok`);
}
const json = JSON.stringify(rows);
let tag: string;
do tag = `$q${randomBytes(4).toString("hex")}$`;
while (json.includes(tag));
const Q = (s: string) => `${tag}${s}${tag}`;

console.log(`\\set ON_ERROR_STOP on
BEGIN;
CREATE TEMP TABLE src ON COMMIT DROP AS
SELECT t.*, s.id AS school_id
FROM jsonb_to_recordset(${Q(json)}::jsonb) AS t(school text, kind text, name text, title text, role text, email text, phone text, url text, contact_for text, notes text)
LEFT JOIN schools s ON s.household_id = ${Q(householdId)} AND lower(s.name) = lower(t.school);
SELECT DISTINCT school AS unknown_school FROM src WHERE school_id IS NULL;
UPDATE contacts c SET
  title = CASE WHEN c.title = '' THEN src.title ELSE c.title END,
  email = CASE WHEN c.email = '' THEN src.email ELSE c.email END,
  phone = CASE WHEN c.phone = '' THEN src.phone ELSE c.phone END,
  url = CASE WHEN c.url = '' THEN src.url ELSE c.url END,
  contact_for = CASE WHEN c.contact_for = '' THEN src.contact_for ELSE c.contact_for END,
  notes = CASE WHEN c.notes = '' THEN src.notes ELSE c.notes END,
  updated_at = now()
FROM src
WHERE src.school_id IS NOT NULL AND c.school_id = src.school_id
  AND ((src.email <> '' AND lower(c.email) = src.email) OR lower(c.name) = lower(src.name));
INSERT INTO contacts (id, household_id, school_id, kind, name, title, role, email, phone, url, contact_for, notes, source)
SELECT gen_random_uuid()::text, ${Q(householdId)}, src.school_id, src.kind, src.name, src.title, src.role, src.email, src.phone, src.url, src.contact_for, src.notes, 'research'
FROM src
WHERE src.school_id IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM contacts c WHERE c.school_id = src.school_id AND ((src.email <> '' AND lower(c.email) = src.email) OR lower(c.name) = lower(src.name))
);
SELECT s.name AS school, count(c.id) AS contacts FROM schools s LEFT JOIN contacts c ON c.school_id = s.id WHERE s.household_id = ${Q(householdId)} GROUP BY s.name ORDER BY s.name;
${dryRun ? "ROLLBACK;" : "COMMIT;"}`);
