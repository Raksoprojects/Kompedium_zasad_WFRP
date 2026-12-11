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
const api = (c: SyncConfig, path: string) => `https://api.github.com/repos/${c.owner}/${c.repo}/${path}`;

async function gh(c: SyncConfig, path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(api(c, path), {
    ...init,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${c.token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      ...(init.headers ?? {})
    }
  });
}

const toB64 = (u8: Uint8Array) => {
  let s = "";
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  return btoa(s);
};
const fromB64 = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s.replace(/\n/g, "")), (ch) => ch.charCodeAt(0));

/** Tworzy gałąź z domyślnej, jeśli jej nie ma. */
async function ensureBranch(c: SyncConfig): Promise<void> {
  const head = await gh(c, `git/ref/heads/${c.branch}`);
  if (head.ok) return;
  const repo = await gh(c, "");
  if (!repo.ok) throw new Error(`Brak dostępu do repo (${repo.status})`);
  const def = (await repo.json()).default_branch as string;
  const base = await (await gh(c, `git/ref/heads/${def}`)).json();
  const res = await gh(c, "git/refs", {
    method: "POST",
    body: JSON.stringify({ ref: `refs/heads/${c.branch}`, sha: base.object.sha })
  });
  if (!res.ok) throw new Error(`Nie udało się utworzyć gałęzi ${c.branch} (${res.status})`);
}

async function pull(c: SyncConfig, key: CryptoKey): Promise<{ state: UserState | null; sha?: string }> {
  const res = await gh(c, `contents/${PATH}?ref=${encodeURIComponent(c.branch)}`);
  if (res.status === 404) return { state: null };
  if (!res.ok) throw new Error(`Pobieranie nie powiodło się (${res.status})`);
  const body = await res.json();
  return { state: normalizeState(await open(key, fromB64(body.content))), sha: body.sha };
}

/**
 * Pobiera stan z GitHuba, scala z lokalnym i wysyła wynik. Przy konflikcie wersji (409/422)
 * powtarza raz – drugie urządzenie mogło zapisać w międzyczasie.
 */
export async function syncState(c: SyncConfig, key: CryptoKey, local: UserState): Promise<UserState> {
  await ensureBranch(c);
  for (let attempt = 0; attempt < 2; attempt++) {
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
    if (res.status !== 409 && res.status !== 422) throw new Error(`Zapis nie powiódł się (${res.status})`);
  }
  throw new Error("Konflikt zapisu – spróbuj ponownie");
}
