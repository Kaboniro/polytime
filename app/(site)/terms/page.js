import { getContactEmail, mailto } from "@/lib/contact";
import CookiePolicyTable from "@/components/CookiePolicyTable";
import { textLink } from "@/lib/ui";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Terms of Service",
  description:
    "PolyTime's Terms of Service, Privacy Policy and Cookie Policy: how the site may be used, what information is collected, and how it is handled.",
  alternates: { canonical: "/terms" },
};

// The site's single legal page: Terms of Service, Privacy Policy and Cookie
// Policy in one document (/privacy redirects to #privacy). Keep it true to
// the code: no accounts, no third-party analytics or advertising, optional
// first-party visit statistics only after consent (lib/analytics.js), and the
// cookie list from lib/cookiePolicy.js. Not a substitute for legal advice; if
// the site adds accounts, payments or advertising, have it professionally
// reviewed.

const LAST_UPDATED = "8 December 2026";

const PARTS = [
  {
    id: "terms",
    title: "Terms of Service",
    sections: [
      { id: "acceptance", title: "Acceptance of these terms" },
      { id: "service", title: "The service" },
      { id: "listings", title: "Accuracy of listings" },
      { id: "third-party-events", title: "Third-party events" },
      { id: "submissions", title: "Submissions" },
      { id: "acceptable-use", title: "Acceptable use" },
      { id: "intellectual-property", title: "Intellectual property" },
      { id: "external-links", title: "External links" },
      { id: "disclaimer", title: "Disclaimer and limitation of liability" },
      { id: "changes", title: "Changes to these terms" },
    ],
  },
  {
    id: "privacy",
    title: "Privacy Policy",
    sections: [
      { id: "information-collected", title: "Information we collect" },
      { id: "use-of-information", title: "How we use information" },
      { id: "sharing", title: "Sharing and disclosure" },
      { id: "retention", title: "Retention and security" },
      { id: "your-rights", title: "Your choices and rights" },
    ],
  },
  {
    id: "cookies",
    title: "Cookie Policy",
    sections: [
      { id: "cookies-used", title: "Cookies we use" },
      { id: "managing-cookies", title: "Managing your preferences" },
    ],
  },
  { id: "contact", title: "Contact", sections: [] },
];

// "2.3"-style numbers, from the outline above.
const NUM = {};
PARTS.forEach((p, i) => {
  NUM[p.id] = `${i + 1}`;
  p.sections.forEach((s, j) => (NUM[s.id] = `${i + 1}.${j + 1}`));
});
const TITLE = Object.fromEntries(PARTS.flatMap((p) => [[p.id, p.title], ...p.sections.map((s) => [s.id, s.title])]));

function Part({ id, children }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-[calc(var(--site-header-h)+1.5rem)] border-t border-neutral-800 pt-8 first:border-t-0 first:pt-0">
      <h2 id={`${id}-h`} className="mb-5 flex items-baseline gap-3 text-xl font-black tracking-tight text-ink">
        <span className="text-band tabular-nums">{NUM[id]}.</span>
        {TITLE[id]}
      </h2>
      <div className="space-y-7">{children}</div>
    </section>
  );
}

function Clause({ id, children }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-[calc(var(--site-header-h)+1.5rem)]">
      <h3 id={`${id}-h`} className="mb-2 flex items-baseline gap-2.5 text-[15px] font-black text-ink">
        <span className="min-w-[2.25rem] text-neutral-500 tabular-nums">{NUM[id]}</span>
        {TITLE[id]}
      </h3>
      <div className="space-y-3 pl-0 sm:pl-[2.875rem]">{children}</div>
    </section>
  );
}

