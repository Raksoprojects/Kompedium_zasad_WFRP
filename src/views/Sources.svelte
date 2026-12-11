<script lang="ts">
  import { app, fullTextAvailable } from "../lib/app.svelte";
  import TierBadge from "../components/TierBadge.svelte";
  import type { TierId } from "../lib/types";

  const data = $derived(app.data!);
  const tiers = $derived(
    (Object.entries(data.tiers) as [TierId, { rank: number; label: string }][]).sort((a, b) => a[1].rank - b[1].rank)
  );
  const count = (src: string) => data.entries.filter((e) => e.refs?.some((r) => r.src === src)).length;
</script>

<h1>📚 Źródła</h1>
<p class="muted">
  Kolejność to hierarchia: wyżej = ważniejsze przy konfliktach. Zasady domowe [dom] wygrywają ze wszystkim.
  Pliki PDF leżą lokalnie w <code>Sources/</code> i nigdy nie trafiają do repozytorium.
</p>

{#each tiers as [tid] (tid)}
  {@const list = data.sources.filter((s) => s.tier === tid)}
  {#if list.length}
    <h2 class="sec"><TierBadge tier={tid} /> <span class="muted small">{list.length}</span></h2>
    <div class="table">
      {#each list as s (s.id)}
        <div class="rowx">
          <div>
            <b>{s.title}</b> <span class="muted small">{s.lang.toUpperCase()}</span>
            {#if s.kind}<span class="chip">{s.kind}</span>{/if}
            <div class="muted small path">Sources/{s.file}{s.original ? ` · oryginał: Sources/${s.original.file}` : ""}</div>
            {#if s.note}<div class="small warn">{s.note}</div>{/if}
          </div>
          <div class="small muted right">
            {count(s.id) || "–"} wpisów<br />{fullTextAvailable(s.id) ? "pełny tekst ✓" : ""}
          </div>
        </div>
      {/each}
    </div>
  {/if}
{/each}

<style>
  .sec { margin: 1.6rem 0 0.5rem; display: flex; gap: 0.6rem; align-items: center; }
  .table { border: 1px solid var(--border); border-radius: var(--radius); background: var(--surface); }
  .rowx { display: flex; justify-content: space-between; gap: 1rem; padding: 0.55rem 0.9rem; }
  .rowx + .rowx { border-top: 1px solid var(--border); }
  .path { word-break: break-all; }
  .right { text-align: right; white-space: nowrap; }
  .warn { color: var(--warn); }
</style>
