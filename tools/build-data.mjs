// Buduje public/data z data/*.json i Sources/_cache.
//
//   npm run data            walidacja + index.json + cytaty + zaszyfrowany pełny tekst (gdy jest cache i hasło)
//   npm run data -- --check sama walidacja, nic nie zapisuje
//
// Cytaty do wpisów (public/data/quotes) są jawne – zgoda autorów.
// Pełny tekst całych książek (public/data/orig) tylko zaszyfrowany – nie publikujemy kopii źródeł.
// Hasło: plik .env.local -> KOMPENDIUM_PASS=...  (gitignored)
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { webcrypto as crypto } from "node:crypto";
import { reflow, sliceSection } from "./text.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DATA = join(ROOT, "data");
const OUT = join(ROOT, "public", "data");
const CACHE = join(ROOT, "Sources", "_cache", "raw");
const CHECK_ONLY = process.argv.includes("--check");
const MAGIC = new TextEncoder().encode("KWE1");
const KDF_ITERATIONS = 250_000;
/** Źródła, których pełny tekst (sekcje wg zakładek) jest szyfrowany do wyszukiwania w oryginałach. */
const FULLTEXT_TIERS = new Set(["pomoce", "rdzen-mod", "rdzen", "oficjalne", "fan", "przygoda"]);

const readJson = (p) => JSON.parse(readFileSync(p, "utf8"));
const errors = [];
const warn = [];
const fail = (msg) => errors.push(msg);

// ---------- wczytanie danych jawnych ----------
const { sources, _tiers: tiers } = readJson(join(DATA, "sources.json"));
const categories = readJson(join(DATA, "categories.json"));
const places = readJson(join(DATA, "places.json"));
const groups = readJson(join(DATA, "groups.json"));
const entries = readdirSync(join(DATA, "entries"))
  .filter((f) => f.endsWith(".json"))
  .sort()
  .flatMap((f) => readJson(join(DATA, "entries", f)).map((e) => ({ ...e, _file: f })));

const srcById = new Map(sources.map((s) => [s.id, s]));
const catIds = new Set(categories.map((c) => c.id));
const placeIds = new Set(places.map((p) => p.id));
const groupIds = new Set(groups.map((g) => g.id));

// ---------- walidacja ----------
const seen = new Set();
for (const s of sources) if (!tiers[s.tier]) fail(`źródło ${s.id}: nieznany tier ${s.tier}`);
for (const p of places) if (p.parent && !placeIds.has(p.parent)) fail(`miejsce ${p.id}: brak rodzica ${p.parent}`);
for (const g of groups) if (g.parent && !groupIds.has(g.parent)) fail(`grupa ${g.id}: brak rodzica ${g.parent}`);
for (const e of entries) {
  const where = `${e._file} › ${e.id}`;
  if (!e.id || !e.title || !e.category) fail(`${where}: wymagane id, title, category`);
  if (seen.has(e.id)) fail(`${where}: zduplikowane id`);
  seen.add(e.id);
  if (!catIds.has(e.category)) fail(`${where}: nieznana kategoria ${e.category}`);
  for (const p of e.places ?? []) if (!placeIds.has(p)) fail(`${where}: nieznane miejsce ${p}`);
  for (const g of e.groups ?? []) if (!groupIds.has(g)) fail(`${where}: nieznana grupa ${g}`);
  if (!e.summary?.trim()) fail(`${where}: brak skrótu (summary)`);
  if (!e.refs?.length && e.status !== "dom") fail(`${where}: brak źródła (refs) – oznacz status "dom" dla homebrew`);
  for (const r of e.refs ?? []) if (!srcById.has(r.src)) fail(`${where}: nieznane źródło ${r.src}`);
}
for (const e of entries) for (const id of e.see ?? []) if (!seen.has(id)) warn.push(`${e.id}: odnośnik do nieistniejącego ${id}`);

// Konflikty: tematy z >1 wariantem
const topics = new Map();
for (const e of entries) if (e.topic) topics.set(e.topic, [...(topics.get(e.topic) ?? []), e.id]);

// ---------- oryginały z cache ----------
const cache = new Map();
function raw(src) {
  const s = srcById.get(src);
  if (!s?.cache) return null;
  if (!cache.has(src)) {
    const p = join(CACHE, `${s.cache}.json`);
    cache.set(src, existsSync(p) ? readJson(p) : null);
  }
  return cache.get(src);
}
const pageOffset = (src) => srcById.get(src).pageOffset ?? raw(src)?.pageOffset ?? 1;

