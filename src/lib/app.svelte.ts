// Globalny stan aplikacji (Svelte 5 runes): dane, trasa, stan użytkownika, klucz, synchronizacja.
import type MiniSearch from "minisearch";
import { deriveKey, loadKey, open, storeKey, verifyKey } from "./crypto";
import { emptyState, mergeStates, normalizeState, type UserState } from "./merge";
import { buildLinker, type Linker } from "./autolink";
import { HISTORY_MAX, normHash, pushHistory, stepBack, stepForward, type NavStacks } from "./history";
import { resolveTopic, type Policy } from "./resolve";
import { buildEntryIndex, buildFullTextIndex, type EntryDoc, type SectionDoc } from "./search";
import { parsePath, withPrivate } from "./subgroups";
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

// ---------- historia (cofanie do 8 widoków wstecz) ----------
const LS_HISTORY = "kompendium.history";
const LS_FORWARD = "kompendium.forward";
function readStack(key: string): string[] {
  try {
    const h = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(h) ? h.filter((x) => typeof x === "string").slice(-HISTORY_MAX) : [];
  } catch {
    return [];
  }
}
/** `history` – wstecz, `forward` – dalej (po cofnięciu); w obu najbliższy widok jest ostatni. */
export const nav = $state({ history: readStack(LS_HISTORY), forward: readStack(LS_FORWARD) });
let moving = false;

function saveNav() {
  localStorage.setItem(LS_HISTORY, JSON.stringify(nav.history));
  localStorage.setItem(LS_FORWARD, JSON.stringify(nav.forward));
}

window.addEventListener("hashchange", (ev) => {
  if (!moving) {
    nav.history = pushHistory(nav.history, new URL(ev.oldURL).hash, location.hash);
    nav.forward = [];
  }
  moving = false;
  saveNav();
  Object.assign(route, parseHash());
  window.scrollTo(0, 0);
});
export const go = (hash: string) => (location.hash = hash);

/** Zapisuje filtry listy w adresie bez nowego kroku historii – „wstecz” wraca do tej samej listy. */
export function replaceQuery(query: string): void {
  const path = location.hash.split("?")[0] || "#/";
  const next = query ? `${path}?${query}` : path;
  if (next !== location.hash) history.replaceState(null, "", next);
}

function moveTo(s: NavStacks & { target?: string }) {
  if (s.target === undefined) return;
  nav.history = s.back;
  nav.forward = s.forward;
  if (normHash(s.target) === normHash(location.hash)) return saveNav();
  moving = true;
  location.hash = s.target;
}

/** Cofa do i-tego widoku z historii (domyślnie ostatniego); bieżący i pominięte idą na stos „dalej”. */
export function goBack(i = nav.history.length - 1): void {
  moveTo(stepBack({ back: nav.history, forward: nav.forward }, normHash(location.hash), i));
}

/** Przechodzi do j-tego widoku ze stosu „dalej” (domyślnie najbliższego). */
export function goForward(j = nav.forward.length - 1): void {
  moveTo(stepForward({ back: nav.history, forward: nav.forward }, normHash(location.hash), j));
}

