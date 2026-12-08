import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { isAdminRequest } from "@/lib/auth";
import getDb from "@/lib/db";
import { pathsForChange, pingIndexNow } from "@/lib/indexnow";

const TABLES = new Set(["events", "links"]);

export async function POST(req) {
  const cookieStore = await cookies();
  if (!isAdminRequest(cookieStore)) {
    return NextResponse.json({ error: "Not authorized." }, { status: 401 });
  }

  const { table, id, action } = await req.json();
  if (!TABLES.has(table)) {
    return NextResponse.json({ error: "Unknown table." }, { status: 400 });
  }
  if (!["approve", "reject", "delete", "archive", "unarchive"].includes(action)) {
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  }

  const db = getDb();
  if (action === "delete") {
    db.prepare(`DELETE FROM ${table} WHERE id = ?`).run(id);
  } else {
    // Archiving hides a row from the public site and the review queue but keeps
    // it (so the crawler still recognises an event and never re-adds it);
    // unarchive puts it back to approved.
    const status = { approve: "approved", unarchive: "approved", reject: "rejected", archive: "archived" }[action];
    db.prepare(`UPDATE ${table} SET status = ? WHERE id = ?`).run(status, id);
  }

  // Approving publishes a page, and rejecting, archiving or deleting removes
  // one: either way search engines should re-crawl it soon.
  pingIndexNow(pathsForChange(table, id));
  return NextResponse.json({ ok: true });
}
