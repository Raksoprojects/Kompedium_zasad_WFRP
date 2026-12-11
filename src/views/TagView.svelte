<script lang="ts">
  import { app } from "../lib/app.svelte";
  import EntryCard from "../components/EntryCard.svelte";

  let { tag }: { tag: string } = $props();
  const data = $derived(app.data!);
  const entries = $derived(data.entries.filter((e) => e.tags?.includes(tag)));
  const allTags = $derived(
    Object.entries(
      data.entries.flatMap((e) => e.tags ?? []).reduce<Record<string, number>>((acc, t) => ((acc[t] = (acc[t] ?? 0) + 1), acc), {})
    ).sort((a, b) => a[0].localeCompare(b[0], "pl"))
  );
</script>

{#if tag}
  <h1>#{tag}</h1>
  <div class="grid list">{#each entries as e (e.id)}<EntryCard entry={e} compact />{/each}</div>
{/if}
<h2 class="sec">Wszystkie tagi</h2>
<div class="row">
  {#each allTags as [t, n] (t)}<a class="chip" class:on={t === tag} href="#/tag/{encodeURIComponent(t)}">#{t} <b>{n}</b></a>{/each}
</div>

<style>
  .list { grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); }
  .sec { margin: 1.6rem 0 0.6rem; }
</style>
