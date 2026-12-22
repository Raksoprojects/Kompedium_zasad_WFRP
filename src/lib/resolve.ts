// Rozstrzyganie wariantów tej samej zasady (tematy).
import type { DataIndex, Entry, TierId } from "./types";

export type Policy = "hierarchia" | "kanon";

export const POLICY_LABEL: Record<Policy, string> = {
  hierarchia: "Hierarchia: domowe › Pomoce › Pod Bronią/Wiatry Magii › podstawka › oficjalne › starsze edycje › fanowskie",
  kanon: "Tylko kanon: fanowskie i domowe tylko, gdy brak oficjalnego wariantu"
};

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
    return { v, i, r: policyRank(tier, data.tiers[tier].rank, policy) };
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
