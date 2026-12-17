import { describe, expect, it } from "vitest";
import { buildLinker, linkSegments, termOf } from "../autolink";
import { pushHistory, stepBack, stepForward } from "../history";
import type { DataIndex, Entry } from "../types";

const data = {
  tiers: { rdzen: { rank: 3, label: "", canon: true }, fan: { rank: 5, label: "", canon: false } },
  sources: [
    { id: "core", tier: "rdzen" },
    { id: "fan1", tier: "fan" }
  ],
  places: [
    { id: "altdorf", name: "Altdorf", type: "miasto" },
    { id: "reikland", name: "Reikland", type: "prowincja" }
  ],
  groups: [
    { id: "kult-sigmara", name: "Kult Sigmara", type: "kult" },
    { id: "klasy", name: "Klasy", type: "kategoria" }
  ],
  entries: [
    { id: "stany-krwawienie", title: "Krwawienie", kind: "stan", refs: [{ src: "core", page: 1 }] },
    { id: "fan-krwawienie", title: "Krwawienie (fan)", kind: "stan", refs: [{ src: "fan1", page: 1 }] },
    { id: "talent-szosty-zmysl", title: "Szósty Zmysł", kind: "talent", refs: [{ src: "core", page: 1 }] },
    { id: "talent-maly", title: "Mały", kind: "talent", refs: [{ src: "core", page: 1 }] },
    { id: "um-bron-biala", title: "Broń Biała", kind: "umiejetnosc", refs: [{ src: "core", page: 1 }] },
    { id: "cs-bron", title: "Broń", kind: "cecha-stworzenia", refs: [{ src: "core", page: 1 }] },
    { id: "cs-magiczny", title: "Magiczny", kind: "cecha-stworzenia", refs: [{ src: "core", page: 1 }] },
    { id: "zal-magiczna", title: "Magiczna", kind: "cecha-broni", refs: [{ src: "core", page: 1 }] },
    { id: "zak-pocisk", title: "Pocisk", kind: "zaklecie", refs: [{ src: "core", page: 1 }] },
    { id: "zak-magiczny-pocisk", title: "Magiczny Pocisk", kind: "zaklecie", refs: [{ src: "core", page: 1 }] },
    { id: "bn-karl-franz", title: "Karl Franz", kind: "bn", refs: [{ src: "core", page: 1 }] },
    { id: "lore-x", title: "Krwawienie w historii", kind: "lore", refs: [{ src: "core", page: 1 }] }
  ] as unknown as Entry[]
} as unknown as DataIndex;

describe("autolink", () => {
  const linker = buildLinker(data);
  const keys = (t: string, skip = new Set<string>(), prefix = "") =>
    linkSegments(t, linker, skip, { prefix }).filter((s) => s.key).map((s) => [s.text, s.key]);

  it("obcina dopiski z tytułu", () => {
    expect(termOf("Krwawienie – aktualizacja (Pod Bronią)")).toBe("Krwawienie");
  });
  it("łapie odmianę i wybiera wpis z ważniejszego źródła", () => {
    expect(keys("Można nałożyć 1 Stan Krwawienia.")).toEqual([["Krwawienia", "e:stany-krwawienie"]]);
  });
  it("linkuje wielowyrazowe nazwy i najdłuższe dopasowanie", () => {
    expect(keys("Ma talent Szósty Zmysł i Broń Biała (Podstawowa) 45.")).toEqual([
      ["Szósty Zmysł", "e:talent-szosty-zmysl"],
      ["Broń Biała", "e:um-bron-biala"]
    ]);
    expect(keys("Rzuca Magiczny Pocisk.")).toEqual([["Magiczny Pocisk", "e:zak-magiczny-pocisk"]]);
  });
  it("linkuje miejsca, grupy (z imion bogów) i BN-ów", () => {
    expect(keys("Altdorf – stolica Imperium i prowincji Reiklandu, siedziba Kultu Sigmara. Karla Franza")).toEqual([
      ["Altdorf", "p:altdorf"],
      ["Reiklandu", "p:reikland"],
      ["Kultu Sigmara", "g:kult-sigmara"],
      ["Karla Franza", "e:bn-karl-franz"]
    ]);
    expect(keys("Modli się do Sigmara.")).toEqual([["Sigmara", "g:kult-sigmara"]]);
  });
  it("słowa potoczne linkuje tylko w kontekście mechaniki", () => {
    expect(keys("Mały chłopiec. Pocisk trafił. Magiczny las. Broń stoi.")).toEqual([]);
    expect(keys("Talenty: Mały, Szósty Zmysł")).toEqual([
      ["Mały", "e:talent-maly"],
      ["Szósty Zmysł", "e:talent-szosty-zmysl"]
    ]);
    expect(keys("Cechy: Broń +7, Magiczny")).toEqual([
      ["Broń", "e:cs-bron"],
      ["Magiczny", "e:cs-magiczny"]
    ]);
    expect(keys("Zaklęcia: Pocisk")).toEqual([["Pocisk", "e:zak-pocisk"]]);
    expect(keys("broń ma Zaletę Magiczna")).toEqual([["Magiczna", "e:zal-magiczna"]]);
    expect(keys("ma talent Mały")).toEqual([["Mały", "e:talent-maly"]]);
  });
  it("etykieta działa do końca zdania i bierze prefiks bloku", () => {
    expect(keys("Mały. Potem Mały", new Set(), "Talenty: ")).toEqual([["Mały", "e:talent-maly"]]);
  });
  it("nie linkuje dopisków w nawiasie ani niezgodnego rodzaju", () => {
    expect(keys("Umiejętności: Język (Magiczny)")).toEqual([]);
    expect(keys("Cechy: Rozmiar (Mały)")).toEqual([]);
  });
  it("pomija małe litery, pominięte wpisy i powtórzenia", () => {
    expect(keys("krwawienie stoi")).toEqual([]);
    expect(keys("Krwawienie i znów Krwawienie")).toHaveLength(1);
    expect(keys("Krwawienie", new Set(["e:stany-krwawienie"]))).toEqual([]);
  });
  it("nie dopasowuje fragmentu dłuższego słowa ani końcówek czasownika", () => {
    expect(keys("Przekrwawienie")).toEqual([]);
    expect(keys("Altdorfczyk")).toEqual([]);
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
  it("cofanie odkłada widoki na stos „dalej”, a ponawianie wraca", () => {
    const s0 = { back: ["#/e/a", "#/e/b", "#/e/c"], forward: [] as string[] };
    const s1 = stepBack(s0, "#/e/d", 2);
    expect(s1).toEqual({ target: "#/e/c", back: ["#/e/a", "#/e/b"], forward: ["#/e/d"] });
    // skok o kilka wstecz: pominięte też da się ponowić, najbliższy na wierzchu
    const s2 = stepBack(s1, "#/e/c", 0);
    expect(s2).toEqual({ target: "#/e/a", back: [], forward: ["#/e/d", "#/e/c", "#/e/b"] });
    const s3 = stepForward(s2, "#/e/a", 2);
    expect(s3).toEqual({ target: "#/e/b", back: ["#/e/a"], forward: ["#/e/d", "#/e/c"] });
    const s4 = stepForward(s3, "#/e/b", 0);
    expect(s4).toEqual({ target: "#/e/d", back: ["#/e/a", "#/e/b", "#/e/c"], forward: [] });
  });
});
