<script lang="ts">
  import { goBack, goForward, historyLabel, nav } from "../lib/app.svelte";
  import { HISTORY_MAX } from "../lib/history";

  let open = $state(false);
  /** Najbliższe bieżącemu pierwsze, z indeksem w stosie. */
  const back = $derived(nav.history.map((h, i) => ({ h, i, ...historyLabel(h) })).reverse());
  const forward = $derived(nav.forward.map((h, i) => ({ h, i, ...historyLabel(h) })).reverse());

  function pick(dir: "back" | "forward", i: number) {
    open = false;
    if (dir === "back") goBack(i);
    else goForward(i);
  }
</script>

<div class="back">
  <button class="icon" title="Wstecz" aria-label="Wstecz" disabled={!back.length} onclick={() => goBack()}>◀</button>
  <button class="icon" title="Dalej" aria-label="Dalej" disabled={!forward.length} onclick={() => goForward()}>▶</button>
  <button
    class="icon"
    title="Ostatnio oglądane (do {HISTORY_MAX} wstecz i dalej)"
    aria-label="Ostatnio oglądane"
    aria-expanded={open}
    disabled={!back.length && !forward.length}
    onclick={() => (open = !open)}
  >🕘</button>
  {#if open}
    <button class="scrim" aria-label="Zamknij" onclick={() => (open = false)}></button>
    <ul class="menu card">
      {#if forward.length}
        <li class="muted small head">Dalej do…</li>
        {#each [...forward].reverse() as it (it.h)}
          <li>
            <button onclick={() => pick("forward", it.i)}>
              <span class="ic">{it.icon}</span><span class="lbl">{it.label}</span><span class="dir">▶</span>
            </button>
          </li>
        {/each}
        <li class="sep" aria-hidden="true"></li>
      {/if}
      {#if back.length}
        <li class="muted small head">Wróć do…</li>
        {#each back as it (it.h)}
          <li>
            <button onclick={() => pick("back", it.i)}>
              <span class="ic">{it.icon}</span><span class="lbl">{it.label}</span><span class="dir">◀</span>
            </button>
          </li>
        {/each}
      {/if}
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
    max-height: 70vh; overflow-y: auto;
  }
  .head { padding: 0.2rem 0.5rem; }
  .sep { border-top: 1px solid var(--border, var(--surface-2)); margin: 0.3rem 0; }
  .menu button {
    width: 100%; display: flex; gap: 0.5rem; align-items: center; text-align: left;
    padding: 0.4em 0.5em; border: none; border-radius: 8px; background: none; color: var(--text);
  }
  .menu button:hover { background: var(--accent-soft); }
  .ic { width: 1.3em; text-align: center; }
  .lbl { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .dir { opacity: 0.4; font-size: 0.8em; }
</style>
