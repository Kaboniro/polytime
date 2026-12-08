// Turns text copied out of a web page into clean plain text: decodes HTML
// character references (&rsquo; &amp; &#8217; &#x2019; ...), including text
// that was encoded twice ("&amp;rsquo;"), turns <br>/<p> breaks into line
// breaks, drops any other tags, and tidies whitespace.
//
// Used by the crawler on everything it imports (crawl.js), and by
// scripts/clean-html-text.js to fix rows imported before this existed.

const ENT = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
  rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", sbquo: "‚", bdquo: "„",
  prime: "′", Prime: "″", laquo: "«", raquo: "»", lsaquo: "‹", rsaquo: "›",
  ndash: "–", mdash: "—", hellip: "…", bull: "•", middot: "·",
  ensp: " ", emsp: " ", thinsp: " ", zwj: "", zwnj: "", shy: "", lrm: "", rlm: "",
  copy: "©", reg: "®", trade: "™", deg: "°", sect: "§", para: "¶",
  times: "×", divide: "÷", plusmn: "±", frac12: "½", frac14: "¼", frac34: "¾",
  euro: "€", pound: "£", yen: "¥", cent: "¢", dollar: "$",
  iexcl: "¡", iquest: "¿", larr: "←", rarr: "→", uarr: "↑", darr: "↓",
  hearts: "♥", star: "☆", check: "✓",
  agrave: "à", aacute: "á", acirc: "â", atilde: "ã", auml: "ä", aring: "å", aelig: "æ",
  ccedil: "ç", egrave: "è", eacute: "é", ecirc: "ê", euml: "ë",
  igrave: "ì", iacute: "í", icirc: "î", iuml: "ï", ntilde: "ñ",
  ograve: "ò", oacute: "ó", ocirc: "ô", otilde: "õ", ouml: "ö", oslash: "ø",
  ugrave: "ù", uacute: "ú", ucirc: "û", uuml: "ü", yacute: "ý", yuml: "ÿ", szlig: "ß",
  Agrave: "À", Aacute: "Á", Acirc: "Â", Atilde: "Ã", Auml: "Ä", Aring: "Å", AElig: "Æ",
  Ccedil: "Ç", Egrave: "È", Eacute: "É", Ecirc: "Ê", Euml: "Ë",
  Igrave: "Ì", Iacute: "Í", Icirc: "Î", Iuml: "Ï", Ntilde: "Ñ",
  Ograve: "Ò", Oacute: "Ó", Ocirc: "Ô", Otilde: "Õ", Ouml: "Ö", Oslash: "Ø",
  Ugrave: "Ù", Uacute: "Ú", Ucirc: "Û", Uuml: "Ü", Yacute: "Ý",
};

const ENTITY = /&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);?/gi;

function decodeOnce(s) {
  return s.replace(ENTITY, (m, e) => {
    if (e[0] === "#") {
      const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      // Skip control characters and invalid code points.
      if (!Number.isFinite(n) || n > 0x10ffff || (n < 32 && n !== 9 && n !== 10) || (n >= 0xd800 && n <= 0xdfff)) return m;
      return n === 160 ? " " : String.fromCodePoint(n);
    }
    // A named reference without its ";" only counts when it's a known name
    // ("R&D" stays "R&D").
    const hit = ENT[e] ?? ENT[e.toLowerCase()];
    if (hit === undefined) return m;
    return m.endsWith(";") || /^(amp|lt|gt|quot|nbsp)$/i.test(e) ? hit : m;
  });
}

// Decodes until nothing changes (at most 3 rounds, for double-encoded text).
function decodeEntities(s) {
  let out = String(s ?? "");
  for (let i = 0; i < 3; i++) {
    const next = decodeOnce(out);
    if (next === out) break;
    out = next;
  }
  return out;
}

// Plain, readable text for a description: entities decoded, tags removed
// (paragraph and line breaks kept as newlines), whitespace tidied.
function cleanText(s, { multiline = true } = {}) {
  if (s == null) return s;
  let t = decodeEntities(s)
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6])>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<\/?[a-z][^>]*>/gi, "");
  // Tags can hide entities of their own ("<b>&amp;</b>").
  t = decodeEntities(t).replace(/ /g, " ").replace(/[ \t\f\v]+/g, " ");
  if (!multiline) return t.replace(/\s+/g, " ").trim();
  return t
    .split("\n")
    .map((l) => l.trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

module.exports = { decodeEntities, cleanText };
