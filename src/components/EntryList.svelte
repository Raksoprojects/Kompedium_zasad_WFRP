<script lang="ts">
  // Lista wpisów w zakładkach: 4 ed. osobno, starsze edycje osobno, statystyki BN osobno.
  import { app } from "../lib/app.svelte";
  import { bySection, firstSection, SECTIONS, type SectionId } from "../lib/resolve";
  import type { Entry } from "../lib/types";
  import EntryCard from "./EntryCard.svelte";

  /** `min` – najmniejsza szerokość karty w rem (skaluje się z rozmiarem tekstu). */
  let { entries, compact = true, limit = Infinity, min = 16 }: { entries: Entry[]; compact?: boolean; limit?: number; min?: number } = $props();

  /** Karty dokładane porcjami – duże kategorie mają ponad 2000 wpisów. */
  const PAGE = 120;
  let shown = $state(PAGE);
  let chosen = $state<SectionId | null>(null);
  const groups = $derived(bySection(entries, app.data!));
  /** Wybrana zakładka, a gdy jest pusta – pierwsza niepusta (4 ed. ma pierwszeństwo). */
  const current = $derived(chosen && groups[chosen].length ? chosen : firstSection(groups));
  const used = $derived(SECTIONS.filter((s) => groups[s.id].length));
  const total = $derived(Math.min(groups[current].length, limit));
</script>

{#if used.length > 1 || (used.length === 1 && used[0].id !== "4ed")}
  <div class="row tabs" role="tablist">
    {#each used as s (s.id)}
      <button role="tab" class="tab" class:on={s.id === current} aria-selected={s.id === current} title={s.desc} onclick={() => { chosen = s.id; shown = PAGE; }}>
        {s.icon} {s.label} <span class="n">{groups[s.id].length}</span>
      </button>
    {/each}
  </div>
{/if}
<div class="grid" style="grid-template-columns: repeat(auto-fill, minmax(min(100%, {min}rem), 1fr))">
  {#each groups[current].slice(0, Math.min(shown, total)) as e (e.id)}<EntryCard entry={e} {compact} />{/each}
</div>
{#if shown < total}
  <p class="next"><button class="btn" onclick={() => (shown += PAGE)}>Pokaż kolejne ({total - shown} pozostało)</button></p>
{/if}

<style>
  .tabs { margin: 0.6rem 0 0.9rem; gap: 0.2rem; border-bottom: 1px solid var(--border); }
  .tab {
    background: none; border: none; border-bottom: 3px solid transparent; border-radius: 0;
    padding: 0.4em 0.8em; color: var(--muted); font-weight: 600;
  }
  .tab:hover { color: var(--text); }
  .tab.on { color: var(--accent); border-bottom-color: var(--accent); }
  .n { font-weight: 400; font-size: 0.85em; opacity: 0.8; }
  .next { text-align: center; }
</style>