/** Czytelna etykieta widoku z historii. */
export function historyLabel(hash: string): { icon: string; label: string } {
  const [path, qs] = hash.replace(/^#\/?/, "").split("?");
  const [view, ...rest] = path.split("/");
  const arg = decodeURIComponent(rest.join("/"));
  const d = app.data;
  switch (view || "start") {
    case "e": {
      const e = byIdMap.get(arg);
      const c = d?.categories.find((x) => x.id === e?.category);
      return { icon: c?.icon ?? "📄", label: e?.title ?? arg };
    }
    case "szukaj":
      return { icon: "🔍", label: `„${new URLSearchParams(qs ?? "").get("q") ?? ""}”` };
    case "k": {
      const at = d && parsePath(arg, d);
      const c = d?.categories.find((x) => x.id === at?.cat);
      return { icon: c?.icon ?? "📂", label: [c?.label ?? arg, ...(at?.chain.map((s) => s.label) ?? [])].join(" › ") };
    }
    case "tag":
      return { icon: "🏷️", label: arg ? `#${arg}` : "Tagi" };
    case "filtr":
      return { icon: "🔎", label: "Wszystkie wpisy" };
    case "miejsca":
      return { icon: "🗺️", label: d?.places.find((p) => p.id === arg)?.name ?? "Miejsca" };
    case "grupy":
      return { icon: "🛡️", label: d?.groups.find((g) => g.id === arg)?.name ?? "Grupy i kulty" };
    case "warianty":
      return { icon: "⚖️", label: "Warianty zasad" };
    case "konflikty":
      return { icon: "⚠️", label: "Konflikty" };
    case "przeglad":
      return { icon: "📝", label: "Do przejrzenia" };
    case "zrodla":
      return { icon: "📚", label: "Źródła" };
    case "ustawienia":
      return { icon: "⚙️", label: "Ustawienia" };
    default:
      return { icon: "🏠", label: "Start" };
  }
}

// ---------- dane ----------
export const app = $state({
  data: null as DataIndex | null,
  error: "",
  /** Indeks wyszukiwania gotowy (buduje się w tle po pokazaniu strony). */
  searchReady: false,
  unlocked: false,
  theme: (localStorage.getItem(LS_THEME) as "light" | "dark" | null) ?? null,
  syncStatus: "" as string,
  fullTextReady: [] as string[]
});

let byIdMap = new Map<string, Entry>();
let entryIndex: MiniSearch<EntryDoc> | null = null;
let linker: Linker = { byFirst: new Map(), size: 0 };
export const byId = (id: string) => byIdMap.get(id);
/** Słownik automatycznych odnośników w treści wpisów. */
export const getLinker = () => linker;
export const searchEntries = (q: string) => (app.searchReady && entryIndex?.search(q)) || [];

export async function loadData(): Promise<void> {
  try {
    const res = await fetch(`${BASE}data/index.json`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as DataIndex;
    publicData = data;
    void useData(data);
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
export function toggleReviewed(itemId: string): void {
  user.reviewed[itemId] = { v: !user.reviewed[itemId]?.v, t: now() };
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
    void mergePrivate();
    void runSync();
  }
}

// Wpisy z notatek kampanii (zaszyfrowane) dołączają do indeksu dopiero po odblokowaniu.
let publicData: DataIndex | null = null;
function useData(data: DataIndex): Promise<void> {
  byIdMap = new Map(data.entries.map((e) => [e.id, e]));
  linker = buildLinker(data);
  app.data = data;
  return buildEntryIndex(data).then((ix) => {
    // W trakcie budowy dane mogły się zmienić (odblokowanie, blokada).
    if (byIdMap.size !== data.entries.length) return;
    entryIndex = ix;
    app.searchReady = true;
  });
}
async function mergePrivate(): Promise<void> {
  const extra = await bundle<Entry[]>("mg").catch(() => null);
  if (!extra?.length || !publicData || !app.unlocked) return;
  await useData(withPrivate(publicData, extra));
}

export async function unlock(pass: string, remember: boolean): Promise<boolean> {
  const meta = app.data?.crypto;
  if (!meta) return false;
  const k = await deriveKey(pass, meta);
  if (!(await verifyKey(k, meta))) return false;
  key = k;
  app.unlocked = true;
  if (remember) await storeKey(k);
  void mergePrivate();
  void runSync();
  return true;
}

export async function lock(): Promise<void> {
  key = null;
  app.unlocked = false;
  bundleCache.clear();
  if (publicData) void useData(publicData);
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
let again = false;
let lastSync = 0;
export async function runSync(): Promise<void> {
  const c = syncConfig();
  if (!c || !key) return;
  if (!navigator.onLine) {
    app.syncStatus = "Brak internetu – zmiany czekają na tym urządzeniu";
    return;
  }
  if (syncing) {
    again = true;
    return;
  }
  syncing = true;
  app.syncStatus = "Synchronizacja…";
  try {
    const merged = await syncState(c, key, $state.snapshot(user) as UserState);
    // Zmiany zrobione w czasie wysyłania są nowsze niż to, co wróciło z chmury.
    Object.assign(user, mergeStates(merged, $state.snapshot(user) as UserState));
    localStorage.setItem(LS_STATE, JSON.stringify(user));
    lastSync = Date.now();
    app.syncStatus = `Zsynchronizowano ${new Date().toLocaleTimeString("pl-PL")}`;
  } catch (e) {
    // TypeError z fetch: przeglądarka nie dostała odpowiedzi (treść „Failed to fetch” nic nie mówi).
    const powod = e instanceof TypeError ? "brak odpowiedzi GitHuba – sprawdź internet, blokadę reklam i pola repozytorium" : (e as Error).message;
    app.syncStatus = `Błąd synchronizacji: ${powod}`;
  } finally {
    syncing = false;
    if (again) {
      again = false;
      void runSync();
    }
  }
}

// Powrót do karty lub aplikacji i powrót internetu: pobierz zmiany z drugiego urządzenia.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && Date.now() - lastSync > 30_000) void runSync();
});
window.addEventListener("online", () => void runSync());
