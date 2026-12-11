<script lang="ts">
  import { app, lock, runSync, saveSyncConfig, setTheme, syncConfig, unlock, user } from "../lib/app.svelte";
  import { mergeStates, normalizeState } from "../lib/merge";

  let pass = $state("");
  let remember = $state(true);
  let unlockMsg = $state("");
  let busy = $state(false);

  async function doUnlock(e: SubmitEvent) {
    e.preventDefault();
    busy = true;
    unlockMsg = (await unlock(pass, remember)) ? "" : "Złe hasło.";
    busy = false;
    pass = "";
  }

  const cfg = syncConfig();
  let owner = $state(cfg?.owner ?? "Raksoprojects");
  let repo = $state(cfg?.repo ?? "Kompedium_zasad_WFRP");
  let branch = $state(cfg?.branch ?? "userdata");
  let token = $state(cfg?.token ?? "");
  let connected = $state(Boolean(cfg));

  function saveSync(e: SubmitEvent) {
    e.preventDefault();
    saveSyncConfig({ owner: owner.trim(), repo: repo.trim(), branch: branch.trim() || "userdata", token: token.trim() });
    connected = true;
    void runSync();
  }
  function disconnect() {
    saveSyncConfig(null);
    connected = false;
    token = "";
    app.syncStatus = "";
  }

  function exportState() {
    const blob = new Blob([JSON.stringify($state.snapshot(user), null, 1)], { type: "application/json" });
    const a = Object.assign(document.createElement("a"), {
      href: URL.createObjectURL(blob),
      download: `kompendium-stan-${new Date().toISOString().slice(0, 10)}.json`
    });
    a.click();
    URL.revokeObjectURL(a.href);
  }
  async function importState(e: Event) {
    const file = (e.currentTarget as HTMLInputElement).files?.[0];
    if (!file) return;
    const merged = mergeStates($state.snapshot(user) as typeof user, normalizeState(JSON.parse(await file.text())));
    Object.assign(user, merged);
    localStorage.setItem("kompendium.state", JSON.stringify(user));
    void runSync();
  }
</script>

<h1>⚙️ Ustawienia</h1>

<section class="card stack">
  <h2>🔐 Oryginalne teksty</h2>
  {#if !app.data?.crypto}
    <p class="muted">Ta wersja danych nie zawiera zaszyfrowanych oryginałów.</p>
  {:else if app.unlocked}
    <p>🔓 Odblokowane na tym urządzeniu. Oryginały i pełny tekst źródeł są dostępne (także offline po pierwszym otwarciu).</p>
    <button class="btn" onclick={lock}>Zablokuj i zapomnij hasło</button>
  {:else}
    <p class="muted">Dosłowne teksty podręczników są publicznie dostępne tylko w postaci zaszyfrowanej. Wpisz hasło ustawione przy budowie danych (<code>.env.local</code>).</p>
    <form class="row" onsubmit={doUnlock}>
      <input class="input pw" type="password" bind:value={pass} placeholder="Hasło" autocomplete="current-password" />
      <button class="btn primary" disabled={busy || !pass}>{busy ? "Sprawdzam…" : "Odblokuj"}</button>
    </form>
    <label class="row small"><input type="checkbox" bind:checked={remember} /> Zapamiętaj na tym urządzeniu (klucz w IndexedDB, bez hasła)</label>
    {#if unlockMsg}<p class="warn">{unlockMsg}</p>{/if}
  {/if}
</section>

<section class="card stack">
  <h2>🎨 Wygląd</h2>
  <div class="row">
    <button class="btn" aria-pressed={app.theme === null} onclick={() => setTheme(null)}>Jak system</button>
    <button class="btn" aria-pressed={app.theme === "light"} onclick={() => setTheme("light")}>☀️ Jasny</button>
    <button class="btn" aria-pressed={app.theme === "dark"} onclick={() => setTheme("dark")}>🌙 Ciemny</button>
  </div>
</section>

<section class="card stack">
  <h2>🔄 Synchronizacja PC ⇄ telefon</h2>
  <p class="muted small">
    Wybory wariantów, polityka, notatki, ulubione i kontekst sesji zapisują się zaszyfrowane (tym samym hasłem) w gałęzi
    <code>{branch}</code> Twojego repo. Potrzebny token GitHub: <i>Settings → Developer settings → Fine-grained tokens</i>,
    dostęp tylko do tego repo, uprawnienie <b>Contents: Read and write</b>. Token zostaje wyłącznie w tej przeglądarce.
  </p>
  {#if !app.unlocked}<p class="warn small">Synchronizacja działa po odblokowaniu oryginałów (ten sam klucz szyfruje stan).</p>{/if}
  <form class="stack" onsubmit={saveSync}>
    <div class="row">
      <input class="input f" bind:value={owner} placeholder="właściciel" aria-label="Właściciel repo" />
      <input class="input f" bind:value={repo} placeholder="repozytorium" aria-label="Repozytorium" />
      <input class="input f" bind:value={branch} placeholder="gałąź" aria-label="Gałąź" />
    </div>
    <input class="input" type="password" bind:value={token} placeholder="github_pat_…" aria-label="Token" autocomplete="off" />
    <div class="row">
      <button class="btn primary" disabled={!token}>{connected ? "Zapisz i synchronizuj" : "Połącz"}</button>
      {#if connected}
        <button type="button" class="btn" onclick={() => runSync()}>Synchronizuj teraz</button>
        <button type="button" class="btn" onclick={disconnect}>Rozłącz</button>
      {/if}
    </div>
  </form>
  {#if app.syncStatus}<p class="small muted">{app.syncStatus}</p>{/if}
</section>

<section class="card stack">
  <h2>💾 Kopia zapasowa</h2>
  <p class="muted small">Eksport/import stanu jako plik JSON (jawny). Import scala z bieżącym stanem – nowsze zmiany wygrywają.</p>
  <div class="row">
    <button class="btn" onclick={exportState}>Eksportuj</button>
    <label class="btn">Importuj <input type="file" accept="application/json" hidden onchange={importState} /></label>
  </div>
</section>

<style>
  section { margin-bottom: 1rem; }
  section h2 { margin: 0; }
  .pw { max-width: 280px; }
  .f { flex: 1; min-width: 140px; }
  .warn { color: var(--warn); }
</style>
