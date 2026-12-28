// Podgrupy kategorii (data/subgroups.json): dopasowanie wpisów i ścieżka w adresie (#/k/magia/tajemna/ogien).
import type { DataIndex, Entry, Subgroup } from "./types";

const cache = new WeakMap<Subgroup, RegExp>();
function re(s: Subgroup): RegExp {
  let r = cache.get(s);
  if (!r) cache.set(s, (r = new RegExp(s.match ?? "")));
  return r;
}

/** Wpis należy do podgrupy, gdy spełnia wszystkie jej warunki (w obrębie warunku wystarczy jedna wartość). */
export function inSubgroup(e: Entry, s: Subgroup): boolean {
  if (s.ids) return s.ids.includes(e.id);
  if (s.kinds && !s.kinds.includes(e.kind ?? "zasada")) return false;
  if (s.tags && !s.tags.some((t) => e.tags?.includes(t))) return false;
  if (s.fact && !re(s).test(String(e.facts?.[s.fact] ?? ""))) return false;
  return true;
}

/** Ścieżka „magia/tajemna/ogien” -> kategoria i kolejne podgrupy (nieznane człony pominięte). */
export function parsePath(path: string, data: Pick<DataIndex, "subgroups">): { cat: string; chain: Subgroup[] } {
  const [cat, ...rest] = path.split("/");
  const chain: Subgroup[] = [];
  let level: Subgroup[] | undefined = data.subgroups?.[cat];
  for (const id of rest) {
    const hit: Subgroup | undefined = level?.find((s) => s.id === id);
    if (!hit) break;
    chain.push(hit);
    level = hit.children;
  }
  return { cat, chain };
}

/** Dane z dołączonymi wpisami kampanii; wpisy spoza podgrup trafiają do „Pozostałych” (jak robi to build). */
export function withPrivate(data: DataIndex, extra: Entry[]): DataIndex {
  const subgroups = { ...data.subgroups };
  for (const [cat, list] of Object.entries(subgroups)) {
    const named = list.filter((s) => !s.ids);
    const rest = extra.filter((e) => e.category === cat && !named.some((s) => inSubgroup(e, s))).map((e) => e.id);
    if (!rest.length) continue;
    const old = list.find((s) => s.ids);
    subgroups[cat] = [...named, { id: "pozostale", label: "Pozostałe", ids: [...(old?.ids ?? []), ...rest] }];
  }
  return { ...data, subgroups, entries: [...data.entries, ...extra] };
}
