<script lang="ts">
  import { app } from "../lib/app.svelte";
  import EntryCard from "../components/EntryCard.svelte";

  let { tag }: { tag: string } = $props();
  const data = $derived(app.data!);
  const entries = $derived(data.entries.filter((e) => e.tags?.includes(tag)));
  const facetOf = $derived(data.taxonomy.facets.find((f) => f.id === data.taxonomy.tagFacet[tag]));
  const counts = $derived(
    data.entries.flatMap((e) => e.tags ?? []).reduce<Record<string, number>>((acc, t) => ((acc[t] = (acc[t] ?? 0) + 1), acc), {})
  );
  /** Słownik tagów wg faset; tagi bez wpisów pominięte. */
  const byFacet = $derived(
    data.taxonomy.facets.map((f) => ({
      f,
      tags: Object.keys(data.taxonomy.tagFacet)
        .filter((t) => data.taxonomy.tagFacet[t] === f.id && counts[t])
        .sort((a, b) => a.localeCompare(b, "pl"))
    }))
  );
</script>

{#if tag}
  <h1>#{tag}</h1>
  {#if facetOf}<p class="muted small">{facetOf.icon} {facetOf.label} · {entries.length} wpisów</p>{/if}
  <div class="grid list">{#each entries as e (e.id)}<EntryCard entry={e} compact />{/each}</div>
{/if}
{#each byFacet as g (g.f.id)}
  {#if g.tags.length}
    <h2 class="sec">{g.f.icon} {g.f.label}</h2>
    <div class="row">
      {#each g.tags as t (t)}<a class="chip" class:on={t === tag} href="#/tag/{encodeURIComponent(t)}">{t} <b>{counts[t]}</b></a>{/each}
    </div>
  {/if}
{/each}

<style>
  .list { grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); }
  .sec { margin: 1.6rem 0 0.6rem; }
</style>
