// Ujednolicenie tagów wpisu wg data/tags.json: aliasy (drugi zapis tego samego) i tagi pochodne (z formy i faktów).

/** Zwraca funkcję (wpis) -> tagi po ujednoliceniu, bez powtórzeń. */
export function tagNormalizer({ aliases = {}, derived = [] }) {
  const rules = derived.map((r) => ({ ...r, re: r.match ? new RegExp(r.match) : null }));
  return (e) => {
    const out = new Set((e.tags ?? []).map((t) => aliases[t] ?? t));
    for (const r of rules) {
      if (r.kind && r.kind !== e.kind) continue;
      if (r.fact && !r.re.test(String(e.facts?.[r.fact] ?? ""))) continue;
      for (const t of r.tags) out.add(t);
    }
    return [...out];
  };
}
