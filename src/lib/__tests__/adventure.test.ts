import { describe, expect, it } from "vitest";
import { adventureOf, bySection, editionNote, editionOf, firstSection, resolveTopic, sectionOf } from "../resolve";
import type { DataIndex, Entry, Source } from "../types";

const src = (id: string, tier: Source["tier"], campaign?: string): Source =>
  ({ id, title: id.toUpperCase(), short: id, edition: "4ed", tier, lang: "pl", file: "", campaign }) as Source;
const data = { sources: [src("core", "rdzen"), src("iwr", "oficjalne", "Imperium w Ruinie"), src("ub", "przygoda"), src("alt", "oficjalne")] };
const e = (s: string, kind?: string, spoiler?: boolean): Entry => ({ id: "x", title: "x", category: "c", summary: "", refs: [{ src: s, page: 1 }], kind, spoiler });

describe("adventureOf", () => {
  it("oznacza fabułę i mechanikę z kampanii", () => {
    expect(adventureOf(e("iwr", "przygoda", true), data)).toBe("Imperium w Ruinie");
    expect(adventureOf(e("iwr", "stan"), data)).toBe("Imperium w Ruinie");
    expect(adventureOf(e("ub", "bn"), data)).toBe("UB");
  });
  it("nie oznacza opisów miejsc i grup z kampanii, chyba że są spoilerem", () => {
    expect(adventureOf(e("iwr", "miejsce"), data)).toBeNull();
    expect(adventureOf(e("iwr", "organizacja"), data)).toBeNull();
    expect(adventureOf(e("iwr", "lore", true), data)).toBe("Imperium w Ruinie");
  });
  it("z innych ksiąg tylko przygody i zaczepki; sekrety MG to zwykły spoiler", () => {
    expect(adventureOf(e("core", "przygoda", true), data)).toBe("Przygody – core");
    expect(adventureOf(e("alt", "bn", true), data)).toBeNull();
    expect(adventureOf(e("core", "talent"), data)).toBeNull();
  });
});

describe("editionOf", () => {
  const d2 = { sources: [src("core", "rdzen"), { ...src("we", "fan"), edition: "2ed" }, { ...src("lf", "fan"), edition: "3ed" }] };
  it("oznacza tylko źródła z innych edycji niż 4 ed.", () => {
    expect(editionOf(e("we", "talent"), d2)).toBe("2 ed.");
    expect(editionOf(e("lf", "lore"), d2)).toBe("3 ed.");
    expect(editionOf(e("core", "talent"), d2)).toBeNull();
  });
});

describe("editionNote", () => {
  it("odróżnia mechanikę przeliczoną, czekającą i samo lore", () => {
    const f = (Edycja?: string) => ({ ...e("we", "bn"), facts: Edycja ? { Edycja } : undefined });
    expect(editionNote(f("Konwersja z 2 ed."), "2 ed.")).toContain("przeliczona na 4 ed.");
    expect(editionNote(f("2 ed. – do konwersji na 4 ed."), "2 ed.")).toContain("nieprzeliczona");
    expect(editionNote(f(), "2 ed.")).toBe("Źródło do 2 ed.");
  });
});

describe("zakładki edycji i statystyk BN", () => {
  const old = { ...src("k2", "starsze"), edition: "2ed" } as Source;
  const d = {
    sources: [src("core", "rdzen"), src("ue", "fan"), old],
    tiers: { rdzen: { rank: 3 }, starsze: { rank: 5 }, fan: { rank: 6 } }
  } as unknown as DataIndex;
  const stat = "| WW | US |\n|---|---|\n| 40 | 30 |";
  it("rozdziela 4 ed., starsze edycje i profile BN", () => {
    expect(sectionOf(e("core", "profesja"), d)).toBe("4ed");
    expect(sectionOf(e("k2", "profesja"), d)).toBe("starsze");
    expect(sectionOf({ ...e("core", "bn"), summary: stat }, d)).toBe("bn");
    expect(sectionOf(e("k2", "profil-bn"), d)).toBe("bn");
    expect(sectionOf(e("core", "bn"), d)).toBe("4ed");
    expect(sectionOf({ ...e("core", "stworzenie"), summary: stat }, d)).toBe("4ed");
  });
  it("wiedza o świecie i porady ze starszych edycji są w głównej zakładce, mechanika osobno", () => {
    for (const k of ["lore", "miejsce", "organizacja", "przygoda", "bn"]) expect(sectionOf(e("k2", k), d)).toBe("4ed");
    expect(sectionOf(e("k2", "tabela"), d)).toBe("4ed");
    expect(sectionOf({ ...e("k2", "tabela"), facts: { Edycja: "Konwersja z 2 ed." } }, d)).toBe("starsze");
    expect(sectionOf({ ...e("k2"), facts: { Edycja: "2 ed. – do konwersji na 4 ed." } }, d)).toBe("starsze");
  });
  it("domyślnie pokazuje 4 ed., a bez niej pierwszą niepustą", () => {
    expect(firstSection(bySection([e("k2", "talent"), e("core", "lore")], d))).toBe("4ed");
    expect(firstSection(bySection([e("k2", "talent")], d))).toBe("starsze");
  });
  it("starsza edycja nie wypiera 4 ed., nawet fanowskiej", () => {
    const a = { ...e("k2", "talent"), id: "a" };
    const b = { ...e("ue", "talent"), id: "b" };
    expect(resolveTopic([a, b], d, "hierarchia").id).toBe("b");
    expect(resolveTopic([a, b], d, "kanon").id).toBe("b");
  });
  it("5 edycja stoi pod 4 ed., a nad 2 ed.", () => {
    const d5 = {
      sources: [...d.sources, { ...src("k5", "nowsze"), edition: "5ed" }],
      tiers: { ...d.tiers, nowsze: { rank: 4.5 } }
    } as unknown as DataIndex;
    const v = (s: string) => ({ ...e(s, "talent"), id: s });
    for (const p of ["hierarchia", "kanon"] as const) {
      expect(resolveTopic([v("k2"), v("k5")], d5, p).id).toBe("k5");
      expect(resolveTopic([v("k5"), v("core")], d5, p).id).toBe("core");
    }
  });
});
