// Automatyczne odnośniki w treści wpisów: nazwy stanów, talentów, umiejętności, cech, chorób,
// zaklęć itd. stają się linkami do ich wpisów. Polska odmiana jest przybliżana tematem słowa
// (np. „Krwawienia”, „Krwawieniem” → „Krwawienie”).
import { entryTier } from "./resolve";
import type { DataIndex, Entry } from "./types";

/** Formy wpisów, których nazwy linkujemy; kolejność = pierwszeństwo przy tej samej nazwie. */
export const LINK_KINDS = [
  "stan",
  "umiejetnosc",
  "talent",
  "cecha-broni",
  "cecha-pancerza",
  "cecha-przedmiotu",
  "cecha-stworzenia",
  "choroba",
  "zaburzenie",
  "zaklecie",
  "cud",
  "blogoslawienstwo",
  "runa"
] as const;

/** Słowa zbyt ogólne, by linkować je samodzielnie (pojawiają się w zwykłych zdaniach). */
const STOP = new Set([
  "broń", "pancerz", "duży", "mały", "atak", "cechy",
  "magiczny", "spaczenie", "wybuch", "pocisk", "podmuch", "ochrona", "iluzja", "kopuła"
]);

const VOWEL = /[aeiouyąę]$/i;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Nazwa wpisu bez dopisków: „Krwawienie – aktualizacja (Pod Bronią)” → „Krwawienie”. */
export function termOf(title: string): string {
  return title.split(" – ")[0].split(" (")[0].trim();
}

/** Wzorzec jednego słowa z tolerancją końcówek fleksyjnych. */
function wordPattern(w: string): string {
  if (w.length < 5) return esc(w);
  const stem = VOWEL.test(w) ? w.slice(0, -1) : w;
  return `${esc(stem)}\\p{L}{0,4}`;
}

export interface Linker {
  re: RegExp | null;
  /** Id wpisu dla i-tej grupy wzorca. */
  ids: string[];
}

/** Buduje słownik nazw → wpis z danych (wybór: forma wpisu, potem ranga źródła). */
export function buildLinker(data: Pick<DataIndex, "entries" | "sources" | "tiers">): Linker {
  const best = new Map<string, { e: Entry; k: number; r: number }>();
  for (const e of data.entries) {
    const k = LINK_KINDS.indexOf((e.kind ?? "") as (typeof LINK_KINDS)[number]);
    if (k < 0) continue;
    const term = termOf(e.title);
    if (term.length < 4 || /^HR-/.test(term) || STOP.has(term.toLowerCase())) continue;
    if (!/^\p{Lu}/u.test(term)) continue;
    const r = data.tiers[entryTier(e, data)]?.rank ?? 99;
    const key = term.toLowerCase();
    const cur = best.get(key);
    if (!cur || k < cur.k || (k === cur.k && r < cur.r)) best.set(key, { e, k, r });
  }
  const items = [...best.values()]
    .map(({ e }) => ({ id: e.id, term: termOf(e.title) }))
    .sort((a, b) => b.term.length - a.term.length);
  if (!items.length) return { re: null, ids: [] };
  const alts = items.map((it) => `(${it.term.split(/\s+/).map(wordPattern).join("\\s+")})`);
  return {
    re: new RegExp(`(?<!\\p{L})(?:${alts.join("|")})(?!\\p{L})`, "giu"),
    ids: items.map((it) => it.id)
  };
}

export interface Segment {
  text: string;
  /** Id wpisu, jeśli fragment ma być linkiem. */
  id?: string;
}

/**
 * Dzieli tekst na fragmenty zwykłe i linki. Linkuje tylko słowa zaczynające się wielką literą,
 * pomija wpisy z `skip` i dopisuje do niego użyte id (jeden link na wpis w całym tekście).
 */
export function linkSegments(text: string, linker: Linker, skip: Set<string>): Segment[] {
  if (!linker.re) return [{ text }];
  const out: Segment[] = [];
  let last = 0;
  linker.re.lastIndex = 0;
  for (let m = linker.re.exec(text); m; m = linker.re.exec(text)) {
    const g = m.findIndex((v, i) => i > 0 && v !== undefined);
    const id = linker.ids[g - 1];
    if (!id || skip.has(id) || !/^\p{Lu}/u.test(m[0])) continue;
    if (m.index > last) out.push({ text: text.slice(last, m.index) });
    out.push({ text: m[0], id });
    skip.add(id);
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}
