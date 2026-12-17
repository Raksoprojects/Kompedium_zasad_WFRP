import { describe, expect, it } from "vitest";
import { buildLinker, linkSegments, termOf } from "../autolink";
import { pushHistory } from "../history";
import type { DataIndex, Entry } from "../types";

const data = {
  tiers: { rdzen: { rank: 3, label: "", canon: true }, fan: { rank: 5, label: "", canon: false } },
  sources: [
    { id: "core", tier: "rdzen" },
    { id: "fan1", tier: "fan" }
  ],
  entries: [
    { id: "stany-krwawienie", title: "Krwawienie", kind: "stan", refs: [{ src: "core", page: 1 }] },
    { id: "fan-krwawienie", title: "Krwawienie (fan)", kind: "stan", refs: [{ src: "fan1", page: 1 }] },
    { id: "talent-szosty-zmysl", title: "Szósty Zmysł", kind: "talent", refs: [{ src: "core", page: 1 }] },
    { id: "um-bron-biala", title: "Broń Biała", kind: "umiejetnosc", refs: [{ src: "core", page: 1 }] },
    { id: "cs-bron", title: "Broń", kind: "cecha-stworzenia", refs: [{ src: "core", page: 1 }] },
    { id: "lore-x", title: "Krwawienie w historii", kind: "lore", refs: [{ src: "core", page: 1 }] }
  ] as unknown as Entry[]
} as unknown as DataIndex;

describe("autolink", () => {
  const linker = buildLinker(data);
  const ids = (t: string, skip = new Set<string>()) => linkSegments(t, linker, skip).filter((s) => s.id).map((s) => [s.text, s.id]);

  it("obcina dopiski z tytułu", () => {
    expect(termOf("Krwawienie – aktualizacja (Pod Bronią)")).toBe("Krwawienie");
  });
  it("łapie odmianę i wybiera wpis z ważniejszego źródła", () => {
    expect(ids("Można nałożyć 1 Stan Krwawienia.")).toEqual([["Krwawienia", "stany-krwawienie"]]);
  });
  it("linkuje wielowyrazowe nazwy i najdłuższe dopasowanie", () => {
    expect(ids("Ma talent Szósty Zmysł i Broń Biała (Podstawowa) 45.")).toEqual([
      ["Szósty Zmysł", "talent-szosty-zmysl"],
      ["Broń Biała", "um-bron-biala"]
    ]);
  });
  it("pomija małe litery, słowa ogólne, pominięte wpisy i powtórzenia", () => {
    expect(ids("krwawienie Broń stoi")).toEqual([]);
    expect(ids("Krwawienie i znów Krwawienie")).toHaveLength(1);
    expect(ids("Krwawienie", new Set(["stany-krwawienie"]))).toEqual([]);
  });
  it("nie dopasowuje fragmentu dłuższego słowa", () => {
    expect(ids("Przekrwawienie")).toEqual([]);
  });
});

describe("historia", () => {
  it("dopisuje, usuwa powtórzenia i obcina do 8", () => {
    let h: string[] = [];
    for (let i = 0; i < 10; i++) h = pushHistory(h, `#/e/${i}`, `#/e/${i + 1}`);
    expect(h).toHaveLength(8);
    expect(h[7]).toBe("#/e/9");
    h = pushHistory(h, "#/e/5", "#/e/x");
    expect(h.filter((x) => x === "#/e/5")).toHaveLength(1);
    expect(h[7]).toBe("#/e/5");
  });
  it("nie zapisuje przejścia na ten sam widok, a pusty hash to start", () => {
    expect(pushHistory([], "#/", "")).toEqual([]);
    expect(pushHistory([], "", "#/e/a")).toEqual(["#/"]);
  });
});
