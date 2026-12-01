import { getContactEmail, mailto } from "@/lib/contact";
import PageHeader from "@/components/PageHeader";
import SideImage from "@/components/SideImage";
import { panel, textLink } from "@/lib/ui";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "About",
  description:
    "What PolyTime is, how events and links get chosen, and how to reach me: a free, independent, hand-curated calendar of 3D art competitions, challenges and conferences.",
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
// Written in the curator's own voice (first person).
export default function AboutPage() {
  const email = getContactEmail();

  return (
    <div className="flex items-stretch gap-12">
    <div className="w-full max-w-3xl shrink-0">
      <PageHeader title="About PolyTime" description="A free, independent, hand-curated calendar of 3D art events." />
      <div className={`${panel} p-6`}>

      <Section title="What PolyTime is">
        <p>
          PolyTime is a free calendar of 3D art competitions, challenges, game jams and conferences from
          around the world, plus a directory of useful communities, tools, asset libraries and tutorials
          for 3D artists. The aim is simple: one place to see what&apos;s open now, what&apos;s coming
          up, and when entries close.
        </p>
      </Section>

      <Section title="Who curates it">
        <p>
          PolyTime is curated by me, one person who follows the 3D art scene. I keep an eye on
          organizers, studios, software makers and art communities, and add the contests and events I
          think are worth knowing about. Visitors can also{" "}
          <a href="/submit" className={link}>suggest an event or link</a>.
        </p>
        <p>
          <strong className="text-neutral-100">Every listing is chosen and checked by hand.</strong>{" "}
          Before anything appears on the site, I read the organizer&apos;s own page to confirm the
          dates, deadlines and details.
        </p>
      </Section>

      <Section title="Independent and free">
        <p>
          PolyTime is independent. It isn&apos;t run by, or affiliated with, the competitions,
          organizers or software companies it lists. There are no paid placements: events are ordered
          by date, not by who pays.
        </p>
        <p>
          Using the site is free and needs no account. Every listing links to the organizer&apos;s own
          page; always check the official rules, prizes and deadlines there before entering.
        </p>
      </Section>

      <Section title="Corrections and contact">
        <p>
          Spotted a mistake, an event that&apos;s been cancelled, or something that shouldn&apos;t be
          listed? Let me know through the <a href="/submit" className={link}>Query tab on the submit page</a>
          {email ? (
            <>
              {" "}
              or by emailing{" "}
              <a href={mailto(email, { subject: "PolyTime: question" })} className={link}>
                {email}
              </a>
            </>
          ) : null}
          . I read every message, and removal requests are acted on.
        </p>
        <p>
          How the site handles data and cookies is explained on the{" "}
          <a href="/privacy" className={link}>Privacy &amp; data</a> page, and the rules for using
          it on the <a href="/terms" className={link}>Terms of use</a> page.
        </p>
      </Section>
      </div>
    </div>
    <SideImage src="/images/building1.jpg" position="50% 50%" />
    </div>
  );
}
