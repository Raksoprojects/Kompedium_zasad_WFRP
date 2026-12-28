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
import { webcrypto as crypto, createHash } from "node:crypto";
import { reflow, sliceSection, stripFurniture } from "./text.mjs";
import { tagNormalizer } from "./normalize-tags.mjs";
import { parseReviewFile, renderReviewFile } from "./review-file.mjs";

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
const tagDict = readJson(join(DATA, "tags.json"));
const subgroups = readJson(join(DATA, "subgroups.json"));
const entries = readdirSync(join(DATA, "entries"))
  .filter((f) => f.endsWith(".json"))
  .sort()
  .flatMap((f) => readJson(join(DATA, "entries", f)).map((e) => ({ ...e, _file: f })));

// Wpisy z prywatnych notatek kampanii: walidowane jak reszta, ale publikowane tylko w zaszyfrowanym pliku.
const PRIVATE_DIR = join(ROOT, "Sources", "wpisy-mg");
const privateEntries = existsSync(PRIVATE_DIR)
  ? readdirSync(PRIVATE_DIR).filter((f) => f.endsWith(".json")).sort()
      .flatMap((f) => readJson(join(PRIVATE_DIR, f)).map((e) => ({ ...e, _file: `wpisy-mg/${f}` })))
  : [];
const allEntries = [...entries, ...privateEntries];

const normalizeTags = tagNormalizer(tagDict);
for (const e of allEntries) {
  if (new Set(e.tags ?? []).size !== (e.tags ?? []).length) fail(`${e._file} › ${e.id}: powtórzony tag`);
  e.tags = normalizeTags(e);
}

const srcById = new Map(sources.map((s) => [s.id, s]));
const catIds = new Set(categories.map((c) => c.id));
const placeIds = new Set(places.map((p) => p.id));
const groupIds = new Set(groups.map((g) => g.id));

// ---------- walidacja ----------
const tagFacet = {};
for (const [facet, list] of Object.entries(tagDict.tags)) {
  if (!tagDict.facets.some((f) => f.id === facet)) fail(`tags.json: nieznana faseta ${facet}`);
  for (const t of list) {
    if (tagFacet[t]) fail(`tags.json: tag "${t}" w dwóch fasetach (${tagFacet[t]}, ${facet})`);
    if (t !== t.toLowerCase()) fail(`tags.json: tag "${t}" musi być małymi literami`);
    tagFacet[t] = facet;
  }
}
for (const [a, t] of Object.entries(tagDict.aliases ?? {})) {
  if (tagFacet[a]) fail(`tags.json: alias "${a}" jest też tagiem`);
  if (!tagFacet[t]) fail(`tags.json: alias "${a}" wskazuje nieznany tag ${t}`);
}
const taxonomy = {
  facets: tagDict.facets,
  kinds: tagDict.kinds,
  tagFacet,
  situations: tagDict.tags.sytuacja ?? [],
  aliases: tagDict.aliases ?? {}
};
const FACT_KEYS_MAX = 12;

