// Plik DO-PRZEJRZENIA.md: generowany, ale odpowiedzi i odhaczenia użytkownika przechodzą do nowej wersji.
const ANSWER = "Twoja odpowiedź:";

/**
 * Odczytuje z istniejącego pliku odhaczenia i odpowiedzi użytkownika.
 * @param {string} text
 * @returns {Map<string, { checked: boolean, note: string }>}
 */
export function parseReviewFile(text) {
  const out = new Map();
  let id = "";
  let collecting = false;
  for (const line of text.split(/\r?\n/)) {
    const item = line.match(/^\s*[-*] \[([ xX]?)\] `([^`]+)`/);
    if (item) {
      id = item[2];
      collecting = false;
      out.set(id, { checked: item[1].toLowerCase() === "x", note: "" });
      continue;
    }
    if (/^#{1,3} /.test(line)) {
      id = "";
      collecting = false;
      continue;
    }
    if (!id) continue;
    const at = collecting ? -1 : line.indexOf(ANSWER);
    if (at >= 0) {
      collecting = true;
      out.get(id).note = line.slice(at + ANSWER.length).trim();
    } else if (collecting) {
      out.get(id).note += `\n${line.trim()}`;
    }
  }
  for (const v of out.values()) v.note = v.note.trim();
  return out;
}

/**
 * @param {{ title: string, items: { id: string, text: string, refs: string[], answer?: string, settled?: boolean }[] }[]} groups
 * @param {(id: string) => string} titleOf
 * @param {Map<string, { checked: boolean, note: string }>} user
 */
export function renderReviewFile(groups, titleOf, user) {
  const all = groups.flatMap((g) => g.items);
  const settled = all.filter((i) => i.settled).length;
  const lines = [
    "# Do przejrzenia",
    "",
    "Decyzje podjęte przy przenoszeniu treści z 1. i 2. edycji.",
    "",
    `Wpisz odpowiedź po „${ANSWER}” (może mieć kilka linii) albo postaw \`x\` w nawiasie, gdy pozycja pasuje bez zmian.`,
    "Resztę pliku odtwarza `npm run data`; Twoje odpowiedzi i krzyżyki zostają zachowane.",
    "Odhaczenia w aplikacji (zakładka Do przejrzenia) są osobne i tu się nie pojawiają.",
    ""
  ];
  const section = (title, wanted) => {
    lines.push(`## ${title}`, "");
    for (const g of groups) {
      const items = g.items.filter((i) => Boolean(i.settled) === wanted);
      if (!items.length) continue;
      lines.push(`### ${g.title} (${items.length})`, "");
      for (const i of items) {
        const mine = user.get(i.id);
        const names = i.refs.map((id) => `${titleOf(id)} (\`${id}\`)`).join("; ");
        lines.push(`- [${mine?.checked ? "x" : " "}] \`${i.id}\` – ${i.text}${names ? ` – ${names}` : ""}`);
        if (i.answer) lines.push(`  - ${i.settled ? "Odpowiedź" : "Podpowiedź"}: ${i.answer}`);
        lines.push(`  - ${ANSWER}${mine?.note ? ` ${mine.note.split("\n").join("\n    ")}` : ""}`);
      }
      lines.push("");
    }
  };
  section(`Czeka na Ciebie (${all.length - settled})`, false);
  section(`Ma już odpowiedź (${settled})`, true);
  // Pozycja mogła zniknąć z listy, ale odpowiedzi użytkownika nie wolno zgubić.
  const known = new Set(all.map((i) => i.id));
  const orphans = [...user].filter(([id, v]) => !known.has(id) && v.note);
  if (orphans.length) {
    lines.push("## Odpowiedzi do pozycji, których już nie ma", "");
    for (const [id, v] of orphans) lines.push(`- [${v.checked ? "x" : " "}] \`${id}\``, `  - ${ANSWER} ${v.note.split("\n").join("\n    ")}`);
    lines.push("");
  }
  return lines.join("\n");
}
