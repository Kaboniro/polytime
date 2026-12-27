"use client";

import { useState } from "react";
import PageHeader from "@/components/PageHeader";
import LocationPicker from "@/components/LocationPicker";
import { btnPrimary, fieldHint, fieldLabel, input, panel, segment, segmented, textLink } from "@/lib/ui";
import { EVENT_CATEGORIES, EVENT_TYPES, LINK_CATEGORIES, QUERY_KINDS } from "@/lib/constants";
import ArtistCredit from "@/components/ArtistCredit";
import { geographyGroups } from "@/lib/geography";

const TABS = [
  { key: "event", label: "Event / challenge" },
  { key: "link", label: "Link" },
  { key: "query", label: "Query" },
];

function Field({ label, children, hint }) {
  return (
    <label className="block">
      <span className={fieldLabel}>{label}</span>
      {children}
      {hint && <span className={fieldHint}>{hint}</span>}
    </label>
  );
}

const inputClass = input;

function EventForm({ onDone }) {
  const [form, setForm] = useState({
    title: "", description: "", url: "", host: "", category: "general", software: "",
    geography: "international",
    event_type: "event", start_date: "", end_date: "", submission_deadline: "",
    location: "online", submitted_by: "", submitter_note: "",
  });
  const [state, setState] = useState({ loading: false, error: null });

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setState({ loading: true, error: null });
    const res = await fetch("/api/submit/event", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const data = await res.json();
    if (!res.ok) {
      setState({ loading: false, error: data.error || "Something went wrong." });
      return;
    }
    setState({ loading: false, error: null });
    onDone();
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <Field label="Title *">
        <input required className={inputClass} value={form.title} onChange={set("title")} placeholder="e.g. Blender Conference 2026" />
      </Field>
      <Field label="Description">
        <textarea className={inputClass} rows={3} value={form.description} onChange={set("description")} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Link">
          <input type="url" className={inputClass} value={form.url} onChange={set("url")} placeholder="https://" />
        </Field>
        <Field label="Host / platform">
          <input className={inputClass} value={form.host} onChange={set("host")} placeholder="e.g. CGTrader" />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Category">
          <select className={inputClass} value={form.category} onChange={set("category")}>
            {EVENT_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>{c.label}</option>
            ))}
          </select>
        </Field>
        <Field label="Software" hint={'Comma-separated, or "Any" if all software is allowed.'}>
          <input className={inputClass} value={form.software} onChange={set("software")} placeholder="e.g. Blender, ZBrush" />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Type">
          <select className={inputClass} value={form.event_type} onChange={set("event_type")}>
            {EVENT_TYPES.map((c) => (
              <option key={c.value} value={c.value}>{c.label}</option>
            ))}
          </select>
        </Field>
        <Field label="Geography" hint="Where it's centered — a country, a continent, or International.">
          <select className={inputClass} value={form.geography} onChange={set("geography")}>
            {geographyGroups().map((g, i) =>
              g.label ? (
                <optgroup key={g.label} label={g.label}>
                  {g.options.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </optgroup>
              ) : (
                g.options.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))
              )
            )}
          </select>
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Start date" hint="Leave blank if not fixed">
          <input type="date" className={inputClass} value={form.start_date} onChange={set("start_date")} />
        </Field>
        <Field label="End date">
          <input type="date" className={inputClass} value={form.end_date} onChange={set("end_date")} />
        </Field>
        <Field label="Submission deadline">
          <input type="date" className={inputClass} value={form.submission_deadline} onChange={set("submission_deadline")} />
        </Field>
      </div>
      {/* Not a <Field>: that's a <label>, and clicking a label that wraps
          several buttons would press the first one. */}
      <div>
        <span className={fieldLabel}>Location</span>
        <LocationPicker value={form.location} onChange={(v) => setForm((f) => ({ ...f, location: v }))} inputClass={inputClass} />
      </div>
      <Field label="Your email (optional)" hint="Only so we can follow up if we have a question — never shown publicly.">
        <input type="email" className={inputClass} value={form.submitted_by} onChange={set("submitted_by")} />
      </Field>
      <Field label="Anything else we should know? (optional)">
        <textarea className={inputClass} rows={2} value={form.submitter_note} onChange={set("submitter_note")} />
      </Field>
      {state.error && <p className="text-sm text-red-400">{state.error}</p>}
      <button type="submit" disabled={state.loading} className={btnPrimary}>
        {state.loading ? "Submitting…" : "Submit for review"}
      </button>
    </form>
  );
}

function LinkForm({ onDone }) {
  const [form, setForm] = useState({
    title: "", url: "", description: "", category: "community", submitted_by: "", submitter_note: "",
  });
  const [state, setState] = useState({ loading: false, error: null });
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setState({ loading: true, error: null });
    const res = await fetch("/api/submit/link", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const data = await res.json();
    if (!res.ok) {
      setState({ loading: false, error: data.error || "Something went wrong." });
      return;
    }
    setState({ loading: false, error: null });
    onDone();
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <Field label="Title *">
        <input required className={inputClass} value={form.title} onChange={set("title")} />
      </Field>
      <Field label="URL *">
        <input required type="url" className={inputClass} value={form.url} onChange={set("url")} placeholder="https://" />
      </Field>
      <Field label="Description">
        <textarea className={inputClass} rows={2} value={form.description} onChange={set("description")} />
      </Field>
      <Field label="Category">
        <select className={inputClass} value={form.category} onChange={set("category")}>
          {LINK_CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>{c.label}</option>
          ))}
        </select>
      </Field>
      <Field label="Your email (optional)">
        <input type="email" className={inputClass} value={form.submitted_by} onChange={set("submitted_by")} />
      </Field>
      {state.error && <p className="text-sm text-red-400">{state.error}</p>}
      <button type="submit" disabled={state.loading} className={btnPrimary}>
        {state.loading ? "Submitting…" : "Submit for review"}
      </button>
    </form>
  );
}