const seen = new Set();
for (const s of sources) if (!tiers[s.tier]) fail(`źródło ${s.id}: nieznany tier ${s.tier}`);
for (const p of places) if (p.parent && !placeIds.has(p.parent)) fail(`miejsce ${p.id}: brak rodzica ${p.parent}`);
for (const g of groups) if (g.parent && !groupIds.has(g.parent)) fail(`grupa ${g.id}: brak rodzica ${g.parent}`);
for (const e of allEntries) {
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
  for (const t of e.tags ?? []) if (!tagFacet[t]) fail(`${where}: tag "${t}" spoza słownika data/tags.json`);
  if (e.kind && !tagDict.kinds[e.kind]) fail(`${where}: nieznana forma (kind) ${e.kind}`);
  if (e.facts && Object.keys(e.facts).length > FACT_KEYS_MAX) fail(`${where}: za dużo pól facts`);
  // Strażnik literówek: tylko łacinka (z diakrytykami), interpunkcja, strzałki, symbole matematyczne i emoji.
  const ODD = /[^\u0000-ɏḀ-ỿ -⁯℀-⏿①-➿\u{1F300}-\u{1FAFF}️]/u;
  for (const [field, val] of [["title", e.title], ["summary", e.summary], ["facts", JSON.stringify(e.facts ?? {})]]) {
    const m = val?.match(ODD);
    if (m) fail(`${where}: nietypowy znak "${m[0]}" (U+${m[0].codePointAt(0).toString(16).toUpperCase()}) w ${field}`);
  }
  const srcTier = srcById.get(e.refs?.[0]?.src)?.tier;
  if (srcTier === "przygoda" && e.spoiler === undefined) fail(`${where}: wpis z przygody – ustaw "spoiler": true/false`);
}
for (const e of allEntries) for (const id of e.see ?? []) if (!seen.has(id)) warn.push(`${e.id}: odnośnik do nieistniejącego ${id}`);
// Jawny wpis nie może zdradzać zaszyfrowanego ani opierać się na prywatnym źródle.
const privateIds = new Set(privateEntries.map((e) => e.id));
for (const e of entries) {
  for (const id of e.see ?? []) if (privateIds.has(id)) fail(`${e._file} › ${e.id}: jawny wpis odsyła do zaszyfrowanego ${id}`);
  for (const r of e.refs ?? []) if (srcById.get(r.src)?.tier === "kampania") fail(`${e._file} › ${e.id}: jawny wpis z prywatnego źródła ${r.src}`);
}
for (const e of privateEntries) if (e.topic) fail(`${e._file} › ${e.id}: zaszyfrowany wpis nie może mieć tematu (topic)`);

// Podgrupy menu: znane kategorie, formy i tagi, a każda podgrupa coś zawiera.
function checkSubgroups(cat, list, pool) {
  const used = new Set();
  const ids = new Set();
  for (const s of list) {
    const where = `subgroups.json › ${cat}/${s.id}`;
    if (ids.has(s.id)) fail(`${where}: zduplikowane id`);
    ids.add(s.id);
    for (const k of s.kinds ?? []) if (!tagDict.kinds[k]) fail(`${where}: nieznana forma ${k}`);
    for (const t of s.tags ?? []) if (!tagFacet[t]) fail(`${where}: nieznany tag ${t}`);
    const re = s.fact ? new RegExp(s.match) : null;
    const hits = pool.filter((e) =>
      (!s.kinds || s.kinds.includes(e.kind ?? "zasada")) &&
      (!s.tags || s.tags.some((t) => e.tags.includes(t))) &&
      (!re || re.test(String(e.facts?.[s.fact] ?? "")))
    );
    if (!hits.length) fail(`${where}: pusta podgrupa`);
    for (const e of hits) used.add(e.id);
    if (s.children) checkSubgroups(`${cat}/${s.id}`, s.children, hits);
  }
  return pool.filter((e) => !used.has(e.id)).map((e) => e.id);
}
for (const [cat, list] of Object.entries(subgroups)) {
  if (!catIds.has(cat)) fail(`subgroups.json: nieznana kategoria ${cat}`);
  const rest = checkSubgroups(cat, list, entries.filter((e) => e.category === cat));
  if (rest.length) list.push({ id: "pozostale", label: "Pozostałe", ids: rest });
}

// Zakładka „Do przejrzenia”: decyzje z data/review.json + wpisy z fragmentami ułożonymi przy konwersji.
const review = readJson(join(DATA, "review.json"));
const composed = (careers) =>
  entries
    .filter((e) => (e.kind === "profesja") === careers)
    .map((e) => ({ id: e.id, m: e.summary.match(/(Poziom|Tabel)[^.*\n]*ułożon\S+ przy konwersji/) }))
    .filter((x) => x.m)
    .map(({ id, m }) => ({ id: `wpis:${id}`, text: `${m[0]}.`, refs: [id] }));
