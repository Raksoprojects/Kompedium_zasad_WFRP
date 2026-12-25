// DO-PRZEJRZENIA.md: ponowne wygenerowanie nie może zgubić odpowiedzi użytkownika.
import { describe, expect, it } from "vitest";
import { parseReviewFile, renderReviewFile } from "../../../tools/review-file.mjs";

const groups = [
  {
    title: "Ogólne",
    items: [
      { id: "ceny", text: "Ceny przeliczone.", refs: ["a"], answer: "Zostaje.", settled: true },
      { id: "wpis:b", text: "Poziom 4 ułożony.", refs: ["b"] }
    ]
  }
];
const title = (id: string) => `Tytuł ${id}`;
const empty = renderReviewFile(groups, title, new Map());

describe("plik do przejrzenia", () => {
  it("rozdziela pozycje czekające od rozstrzygniętych", () => {
    expect(empty).toContain("## Czeka na Ciebie (1)");
    expect(empty).toContain("## Ma już odpowiedź (1)");
    expect(empty.indexOf("`wpis:b`")).toBeLessThan(empty.indexOf("`ceny`"));
  });

  it("zachowuje krzyżyk i wieloliniową odpowiedź, także z końcami linii Windows", () => {
    const edited = empty
      .replace("- [ ] `wpis:b`", "- [x] `wpis:b`")
      .replace("Twoja odpowiedź:\n\n## Ma", "Twoja odpowiedź: Srebro 3\n- zamiast Złota\n\nresztę zostaw\n\n## Ma")
      .replaceAll("\n", "\r\n");
    const user = parseReviewFile(edited);
    expect(user.get("wpis:b")).toEqual({ checked: true, note: "Srebro 3\n- zamiast Złota\n\nresztę zostaw" });
    const again = renderReviewFile(groups, title, user);
    expect(parseReviewFile(again)).toEqual(user);
    expect(renderReviewFile(groups, title, parseReviewFile(again))).toBe(again);
  });

  it("nie gubi odpowiedzi do pozycji usuniętej z listy", () => {
    const user = new Map([["stara", { checked: false, note: "ważne" }]]);
    const out = renderReviewFile(groups, title, user);
    expect(parseReviewFile(out).get("stara")).toEqual({ checked: false, note: "ważne" });
  });
});
