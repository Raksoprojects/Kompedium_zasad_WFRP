// Automatyczne odnośniki w treści wpisów.
// Linkujemy nazwy zasad i elementów mechaniki (stany, umiejętności, talenty, cechy, zaklęcia…),
// a także miejsca, grupy (rasy, kulty, wrogów) i inne opisane rzeczy (BN-i, organizacje, artefakty).
// Polska odmiana jest przybliżana tematem słowa („Krwawienia” → „Krwawienie”, „Reiklandu” → „Reikland”).
//
// Nazwy będące zwykłymi słowami („Mały”, „Pocisk”, „Szczęście”) linkujemy tylko w kontekście mechaniki:
// na liście po etykiecie („Cechy:”, „Talenty:”, „Zaklęcia:”…), po słowie określającym rodzaj
// („Cecha”, „talent”, „Stan”, „zaklęcie”…), przed wartością („Strach (2)”, „Broń +7”) albo w kolumnie
// tabeli o takim nagłówku. Etykieta wskazuje też rodzaj, gdy ta sama nazwa ma kilka znaczeń.
import { editionOf, entryTier, OLD_EDITION_PENALTY } from "./resolve";
import type { DataIndex } from "./types";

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
  "runa",
  "rytual",
  "mutacja",
  "mikstura",
  "artefakt",
  "przedmiot",
  "bron",
  "pancerz",
  "profesja",
  "stworzenie",
  "rasa",
  "organizacja",
  "kult",
  "bn",
  "miejsce"
] as const;

/** Rodzaje, których jednowyrazowe nazwy są często zwykłymi słowami – linkowane tylko w kontekście. */
const WEAK_KINDS = new Set([
  "talent", "cecha-broni", "cecha-pancerza", "cecha-przedmiotu", "cecha-stworzenia", "zaklecie", "cud",
  "blogoslawienstwo", "runa", "rytual", "mutacja", "mikstura", "przedmiot", "bron", "pancerz",
  "profesja", "stworzenie", "organizacja", "kult"
]);
/** Rodzaje zapisywane z wartością lub specjalizacją: „Strach (2)”, „Broń +7”, „Szczęście 3”, „Sztuka (Pisarstwo)”. */
const VALUE_KINDS = [
  "cecha-stworzenia", "cecha-broni", "cecha-pancerza", "cecha-przedmiotu", "talent", "umiejetnosc", "stan", "choroba"
];
/** Rodzaje z nazwami własnymi: wymagamy, by każde znaczące słowo było wielką literą. */
const PROPER_KINDS = new Set(["bn", "organizacja", "kult", "miejsce", "artefakt"]);
/** Słowa łączące w nazwach własnych. */
const CONNECTORS = new Set(["von", "van", "der", "de", "da", "z", "ze", "i", "w", "na", "pod", "nad", "od", "do", "la", "le", "du"]);
/** Zawsze tylko w kontekście (słowa potoczne niezależnie od rodzaju). */
const ALWAYS_WEAK = new Set([
  "broń", "pancerz", "atak", "kamień", "skarbce", "ochrona", "szczęście", "sztuka", "wiedza", "język", "modlitwa",
  "ludzie", "człowiek"
]);
/** Grupy, których nie linkujemy (zbyt ogólne). */
const SKIP_GROUPS = new Set(["ludzie"]);
/** Typy grup, które linkujemy. */
const GROUP_TYPES = new Set(["rasa", "kult", "bóg Chaosu", "wrogowie", "organizacja"]);
/** Imiona bogów jako odnośniki do grup kultów. */
const GOD_ALIASES: Record<string, string> = {
  Manann: "kult-mannana", Morr: "kult-morra", Myrmidia: "kult-myrmidii", Ranald: "kult-ranalda",
  Rhya: "kult-rhyi", Shallya: "kult-shallyi", Sigmar: "kult-sigmara", Taal: "kult-taala",
  Ulryk: "kult-ulryka", Verena: "kult-vereny"
};