review.push(
  { title: "Ścieżki profesji z poziomami ułożonymi przy konwersji", items: composed(true) },
  { title: "Tabele ułożone przy konwersji", items: composed(false) }
);
const reviewIds = new Set();
for (const i of review.flatMap((g) => g.items)) {
  if (reviewIds.has(i.id)) fail(`review.json: zduplikowane id ${i.id}`);
  reviewIds.add(i.id);
  for (const id of i.refs) if (!seen.has(id) || privateIds.has(id)) fail(`review.json › ${i.id}: nieznany albo zaszyfrowany wpis ${id}`);
}
// Odpowiedzi znalezione w źródłach 4 ed. i decyzjach użytkownika; bez "settled" to tylko podpowiedź.
const reviewAnswers = readJson(join(DATA, "review-answers.json"));
for (const id of Object.keys(reviewAnswers)) if (!reviewIds.has(id)) fail(`review-answers.json: nieznana pozycja ${id}`);
for (const i of review.flatMap((g) => g.items)) Object.assign(i, reviewAnswers[i.id]);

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
// Nienumerowane wklejki przesuwają druk w środku książki: pageBreaks = [[indeks pierwszej strony, przesunięcie], ...].
const breaks = (src) => srcById.get(src).pageBreaks ?? [[0, pageOffset(src)]];
const printed = (src, i) => i + breaks(src).filter(([s]) => s <= i).at(-1)[1];
const indexOf = (src, page) => page - (breaks(src).filter(([s, off]) => s + off <= page).at(-1) ?? breaks(src)[0])[1];

const haveCache = existsSync(CACHE);
const entryOriginals = {}; // kategoria -> { entryId: [{src,page,pageEnd,text}] }
if (haveCache) {
  for (const e of entries) {
    for (const r of e.refs ?? []) {
      if (!srcById.get(r.src)?.cache) continue; // mapa albo notatki: bez tekstu oryginału
      const book = raw(r.src);
      if (!book) { warn.push(`${e.id}: brak cache dla ${r.src} (uruchom tools/extract.py)`); continue; }
      const first = indexOf(r.src, r.page);
      const last = indexOf(r.src, r.pageEnd ?? r.page);
      if (first < 0 || last >= book.pages.length || last < first) { fail(`${e.id}: strona ${r.page}-${r.pageEnd ?? ""} poza ${r.src}`); continue; }
      const text = sliceSection(book.pages.slice(first, last + 1).join("\n"), r.from, r.to);
      if (text === null) { fail(`${e.id}: nie znaleziono "${r.from}" / "${r.to}" w ${r.src} s.${r.page}`); continue; }
      (entryOriginals[e.category] ??= {})[e.id] ??= [];
      entryOriginals[e.category][e.id].push({ src: r.src, page: r.page, pageEnd: r.pageEnd, text: reflow(stripFurniture(text)) });
    }
  }
}

