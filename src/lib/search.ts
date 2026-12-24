import MiniSearch, { type SearchResult } from "minisearch";
import { fold } from "./fold";
import type { DataIndex, Entry, FullTextSection } from "./types";

const options = {
  processTerm: (term: string) => (term.length < 2 ? null : fold(term)),
  searchOptions: { prefix: true, fuzzy: 0.2, combineWith: "AND" as const }
};

export interface EntryDoc {
  id: string;
  title: string;
  tags: string;
  summary: string;
  meta: string;
}

/** Indeks wpisów: tytuł i tagi ważniejsze od treści skrótu. Budowany porcjami, żeby nie blokować ekranu. */
export async function buildEntryIndex(data: DataIndex): Promise<MiniSearch<EntryDoc>> {
  const cat = new Map(data.categories.map((c) => [c.id, c.label]));
  const place = new Map(data.places.map((p) => [p.id, [p.name, ...(p.aliases ?? [])].join(" ")]));
  const group = new Map(data.groups.map((g) => [g.id, g.name]));
  const ms = new MiniSearch<EntryDoc>({
    fields: ["title", "tags", "summary", "meta"],
    storeFields: ["id"],
    ...options,
    searchOptions: { ...options.searchOptions, boost: { title: 4, tags: 2, meta: 1.5 } }
  });
  await ms.addAllAsync(
    data.entries.map((e: Entry) => ({
      id: e.id,
      title: e.title,
      tags: (e.tags ?? []).join(" "),
      summary: e.summary.replace(/[*|#_-]/g, " "),
      meta: [
        cat.get(e.category),
        e.kind ? data.taxonomy?.kinds[e.kind] : "",
        ...Object.values(e.facts ?? {}),
        ...(e.places ?? []).map((p) => place.get(p)),
        ...(e.groups ?? []).map((g) => group.get(g))
      ].join(" ")
    })),
    { chunkSize: 100 }
  );
  return ms;
}

export interface SectionDoc extends FullTextSection {
  id: string;
  src: string;
}

/** Indeks pełnego tekstu odszyfrowanych źródeł. */
export function buildFullTextIndex(): MiniSearch<SectionDoc> {
  return new MiniSearch<SectionDoc>({
    fields: ["title", "text"],
    // "text" to referencja do tego samego napisu co w odszyfrowanym pakiecie – bez kopiowania.
    storeFields: ["src", "title", "page", "pageEnd", "text"],
    ...options,
    searchOptions: { ...options.searchOptions, boost: { title: 3 } }
  });
}

/** Fragment tekstu wokół pierwszego trafienia (dopasowanie bez polskich znaków). */
export function snippet(text: string, query: string, radius = 120): string {
  const terms = query.split(/\s+/).map(fold).filter((t) => t.length > 1);
  const folded = fold(text);
  let pos = -1;
  let len = 0;
  for (const t of terms) {
    pos = folded.indexOf(t);
    len = t.length;
    if (pos >= 0) break;
  }
  if (pos < 0) return text.slice(0, radius * 2) + "…";
  const start = Math.max(0, pos - radius);
  const end = pos + len + radius;
  return (start > 0 ? "…" : "") + text.slice(start, end) + (end < text.length ? "…" : "");
}

export type { SearchResult };
