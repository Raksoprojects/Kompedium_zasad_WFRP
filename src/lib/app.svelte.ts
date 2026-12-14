// Globalny stan aplikacji (Svelte 5 runes): dane, trasa, stan użytkownika, klucz, synchronizacja.
import type MiniSearch from "minisearch";
import { deriveKey, loadKey, open, storeKey, verifyKey } from "./crypto";
import { emptyState, normalizeState, type UserState } from "./merge";
import { resolveTopic, type Policy } from "./resolve";
import { buildEntryIndex, buildFullTextIndex, type EntryDoc, type SectionDoc } from "./search";
import { syncState, type SyncConfig } from "./sync";
import type { DataIndex, Entry, FullTextSection, OriginalPart } from "./types";

const BASE = import.meta.env.BASE_URL;
const LS_STATE = "kompendium.state";
const LS_SYNC = "kompendium.sync";
const LS_THEME = "kompendium.theme";

// ---------- trasa (hash) ----------
export interface Route {
  view: string;
  arg: string;
  query: URLSearchParams;
}
function parseHash(): Route {
  const [path, qs] = location.hash.replace(/^#\/?/, "").split("?");
  const [view, ...rest] = path.split("/");
  return { view: view || "start", arg: decodeURIComponent(rest.join("/")), query: new URLSearchParams(qs ?? "") };
}
export const route = $state<Route>(parseHash());
window.addEventListener("hashchange", () => {
  Object.assign(route, parseHash());
  window.scrollTo(0, 0);
});
export const go = (hash: string) => (location.hash = hash);

// ---------- dane ----------
export const app = $state({
  data: null as DataIndex | null,
  error: "",
  unlocked: false,
  theme: (localStorage.getItem(LS_THEME) as "light" | "dark" | null) ?? null,
  syncStatus: "" as string,
  fullTextReady: [] as string[]
});

let byIdMap = new Map<string, Entry>();
let entryIndex: MiniSearch<EntryDoc> | null = null;
export const byId = (id: string) => byIdMap.get(id);
export const searchEntries = (q: string) => entryIndex?.search(q) ?? [];

export async function loadData(): Promise<void> {
  try {
    const res = await fetch(`${BASE}data/index.json`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as DataIndex;
    byIdMap = new Map(data.entries.map((e) => [e.id, e]));
    entryIndex = buildEntryIndex(data);
    app.data = data;
    await restoreKey();
  } catch (e) {
    app.error = `Nie udało się wczytać danych: ${(e as Error).message}`;
  }
}

// ---------- stan użytkownika ----------
function readState(): UserState {
  try {
    return normalizeState(JSON.parse(localStorage.getItem(LS_STATE) ?? "null"));
  } catch {
    return emptyState();
  }
}
export const user = $state<UserState>(readState());

let syncTimer: ReturnType<typeof setTimeout> | undefined;
function persist(): void {
  localStorage.setItem(LS_STATE, JSON.stringify(user));
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => void runSync(), 4000);
}

const now = () => Date.now();
export function setResolution(topic: string, entryId: string | null): void {
  user.resolutions[topic] = { v: entryId, t: now() };
  persist();
}
export function setResolutions(map: Record<string, string | null>): void {
  const t = now();
  for (const [k, v] of Object.entries(map)) user.resolutions[k] = { v, t };
  persist();
}
export function setPolicy(p: Policy): void {
  user.policy = { v: p, t: now() };
  persist();
}
export function setNote(entryId: string, text: string): void {
  user.notes[entryId] = { v: text, t: now() };
  persist();
}
export function toggleFavorite(entryId: string): void {
  user.favorites[entryId] = { v: !user.favorites[entryId]?.v, t: now() };
  persist();
}
export function setContext(place: string | null, tags: string[]): void {
  user.context = { v: { place, tags }, t: now() };
  persist();
}

// ---------- warianty ----------
/** Wariant obowiązujący dla tematu danego wpisu (albo sam wpis, gdy nie ma tematu). */
export function effectiveFor(e: Entry): Entry {
  const data = app.data;
  if (!data || !e.topic) return e;
  const variants = (data.topics[e.topic] ?? []).map(byId).filter(Boolean) as Entry[];
  return resolveTopic(variants, data, user.policy.v as Policy, user.resolutions[e.topic]?.v);
}
/** Czy wpis jest zastąpiony innym wariantem. */
export const isSuperseded = (e: Entry) => effectiveFor(e).id !== e.id;

// ---------- motyw ----------
export function setTheme(t: "light" | "dark" | null): void {
  app.theme = t;
  if (t) localStorage.setItem(LS_THEME, t);
  else localStorage.removeItem(LS_THEME);
}

// ---------- oryginały ----------
let key: CryptoKey | null = null;
const bundleCache = new Map<string, Promise<unknown>>();

async function restoreKey(): Promise<void> {
  if (!app.data?.crypto) return;
  const k = await loadKey().catch(() => null);
  if (k && (await verifyKey(k, app.data.crypto))) {
    key = k;
    app.unlocked = true;
    void runSync();
  }
}

export async function unlock(pass: string, remember: boolean): Promise<boolean> {
  const meta = app.data?.crypto;
  if (!meta) return false;
  const k = await deriveKey(pass, meta);
  if (!(await verifyKey(k, meta))) return false;
  key = k;
  app.unlocked = true;
  if (remember) await storeKey(k);
  void runSync();
  return true;
}

export async function lock(): Promise<void> {
  key = null;
  app.unlocked = false;
  bundleCache.clear();
  await storeKey(null);
}

async function bundle<T>(name: string): Promise<T | null> {
  const file = app.data?.crypto?.files[name];
  if (!file || !key) return null;
  if (!bundleCache.has(name)) {
    const k = key;
    bundleCache.set(
      name,
      fetch(`${BASE}data/orig/${file}`)
        .then((r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return r.arrayBuffer();
        })
        .then((buf) => open<T>(k, new Uint8Array(buf)))
        .catch((e) => {
          bundleCache.delete(name);
          throw e;
        })
    );
  }
  return bundleCache.get(name) as Promise<T>;
}

// Cytaty do wpisów są jawne – bez hasła, jeden plik na kategorię.
const quoteCache = new Map<string, Promise<Record<string, OriginalPart[]>>>();
export async function originalsFor(e: Entry): Promise<OriginalPart[] | null> {
  if (!quoteCache.has(e.category)) {
    quoteCache.set(
      e.category,
      fetch(`${BASE}data/quotes/${e.category}.json`)
        .then((r) => (r.ok ? r.json() : {}))
        .catch((err) => {
          quoteCache.delete(e.category);
          throw err;
        })
    );
  }
  return (await quoteCache.get(e.category)!)[e.id] ?? null;
}

// ---------- pełny tekst źródeł ----------
let fullIndex: MiniSearch<SectionDoc> | null = null;
export const fullTextAvailable = (srcId: string) => Boolean(app.data?.crypto?.files[`s:${srcId}`]);

export async function loadFullText(srcIds: string[]): Promise<void> {
  fullIndex ??= buildFullTextIndex();
  for (const src of srcIds) {
    if (app.fullTextReady.includes(src)) continue;
    const ft = await bundle<{ src: string; sections: FullTextSection[] }>(`s:${src}`);
    if (!ft) continue;
    fullIndex.addAll(ft.sections.map((s, i) => ({ ...s, id: `${src}#${i}`, src })));
    app.fullTextReady.push(src);
  }
}
export const searchFullText = (q: string) => fullIndex?.search(q) ?? [];
export async function sectionText(docId: string): Promise<FullTextSection | null> {
  const [src, i] = docId.split("#");
  const ft = await bundle<{ sections: FullTextSection[] }>(`s:${src}`);
  return ft?.sections[Number(i)] ?? null;
}

// ---------- synchronizacja ----------
export function syncConfig(): SyncConfig | null {
  try {
    const c = JSON.parse(localStorage.getItem(LS_SYNC) ?? "null") as SyncConfig | null;
    return c?.token ? c : null;
  } catch {
    return null;
  }
}
export function saveSyncConfig(c: SyncConfig | null): void {
  if (c) localStorage.setItem(LS_SYNC, JSON.stringify(c));
  else localStorage.removeItem(LS_SYNC);
}

let syncing = false;
export async function runSync(): Promise<void> {
  const c = syncConfig();
  if (!c || !key || syncing || !navigator.onLine) return;
  syncing = true;
  app.syncStatus = "Synchronizacja…";
  try {
    const merged = await syncState(c, key, $state.snapshot(user) as UserState);
    Object.assign(user, merged);
    localStorage.setItem(LS_STATE, JSON.stringify(user));
    app.syncStatus = `Zsynchronizowano ${new Date().toLocaleTimeString("pl-PL")}`;
  } catch (e) {
    app.syncStatus = `Błąd synchronizacji: ${(e as Error).message}`;
  } finally {
    syncing = false;
  }
}
