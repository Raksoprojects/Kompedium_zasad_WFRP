// Zgodność: pliki zaszyfrowane przez tools/build-data.mjs otwiera kod przeglądarkowy (crypto.ts).
// Test lokalny – wymaga .env.local z hasłem; w CI (bez hasła) jest pomijany.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { deriveKey, open, seal, verifyKey } from "../crypto";
import type { CryptoMeta, OriginalPart } from "../types";

const ROOT = join(__dirname, "..", "..", "..");
const env = join(ROOT, ".env.local");
const pass = existsSync(env) ? readFileSync(env, "utf8").match(/^KOMPENDIUM_PASS=(.+)$/m)?.[1].trim() : undefined;
const meta = JSON.parse(readFileSync(join(ROOT, "data", "crypto.json"), "utf8")) as CryptoMeta;

describe("szyfrowanie oryginałów", () => {
  it("seal/open w obie strony", async () => {
    const key = await deriveKey("test", { salt: meta.salt, iterations: 1000 });
    expect(await open(key, await seal(key, { a: "zażółć" }))).toEqual({ a: "zażółć" });
  });

  it("złe hasło nie przechodzi weryfikacji", async () => {
    expect(await verifyKey(await deriveKey("zle-haslo", meta), meta)).toBe(false);
  });

  it.skipIf(!pass)("otwiera pliki z build-data", async () => {
    const key = await deriveKey(pass!, meta);
    expect(await verifyKey(key, meta)).toBe(true);
    const file = meta.files["e:ruch"];
    const bytes = new Uint8Array(readFileSync(join(ROOT, "public", "data", "orig", file)));
    const map = await open<Record<string, OriginalPart[]>>(key, bytes);
    expect(map["ruch-poscig"][0].text).toMatch(/Dystans/);
    expect(JSON.stringify(map)).not.toMatch(/Order #/);
  }, 20000);
});