function fullText(src) {
  const book = raw(src.id);
  if (!book) return null;
  // Sekcje wg zakładek; bez zakładek - po stronie.
  const marks = book.toc.length
    ? book.toc.map((t) => ({ title: t.title, start: t.page })).sort((a, b) => a.start - b.start)
    : book.pages.map((_, i) => ({ title: `Strona ${printed(src.id, i)}`, start: i }));
  const sections = [];
  marks.forEach((m, i) => {
    const end = Math.max(m.start, (marks[i + 1]?.start ?? book.pages.length) - 1);
    if (i + 1 < marks.length && marks[i + 1].start === m.start) return; // nadrzędna zakładka na tej samej stronie
    const text = reflow(book.pages.slice(m.start, end + 1).join("\n"));
    if (text.length > 40) sections.push({ title: m.title, page: printed(src.id, m.start), pageEnd: printed(src.id, end), text });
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
    // Skróty jawnego tekstu trzymamy lokalnie (Sources/ jest gitignored): bez zmian treści nie szyfrujemy
    // ponownie – nowy IV zmieniałby plik i puchłoby repozytorium.
    const hashPath = join(ROOT, "Sources", "_cache", "enc-hashes.json");
    const oldHashes = existsSync(hashPath) ? readJson(hashPath) : {};
    const keyId = createHash("sha256").update(cryptoMeta.salt + pass).digest("hex").slice(0, 16);
    const sameKey = oldHashes._key === keyId && cryptoMeta.check;
    if (!sameKey) cryptoMeta.check = b64(await seal(key, "kompendium-ok"));
    const hashes = { _key: keyId };

    // Pełny tekst książek (wyszukiwarka) – tylko szyfrowany, bo to praktycznie kopia źródła.
    const files = {};
    let sealed = 0;
    for (const s of sources) {
      if (!FULLTEXT_TIERS.has(s.tier)) continue;
      const ft = fullText(s);
      if (!ft) continue;
      const name = `s-${s.id}.bin`;
      const h = createHash("sha256").update(JSON.stringify(ft)).digest("hex");
      hashes[name] = h;
      files[`s:${s.id}`] = name;
      if (sameKey && oldHashes[name] === h && existsSync(join(OUT, "orig", name))) continue;
      writeFileSync(join(OUT, "orig", name), await seal(key, ft));
      sealed++;
    }
    // Wpisy kampanii: jeden plik, dołączany do indeksu po odblokowaniu.
    if (privateEntries.length) {
      const data = privateEntries.map(({ _file, ...e }) => e);
      const h = createHash("sha256").update(JSON.stringify(data)).digest("hex");
      hashes["mg.bin"] = h;
      files.mg = "mg.bin";
      if (!(sameKey && oldHashes["mg.bin"] === h && existsSync(join(OUT, "orig", "mg.bin")))) {
        writeFileSync(join(OUT, "orig", "mg.bin"), await seal(key, data));
        sealed++;
      }
      console.log(`Wpisy kampanii (zaszyfrowane): ${data.length}.`);
    } else if (cryptoMeta.files?.mg) {
      // Brak lokalnych notatek (np. świeży klon) – zostaw poprzedni plik.
      files.mg = cryptoMeta.files.mg;
    }
    for (const f of readdirSync(join(OUT, "orig"))) if (!Object.values(files).includes(f)) rmSync(join(OUT, "orig", f));
    cryptoMeta.files = files;
    writeFileSync(cryptoPath, JSON.stringify(cryptoMeta, null, 1) + "\n");
    writeFileSync(hashPath, JSON.stringify(hashes, null, 1));
    console.log(`Pełny tekst: ${Object.keys(files).length} plików, zaszyfrowano ponownie ${sealed}.`);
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
    taxonomy,
    subgroups,
    review,
    crypto: cryptoMeta
  };
  writeFileSync(join(OUT, "index.json"), JSON.stringify(index));
  console.log(`Zapisano public/data/index.json (${(JSON.stringify(index).length / 1024).toFixed(0)} KB).`);
  writeFileSync(join(ROOT, "KONFLIKTY.md"), conflictReport());
  console.log("Zapisano KONFLIKTY.md.");
  const reviewPath = join(ROOT, "DO-PRZEJRZENIA.md");
  writeFileSync(reviewPath, reviewReport(reviewPath));
  console.log("Zapisano DO-PRZEJRZENIA.md.");
}

/** Lista decyzji do przejrzenia; odpowiedzi wpisane przez użytkownika w pliku przechodzą do nowej wersji. */
function reviewReport(path) {
  const byId = new Map(entries.map((e) => [e.id, e]));
  const user = existsSync(path) ? parseReviewFile(readFileSync(path, "utf8")) : new Map();
  return renderReviewFile(review, (id) => byId.get(id).title, user);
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
