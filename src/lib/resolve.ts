// Rozstrzyganie wariantów tej samej zasady (tematy).
import type { DataIndex, Entry, TierId } from "./types";

export type Policy = "hierarchia" | "kanon";

export const POLICY_LABEL: Record<Policy, string> = {
  hierarchia: "Hierarchia: domowe › Pomoce › Pod Bronią/Wiatry Magii › podstawka › oficjalne › starsze edycje › fanowskie",
  kanon: "Tylko kanon: fanowskie i domowe tylko, gdy brak oficjalnego wariantu"
};

/** Dodatek do rangi wpisów spoza 4 ed.: zawsze za wszystkimi wpisami 4 ed. */
export const OLD_EDITION_PENALTY = 1000;

const NON_CANON: TierId[] = ["fan", "przygoda", "homebrew"];

/** Poziom źródła wpisu: homebrew dla zasad domowych, inaczej poziom pierwszego źródła. */
export function entryTier(e: Entry, data: Pick<DataIndex, "sources">): TierId {
  if (e.status === "dom") return "homebrew";
  const src = data.sources.find((s) => s.id === e.refs?.[0]?.src);
  return src?.tier ?? "fan";
}

/** Ranga wg polityki: mniejsza = ważniejsza. */
export function policyRank(tier: TierId, rank: number, policy: Policy): number {
  return policy === "kanon" && NON_CANON.includes(tier) ? 100 + rank : rank;
}

/**
 * Wariant obowiązujący dla tematu: wybór użytkownika (jeśli wciąż istnieje), inaczej wg polityki.
 * Remis rangi rozstrzyga kolejność w danych (stabilnie).
 */
export function resolveTopic(
  variants: Entry[],
  data: Pick<DataIndex, "sources" | "tiers">,
  policy: Policy,
  choice?: string | null
): Entry {
  if (choice) {
    const chosen = variants.find((v) => v.id === choice);
    if (chosen) return chosen;
  }
  const scored = variants.map((v, i) => {
    const tier = entryTier(v, data);
    // Wariant ze starszej edycji nigdy nie wypiera wariantu 4 ed. (też fanowskiego).
    const old = editionOf(v, data) ? OLD_EDITION_PENALTY : 0;
    return { v, i, r: old + policyRank(tier, data.tiers[tier].rank, policy) };
  });
  scored.sort((a, b) => a.r - b.r || a.i - b.i);
  return scored[0].v;
}

/** Hurtowy wybór: dla każdego tematu z wariantem z danego poziomu wybierz ten wariant. */
export function choicesForTier(
  topics: Record<string, string[]>,
  byId: Map<string, Entry>,
  data: Pick<DataIndex, "sources">,
  tier: TierId
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [topic, ids] of Object.entries(topics)) {
    const hit = ids.find((id) => {
      const e = byId.get(id);
      return e && entryTier(e, data) === tier;
    });
    if (hit) out[topic] = hit;
  }
  return out;
}

/**
 * Edycja zasad źródła wpisu, jeśli inna niż 4 ed. (np. „2 ed.”), albo null.
 * Fanowskie dodatki z innych edycji: lore wprost, mechanika do konwersji na 4 ed.
 */
export function editionOf(e: Entry, data: Pick<DataIndex, "sources">): string | null {
  const ed = data.sources.find((s) => s.id === e.refs?.[0]?.src)?.edition;
  const m = ed?.match(/^(\d)ed$/);
  return m && m[1] !== "4" ? `${m[1]} ed.` : null;
}

/** Objaśnienie znacznika edycji: czy mechanika wpisu jest już przeliczona na 4 ed., czy dopiero czeka. */
export function editionNote(e: Entry, edition: string): string {
  const f = String(e.facts?.["Edycja"] ?? "");
  if (f.startsWith("Konwersja")) return `Treść z ${edition}, mechanika przeliczona na 4 ed.`;
  if (/do konwersji/.test(f)) return `Mechanika z ${edition}, jeszcze nieprzeliczona na 4 ed.`;
  return `Źródło do ${edition}`;
}

export type SectionId = "4ed" | "starsze" | "bn";

/** Zakładki list i wyników: zasady i wiedza 4 ed. oddzielone od starszych edycji i od statystyk BN. */
export const SECTIONS: { id: SectionId; label: string; icon: string; desc: string }[] = [
  { id: "4ed", label: "4 ed.", icon: "📗", desc: "Zasady, wiedza i porady z 4 edycji oraz zasady domowe" },
  { id: "starsze", label: "Starsze edycje", icon: "📜", desc: "Treść z 1–3 edycji, której nie ma w 4 ed.; mechanika przeliczona albo oznaczona do przeliczenia" },
  { id: "bn", label: "Statystyki BN", icon: "👤", desc: "Bohaterowie niezależni z profilem cech (wszystkie edycje)" }
];

/** Tabela profilu cech (kolumna WW). */
const STAT_TABLE = /\|\s*WW\s*\|/;

/** Zakładka wpisu. Statystyki BN mają pierwszeństwo przed edycją, stworzenia zostają w swojej edycji. */
export function sectionOf(e: Entry, data: Pick<DataIndex, "sources">): SectionId {
  if (e.kind === "profil-bn" || (e.kind === "bn" && STAT_TABLE.test(e.summary))) return "bn";
  return editionOf(e, data) ? "starsze" : "4ed";
}

/** Podział na zakładki z zachowaniem kolejności; w statystykach BN najpierw 4 ed. */
export function bySection(entries: Entry[], data: Pick<DataIndex, "sources">): Record<SectionId, Entry[]> {
  const out: Record<SectionId, Entry[]> = { "4ed": [], starsze: [], bn: [] };
  for (const e of entries) out[sectionOf(e, data)].push(e);
  out.bn = [...out.bn.filter((e) => !editionOf(e, data)), ...out.bn.filter((e) => editionOf(e, data))];
  return out;
}

/** Pierwsza niepusta zakładka (domyślnie 4 ed.). */
export const firstSection = (g: Record<SectionId, Entry[]>): SectionId => SECTIONS.find((s) => g[s.id].length)?.id ?? "4ed";

/** Formy wpisów opisowych (miejsce, grupa, tło) – nie są oznaczane jako treść z przygody, chyba że to spoiler. */
const DESCRIPTIVE_KINDS = new Set(["miejsce", "lore", "organizacja", "kult", "rasa"]);

/**
 * Nazwa przygody/kampanii, z której pochodzi wpis, albo null.
 * Z ksiąg przygód i kampanii: fabuła (spoiler) zawsze, mechanika i postacie też, opisy miejsc i grup nie.
 * Z innych ksiąg tylko gotowe przygody i zaczepki (kind „przygoda”); ich sekrety MG to zwykły spoiler.
 */
export function adventureOf(e: Entry, data: Pick<DataIndex, "sources">): string | null {
  const src = data.sources.find((s) => s.id === e.refs?.[0]?.src);
  const name = src?.campaign ?? (src?.tier === "przygoda" ? src.title : null);
  if (name) return e.spoiler || e.kind === "przygoda" || !DESCRIPTIVE_KINDS.has(e.kind ?? "") ? name : null;
  if (e.kind === "przygoda") return `Przygody – ${src?.short ?? "?"}`;
  return null;
}
