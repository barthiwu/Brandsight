import Link from "next/link";
import { ContactLine, LegalLayout, P, Section, UL } from "@/components/legal/LegalLayout";
import { LEGAL } from "@/lib/legal/config";

export const metadata = { title: "Privacy Policy" };

export default function PrivacyPage() {
  return (
    <LegalLayout
      title="Privacy Policy"
      intro={`This policy explains what ${LEGAL.product} collects, why, who sees it, and the control you have over it. ${LEGAL.product} is operated by ${LEGAL.operator}, a business of ${LEGAL.company}, in ${LEGAL.city}, ${LEGAL.country}. We aim to follow the Nigeria Data Protection Act 2023.`}
    >
      <Section title="1. What we collect">
        <UL>
          <li>
            <strong>Your account.</strong> Your name and email address. If you sign in with Google, we receive your name and email from Google. If you use a
            password, it is handled by our sign-in provider and stored only in scrambled (hashed) form; we never see it.
          </li>
          <li>
            <strong>What you tell us about your business.</strong> Brand and business details, your audience, goals and marketing answers, your website
            address, your social media handles, and the competitors you list with any notes you add.
          </li>
          <li>
            <strong>Files you upload.</strong> Images and PDFs such as logos, graphics and screenshots of social profiles. Videos are not uploaded: your
            browser takes still frames from the video, and only those images are sent to us.
          </li>
          <li>
            <strong>Public information we look at for your audit.</strong> The public pages of the website and social profiles you list (yours and your
            competitors’), and, when a profile cannot be opened, the public search listing for that username.
          </li>
          <li>
            <strong>Your results.</strong> Scores, findings, recommendations, action plans and the reports built from them, plus a share link if you
            switch sharing on.
          </li>
          <li>
            <strong>Contact requests.</strong> If you fill in a “talk to us” form: your name, email, optional phone number and business name, and whether
            you agreed to be contacted.
          </li>
          <li>
            <strong>Technical and usage data.</strong> Like most online services, our hosting and security tools process technical data such as your IP
            address and browser type. We also record how many audits you run, and an estimate of the AI usage each audit needed, to enforce fair-use limits
            and control costs.
          </li>
        </UL>
      </Section>

      <Section title="2. How we use it">
        <UL>
          <li>To run your audits and show you your results, reports and history.</li>
          <li>To keep the service secure, prevent abuse and bots, and apply usage limits.</li>
          <li>To send account emails, such as confirming your address or resetting a password.</li>
          <li>To fix problems and keep the service reliable, including alerting our team when an audit fails.</li>
          <li>
            To contact you about {LEGAL.operator}’s marketing services <strong>only</strong> if you ticked the box in a form to say we may. You can
            withdraw that consent at any time.
          </li>
          <li>To meet legal obligations.</li>
        </UL>
        <P>We do not sell your personal data, and we do not use it for advertising.</P>
      </Section>

      <Section title="3. AI processing">
        <P>
          To produce an audit, we send the information and files relevant to it (your answers, text from public pages, and your images) to OpenAI, whose
          models write the analysis. OpenAI states that data sent through its API is not used to train its models unless the customer opts in, and we have
          not opted in. OpenAI may keep API requests in abuse-monitoring logs for up to 30 days under its own policy. For username lookups, OpenAI’s web
          search tool is used to read public listings.
        </P>
        <P>
          Audits are produced automatically and can be wrong or incomplete. They are a directional health-check, not a decision that has legal or similar
          effect on you.
        </P>
      </Section>

      <Section title="4. Who else sees your data">
        <P>We use trusted service providers to run BrandSight, and they process data on our behalf:</P>
        <UL>
          <li>Supabase: our database, sign-in and private file storage.</li>
          <li>Render: hosting for the application.</li>
          <li>OpenAI: the AI analysis and web search described above.</li>
          <li>Google: sign-in, if you choose “Continue with Google”.</li>
          <li>Cloudflare: the Turnstile check on the sign-up form that tells people from bots.</li>
          <li>An email provider: account emails and internal alerts (for example when a request to be contacted arrives).</li>
        </UL>
        <P>
          The {LEGAL.operator} team can see the contact details you submit through a “talk to us” form. If you turn on a share link for a report,{" "}
          <strong>anyone who has the link can read that report</strong>; you can switch the link off at any time. We may also disclose information where
          the law requires it.
        </P>
      </Section>

      <Section title="5. Other people’s information">
        <P>
          Competitor information in an audit comes from public pages and from screenshots you choose to upload. Please do not upload private information
          about other people, such as private messages or non-public profiles.
        </P>
      </Section>

      <Section title="6. Where your data is processed">
        <P>
          Our providers run their services in data centres that may be outside {LEGAL.country}. By using {LEGAL.product} you understand that your data may
          be transferred and processed there, and we choose providers that apply recognised security standards.
        </P>
      </Section>

      <Section title="7. How long we keep it">
        <UL>
          <li>We keep your data while your account is open.</li>
          <li>
            You can delete an audit or a brand yourself, which also removes its uploaded files. <strong>Deleting your account</strong> (Settings) removes
            your profile, brands, audits, results, uploaded files and any contact requests you submitted.
          </li>
          <li>
            Our providers may keep backups or logs for a short period after deletion, after which they are overwritten or removed. Technical records used for
            rate limiting are short-lived.
          </li>
        </UL>
      </Section>

      <Section title="8. Your rights">
        <P>
          Under the Nigeria Data Protection Act you can ask to see the personal data we hold about you, have it corrected or deleted, object to or restrict
          how we use it, receive a copy, and withdraw consent you have given. Much of this you can do yourself in the app (edit your details, delete audits
          or your whole account). For anything else, contact us below. If you are unhappy with how we handled your data, you can complain to the Nigeria Data
          Protection Commission.
        </P>
      </Section>

      <Section title="9. Cookies and browser storage">
        <P>
          We use only what is needed to run the service: cookies that keep you signed in, the Cloudflare Turnstile check on sign-up, and your light or dark
          theme choice stored in your browser. We do not use advertising or analytics cookies.
        </P>
      </Section>

      <Section title="10. Security">
        <P>
          Data is encrypted in transit, uploaded files are kept in private storage, and each account can only read its own data. No system is perfectly
          secure, so please use a strong, unique password or sign in with Google.
        </P>
      </Section>

      <Section title="11. Age">
        <P>{LEGAL.product} is for business use by adults. It is not intended for anyone under 18.</P>
      </Section>

      <Section title="12. Changes">
        <P>
          If we change this policy in a meaningful way we will update the date at the top and, where appropriate, tell you in the app. The{" "}
          <Link href="/terms" className="font-medium text-(--color-blue) hover:underline">
            Terms of Service
          </Link>{" "}
          also apply to your use of {LEGAL.product}.
        </P>
      </Section>

      <Section title="13. Contact">
        <ContactLine />
      </Section>
    </LegalLayout>
  );
}