const haveCache = existsSync(CACHE);
const entryOriginals = {}; // kategoria -> { entryId: [{src,page,pageEnd,text}] }
if (haveCache) {
  for (const e of entries) {
    for (const r of e.refs ?? []) {
      const book = raw(r.src);
      if (!book) { warn.push(`${e.id}: brak cache dla ${r.src} (uruchom tools/extract.py)`); continue; }
      const off = pageOffset(r.src);
      const first = r.page - off;
      const last = (r.pageEnd ?? r.page) - off;
      if (first < 0 || last >= book.pages.length || last < first) { fail(`${e.id}: strona ${r.page}-${r.pageEnd ?? ""} poza ${r.src}`); continue; }
      const text = sliceSection(book.pages.slice(first, last + 1).join("\n"), r.from, r.to);
      if (text === null) { fail(`${e.id}: nie znaleziono "${r.from}" / "${r.to}" w ${r.src} s.${r.page}`); continue; }
      (entryOriginals[e.category] ??= {})[e.id] ??= [];
      entryOriginals[e.category][e.id].push({ src: r.src, page: r.page, pageEnd: r.pageEnd, text: reflow(text) });
    }
  }
}

function fullText(src) {
  const book = raw(src.id);
  if (!book) return null;
  const off = pageOffset(src.id);
  // Sekcje wg zakładek; bez zakładek - po stronie.
  const marks = book.toc.length
    ? book.toc.map((t) => ({ title: t.title, start: t.page })).sort((a, b) => a.start - b.start)
    : book.pages.map((_, i) => ({ title: `Strona ${i + off}`, start: i }));
  const sections = [];
  marks.forEach((m, i) => {
    const end = Math.max(m.start, (marks[i + 1]?.start ?? book.pages.length) - 1);
    if (i + 1 < marks.length && marks[i + 1].start === m.start) return; // nadrzędna zakładka na tej samej stronie
    const text = reflow(book.pages.slice(m.start, end + 1).join("\n"));
    if (text.length > 40) sections.push({ title: m.title, page: m.start + off, pageEnd: end + off, text });
  });
  return { src: src.id, sections };
}

// ---------- szyfrowanie ----------
function loadPass() {
  const env = join(ROOT, ".env.local");
  if (process.env.KOMPENDIUM_PASS) return process.env.KOMPENDIUM_PASS;
  if (!existsSync(env)) return null;
  const m = readFileSync(env, "utf8").match(/^KOMPENDIUM_PASS=(.+)$/m);
  return m ? m[1].trim() : null;
}
const b64 = (u8) => Buffer.from(u8).toString("base64");

async function deriveKey(pass, salt) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: KDF_ITERATIONS },
    base, { name: "AES-GCM", length: 256 }, false, ["encrypt"]
  );
}
async function seal(key, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plain = gzipSync(Buffer.from(JSON.stringify(obj), "utf8"));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plain));
  const out = new Uint8Array(MAGIC.length + iv.length + ct.length);
  out.set(MAGIC, 0); out.set(iv, MAGIC.length); out.set(ct, MAGIC.length + iv.length);
  return out;
}

