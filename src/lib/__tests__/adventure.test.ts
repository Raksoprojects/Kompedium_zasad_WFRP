import { describe, expect, it } from "vitest";
import { adventureOf, editionNote, editionOf } from "../resolve";
import type { Entry, Source } from "../types";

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
