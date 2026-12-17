<script lang="ts">
  import { goBack, historyLabel, nav } from "../lib/app.svelte";
  import { HISTORY_MAX } from "../lib/history";

  let open = $state(false);
  /** Najnowsze pierwsze, z indeksem w historii. */
  const items = $derived(nav.history.map((h, i) => ({ h, i, ...historyLabel(h) })).reverse());

  function pick(i: number) {
    open = false;
    goBack(i);
  }
</script>

<div class="back">
  <button
    class="icon"
    title="Wstecz"
    aria-label="Wstecz"
    disabled={!items.length}
    onclick={() => goBack()}
  >◀</button>
  <button
    class="icon"
    title="Ostatnio oglądane (do {HISTORY_MAX})"
    aria-label="Ostatnio oglądane"
    aria-expanded={open}
    disabled={!items.length}
    onclick={() => (open = !open)}
  >🕘</button>
  {#if open}
    <button class="scrim" aria-label="Zamknij" onclick={() => (open = false)}></button>
    <ul class="menu card">
      <li class="muted small head">Wróć do…</li>
      {#each items as it (it.h)}
        <li>
          <button onclick={() => pick(it.i)}>
            <span class="ic">{it.icon}</span><span class="lbl">{it.label}</span>
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .back { position: relative; display: flex; gap: 0.1rem; }
  .icon { border: none; background: none; font-size: 1.05rem; padding: 0.3rem 0.4rem; border-radius: 8px; color: var(--text); }
  .icon:hover:not(:disabled) { background: var(--surface-2); }
  .icon:disabled { opacity: 0.35; cursor: default; }
  .scrim { position: fixed; inset: 0; z-index: 49; background: none; border: none; }
  .menu {
    position: absolute; top: calc(100% + 0.3rem); left: 0; z-index: 50;
    list-style: none; margin: 0; padding: 0.3rem; min-width: 240px; max-width: min(380px, 90vw);
  }
  .head { padding: 0.2rem 0.5rem; }
  .menu button {
    width: 100%; display: flex; gap: 0.5rem; align-items: center; text-align: left;
    padding: 0.4em 0.5em; border: none; border-radius: 8px; background: none; color: var(--text);
  }
  .menu button:hover { background: var(--accent-soft); }
  .ic { width: 1.3em; text-align: center; }
  .lbl { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>