/** Kontekst mechaniki: słowo-etykieta → rodzaje wpisów, które wskazuje. */
const CTX_KINDS: [RegExp, string[]][] = [
  [/^cech/i, ["cecha-stworzenia", "cecha-broni", "cecha-pancerza", "cecha-przedmiotu"]],
  [/^(zalet|wad)/i, ["cecha-broni", "cecha-pancerza", "cecha-przedmiotu", "cecha-stworzenia"]],
  [/^talent/i, ["talent"]],
  [/^umiej/i, ["umiejetnosc"]],
  [/^(zaklę|zaklec|proste|tajemne|tradycj|czarownictwo|demonologi|nekromancj|niebios|ogie|życi|śmier|cieni|metal|świat|zwierz|tzeentch|nurgl|slaanesh|magia)/i, ["zaklecie"]],
  [/^cud/i, ["cud"]],
  [/^błogosław/i, ["blogoslawienstwo"]],
  [/^stan/i, ["stan"]],
  [/^mutacj/i, ["mutacja"]],
  [/^run/i, ["runa"]],
  [/^rytuał/i, ["rytual"]],
  [/^profesj/i, ["profesja"]],
  [/^(wyposażeni|broń|bronie|pancerz)/i, ["przedmiot", "bron", "pancerz", "artefakt"]],
  [/^(choroba|choroby)/i, ["choroba"]]
];
/** Etykieta listy „Słowo:” lub „Słowo Słowo:” na końcu tekstu przed dopasowaniem. */
const LABEL_RE = /(\p{L}+(?:\s\p{L}+){0,3})\s*:([^:]*)$/u;
/** Słowo-rodzaj tuż przed dopasowaniem (z jednym słowem przerwy). */
const KIND_WORD_RE = /(?<!\p{L})(Cech\p{L}*|cech\p{L}*|[Tt]alent\p{L}*|[Ss]tan(?:u|y|em|ie)?|[Zz]aklę\p{L}*|[Cc]ud(?:u|em|y|ów)?|[Uu]miejętnoś\p{L}*|[Zz]alet\p{L}*|[Ww]ad[aęy]|[Mm]utacj\p{L}*|[Pp]rofesj\p{L}*|[Rr]un[aęy])\s+(?:\p{L}+\s+)?$/u;

const VOWEL = /[aeiouyąę]$/i;
/** Końcówki przypadków (po odcięciu końcowej samogłoski tematu); celowo bez końcówek czasowników. */
const ENDINGS = "(?:owie|owi|ach|ami|ego|emu|ymi|imi|zie|cie|iem|em|om|ie|iu|ze|ce|ów|ej|ym|ich|im|ii|ią|ia|a|ą|ę|e|i|y|o|u)?";
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Nazwa wpisu bez dopisków: „Krwawienie – aktualizacja (Pod Bronią)” → „Krwawienie”. */
export function termOf(title: string): string {
  return title.split(" – ")[0].split(" (")[0].trim();
}

/** Wzorzec jednego słowa z tolerancją końcówek fleksyjnych. */
function wordPattern(w: string): string {
  if (w.length < 4 || !/\p{L}$/u.test(w)) return esc(w);
  const stem = VOWEL.test(w) ? w.slice(0, -1) : w;
  return `${esc(stem)}${ENDINGS}`;
}

export interface Target {
  /** Klucz unikalności, np. „e:stany-krwawienie”, „p:altdorf”, „g:kult-sigmara”. */
  key: string;
  href: string;
  title: string;
  kind: string;
  rank: number;
}

interface Term {
  text: string;
  pattern: string;
  weak: boolean;
  /** Kandydaci w kolejności pierwszeństwa. */
  targets: Target[];
}

export interface Linker {
  /** Wzorce wg pierwszej (wielkiej) litery – sprawdzane tylko tam, gdzie zaczyna się słowo. */
  byFirst: Map<string, { re: RegExp; terms: Term[] }>;
  size: number;
}

