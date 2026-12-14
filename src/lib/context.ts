// Kontekst sesji: gdzie są gracze i co się dzieje -> które wpisy są istotne.
import { fold } from "./fold";
import type { DataIndex, Entry, Place } from "./types";

/** Miejsce i wszyscy jego przodkowie (Altdorf -> Reikland -> Imperium -> Stary Świat). */
export function ancestors(placeId: string, places: Place[]): string[] {
  const byId = new Map(places.map((p) => [p.id, p]));
  const out: string[] = [];
  for (let p = byId.get(placeId); p; p = p.parent ? byId.get(p.parent) : undefined) out.push(p.id);
  return out;
}

/** Miejsce i wszyscy potomkowie. */
export function descendants(placeId: string, places: Place[]): string[] {
  const out = [placeId];
  for (let i = 0; i < out.length; i++) for (const p of places) if (p.parent === out[i]) out.push(p.id);
  return out;
}

/** Etykieta tagu do wyświetlenia: pierwsza litera wielka. */
export const tagLabel = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/**
 * Wynik dopasowania wpisu do kontekstu (0 = nieistotny). Miejsce: bezpośrednie trafienie albo
 * przodek/potomek; grupy związane z miejscem też się liczą. Sytuacje: tagi fasety „sytuacja”
 * (data/tags.json) – wpis musi mieć dany tag.
 */
export function contextScore(e: Entry, data: DataIndex, place: string | null, situations: string[]): number {
  let score = 0;
  if (place) {
    const near = new Set([...ancestors(place, data.places), ...descendants(place, data.places)]);
    if (e.places?.includes(place)) score += 3;
    else if (e.places?.some((p) => near.has(p))) score += 2;
    const groupHere = data.groups.filter((g) => g.places?.some((p) => near.has(p))).map((g) => g.id);
    if (e.groups?.some((g) => groupHere.includes(g))) score += 1;
  }
  const tags = new Set((e.tags ?? []).map(fold));
  for (const s of situations) if (tags.has(fold(s))) score += 2;
  return score;
}
