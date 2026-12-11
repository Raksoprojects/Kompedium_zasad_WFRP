<script lang="ts">
  import { app, isSuperseded } from "../lib/app.svelte";
  import { entryTier } from "../lib/resolve";
  import EntryCard from "../components/EntryCard.svelte";

  let { id }: { id: string } = $props();
  let showAll = $state(false);
  let tagFilter = $state<string | null>(null);

  const data = $derived(app.data!);
  const cat = $derived(data.categories.find((c) => c.id === id));
  const all = $derived(data.entries.filter((e) => e.category === id));
  const hidden = $derived(all.filter(isSuperseded).length);
  const tags = $derived(
    [...new Set(all.flatMap((e) => e.tags ?? []))].sort((a, b) => a.localeCompare(b, "pl"))
  );
  const list = $derived(
    all
      .filter((e) => showAll || !isSuperseded(e))
      .filter((e) => !tagFilter || e.tags?.includes(tagFilter))
  );
  const tierCounts = $derived(
    Object.entries(
      all.reduce<Record<string, number>>((acc, e) => {
        const t = entryTier(e, data);
        acc[t] = (acc[t] ?? 0) + 1;
        return acc;
      }, {})
    )
  );
</script>

{#if !cat}
  <p>Nieznana kategoria.</p>
{:else}
  <h1>{cat.icon} {cat.label}</h1>
  <p class="muted">{cat.desc}</p>

  {#if all.length === 0}
    <div class="banner">Ta kategoria jest jeszcze w opracowaniu. Pełny tekst źródeł możesz już przeszukiwać po odblokowaniu oryginałów.</div>
  {:else}
    <div class="row bar">
      {#each tierCounts as [t, n] (t)}<span class="muted small">{data.tiers[t as keyof typeof data.tiers]?.label}: {n}</span>{/each}
      {#if hidden}
        <button class="btn small" aria-pressed={showAll} onclick={() => (showAll = !showAll)}>
          {showAll ? "Ukryj" : "Pokaż"} zastąpione warianty ({hidden})
        </button>
      {/if}
    </div>
    <div class="row tags">
      {#each tags as t (t)}
        <button class="chip" class:on={tagFilter === t} onclick={() => (tagFilter = tagFilter === t ? null : t)}>#{t}</button>
      {/each}
    </div>
    <div class="grid list">
      {#each list as e (e.id)}<EntryCard entry={e} />{/each}
    </div>
  {/if}
{/if}

<style>
  .bar { margin: 0.5rem 0; gap: 1rem; }
  .tags { margin: 0.5rem 0 1rem; gap: 0.35rem; }
  .list { grid-template-columns: repeat(auto-fill, minmax(270px, 1fr)); }
</style>
