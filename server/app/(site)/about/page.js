import { getContactEmail, mailto } from "@/lib/contact";
import PageHeader from "@/components/PageHeader";
import ArtistCredit from "@/components/ArtistCredit";
import { panel, textLink } from "@/lib/ui";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "About",
  description:
    "About PolyTime: an independent, manually curated directory of 3D art competitions, challenges and conferences, how listings are selected, and how to get in touch.",
  alternates: { canonical: "/about" },
};

// Each section is a panel row: an uppercase label column beside the text on
// wide screens, stacked on phones — the same label/value rhythm as the
// Timeline's details panel.
function Section({ title, children }) {
  return (
    <section className="grid gap-x-8 gap-y-2 border-b border-neutral-800 py-6 first:pt-0 last:border-b-0 last:pb-0 sm:grid-cols-[180px_minmax(0,1fr)]">
      <h2 className="text-[13px] font-black uppercase tracking-[0.06em] text-ink">{title}</h2>
      <div className="space-y-3 leading-relaxed text-neutral-300">{children}</div>
    </section>
  );
}

const link = textLink;

// Plain facts about how the site works, so visitors (and the services that
// rate new sites) can see who's behind it and how listings are chosen. Keep
// it true to the code: every listing approved by hand, no paid placements.
// Written in a formal, third-person voice.
export default function AboutPage() {
  const email = getContactEmail();

  return (
    <div className="flex items-stretch gap-12">
    <div className="w-full max-w-3xl shrink-0">
      <PageHeader title="About PolyTime" description="An independent, curated directory of 3D art competitions, events and resources." />
      <div className={`${panel} p-3`}>
      {/* A short photo banner across the top of the panel, like the Submit page. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/images/building1.webp"
        alt=""
        width={1080}
        height={1080}
        decoding="async"
        className="h-40 w-full rounded-xl object-cover"
        style={{ objectPosition: "50% 45%" }}
      />
      <ArtistCredit />
      <div className="px-3 pb-3 pt-3">

      <Section title="Overview">
        <p>
          PolyTime is a free, independent directory of 3D art competitions, challenges, game jams and
          industry conferences from around the world, complemented by a curated collection of
          communities, tools, asset libraries and learning resources for 3D artists. Its purpose is to
          provide a single, reliable reference for what is open now, what is upcoming, and when
          submissions close.
        </p>
      </Section>

      <Section title="Editorial process">
        <p>
          Listings are researched and maintained by an independent curator who follows organizers,
          studios, software publishers and art communities across the 3D industry. Members of the
          public are also welcome to <a href="/submit" className={link}>submit an event or resource</a>{" "}
          for consideration.
        </p>
        <p>
          <strong className="text-neutral-100">Every listing is reviewed manually before publication.</strong>{" "}
          Dates, deadlines and key details are verified against the organizer&apos;s official
          materials, and listings are updated or archived as events conclude.
        </p>
      </Section>

      <Section title="Independence">
        <p>
          PolyTime is not owned by, operated by or affiliated with any of the competitions,
          organizers or software companies it features. There are no sponsored or paid placements;
          events are ordered by date alone.
        </p>
        <p>
          The service is free to use and requires no account. Each listing links to the
          organizer&apos;s official page, which remains the authoritative source for rules, prizes and
          deadlines.
        </p>
      </Section>

      <Section title="Contact">
        <p>
          To report an inaccuracy, a cancelled event, or a listing that should be removed, please use
          the <a href="/submit" className={link}>Query tab on the submission page</a>
          {email ? (
            <>
              {" "}
              or email{" "}
              <a href={mailto(email, { subject: "PolyTime: enquiry" })} className={link}>
                {email}
              </a>
            </>
          ) : null}
          . All enquiries are reviewed, and removal requests are actioned promptly.
        </p>
        <p>
          Use of the site is governed by the{" "}
          <a href="/terms" className={link}>Terms of Service</a>, which include the{" "}
          <a href="/terms#privacy" className={link}>Privacy Policy</a> and{" "}
          <a href="/terms#cookies" className={link}>Cookie Policy</a>.
        </p>
      </Section>
      </div>
      </div>
    </div>
    </div>
  );
}
