import { describe, expect, it } from "vitest";
import { buildEntryIndex } from "../search";
import type { DataIndex } from "../types";

const data = {
  categories: [{ id: "walka", label: "Walka" }],
  places: [],
  groups: [],
  entries: Array.from({ length: 250 }, (_, i) => ({ id: `e${i}`, title: i === 249 ? "Pościg" : `Wpis ${i}`, category: "walka", summary: "Treść" }))
} as unknown as DataIndex;

describe("buildEntryIndex", () => {
  it("indeksuje wszystkie porcje i szuka bez polskich znaków", async () => {
    const ix = await buildEntryIndex(data);
    expect(ix.documentCount).toBe(250);
    expect(ix.search("poscig")[0].id).toBe("e249");
    expect(ix.search("PoŚcig")[0].id).toBe("e249");
  });
});
