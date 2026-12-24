// Filtrowanie list wpisów: słowa kluczowe, wiele tagów naraz, formy wpisu i źródło. Stan zapisany w adresie.
import { fold } from "./fold";
import type { Entry } from "./types";

export interface Filter {
  text: string;
  /** Szukaj słów także w treści, nie tylko w nazwie, tagach i danych wpisu. */
  body: boolean;
  tags: string[];
  /** true: wystarczy jeden z tagów; false: wpis musi mieć wszystkie. */
  any: boolean;
  kinds: string[];
  src: string;
}

export const emptyFilter = (): Filter => ({ text: "", body: false, tags: [], any: false, kinds: [], src: "" });

const SEP = "|";
const list = (s: string | null) => (s ? s.split(SEP).filter(Boolean) : []);

export function filterFromQuery(q: URLSearchParams): Filter {
  return { text: q.get("q") ?? "", body: q.get("w") === "1", tags: list(q.get("t")), any: q.get("m") === "1", kinds: list(q.get("f")), src: q.get("z") ?? "" };
}

export function filterToQuery(f: Filter): string {
  const p = new URLSearchParams();
  if (f.text.trim()) p.set("q", f.text.trim());
  if (f.body) p.set("w", "1");
  if (f.tags.length) p.set("t", f.tags.join(SEP));
  if (f.any && f.tags.length > 1) p.set("m", "1");
  if (f.kinds.length) p.set("f", f.kinds.join(SEP));
  if (f.src) p.set("z", f.src);
  return p.toString();
}

const kindOf = (e: Entry) => e.kind ?? "zasada";

const heads = new WeakMap<Entry, string>();
const bodies = new WeakMap<Entry, string>();
/** Nazwa, tagi i dane wpisu bez polskich znaków (liczone raz). */
function head(e: Entry): string {
  let s = heads.get(e);
  if (s === undefined) heads.set(e, (s = fold([e.title, ...(e.tags ?? []), ...Object.values(e.facts ?? {})].join(" "))));
  return s;
}
function body(e: Entry): string {
  let s = bodies.get(e);
  if (s === undefined) bodies.set(e, (s = fold(e.summary)));
  return s;
}

/** Każde słowo zapytania musi wystąpić w nazwie, tagach lub danych wpisu (opcjonalnie też w treści). */
export function matchesText(e: Entry, words: string[], inBody: boolean): boolean {
  return words.every((w) => head(e).includes(w) || (inBody && body(e).includes(w)));
}

export const wordsOf = (text: string) => fold(text).split(/\s+/).filter(Boolean);

/** `skip` pomija jeden warunek – do liczenia, ile wpisów dałoby dodanie kolejnej wartości. */
export function applyFilter(entries: Entry[], f: Filter, skip?: "tags" | "kinds" | "src"): Entry[] {
  const words = wordsOf(f.text);
  return entries.filter(
    (e) =>
      (skip === "kinds" || !f.kinds.length || f.kinds.includes(kindOf(e))) &&
      (skip === "src" || !f.src || Boolean(e.refs?.some((r) => r.src === f.src))) &&
      (skip === "tags" ||
        !f.tags.length ||
        (f.any ? f.tags.some((t) => e.tags?.includes(t)) : f.tags.every((t) => e.tags?.includes(t)))) &&
      (!words.length || matchesText(e, words, f.body))
  );
}

/** Ile wpisów ma dany tag przy bieżących filtrach (przy „wszystkie” – po dołożeniu do już wybranych). */
export function tagCounts(entries: Entry[], f: Filter): Map<string, number> {
  const n = new Map<string, number>();
  for (const e of applyFilter(entries, f, f.any ? "tags" : undefined)) for (const t of e.tags ?? []) n.set(t, (n.get(t) ?? 0) + 1);
  return n;
}

export function kindCounts(entries: Entry[], f: Filter): Map<string, number> {
  const n = new Map<string, number>();
  for (const e of applyFilter(entries, f, "kinds")) n.set(kindOf(e), (n.get(kindOf(e)) ?? 0) + 1);
  return n;
}
