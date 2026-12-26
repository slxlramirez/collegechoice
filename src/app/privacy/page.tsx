import Link from "next/link";
import { LEGAL } from "@/lib/legal";
import { LegalPage, who } from "@/components/legal-page";

export const metadata = { title: `Privacy Policy · ${LEGAL.appName}` };

// Written from what the app actually collects and where it goes (see the README's sections on
// email, intake, AI features and backups). Update it, and bump LEGAL.privacyVersion, whenever a
// new kind of data or a new outside service is added. Have a lawyer review before relying on it.
export default function PrivacyPage() {
  const app = LEGAL.appName;
  return (
    <LegalPage title="Privacy Policy" version={LEGAL.privacyVersion}>
      <p>
        This explains what {app} collects, why, who else handles it, and what you can ask us to do with it. {app} is run by {who.operator()}.
        Questions or requests: {who.contact()}.
      </p>

      <h2>The short version</h2>
      <ul>
        <li>We collect what your family puts in the app, and use it only to run the app for your family.</li>
        <li>We don&apos;t sell it, show ads, or use tracking or analytics tools.</li>
        <li>
          A few outside services handle it for us: hosting, email, and AI from Anthropic. AI features you start yourself tell you what they
          send before you use them.
        </li>
        <li>You can ask us for a copy of your family&apos;s information, or to delete it.</li>
      </ul>

      <h2>What we collect</h2>
      <ul>
        <li>
          <strong>Accounts:</strong> names, email addresses, whether each person is a parent or the student, your theme settings, and the
          invite code a new family started with.
        </li>
        <li>
          <strong>The student&apos;s profile:</strong> high school, city and county, graduation year, grades, class rank and test scores,
          courses, activities, honors, intended majors, goals and short answers about themselves, the student&apos;s loan plan, and any resume they
          or a parent upload. Optional answers that unlock scholarships: race and ethnicity, heritage, languages, citizenship or immigration
          status, first-generation status, military family, disability, chronic illness or learning difference, foster care, scouting, faith
          and other affiliations. Every one of these can be skipped, and parents can see the student&apos;s answers.
        </li>
        <li>
          <strong>The family profile (parents only):</strong> the first-sign-in questions (how paying for college feels, income band, kids in
          college, whether money is tighter than your tax return shows, aid preference and your goals), what you plan to pay, 529 and other college savings,
          Parent PLUS plans, household details (such as kids in college and years in Texas), employers, affiliations, the colleges you attended,
          and notes.
        </li>
        <li>
          <strong>Your college search:</strong> schools, aid offers and award amounts, scholarships and their status, to-dos, contacts at
          schools, notes, and a history of changes.
        </li>
        <li>
          <strong>Emails and documents you send us:</strong> school emails you forward or paste, with their attachments.
        </li>
        <li>
          <strong>Aid packets and documents (parents only):</strong> letters you write, and documents you upload for a financial aid appeal or
          a scholarship, such as tax returns, W-2s, medical letters and insurance statements. These can include sensitive information, such
          as health, disability, caregiving or income history. Students can&apos;t see them. Black out Social Security and bank account
          numbers before you upload; the app reminds you but can&apos;t check. We also keep a list of who opened or deleted each document,
          which you can see.
        </li>
        <li>
          <strong>Plan guide conversations:</strong> everything typed to the plan guide and its replies, and what each reply changed in the
          game plan.
        </li>
        <li>
          <strong>AI answers you ask for:</strong> what was sent, what came back, and what it cost.
        </li>
        <li>
          <strong>Technical:</strong> a sign-in cookie that keeps you signed in for up to 30 days, the one-time sign-in links we email you, and
          ordinary server logs. When you agree to these documents we record the date and time, the versions, your IP address and your
          browser, as proof of that agreement.
        </li>
      </ul>

      <h2>Who in your family sees what</h2>
      <ul>
        <li>Parents see everything in the family&apos;s account, including the student&apos;s conversations with the plan guide.</li>
        <li>
          The student sees their own profile and the shared college search. The student doesn&apos;t see the family profile, Finances, or the
          special-circumstances packet. Family money appears in the student&apos;s numbers only if a parent turns on sharing, and then only as
          one combined yearly amount.
        </li>
        <li>
          The student doesn&apos;t see a parent&apos;s conversations with the plan guide. What either of them saves to the game plan is shown to the
          whole family, and emailed to them in a recap that each person can turn off.
        </li>
      </ul>

      <h2>How we use it</h2>
      <p>
        Only to run the app for your family: to show and calculate your numbers, match scholarships, read the emails and documents you send,
        send you sign-in links, reminders about your to-dos and recaps of changes to the game plan, prepare estimates and plans you ask for, keep the app secure, and fix problems. We don&apos;t sell or rent it,
        and we don&apos;t use it for advertising.
      </p>

      <h2>Outside services that handle it for us</h2>
      <ul>
        <li>
          <strong>DigitalOcean</strong> hosts the app and its database, including nightly backups.
        </li>
        <li>
          <strong>SendGrid (Twilio)</strong> sends our emails (such as sign-in links) and receives the school emails you forward to our intake
          address.
        </li>
        <li>
          <strong>Anthropic</strong> provides the AI (Claude) behind these features, which send it the information listed:
          <ul>
            <li>Reading forwarded or pasted school emails and their attachments, to turn them into updates.</li>
            <li>Reading an uploaded resume to fill in the student&apos;s profile, and writing a short read of the profile.</li>
            <li>Matching scholarships to the student&apos;s profile and the family&apos;s answers.</li>
            <li>
              Reading your special-circumstances story and the documents you chose to have read, to build your case, letter and plan. Never a
              document marked &ldquo;Packets only&rdquo;, or the letters you write under Packets.
            </li>
            <li>
              The plan guide: the conversation, first names, the student&apos;s intended majors, career goal and what they want in a college,
              and the game plan (schools and their status, costs and aid, to-dos and notes). Never Finances, the family profile or a
              special-circumstances packet. It can search your schools&apos; websites and the official aid sites.
            </li>
            <li>
              &ldquo;Ask AI&rdquo; on the What-if page: the scenario on that page (school costs and aid, slider values and results, intended
              majors), never names or emails. It lists what it sends before you ask.
            </li>
          </ul>
          We also use Claude ourselves to research schools and scholarships and to prepare the aid outlook and appeal plans from your
          family&apos;s information. Anthropic processes this under its commercial terms for API customers, which don&apos;t allow it to
          train its models on this information.
        </li>
        <li>
          <strong>Wikidata and school websites</strong> are looked up by school name to fill in facts, locations and logos. Only the school
          name is sent; no information about your family.
        </li>
      </ul>
      <p>These services may only use the information to provide their service to us.</p>

      <h2>How long we keep it</h2>
      <ul>
        <li>For as long as your family uses the app, except uploaded aid documents.</li>
        <li>
          <strong>Aid documents</strong> are deleted a year after you upload them, unless you choose another date or to keep them. We email
          you about two weeks before. You can delete one, or all of them, at any time. Documents uploaded before December 25, 2026 have no
          date until you set one. The packets you download are put together on the spot and we don&apos;t keep a copy.
        </li>
        <li>
          When you ask us to delete your family&apos;s information, we delete it from the app within 30 days. Copies in backups disappear as
          backups roll off, within 14 days after that.
        </li>
        <li>We keep the record that you agreed to these documents for as long as we may need it to show that you did.</li>
      </ul>

      <h2>Your choices</h2>
      <ul>
        <li>Most information can be seen and changed in the app.</li>
        <li>
          Email {who.email()} to get a copy of your family&apos;s information, correct something you can&apos;t change yourself, or delete
          your family&apos;s account. A parent can ask for anything in the family&apos;s account, including the student&apos;s information.
        </li>
        <li>You can sign out at any time; the sign-in cookie is removed when you do.</li>
      </ul>

      <h2>Students and children</h2>
      <p>
        The app is meant for high-school students using it with their parents or guardians. A parent or guardian invites the student and
        agrees for them if they&apos;re under 18. It isn&apos;t meant for children under 13, and we don&apos;t knowingly collect their
        information.
      </p>

      <h2>Security</h2>
      <p>
        The app uses encrypted connections (HTTPS), one-time sign-in links instead of passwords, and stores sign-in sessions only in hashed
        form. Aid documents are also encrypted, with a key kept apart from the database and its backups. The operator, who runs the server,
        could still open them. Only the operator can reach the server and database. No system is perfectly secure. If we learn of a breach affecting your
        information, we&apos;ll tell you.
      </p>

      <h2>Changes</h2>
      <p>
        When this policy changes in a way that matters, we&apos;ll post the new version here with a new version date, and you&apos;ll be asked
        to agree to it before you keep using the app. See also the <Link href="/terms" className="underline">Terms of Use</Link>.
      </p>
    </LegalPage>
  );
}
