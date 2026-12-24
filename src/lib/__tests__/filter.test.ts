import { describe, expect, it } from "vitest";
import data from "../../../public/data/index.json";
import { applyFilter, emptyFilter, filterFromQuery, filterToQuery, tagCounts } from "../filter";
import { inSubgroup, parsePath } from "../subgroups";
import type { DataIndex, Entry, Subgroup } from "../types";

const d = data as unknown as DataIndex;
const byId = (id: string) => d.entries.find((e) => e.id === id)!;

describe("filtry", () => {
  it("kilka tagów naraz zawęża listę, a „dowolny” ją poszerza", () => {
    const f = { ...emptyFilter(), tags: ["magia tajemna", "ogień"] };
    const both = applyFilter(d.entries, f);
    const any = applyFilter(d.entries, { ...f, any: true });
    expect(both.map((e) => e.id)).toContain("zaklecie-gorejacy-miecz-rhuin");
    expect(both.every((e) => f.tags.every((t) => e.tags?.includes(t)))).toBe(true);
    expect(any.length).toBeGreaterThan(both.length);
  });

  it("słowa kluczowe działają bez polskich znaków i w dowolnej kolejności", () => {
    const hits = applyFilter(d.entries, { ...emptyFilter(), text: "rhuin gorejacy" });
    expect(hits.map((e) => e.id)).toContain("zaklecie-gorejacy-miecz-rhuin");
    const tag = applyFilter(d.entries, { ...emptyFilter(), text: "aqshy rhuin" });
    expect(tag.map((e) => e.id)).toContain("zaklecie-gorejacy-miecz-rhuin");
  });

  it("liczniki tagów mówią, ile wpisów zostanie po dołożeniu tagu", () => {
    const f = { ...emptyFilter(), tags: ["magia tajemna"] };
    expect(tagCounts(d.entries, f).get("ogień")).toBe(applyFilter(d.entries, { ...f, tags: ["magia tajemna", "ogień"] }).length);
  });

  it("zapis w adresie wraca do tych samych filtrów", () => {
    const f = { text: "miecz ogień", body: true, tags: ["ogień", "dwór i intryga"], any: true, kinds: ["zaklecie"], src: "core" };
    expect(filterFromQuery(new URLSearchParams(filterToQuery(f)))).toEqual(f);
    expect(filterToQuery(emptyFilter())).toBe("");
  });
});

describe("tagi i podgrupy", () => {
  it("zaklęcia dostają tagi z Tradycji", () => {
    expect(byId("zaklecie-gorejacy-miecz-rhuin").tags).toEqual(expect.arrayContaining(["magia", "magia tajemna", "aqshy", "ogień"]));
    const bare = d.entries.filter((e) => e.kind === "zaklecie" && !d.subgroups.magia.some((s) => s.id !== "zasady" && inSubgroup(e, s)));
    expect(bare.map((e) => `${e.id}: ${e.facts?.Tradycja}`)).toEqual([]);
  });

  it("drugi zapis tagu nie zostaje w danych", () => {
    const old = new Set(Object.keys(d.taxonomy.aliases));
    expect(d.entries.filter((e) => e.tags?.some((t) => old.has(t)))).toEqual([]);
  });

  it("ścieżka menu prowadzi do podgrupy, a nieznany człon jest pomijany", () => {
    expect(parsePath("magia/tajemna/ogien", d).chain.map((s) => s.id)).toEqual(["tajemna", "ogien"]);
    expect(parsePath("magia/nie-ma", d).chain).toEqual([]);
  });

  it("każda podgrupa ma wpisy", () => {
    const empty: string[] = [];
    const walk = (list: Subgroup[], pool: Entry[], path: string) => {
      for (const s of list) {
        const hit = pool.filter((e) => inSubgroup(e, s));
        if (!hit.length) empty.push(`${path}/${s.id}`);
        if (s.children) walk(s.children, hit, `${path}/${s.id}`);
      }
    };
    for (const [cat, list] of Object.entries(d.subgroups)) walk(list, d.entries.filter((e) => e.category === cat), cat);
    expect(empty).toEqual([]);
  });
});
