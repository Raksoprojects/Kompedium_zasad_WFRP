// Pokazuje tagi wpisów spoza słownika data/tags.json (z liczbą użyć i podobnymi istniejącymi).
//   node tools/tags.mjs            lista nowych tagów
//   node tools/tags.mjs --add      dopisuje je do fasety "temat" (po przejrzeniu listy!)
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const DATA = join(dirname(fileURLToPath(import.meta.url)), "..", "data");
const dictPath = join(DATA, "tags.json");
const dict = JSON.parse(readFileSync(dictPath, "utf8"));
const known = new Set([...Object.values(dict.tags).flat(), ...Object.keys(dict.aliases ?? {})]);
const fold = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ł/g, "l");

const fresh = new Map();
for (const f of readdirSync(join(DATA, "entries")).filter((x) => x.endsWith(".json"))) {
  for (const e of JSON.parse(readFileSync(join(DATA, "entries", f), "utf8"))) {
    for (const t of e.tags ?? []) if (!known.has(t)) fresh.set(t, (fresh.get(t) ?? 0) + 1);
  }
}
for (const [t, n] of [...fresh].sort()) {
  const similar = [...known].filter((k) => fold(k) === fold(t) || (fold(k).startsWith(fold(t).slice(0, 5)) && t.length > 4));
  console.log(`${t}  (${n})${similar.length ? "   ~ " + similar.join(", ") : ""}`);
}
if (process.argv.includes("--add") && fresh.size) {
  dict.tags.temat = [...dict.tags.temat, ...[...fresh.keys()].filter((t) => t === t.toLowerCase())].sort((a, b) => a.localeCompare(b, "pl"));
  const txt = JSON.stringify(dict, null, 2).replace(/\[\n\s+("[^\]]*?)\n\s+\]/g, (m, body) => "[" + body.replace(/\n\s+/g, " ") + "]");
  writeFileSync(dictPath, txt + "\n");
  console.log(`Dopisano ${fresh.size} tagów do fasety "temat".`);
}
