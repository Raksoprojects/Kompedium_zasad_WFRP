// Synchronizacja na udawanym GitHubie: odpowiada tak jak prawdziwe API (także 404 dla adresu z ukośnikiem na końcu).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { deriveKey } from "../crypto";
import { emptyState } from "../merge";
import { cleanConfig, syncState } from "../sync";

const cfg = { owner: "o", repo: "r", branch: "userdata", token: "t" };
const meta = { salt: btoa("0123456789abcdef"), iterations: 1000 };

class FakeGitHub {
  branch: string | null = null;
  file: { sha: string; content: string } | null = null;
  n = 0;
  puts = 0;
  /** Wywoływane tuż przed zapisem – udaje drugie urządzenie. */
  beforePut: (() => Promise<void>) | null = null;
  token = "t";

  fetch = async (url: string, init: RequestInit = {}): Promise<Response> => {
    const json = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status });
    if ((init.headers as Record<string, string>).Authorization !== `Bearer ${this.token}`) return json(401);
    const path = url.replace("https://api.github.com/repos/o/r", "");
    const method = init.method ?? "GET";
    const body = init.body ? JSON.parse(init.body as string) : {};
    if (path === "" && method === "GET") return json(200, { default_branch: "main" });
    if (path === "/git/ref/heads/userdata") return this.branch ? json(200, { object: { sha: this.branch } }) : json(404);
    if (path === "/git/trees") return json(201, { sha: "drzewo" });
    if (path === "/git/commits") return body.tree === "drzewo" && body.parents.length === 0 ? json(201, { sha: "commit" }) : json(422);
    if (path === "/git/refs") {
      this.branch = body.sha;
      return json(201);
    }
    if (this.file && path === `/git/blobs/${this.file.sha}`) return new Response(Uint8Array.from(atob(this.file.content), (z) => z.charCodeAt(0)));
    if (path.startsWith("/contents/state.bin")) {
      // Prawdziwe API potrafi oddać tu przekodowaną, zepsutą treść – liczy się tylko sha.
      if (method === "GET") return this.file ? json(200, { sha: this.file.sha, encoding: "base64", content: btoa("zepsute") }) : json(404);
      const hook = this.beforePut;
      this.beforePut = null;
      await hook?.();
      if (!this.branch) return json(404);
      if ((this.file?.sha ?? undefined) !== body.sha) return json(409);
      this.file = { sha: `s${++this.n}`, content: body.content };
      this.puts++;
      return json(this.n === 1 ? 201 : 200);
    }
    return json(404);
  };
}

let hub: FakeGitHub;
beforeEach(() => {
  hub = new FakeGitHub();
  vi.stubGlobal("fetch", hub.fetch);
});
afterEach(() => vi.unstubAllGlobals());

const note = (text: string, t: number) => ({ ...emptyState(), notes: { a: { v: text, t } } });

describe("synchronizacja", () => {
  it("porządkuje pola wpisane w ustawieniach", () => {
    const dobre = { owner: "Raksoprojects", repo: "Kompedium_zasad_WFRP", branch: "userdata", token: "github_pat_ab" };
    expect(cleanConfig({ owner: "", repo: " ", branch: "", token: " github_pat_\na b\u200b " })).toEqual(dobre);
    expect(cleanConfig({ owner: "x", repo: "https://github.com/Raksoprojects/Kompedium_zasad_WFRP.git", branch: "userdata ", token: "github_pat_ab" })).toEqual(dobre);
    expect(cleanConfig({ owner: "Raksoprojects/", repo: "/Kompedium_zasad_WFRP/", branch: "userdata", token: "github_pat_ab" })).toEqual(dobre);
  });

  it("pierwsze połączenie zakłada gałąź, a drugie urządzenie dostaje dane", async () => {
    const key = await deriveKey("hasło", meta);
    await syncState(cfg, key, note("z komputera", 1));
    expect(hub.branch).toBe("commit");
    const phone = await syncState(cfg, await deriveKey("hasło", meta), emptyState());
    expect(phone.notes.a.v).toBe("z komputera");
    expect(hub.puts).toBe(1); // telefon nic nie zmienił, więc nic nie zapisał
  });

  it("zapis drugiego urządzenia w tej samej chwili nie ginie", async () => {
    const key = await deriveKey("hasło", meta);
    await syncState(cfg, key, note("stara", 1));
    hub.beforePut = async () => {
      await syncState(cfg, key, { ...emptyState(), notes: { b: { v: "telefon", t: 5 } } });
    };
    const pc = await syncState(cfg, key, note("nowa", 9));
    expect(pc.notes).toEqual({ a: { v: "nowa", t: 9 }, b: { v: "telefon", t: 5 } });
  });

  it("mówi wprost, co jest nie tak", async () => {
    await syncState(cfg, await deriveKey("hasło", meta), note("x", 1));
    await expect(syncState(cfg, await deriveKey("inne", meta), emptyState())).rejects.toThrow("innego hasła");
    hub.token = "nowy";
    await expect(syncState(cfg, await deriveKey("hasło", meta), emptyState())).rejects.toThrow("token");
  });
});
