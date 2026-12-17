// Historia ostatnio oglądanych widoków (wpisy, wyszukiwania, kategorie…) do cofania i ponawiania.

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

/** Stos „wstecz” i „dalej”; w obu najbliższy bieżącemu widok jest ostatni. */
export interface NavStacks {
  back: string[];
  forward: string[];
}

/** Dokłada widoki na stos (w podanej kolejności), bez powtórzeń i bez bieżącego, z limitem. */
function stack(list: string[], add: string[], current: string, max: number): string[] {
  let out = list;
  for (const h of add) out = [...out.filter((x) => x !== normHash(h)), normHash(h)];
  return out.filter((x) => x !== current).slice(-max);
}

/**
 * Przejście wstecz do `back[i]`: bieżący widok i pominięte nowsze trafiają na stos „dalej”
 * (najbliższy celowi na wierzchu), tak że można do nich wrócić.
 */
export function stepBack(s: NavStacks, current: string, i: number, max = HISTORY_MAX): NavStacks & { target?: string } {
  const target = s.back[i];
  if (target === undefined) return s;
  const skipped = s.back.slice(i + 1).reverse();
  const t = normHash(target);
  return {
    target,
    back: s.back.slice(0, i).filter((x) => x !== t),
    forward: stack(s.forward, [current, ...skipped], t, max)
  };
}

/** Przejście dalej do `forward[j]`: bieżący widok i pominięte trafiają z powrotem do historii. */
export function stepForward(s: NavStacks, current: string, j: number, max = HISTORY_MAX): NavStacks & { target?: string } {
  const target = s.forward[j];
  if (target === undefined) return s;
  const skipped = s.forward.slice(j + 1).reverse();
  const t = normHash(target);
  return {
    target,
    back: stack(s.back, [current, ...skipped], t, max),
    forward: s.forward.slice(0, j).filter((x) => x !== t)
  };
}
