// Formatuje data/entries/*.json jednolicie: jeden klucz na linię, krótkie tablice i obiekty w linii.
//   npm run fmt
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "data", "entries");
const ORDER = ["id", "title", "category", "kind", "status", "spoiler", "topic", "tags", "places", "groups", "facts", "summary", "refs", "see", "conflict"];

function inline(v) {
  if (Array.isArray(v)) return "[" + v.map(inline).join(", ") + "]";
  if (v && typeof v === "object") return "{ " + Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}: ${inline(x)}`).join(", ") + " }";
  return JSON.stringify(v);
}

function fmtValue(key, v) {
  if (key === "refs") return "[\n" + v.map((r) => "      " + inline(r)).join(",\n") + "\n    ]";
  if (Array.isArray(v) || (v && typeof v === "object")) return inline(v);
  return JSON.stringify(v);
}

export function formatEntries(list) {
  const out = list.map((e) => {
    const keys = [...ORDER.filter((k) => k in e), ...Object.keys(e).filter((k) => !ORDER.includes(k))];
    return "  {\n" + keys.map((k) => `    ${JSON.stringify(k)}: ${fmtValue(k, e[k])}`).join(",\n") + "\n  }";
  });
  return "[\n" + out.join(",\n") + "\n]\n";
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  for (const f of readdirSync(DIR).filter((x) => x.endsWith(".json"))) {
    const p = join(DIR, f);
    const list = JSON.parse(readFileSync(p, "utf8"));
    writeFileSync(p, formatEntries(list));
  }
  console.log("Sformatowano data/entries.");
}