/** Buduje słownik nazw z danych. */
export function buildLinker(data: Pick<DataIndex, "entries" | "sources" | "tiers"> & Partial<Pick<DataIndex, "places" | "groups">>): Linker {
  const terms = new Map<string, Term>();
  const add = (text: string, t: Target, weakKind: boolean) => {
    const clean = text.trim();
    if (clean.length < 3 || !/^\p{Lu}/u.test(clean)) return;
    // nazwy o tym samym wzorcu odmiany („Magiczny”/„Magiczna”) to jeden termin z wieloma celami
    const pattern = clean.split(/\s+/).map(wordPattern).join("\\s+");
    const key = pattern.toLowerCase();
    const single = !/\s/.test(clean);
    const weak = ALWAYS_WEAK.has(clean.toLowerCase()) || (weakKind && single);
    const cur = terms.get(key);
    if (!cur) terms.set(key, { text: clean, pattern, weak, targets: [t] });
    else {
      if (!cur.targets.some((x) => x.key === t.key)) cur.targets.push(t);
      cur.weak = cur.weak && weak;
    }
  };

  // miejsca i grupy – najpierw, by miały pierwszeństwo przed wpisami o tej samej nazwie
  for (const p of data.places ?? []) {
    const t = { key: `p:${p.id}`, href: `#/miejsca/${p.id}`, title: p.name, kind: "miejsce", rank: -2 };
    for (const n of [p.name, ...(p.aliases ?? [])]) add(n, t, false);
  }
  for (const g of data.groups ?? []) {
    if (!GROUP_TYPES.has(g.type) || SKIP_GROUPS.has(g.id)) continue;
    add(g.name.split(" (")[0], { key: `g:${g.id}`, href: `#/grupy/${g.id}`, title: g.name, kind: "grupa", rank: -1 }, false);
  }
  for (const [god, id] of Object.entries(GOD_ALIASES)) {
    const g = data.groups?.find((x) => x.id === id);
    if (g) add(god, { key: `g:${id}`, href: `#/grupy/${id}`, title: g.name, kind: "grupa", rank: -1 }, false);
  }

  for (const e of data.entries) {
    const k = LINK_KINDS.indexOf((e.kind ?? "") as (typeof LINK_KINDS)[number]);
    if (k < 0) continue;
    const term = termOf(e.title);
    if (term.length < 3 || /^HR-/.test(term)) continue;
    const words = term.split(/\s+/);
    if (PROPER_KINDS.has(e.kind!)) {
      if (!words.every((w) => CONNECTORS.has(w) || /^\p{Lu}/u.test(w))) continue;
      if (e.kind === "bn" && words.length < 2) continue;
    }
    // Ta sama nazwa w kilku edycjach: odnośnik prowadzi do wpisu 4 ed.
    const r = (data.tiers[entryTier(e, data)]?.rank ?? 99) + (editionOf(e, data) ? OLD_EDITION_PENALTY * 10 : 0);
    add(term, { key: `e:${e.id}`, href: `#/e/${e.id}`, title: e.title, kind: e.kind!, rank: k * 100 + r }, WEAK_KINDS.has(e.kind!));
  }

  const byFirst = new Map<string, { re: RegExp; terms: Term[] }>();
  const groups = new Map<string, Term[]>();
  for (const t of terms.values()) {
    t.targets.sort((a, b) => a.rank - b.rank);
    const f = t.text[0].toUpperCase();
    if (!groups.has(f)) groups.set(f, []);
    groups.get(f)!.push(t);
  }
  for (const [f, list] of groups) {
    list.sort((a, b) => b.text.length - a.text.length);
    const alts = list.map((t) => `(${t.pattern})`);
    byFirst.set(f, { re: new RegExp(`(?:${alts.join("|")})(?!\\p{L})`, "iuy"), terms: list });
  }
  return { byFirst, size: terms.size };
}

/** Kontekst bloku tekstu (akapit, punkt listy, komórka tabeli). */
export interface BlockContext {
  /** Tekst bloku przed bieżącym fragmentem. */
  prefix?: string;
  /** Nagłówek kolumny tabeli, jeśli fragment jest w komórce. */
  header?: string;
}

