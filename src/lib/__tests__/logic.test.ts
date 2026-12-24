import { describe, expect, it } from "vitest";
import { fold } from "../fold";
import { mergeStates, emptyState, normalizeState } from "../merge";
import { resolveTopic, choicesForTier, entryTier } from "../resolve";
import { ancestors, descendants, contextScore } from "../context";
import { snippet } from "../search";
import type { DataIndex, Entry } from "../types";
// @ts-expect-error moduł JS narzędzi bez typów
import { reflow, sliceSection, stripHeaders } from "../../../tools/text.mjs";

const data = {
  builtAt: "",
  tiers: {
    homebrew: { rank: 0, label: "", canon: false },
    pomoce: { rank: 1, label: "", canon: true },
    "rdzen-mod": { rank: 2, label: "", canon: true },
    rdzen: { rank: 3, label: "", canon: true },
    oficjalne: { rank: 4, label: "", canon: true },
    starsze: { rank: 5, label: "", canon: true },
    fan: { rank: 6, label: "", canon: false },
    przygoda: { rank: 7, label: "", canon: false }
  },
  sources: [
    { id: "core", tier: "rdzen" },
    { id: "pb", tier: "rdzen-mod" },
    { id: "fan1", tier: "fan" }
  ],
  categories: [],
  places: [
    { id: "imperium", name: "Imperium", type: "" },
    { id: "reikland", name: "Reikland", type: "", parent: "imperium" },
    { id: "altdorf", name: "Altdorf", type: "", parent: "reikland" },
    { id: "ostland", name: "Ostland", type: "", parent: "imperium" }
  ],
  groups: [{ id: "kult-sigmara", name: "Kult Sigmara", type: "", places: ["reikland"] }],
  entries: [],
  topics: {},
  crypto: null
} as unknown as DataIndex;

const e = (id: string, src: string | null, extra: Partial<Entry> = {}): Entry => ({
  id,
  title: id,
  category: "walka",
  summary: "x",
  refs: src ? [{ src, page: 1 }] : [],
  ...extra
});

describe("fold", () => {
  it("zwija polskie znaki", () => expect(fold("Pościg ŁÓDŹ żółć")).toBe("poscig lodz zolc"));
  it("zachowuje długość (snippet używa indeksów)", () => expect(fold("Źdźbło").length).toBe(6));
});

describe("resolveTopic", () => {
  const core = e("core-v", "core");
  const pb = e("pb-v", "pb");
  const fan = e("fan-v", "fan1");
  const dom = e("dom-v", null, { status: "dom" });

  it("hierarchia: Pod Bronią wygrywa z podstawką", () => expect(resolveTopic([core, pb], data, "hierarchia").id).toBe("pb-v"));
  it("hierarchia: zasada domowa wygrywa ze wszystkim", () =>
    expect(resolveTopic([core, pb, dom], data, "hierarchia").id).toBe("dom-v"));
  it("kanon: pomija domowe i fanowskie", () => expect(resolveTopic([fan, core, dom], data, "kanon").id).toBe("core-v"));
  it("kanon: fanowski, gdy nie ma innego", () => expect(resolveTopic([fan], data, "kanon").id).toBe("fan-v"));
  it("wybór użytkownika ma pierwszeństwo", () => expect(resolveTopic([core, pb], data, "hierarchia", "core-v").id).toBe("core-v"));
  it("nieistniejący wybór -> polityka", () => expect(resolveTopic([core, pb], data, "hierarchia", "gone").id).toBe("pb-v"));
  it("entryTier", () => {
    expect(entryTier(dom, data)).toBe("homebrew");
    expect(entryTier(fan, data)).toBe("fan");
  });
  it("hurtowy wybór poziomu", () => {
    const byId = new Map([core, pb, fan].map((x) => [x.id, x]));
    expect(choicesForTier({ t1: ["core-v", "pb-v"], t2: ["fan-v"] }, byId, data, "rdzen")).toEqual({ t1: "core-v" });
  });
});

describe("mergeStates", () => {
  it("bierze nowszą wartość per klucz", () => {
    const a = emptyState();
    const b = emptyState();
    a.notes.x = { v: "stara", t: 1 };
    b.notes.x = { v: "nowa", t: 2 };
    a.notes.y = { v: "tylko A", t: 5 };
    b.resolutions.t = { v: "pb-v", t: 3 };
    const m = mergeStates(a, b);
    expect(m.notes.x.v).toBe("nowa");
    expect(m.notes.y.v).toBe("tylko A");
    expect(m.resolutions.t.v).toBe("pb-v");
    expect(mergeStates(b, a).notes.x.v).toBe("nowa");
  });
  it("normalizeState uzupełnia braki", () => {
    expect(normalizeState({ notes: { a: { v: "1", t: 1 } } }).favorites).toEqual({});
    expect(normalizeState({ notes: {} }).reviewed).toEqual({});
    expect(normalizeState(null).policy.v).toBe("hierarchia");
  });
});

describe("kontekst", () => {
  it("przodkowie i potomkowie", () => {
    expect(ancestors("altdorf", data.places)).toEqual(["altdorf", "reikland", "imperium"]);
    expect(descendants("reikland", data.places)).toEqual(["reikland", "altdorf"]);
  });
  it("punktacja miejsca, grupy i sytuacji", () => {
    expect(contextScore(e("a", "core", { places: ["altdorf"] }), data, "altdorf", [])).toBe(3);
    expect(contextScore(e("b", "core", { places: ["reikland"] }), data, "altdorf", [])).toBe(2);
    expect(contextScore(e("c", "core", { places: ["ostland"] }), data, "altdorf", [])).toBe(0);
    expect(contextScore(e("d", "core", { groups: ["kult-sigmara"] }), data, "altdorf", [])).toBe(1);
    expect(contextScore(e("w", "core", { category: "ruch", tags: ["woda", "pływanie"] }), data, null, ["woda"])).toBe(2);
    expect(contextScore(e("x", "core", { category: "ruch", tags: ["pływanie"] }), data, null, ["woda"])).toBe(0);
  });
});

describe("snippet", () => {
  it("znajduje trafienie bez polskich znaków", () => expect(snippet("Długi tekst o pościgu konnym", "poscig", 5)).toContain("pościg"));
});

describe("tekst z PDF", () => {
  it("usuwa żywą paginę i znak wodny", () => {
    const t = "WARHAMMER FANTASY ROLEPLAY\n164\nTreść\nJan Kowalski (Order #123)\nZASADY V";
    expect(stripHeaders(t)).toBe("Treść");
  });
  it("wycina sekcję między nagłówkami mimo łamania wierszy", () => {
    const t = "Wstęp\nPościg\nSceny desperackich\npogoni.\nSTANY\nStany odzwierciedlają";
    expect(sliceSection(t, "Pościg Sceny", "STANY Stany")).toBe("Pościg\nSceny desperackich\npogoni.\n");
    expect(sliceSection(t, "Brak", null)).toBeNull();
  });
  it("skleja akapity i zostawia punkty listy", () => {
    const r = reflow("Akapit, który\nciągnie się dalej.\n• Punkt pierwszy\n• Punkt drugi.\n1: Krok jeden.\n2: Krok dwa.");
    expect(r.split("\n")).toEqual(["Akapit, który ciągnie się dalej.", "• Punkt pierwszy", "• Punkt drugi.", "1: Krok jeden.", "2: Krok dwa."]);
  });
});
