// Historia ostatnio oglądanych widoków (wpisy, wyszukiwania, kategorie…) do cofania.

export const HISTORY_MAX = 8;

/** Normalizuje hash: pusty albo „#/” to start. */
export const normHash = (h: string) => (h && h !== "#" && h !== "#/" ? h : "#/");

/**
 * Dopisuje opuszczony widok `prev` na koniec historii (najnowszy ostatni).
 * Pomija powtórzenia (także starsze wystąpienia tego samego widoku) i obcina do `max`.
 */
export function pushHistory(list: string[], prev: string, next: string, max = HISTORY_MAX): string[] {
  const p = normHash(prev);
  if (p === normHash(next)) return list;
  const out = list.filter((h) => h !== p);
  out.push(p);
  return out.slice(-max);
}
