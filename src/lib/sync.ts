// Synchronizacja stanu użytkownika przez GitHub API: zaszyfrowany plik w osobnej gałęzi repo.
// Token (fine-grained, uprawnienie Contents: Read and write tylko do tego repo) zostaje w localStorage urządzenia.
import { open, seal } from "./crypto";
import { mergeStates, normalizeState, type UserState } from "./merge";

export interface SyncConfig {
  owner: string;
  repo: string;
  branch: string;
  token: string;
}

const PATH = "state.bin";
export const DEFAULTS = { owner: "Raksoprojects", repo: "Kompedium_zasad_WFRP", branch: "userdata" };

/**
 * Porządkuje wpisane pola: token bez spacji i złamań wiersza, repo także jako cały link, puste = domyślne.
 * Na zły adres GitHub odpowiada tak, że przeglądarka zgłasza tylko „Failed to fetch”.
 */
export function cleanConfig(c: SyncConfig): SyncConfig {
  const link = c.repo.match(/github\.com\/([^/\s]+)\/([^/\s?#]+)/);
  const part = (s: string) => s.replace(/[\s/]+/g, "").replace(/\.git$/, "");
  return {
    owner: part(link?.[1] ?? c.owner) || DEFAULTS.owner,
    repo: part(link?.[2] ?? c.repo) || DEFAULTS.repo,
    branch: c.branch.trim() || DEFAULTS.branch,
    token: c.token.replace(/[^\x21-\x7e]+/g, "")
  };
}
/** Ścieżka pusta = samo repo; ukośnik na końcu adresu daje w GitHub API błąd 404. */
const api = (c: SyncConfig, path: string) => `https://api.github.com/repos/${c.owner}/${c.repo}${path ? `/${path}` : ""}`;

async function gh(c: SyncConfig, path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(api(c, path), {
    ...init,
    // GitHub pozwala przeglądarce trzymać odpowiedź przez minutę – drugie urządzenie dostałoby stary stan.
    cache: "no-store",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${c.token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      ...(init.headers ?? {})
    }
  });
}

/** Zrozumiały powód błędu dla kodu odpowiedzi GitHuba. */
function reason(status: number): string {
  if (status === 401) return "token jest nieprawidłowy albo wygasł – wygeneruj nowy i wklej go w Ustawieniach";
  if (status === 403) return "token nie ma prawa zapisu – ustaw w nim Contents: Read and write";
  if (status === 404) return "brak repozytorium albo token nie ma do niego dostępu – sprawdź właściciela, nazwę repo i wybór repo w tokenie";
  return `GitHub odpowiedział kodem ${status}`;
}
async function must(res: Response): Promise<Response> {
  if (!res.ok) throw new Error(reason(res.status));
  return res;
}

const toB64 = (u8: Uint8Array) => {
  let s = "";
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  return btoa(s);
};
const fromB64 = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s.replace(/\n/g, "")), (ch) => ch.charCodeAt(0));

/** Tworzy pustą gałąź na zaszyfrowane pliki (bez historii i plików programu), jeśli jej nie ma. */
async function ensureBranch(c: SyncConfig): Promise<void> {
  const head = await gh(c, `git/ref/heads/${c.branch}`);
  if (head.ok) return;
  if (head.status !== 404) await must(head);
  await must(await gh(c, ""));
  const post = async (path: string, body: unknown) => (await must(await gh(c, path, { method: "POST", body: JSON.stringify(body) }))).json();
  const readme = "Zaszyfrowane dane użytkownika (synchronizacja między urządzeniami). Nie edytuj ręcznie.\n";
  const tree = await post("git/trees", { tree: [{ path: "README.md", mode: "100644", type: "blob", content: readme }] });
  const commit = await post("git/commits", { message: "Start synchronizacji", tree: tree.sha, parents: [] });
  const res = await gh(c, "git/refs", { method: "POST", body: JSON.stringify({ ref: `refs/heads/${c.branch}`, sha: commit.sha }) });
  if (!res.ok && res.status !== 422) await must(res); // 422: drugie urządzenie zdążyło ją utworzyć
}

async function pull(c: SyncConfig, key: CryptoKey): Promise<{ state: UserState | null; sha?: string }> {
  const res = await gh(c, `contents/${PATH}?ref=${encodeURIComponent(c.branch)}`);
  if (res.status === 404) return { state: null };
  const body = await (await must(res)).json();
  // Plik ponad 1 MB przychodzi bez treści – trzeba go pobrać osobno.
  const bytes =
    body.encoding === "base64"
      ? fromB64(body.content)
      : new Uint8Array(await (await must(await gh(c, `git/blobs/${body.sha}`, { headers: { Accept: "application/vnd.github.raw+json" } }))).arrayBuffer());
  try {
    return { state: normalizeState(await open(key, bytes)), sha: body.sha };
  } catch {
    throw new Error("nie da się odszyfrować zapisu – na drugim urządzeniu użyto innego hasła");
  }
}

/**
 * Pobiera stan z GitHuba, scala z lokalnym i wysyła wynik. Przy konflikcie wersji (409/422)
 * powtarza – drugie urządzenie mogło zapisać w międzyczasie.
 */
export async function syncState(c: SyncConfig, key: CryptoKey, local: UserState): Promise<UserState> {
  await ensureBranch(c);
  for (let attempt = 0; attempt < 3; attempt++) {
    const remote = await pull(c, key);
    const merged = remote.state ? mergeStates(remote.state, local) : local;
    if (remote.state && JSON.stringify(merged) === JSON.stringify(remote.state)) return merged; // nic nowego
    const res = await gh(c, `contents/${PATH}`, {
      method: "PUT",
      body: JSON.stringify({
        message: "Sync stanu kompendium",
        branch: c.branch,
        content: toB64(await seal(key, merged)),
        ...(remote.sha ? { sha: remote.sha } : {})
      })
    });
    if (res.ok) return merged;
    if (res.status !== 409 && res.status !== 422) await must(res);
  }
  throw new Error("drugie urządzenie zapisuje w tej samej chwili – spróbuj ponownie");
}
