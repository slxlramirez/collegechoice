import Link from "next/link";
import { LEGAL } from "@/lib/legal";
import { LegalPage, who } from "@/components/legal-page";

export const metadata = { title: `Terms of Use · ${LEGAL.appName}` };

// Plain-language terms written from what the app does. Have a lawyer review before relying on them.
export default function TermsPage() {
  const app = LEGAL.appName;
  return (
    <LegalPage title="Terms of Use" version={LEGAL.termsVersion}>
      <p>
        {app} (&ldquo;the app&rdquo;) is run by {who.operator()} (&ldquo;we&rdquo;). These terms are an agreement between us and each person
        who uses the app. Please read them with our <Link href="/privacy" className="underline">Privacy Policy</Link>. You&apos;ll be asked to
        agree before you use the app, and again whenever these terms or the Privacy Policy change.
      </p>

      <h2>1. Who can use the app</h2>
      <ul>
        <li>The app is for families planning and paying for college: parents or legal guardians, and the student they invite.</li>
        <li>
          A parent or legal guardian sets up the family and invites the student. If the student is under 18, the parent or guardian agrees to
          these terms for the student, is responsible for the student&apos;s use of the app, and confirms they may share the student&apos;s
          information with us.
        </li>
        <li>The app isn&apos;t for children under 13.</li>
      </ul>

      <h2>2. What the app is, and what it isn&apos;t</h2>
      <ul>
        <li>
          The app helps a family organize a college search and estimate costs: schools, aid offers, scholarships, deadlines, loans and what
          paying them back might look like.
        </li>
        <li>
          <strong>
            It is not financial, investment, legal, tax or admissions advice, and we are not a lender, broker, financial advisor or school.
          </strong>{" "}
          Its numbers are estimates built from public rules and data (for example federal loan limits and rates, and College Scorecard
          earnings) and from what you enter. They can be incomplete, out of date or wrong. Before you borrow, accept an offer or make any
          decision, confirm the details with the school&apos;s financial aid office, your lender or a licensed professional.
        </li>
        <li>
          We aren&apos;t affiliated with, or endorsed by, any college, the U.S. Department of Education, College Scorecard, or the companies
          whose services the app uses.
        </li>
      </ul>

      <h2>3. Your account</h2>
      <ul>
        <li>You sign in with a link sent to your email. Keep access to that email secure: anyone who can read it can sign in as you.</li>
        <li>Give accurate information, and only share documents and information you have the right to share.</li>
        <li>Tell us right away if you think someone else has signed in to your account.</li>
      </ul>

      <h2>4. Using the app fairly</h2>
      <p>Don&apos;t use the app to break the law, to try to see another family&apos;s information, to disrupt or overload it, or to copy it with automated tools.</p>

      <h2>5. AI features</h2>
      <ul>
        <li>
          Some features use AI from Anthropic to read emails and documents you send us, read your profile, and write estimates and ideas.
          The <Link href="/privacy" className="underline">Privacy Policy</Link> lists what each one sends. Features that you start yourself,
          like &ldquo;Ask AI&rdquo;, tell you what they send and roughly what they cost before you use them.
        </li>
        <li>AI output can be wrong or incomplete. Treat it as ideas to check, not advice.</li>
        <li>We may limit how often AI features can be used (for example once a week) to control cost.</li>
      </ul>

      <h2>6. Your information</h2>
      <p>
        What you put in the app stays yours. You let us store and process it only to run the app for your family, as described in the
        Privacy Policy. We don&apos;t sell it.
      </p>

      <h2>7. Price</h2>
      <p>
        The app is free to use today. If we add paid features (for example credits for AI answers), we&apos;ll show the price and terms before
        you pay, and nothing you use now will start costing money without your agreement.
      </p>

      <h2>8. Ending</h2>
      <ul>
        <li>You can stop using the app at any time and ask us to delete your family&apos;s information (see the Privacy Policy).</li>
        <li>We may suspend an account that breaks these terms.</li>
        <li>If we shut the app down, we&apos;ll give notice and a chance to ask for a copy of your family&apos;s information first.</li>
      </ul>

      <h2>9. No warranty</h2>
      <p>
        The app is provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo;. To the fullest extent the law allows, we make no promises
        that it will be accurate, complete, available or error-free, or that it fits any particular purpose.
      </p>

      <h2>10. Limits on our liability</h2>
      <p>
        To the fullest extent the law allows, we aren&apos;t liable for indirect, incidental, special or consequential losses, or for decisions
        you make based on the app&apos;s estimates or AI output, including decisions to borrow. Our total liability for any claim about the
        app is limited to the amount you paid us for it in the 12 months before the claim. Some places don&apos;t allow these limits, so they
        may not all apply to you.
      </p>

      <h2>11. Changes</h2>
      <p>
        We may update these terms. When we do, we&apos;ll post the new version here with a new version date, and you&apos;ll be asked to agree
        to it before you keep using the app.
      </p>

      <h2>12. Law</h2>
      <p>These terms are governed by the laws of the State of {who.state()}, without regard to its conflict-of-laws rules.</p>

      <h2>13. Contact</h2>
      <p>Questions about these terms: {who.contact()}.</p>
    </LegalPage>
  );
}