// ---------- zapis ----------
async function main() {
  for (const w of warn) console.warn("  uwaga:", w);
  if (errors.length) {
    for (const e of errors) console.error("  BŁĄD:", e);
    console.error(`\n${errors.length} błędów – nic nie zapisano.`);
    process.exit(1);
  }
  console.log(`OK: ${entries.length} wpisów, ${sources.length} źródeł, ${topics.size} tematów.`);
  if (process.argv.includes("--dump")) {
    // Podgląd jawnego tekstu tylko do Sources/ (gitignored) – do kontroli wycinania.
    const dump = join(ROOT, "Sources", "_cache", "preview.json");
    writeFileSync(dump, JSON.stringify(entryOriginals, null, 1));
    console.log(`Podgląd oryginałów: ${dump}`);
  }
  if (CHECK_ONLY) return;

  // Cytaty do wpisów: jawne (zgoda autorów), jeden plik na kategorię. Bez znaków wodnych.
  if (haveCache) {
    const qdir = join(OUT, "quotes");
    rmSync(qdir, { recursive: true, force: true });
    mkdirSync(qdir, { recursive: true });
    for (const [cat, map] of Object.entries(entryOriginals)) {
      const json = JSON.stringify(map);
      if (/\(\s*Order\s*#\s*\d+/.test(json)) throw new Error(`Znak wodny w cytatach kategorii ${cat} – przerwano.`);
      writeFileSync(join(qdir, `${cat}.json`), json);
    }
    console.log(`Zapisano cytaty: ${Object.keys(entryOriginals).length} kategorii.`);
  }

  mkdirSync(join(OUT, "orig"), { recursive: true });
  const cryptoPath = join(DATA, "crypto.json");
  const pass = loadPass();
  let cryptoMeta = existsSync(cryptoPath) ? readJson(cryptoPath) : null;

  if (pass && haveCache) {
    if (!cryptoMeta) {
      cryptoMeta = { salt: b64(crypto.getRandomValues(new Uint8Array(16))), iterations: KDF_ITERATIONS };
    }
    const key = await deriveKey(pass, Buffer.from(cryptoMeta.salt, "base64"));
    cryptoMeta.check = b64(await seal(key, "kompendium-ok"));
    writeFileSync(cryptoPath, JSON.stringify(cryptoMeta, null, 1) + "\n");

    rmSync(join(OUT, "orig"), { recursive: true, force: true });
    mkdirSync(join(OUT, "orig"), { recursive: true });
    // Pełny tekst książek (wyszukiwarka) – tylko szyfrowany, bo to praktycznie kopia źródła.
    const files = {};
    for (const s of sources) {
      if (!FULLTEXT_TIERS.has(s.tier)) continue;
      const ft = fullText(s);
      if (!ft) continue;
      const name = `s-${s.id}.bin`;
      writeFileSync(join(OUT, "orig", name), await seal(key, ft));
      files[`s:${s.id}`] = name;
    }
    cryptoMeta.files = files;
    writeFileSync(cryptoPath, JSON.stringify(cryptoMeta, null, 1) + "\n");
    console.log(`Zaszyfrowano ${Object.keys(files).length} plików oryginałów.`);
  } else {
    console.log("Pominięto oryginały (brak hasła w .env.local albo brak Sources/_cache) – zostają poprzednie pliki.");
  }

  const index = {
    builtAt: new Date().toISOString(),
    tiers,
    sources: sources.map(({ cache: _c, file, original, ...s }) => ({
      ...s, file, original: original ? { file: original.file } : undefined
    })),
    categories, places, groups,
    entries: entries.map(({ _file, ...e }) => e),
    topics: Object.fromEntries(topics),
    crypto: cryptoMeta
  };
  writeFileSync(join(OUT, "index.json"), JSON.stringify(index));
  console.log(`Zapisano public/data/index.json (${(JSON.stringify(index).length / 1024).toFixed(0)} KB).`);
  writeFileSync(join(ROOT, "KONFLIKTY.md"), conflictReport());
  console.log("Zapisano KONFLIKTY.md.");
}

/** Raport do ręcznego sprawdzenia: warianty tej samej zasady i sprzeczności fan/przygody z kanonem. */
function conflictReport() {
  const byId = new Map(entries.map((e) => [e.id, e]));
  const tierOf = (e) => (e.status === "dom" ? "homebrew" : srcById.get(e.refs?.[0]?.src)?.tier ?? "fan");
  const where = (e) =>
    (e.refs ?? []).map((r) => {
      const s = srcById.get(r.src);
      return `${s.title}, s. ${r.page}${r.pageEnd && r.pageEnd !== r.page ? `–${r.pageEnd}` : ""} (\`Sources/${s.file}\`)`;
    }).join("; ") || "zasada domowa";
  const lines = [
    "# Konflikty i warianty zasad",
    "",
    "Plik generowany przez `npm run data` – nie edytuj ręcznie. Rozstrzygnięcia wybierasz w aplikacji (Warianty i konflikty).",
    "",
    "## Sprzeczności z kanonem (do sprawdzenia)",
    ""
  ];
  const flagged = entries.filter((e) => e.conflict);
  if (!flagged.length) lines.push("_Brak._", "");
  for (const e of flagged) {
    lines.push(`### ${e.title} (\`${e.id}\`)`, "", `- **Źródło:** ${where(e)}`);
    for (const w of e.conflict.with) {
      const o = byId.get(w);
      lines.push(`- **Kanon:** ${o ? `${o.title} – ${where(o)}` : w}`);
    }
    lines.push(`- **Różnica:** ${e.conflict.note}`, "");
  }
  lines.push("## Tematy z kilkoma wariantami", "");
  for (const [topic, ids] of topics) {
    if (ids.length < 2) continue;
    const vs = ids.map((id) => byId.get(id)).sort((a, b) => tiers[tierOf(a)].rank - tiers[tierOf(b)].rank);
    lines.push(`### ${topic}`, "");
    for (const v of vs) lines.push(`- [${tiers[tierOf(v)].label}] **${v.title}** – ${where(v)}`);
    lines.push("");
  }
  return lines.join("\n");
}

main();
