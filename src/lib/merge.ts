// Stan użytkownika synchronizowany między urządzeniami. Każda wartość ma znacznik czasu,
// scalanie bierze nowszą wartość dla każdego klucza osobno (bez utraty zmian z dwóch urządzeń).

export interface Stamped<T> {
  v: T;
  t: number;
}

export interface UserState {
  version: 1;
  /** temat -> wybrany wariant (id wpisu); v === null = powrót do polityki */
  resolutions: Record<string, Stamped<string | null>>;
  policy: Stamped<string>;
  notes: Record<string, Stamped<string>>;
  favorites: Record<string, Stamped<boolean>>;
  context: Stamped<{ place: string | null; tags: string[] }>;
}

export function emptyState(): UserState {
  return {
    version: 1,
    resolutions: {},
    policy: { v: "hierarchia", t: 0 },
    notes: {},
    favorites: {},
    context: { v: { place: null, tags: [] }, t: 0 }
  };
}

const newer = <T>(a: Stamped<T> | undefined, b: Stamped<T> | undefined): Stamped<T> | undefined =>
  !a ? b : !b ? a : b.t > a.t ? b : a;

function mergeMap<T>(a: Record<string, Stamped<T>>, b: Record<string, Stamped<T>>): Record<string, Stamped<T>> {
  const out: Record<string, Stamped<T>> = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = newer(a[k], v)!;
  return out;
}

export function mergeStates(a: UserState, b: UserState): UserState {
  return {
    version: 1,
    resolutions: mergeMap(a.resolutions, b.resolutions),
    policy: newer(a.policy, b.policy)!,
    notes: mergeMap(a.notes, b.notes),
    favorites: mergeMap(a.favorites, b.favorites),
    context: newer(a.context, b.context)!
  };
}

/** Uzupełnia brakujące pola (np. stan zapisany starszą wersją). */
export function normalizeState(raw: unknown): UserState {
  const base = emptyState();
  if (!raw || typeof raw !== "object") return base;
  const r = raw as Partial<UserState>;
  return {
    version: 1,
    resolutions: r.resolutions ?? base.resolutions,
    policy: r.policy ?? base.policy,
    notes: r.notes ?? base.notes,
    favorites: r.favorites ?? base.favorites,
    context: r.context ?? base.context
  };
}