// Not content for the site: a message to the admin (content removal request,
// correction, question). Goes to /admin/queries, never to the public pages.
function QueryForm({ onDone }) {
  const [form, setForm] = useState({ kind: "removal", subject: "", page_url: "", message: "", contact: "", website: "" });
  const [state, setState] = useState({ loading: false, error: null, errors: {} });
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setState({ loading: true, error: null, errors: {} });
    let res;
    try {
      res = await fetch("/api/submit/query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
    } catch {
      setState({ loading: false, error: "Couldn't reach the server. Please try again in a moment.", errors: {} });
      return;
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setState({ loading: false, error: data.error || "Something went wrong.", errors: data.errors || {} });
      return;
    }
    setState({ loading: false, error: null, errors: {} });
    onDone();
  }

  const bad = (k) => (state.errors[k] ? "border-red-500/70" : "");
  const fieldError = (k) => state.errors[k] && <span className="block text-xs text-red-400 mt-1">{state.errors[k]}</span>;

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <Field label="What is this about? *">
        <select className={`${inputClass} ${bad("kind")}`} value={form.kind} onChange={set("kind")}>
          {QUERY_KINDS.map((k) => (
            <option key={k.value} value={k.value}>{k.label}</option>
          ))}
        </select>
        {fieldError("kind")}
      </Field>
      <Field label="Subject *">
        <input className={`${inputClass} ${bad("subject")}`} value={form.subject} onChange={set("subject")} maxLength={200} placeholder="e.g. Please remove my event listing" />
        {fieldError("subject")}
      </Field>
      <Field label="Page or link it concerns" hint="Paste the address of the event, link or page on this site or elsewhere, if there is one.">
        <input type="url" className={`${inputClass} ${bad("page_url")}`} value={form.page_url} onChange={set("page_url")} placeholder="https://" />
        {fieldError("page_url")}
      </Field>
      <Field label="Message *">
        <textarea className={`${inputClass} ${bad("message")}`} rows={6} value={form.message} onChange={set("message")} maxLength={5000} />
        {fieldError("message")}
      </Field>
      <Field label="Your email">
        <input type="email" className={`${inputClass} ${bad("contact")}`} value={form.contact} onChange={set("contact")} />
        {fieldError("contact")}
      </Field>
      {/* Honeypot: hidden from people, irresistible to form-filling bots. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Website
          <input tabIndex={-1} autoComplete="off" value={form.website} onChange={set("website")} />
        </label>
      </div>
      {state.error && <p className="text-sm text-red-400">{state.error}</p>}
      <button type="submit" disabled={state.loading} className={btnPrimary}>
        {state.loading ? "Sending…" : "Send message"}
      </button>
    </form>
  );
}

const TAB_NOTE = {
  link: "A community, tool, asset library or tutorial other 3D artists would find useful.",
  query:
    "For messages to us rather than content for the site: asking for something to be removed, pointing out a mistake, or asking a question. Removal requests are read by a person and acted on if valid.",
};

export default function SubmitPage() {
  const [tab, setTab] = useState("event");
  const [done, setDone] = useState(false);

  return (
    <div>
      <div className="w-full max-w-3xl">
        <PageHeader
          title="Submit something"
          description="Tell us about an event or a link we're missing. Everything is reviewed before it appears on the site."
        />

        {done ? (
          <div role="status" className="rounded-2xl border border-go border-t-4 bg-go-wash p-6 text-ink">
            <p className="mb-1 text-lg font-black">{tab === "query" ? "Thanks, your message has been sent." : "Thanks, it's in the review queue."}</p>
            <p className="mb-4 text-sm font-semibold">
              {tab === "query" ? "We'll read it and reply by email if you left one." : "We'll check it and publish it if it's a good fit."}
            </p>
            <button type="button" onClick={() => setDone(false)} className={textLink}>
              Submit another
            </button>
          </div>
        ) : (
          <>
            <div className={`mb-3 ${segmented}`} role="group" aria-label="What are you sending?">
              {TABS.map((t) => (
                <button key={t.key} type="button" aria-pressed={tab === t.key} onClick={() => setTab(t.key)} className={segment(tab === t.key)}>
                  {t.label}
                </button>
              ))}
            </div>
            {TAB_NOTE[tab] && <p className="mb-5 max-w-[70ch] text-sm text-neutral-400">{TAB_NOTE[tab]}</p>}
            <div className={`${panel} p-3`}>
              {/* A short photo banner across the top of the form panel. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/emma-candy1.webp"
                alt=""
                width={1080}
                height={1080}
                decoding="async"
                className="h-40 w-full rounded-xl object-cover"
                style={{ objectPosition: "30% 55%" }}
              />
              <ArtistCredit />
              <div className="px-2 pb-3 pt-6 sm:px-3">
                {tab === "event" && <EventForm onDone={() => setDone(true)} />}
                {tab === "link" && <LinkForm onDone={() => setDone(true)} />}
                {tab === "query" && <QueryForm onDone={() => setDone(true)} />}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