export default function TermsPage() {
  const email = getContactEmail();
  const contact = email ? (
    <a href={mailto(email, { subject: "PolyTime: legal enquiry" })} className={textLink}>
      {email}
    </a>
  ) : null;

  return (
    <div>
      <header className="mb-8 border-b border-neutral-800 pb-6">
        <p className="text-xs font-black uppercase tracking-[0.08em] text-neutral-500">Legal</p>
        <h1 className="mt-1 text-3xl font-black tracking-tight text-ink">Terms of Service</h1>
        <p className="mt-2 max-w-[70ch] text-[15px] leading-relaxed text-neutral-300">
          These terms govern your use of PolyTime and include our Privacy Policy and Cookie Policy.
          Please read them carefully.
        </p>
        <p className="mt-3 text-[13px] font-bold text-neutral-500">Last updated: {LAST_UPDATED}</p>
      </header>

      <div className="lg:grid lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-10">
        <nav aria-label="Contents" className="mb-8 lg:mb-0">
          <div className="rounded-2xl border border-neutral-800 bg-neutral-900 p-4 lg:sticky lg:top-[calc(var(--site-header-h)+1.5rem)] lg:max-h-[calc(100dvh-var(--site-header-h)-var(--site-footer-h)-3rem)] lg:overflow-y-auto">
            <p className="mb-2 text-xs font-black uppercase tracking-[0.08em] text-neutral-500">Contents</p>
            <ol className="space-y-2.5 text-[13px]">
              {PARTS.map((p) => (
                <li key={p.id}>
                  <a href={`#${p.id}`} className="font-extrabold text-ink hover:underline">
                    {NUM[p.id]}. {p.title}
                  </a>
                  {p.sections.length > 0 && (
                    <ol className="mt-1 hidden space-y-1 border-l border-neutral-800 pl-3 lg:block">
                      {p.sections.map((s) => (
                        <li key={s.id}>
                          <a href={`#${s.id}`} className="font-semibold text-neutral-400 hover:text-ink hover:underline">
                            {s.title}
                          </a>
                        </li>
                      ))}
                    </ol>
                  )}
                </li>
              ))}
            </ol>
          </div>
        </nav>

        <article className="min-w-0 space-y-10 [&_p]:max-w-[80ch] rounded-2xl border border-neutral-800 bg-white p-6 text-[15px] leading-relaxed text-neutral-300 sm:p-8">
          <Part id="terms">
            <Clause id="acceptance">
              <p>
                By accessing or using PolyTime (&ldquo;PolyTime&rdquo;, &ldquo;the Service&rdquo;,
                &ldquo;we&rdquo;, &ldquo;us&rdquo;), you agree to be bound by these Terms of Service,
                including the Privacy Policy and Cookie Policy set out below. If you do not agree, please
                do not use the Service.
              </p>
            </Clause>
            <Clause id="service">
              <p>
                PolyTime is a free, independently curated directory of 3D art competitions, challenges,
                conferences and related resources. The Service is provided for general information only.
                No account or registration is required to use it.
              </p>
            </Clause>
            <Clause id="listings">
              <p>
                Every listing is reviewed before publication. However, event details, including dates,
                deadlines, prizes, eligibility and rules, are determined by each organizer and may change
                without notice. The organizer&apos;s official page and rules prevail over any information
                displayed on PolyTime. You should verify all details with the organizer before
                participating.
              </p>
            </Clause>
            <Clause id="third-party-events">
              <p>
                PolyTime does not organize, operate, judge, sponsor or endorse the events it lists and is
                not affiliated with their organizers unless expressly stated. Any entry you make is an
                agreement between you and the organizer. Please review the organizer&apos;s terms,
                particularly any licence or rights you grant over submitted artwork, before entering. If
                you believe a listing is misleading or fraudulent, please report it to us.
              </p>
            </Clause>
            <Clause id="submissions">
              <p>
                You may suggest events and resources through the <a href="/submit" className={textLink}>submission form</a>.
                Submissions must be accurate, relevant to 3D art, lawful, and must not be misleading,
                promotional spam, or material you are not entitled to share.
              </p>
              <p>
                By submitting, you grant PolyTime a non-exclusive, royalty-free licence to publish, edit
                for clarity and display the information provided. We may decline, amend or remove any
                submission or listing at our discretion. Any email address you provide is used solely to
                follow up on your submission and is never displayed publicly.
              </p>
            </Clause>
            <Clause id="acceptable-use">
              <p>You agree not to:</p>
              <ul className="list-disc space-y-1 pl-5">
                <li>interfere with, disrupt or attempt to gain unauthorized access to the Service or its systems;</li>
                <li>place excessive load on the Service through automated requests, scraping or bulk submissions;</li>
                <li>use the Service for any unlawful, fraudulent or deceptive purpose.</li>
              </ul>
              <p>We may restrict or block access that breaches these terms.</p>
            </Clause>
            <Clause id="intellectual-property">
              <p>
                The PolyTime name, logo, site design and original content are owned by PolyTime. Event
                names, organizer names, logos and linked images remain the property of their respective
                owners and are shown solely to identify and describe the listed events.
              </p>
            </Clause>
            <Clause id="external-links">
              <p>
                The Service links to websites operated by third parties. We do not control and are not
                responsible for their content, availability, security or privacy practices.
              </p>
            </Clause>
            <Clause id="disclaimer">
              <p>
                The Service is provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo;, without
                warranties of any kind, whether express or implied, including as to accuracy,
                completeness or availability. To the fullest extent permitted by law, PolyTime shall not
                be liable for any loss or damage arising from your use of, or reliance on, the Service or
                any listed event.
              </p>
            </Clause>
            <Clause id="changes">
              <p>
                We may update these terms from time to time. The current version is always published on
                this page, with the date of the latest revision shown above. Continued use of the
                Service after a change constitutes acceptance of the revised terms.
              </p>
            </Clause>
          </Part>

          <Part id="privacy">
            <Clause id="information-collected">
              <p>
                <strong className="text-neutral-100">Information you provide.</strong> When you use the
                submission form, we receive the details you enter (such as an event&apos;s name, dates,
                organizer, link and description) and, optionally, your email address. We do not ask for
                your name and do not offer user accounts.
              </p>
              <p>
                <strong className="text-neutral-100">Usage information, with your consent only.</strong>{" "}
                If you accept optional cookies, we record the pages you visit and an approximate country
                or region derived from your network connection at the time of the visit. Your IP address
                itself is not stored. If you decline, no usage information is recorded.
              </p>
              <p>
                <strong className="text-neutral-100">Location search.</strong> City searches in the
                submission form are processed entirely on our own server against a built-in list of
                places and are not sent to any third party.
              </p>
            </Clause>
            <Clause id="use-of-information">
              <p>We use this information only to:</p>
              <ul className="list-disc space-y-1 pl-5">
                <li>review, publish and maintain listings;</li>
                <li>contact you about a submission, where you have provided an email address;</li>
                <li>understand, in aggregate, which listings and pages are useful and in which regions, so we can improve the Service.</li>
              </ul>
            </Clause>
            <Clause id="sharing">
              <p>
                We do not sell, rent, trade or otherwise share personal information with third parties.
                The Service does not use third-party analytics, advertising or tracking services, and the
                images and icons shown for listings are served from our own server, so your browser does
                not contact listed websites until you choose to visit them. We may disclose information
                where required by law.
              </p>
            </Clause>
            <Clause id="retention">
              <p>
                Information is stored on our own server and is accessible only to the site administrator.
                We take reasonable technical measures to protect it, and retain it only for as long as it
                is needed for the purposes above.
              </p>
            </Clause>
            <Clause id="your-rights">
              <p>
                You may withdraw consent to optional cookies at any time (see{" "}
                <a href="#managing-cookies" className={textLink}>
                  section {NUM["managing-cookies"]}
                </a>
                ). You may also request access to, correction of, or deletion of information relating to
                you, including any listing you are connected with, by contacting us as described in{" "}
                <a href="#contact" className={textLink}>
                  section {NUM.contact}
                </a>
                . We do not respond to Do Not Track signals differently, as no tracking takes place
                without your consent.
              </p>
            </Clause>
          </Part>

          <Part id="cookies">
            <Clause id="cookies-used">
              <p>
                PolyTime uses a minimal number of first-party cookies. Strictly necessary cookies are
                always set; optional cookies are set only if you select <strong className="text-neutral-100">Accept all</strong>.
              </p>
              <div className="text-[13px]">
                <CookiePolicyTable compact />
              </div>
            </Clause>
            <Clause id="managing-cookies">
              <p>
                You can change your choice at any time using <strong className="text-neutral-100">Cookie preferences</strong>{" "}
                in the site footer. You may also delete or block cookies through your browser settings;
                blocking the necessary cookie means your preference cannot be remembered between visits.
              </p>
            </Clause>
          </Part>

          <Part id="contact">
            <p>
              For questions about these terms, privacy requests, corrections or removal requests, please
              use the <a href="/submit" className={textLink}>Query tab on the submission page</a>
              {contact ? <> or email {contact}</> : null}. We aim to respond within a reasonable time.
            </p>
          </Part>
        </article>
      </div>
    </div>
  );
}
