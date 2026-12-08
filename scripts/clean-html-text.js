// One-off clean-up: decodes leftover HTML codes (&rsquo; &amp;rsquo; &#8217;)
// and strips stray tags in event and link text imported before the crawler
// cleaned its input (crawler/htmlText.js). Safe to run again: clean rows are
// left untouched.
//
//   node scripts/clean-html-text.js [path/to/app.db] [--dry]
//
// On the VPS (the deploy bundle has crawler/ but not scripts/):
//   cd /opt/polytime/server && node -e "require('./crawler/htmlText')" ... see
//   the inline version in the deploy notes, or copy this file next to it.
const { DatabaseSync } = require("node:sqlite");
const path = require("path");
const { cleanText } = require(path.join(__dirname, "..", "crawler", "htmlText.js"));

const args = process.argv.slice(2);
const dry = args.includes("--dry");
const dbPath = args.find((a) => !a.startsWith("--")) || path.join(__dirname, "..", "data", "app.db");
const db = new DatabaseSync(dbPath);

const FIELDS = {
  events: { title: false, description: true, host: false, location: false },
  links: { title: false, description: true },
};

let changed = 0;
for (const [table, fields] of Object.entries(FIELDS)) {
  const cols = Object.keys(fields);
  const rows = db.prepare(`SELECT id, ${cols.join(", ")} FROM ${table}`).all();
  for (const row of rows) {
    const set = {};
    for (const col of cols) {
      if (row[col] == null) continue;
      const clean = cleanText(row[col], { multiline: fields[col] });
      if (clean !== row[col]) set[col] = clean;
    }
    const keys = Object.keys(set);
    if (!keys.length) continue;
    changed++;
    console.log(`${table} #${row.id}: ${keys.join(", ")}`);
    if (!dry) db.prepare(`UPDATE ${table} SET ${keys.map((k) => `${k} = ?`).join(", ")} WHERE id = ?`).run(...keys.map((k) => set[k]), row.id);
  }
}
console.log(`${dry ? "Would clean" : "Cleaned"} ${changed} row(s).`);