/** Rodzaje wskazane kontekstem mechaniki; [] = kontekst bez wskazania rodzaju; null = brak kontekstu. */
export function mechContext(before: string, after: string, header?: string): string[] | null {
  const kindsOf = (word: string) => CTX_KINDS.find(([re]) => re.test(word))?.[1];
  const kw = KIND_WORD_RE.exec(before);
  if (kw) return kindsOf(kw[1]) ?? [];
  const lab = LABEL_RE.exec(before);
  // etykieta działa do końca zdania (kropka i nowe zdanie przerywają listę)
  if (lab && !/[.!?]\s+\p{Lu}/u.test(lab[2])) {
    const words = lab[1].split(/\s+/);
    for (const w of words.reverse()) {
      const k = kindsOf(w);
      if (k) return k;
    }
  }
  if (header) {
    const k = kindsOf(header.trim().split(/\s+/)[0] ?? "");
    if (k) return k;
  }
  // wartość lub krótka specjalizacja tuż po nazwie
  if (/^\s*(?:\+?\d|\((?:\+?\d|[^()\d]{1,30}\)))/.test(after)) return VALUE_KINDS;
  return null;
}

/** Czy pozycja leży w niezamkniętym nawiasie (np. specjalizacja „Język (Magiczny)”, „Rozmiar (Mały)”). */
function inParens(before: string): boolean {
  let depth = 0;
  for (let i = before.length - 1; i >= 0 && i > before.length - 80; i--) {
    const c = before[i];
    if (c === ")") depth--;
    else if (c === "(" && ++depth > 0) return true;
  }
  return false;
}

export interface Segment {
  text: string;
  href?: string;
  title?: string;
  /** Klucz celu (do testów i pomijania powtórzeń). */
  key?: string;
}

const WORD_START = /(?<![\p{L}\p{N}])\p{Lu}/gu;

/**
 * Dzieli tekst na fragmenty zwykłe i odnośniki. `skip` – klucze celów do pominięcia; użyte cele
 * są do niego dopisywane (jeden odnośnik na cel w całym wpisie).
 */
export function linkSegments(text: string, linker: Linker, skip: Set<string>, ctx: BlockContext = {}): Segment[] {
  const out: Segment[] = [];
  let last = 0;
  WORD_START.lastIndex = 0;
  for (let m = WORD_START.exec(text); m; m = WORD_START.exec(text)) {
    if (m.index < last) continue;
    const bucket = linker.byFirst.get(m[0]);
    if (!bucket) continue;
    bucket.re.lastIndex = m.index;
    const mm = bucket.re.exec(text);
    if (!mm) continue;
    const g = mm.findIndex((v, i) => i > 0 && v !== undefined);
    const term = bucket.terms[g - 1];
    if (!term) continue;
    const end = m.index + mm[0].length;
    const before = (ctx.prefix ?? "") + text.slice(0, m.index);
    const kinds = mechContext(before, text.slice(end), ctx.header);
    let target: Target | undefined;
    for (const k of kinds ?? []) if ((target = term.targets.find((t) => t.kind === k))) break;
    if (!target) {
      // słowo potoczne: tylko w kontekście, zgodnym rodzajem i nie jako dopisek w nawiasie
      if (term.weak && (kinds === null || kinds.length > 0 || inParens(before))) continue;
      target = term.targets[0];
    }
    if (skip.has(target.key)) {
      // już podlinkowane: przeskocz całą nazwę, by nie linkować jej części („Percepcji [Magicznej]”)
      WORD_START.lastIndex = end;
      continue;
    }
    if (m.index > last) out.push({ text: text.slice(last, m.index) });
    out.push({ text: mm[0], href: target.href, title: target.title, key: target.key });
    skip.add(target.key);
    last = end;
    WORD_START.lastIndex = end;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out.length ? out : [{ text }];
}
