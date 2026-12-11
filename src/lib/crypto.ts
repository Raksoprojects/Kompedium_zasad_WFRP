// Odszyfrowanie oryginałów (AES-GCM, klucz z hasła przez PBKDF2-SHA256).
// Format pliku: "KWE1" | iv(12) | szyfrogram(gzip(JSON)). Zgodny z tools/build-data.mjs.
import type { CryptoMeta } from "./types";

const MAGIC = "KWE1";

const fromB64 = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function deriveKey(pass: string, meta: Pick<CryptoMeta, "salt" | "iterations">): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt: fromB64(meta.salt), iterations: meta.iterations },
    base,
    { name: "AES-GCM", length: 256 },
    false, // klucz nie do wyeksportowania; w IndexedDB trzymamy sam obiekt CryptoKey
    ["encrypt", "decrypt"]
  );
}

async function gunzip(data: Uint8Array<ArrayBuffer>): Promise<string> {
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).text();
}

async function gzip(text: string): Promise<Uint8Array<ArrayBuffer>> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function open<T>(key: CryptoKey, bytes: Uint8Array<ArrayBuffer>): Promise<T> {
  if (new TextDecoder().decode(bytes.slice(0, 4)) !== MAGIC) throw new Error("Nieznany format pliku");
  const iv = bytes.slice(4, 16);
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, bytes.slice(16)));
  return JSON.parse(await gunzip(plain)) as T;
}

export async function seal(key: CryptoKey, obj: unknown): Promise<Uint8Array<ArrayBuffer>> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, await gzip(JSON.stringify(obj))));
  const out = new Uint8Array(16 + ct.length);
  out.set(new TextEncoder().encode(MAGIC), 0);
  out.set(iv, 4);
  out.set(ct, 16);
  return out;
}

/** Sprawdza hasło na próbce zaszyfrowanej przy budowie danych. */
export async function verifyKey(key: CryptoKey, meta: CryptoMeta): Promise<boolean> {
  try {
    return (await open<string>(key, fromB64(meta.check))) === "kompendium-ok";
  } catch {
    return false;
  }
}

// ---------- zapamiętanie klucza na urządzeniu (IndexedDB, CryptoKey bez eksportu) ----------
const DB = "kompendium";
const STORE = "keys";

function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function storeKey(key: CryptoKey | null): Promise<void> {
  const d = await db();
  await new Promise<void>((resolve, reject) => {
    const tx = d.transaction(STORE, "readwrite");
    if (key) tx.objectStore(STORE).put(key, "main");
    else tx.objectStore(STORE).delete("main");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadKey(): Promise<CryptoKey | null> {
  const d = await db();
  return new Promise((resolve) => {
    const req = d.transaction(STORE).objectStore(STORE).get("main");
    req.onsuccess = () => resolve((req.result as CryptoKey) ?? null);
    req.onerror = () => resolve(null);
  });
}
