// Zaszyfrowane wpisy kampanii: dołączanie do indeksu i brak przecieku do jawnych danych.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { withPrivate } from "../subgroups";
import type { DataIndex, Entry } from "../types";

const ROOT = join(import.meta.dirname, "..", "..", "..");
const entry = (id: string, x: Partial<Entry> = {}): Entry => ({ id, title: id, category: "lore", summary: "x", ...x });

describe("wpisy kampanii", () => {
  const data = {
    entries: [entry("a", { kind: "miejsce" })],
    subgroups: { lore: [{ id: "miejsca", label: "Miejsca", kinds: ["miejsce"] }] }
  } as unknown as DataIndex;

  it("dołącza wpisy, a niepasujące do podgrup daje do „Pozostałych”", () => {
    const d = withPrivate(data, [entry("b", { kind: "miejsce" }), entry("c", { kind: "bn" })]);
    expect(d.entries.map((e) => e.id)).toEqual(["a", "b", "c"]);
    expect(d.subgroups.lore.map((s) => s.id)).toEqual(["miejsca", "pozostale"]);
    expect(d.subgroups.lore[1].ids).toEqual(["c"]);
    expect(data.subgroups.lore).toHaveLength(1);
  });

  it("dopisuje do istniejących „Pozostałych”", () => {
    const withRest = { ...data, subgroups: { lore: [...data.subgroups.lore, { id: "pozostale", label: "Pozostałe", ids: ["z"] }] } } as DataIndex;
    expect(withPrivate(withRest, [entry("c", { kind: "bn" })]).subgroups.lore[1].ids).toEqual(["z", "c"]);
  });

  const dir = join(ROOT, "Sources", "wpisy-mg");
  it.runIf(existsSync(dir))("nie przecieka do jawnych plików", () => {
    const ids = readdirSync(dir).filter((f) => f.endsWith(".json"))
      .flatMap((f) => (JSON.parse(readFileSync(join(dir, f), "utf8")) as Entry[]).map((e) => e.id));
    const pub = readFileSync(join(ROOT, "public", "data", "index.json"), "utf8");
    expect(ids.filter((id) => pub.includes(`"${id}"`))).toEqual([]);
  });
});
