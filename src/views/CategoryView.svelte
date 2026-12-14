<script lang="ts">
  import { app, isSuperseded } from "../lib/app.svelte";
  import { entryTier } from "../lib/resolve";
  import { fold } from "../lib/fold";
  import EntryCard from "../components/EntryCard.svelte";

  let { id }: { id: string } = $props();
  let showAll = $state(false);
  let tagFilter = $state<string | null>(null);
  let kindFilter = $state<string | null>(null);
  let text = $state("");
  let moreTags = $state(false);

  $effect(() => {
    void id;
    tagFilter = kindFilter = null;
    text = "";
  });

  const TAGS_SHOWN = 24;
  const data = $derived(app.data!);
  const cat = $derived(data.categories.find((c) => c.id === id));
  // Najpierw zasady i tabele, potem katalog (talenty, mutacje…); w grupie kolejność z plików danych (jak w podręczniku).
  const isRule = (k?: string) => !k || k === "zasada" || k === "tabela";
  const all = $derived(
    data.entries
      .filter((e) => e.category === id)
      .map((e, i) => ({ e, i }))
      .sort((a, b) => Number(!isRule(a.e.kind)) - Number(!isRule(b.e.kind)) || a.i - b.i)
      .map((x) => x.e)
  );
  const hidden = $derived(all.filter(isSuperseded).length);
  /** Tagi wg częstości; sytuacja i typ przed tematami. */
  const tags = $derived.by(() => {
    const n = new Map<string, number>();
    for (const e of all) for (const t of e.tags ?? []) n.set(t, (n.get(t) ?? 0) + 1);
    const rank = (t: string) => (data.taxonomy.tagFacet[t] === "temat" ? 1 : 0);
    return [...n].filter(([, c]) => c < all.length).sort((a, b) => rank(a[0]) - rank(b[0]) || b[1] - a[1]).map(([t]) => t);
  });
  const kinds = $derived([...new Set(all.map((e) => e.kind ?? "zasada"))]);
  const list = $derived(
    all
      .filter((e) => showAll || !isSuperseded(e))
      .filter((e) => !tagFilter || e.tags?.includes(tagFilter))
      .filter((e) => !kindFilter || (e.kind ?? "zasada") === kindFilter)
      .filter((e) => !text || fold(e.title).includes(fold(text)))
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
      <input class="input filter" placeholder="Filtruj po nazwie…" bind:value={text} />
      <span class="muted small">{list.length} / {all.length}</span>
      {#each tierCounts as [t, n] (t)}<span class="muted small">{data.tiers[t as keyof typeof data.tiers]?.label}: {n}</span>{/each}
      {#if hidden}
        <button class="btn small" aria-pressed={showAll} onclick={() => (showAll = !showAll)}>
          {showAll ? "Ukryj" : "Pokaż"} zastąpione warianty ({hidden})
        </button>
      {/if}
    </div>
    {#if kinds.length > 1}
      <div class="row tags">
        {#each kinds as k (k)}
          <button class="chip kind" class:on={kindFilter === k} onclick={() => (kindFilter = kindFilter === k ? null : k)}>
            {data.taxonomy.kinds[k] ?? k}
          </button>
        {/each}
      </div>
    {/if}
    <div class="row tags">
      {#each moreTags ? tags : tags.slice(0, TAGS_SHOWN) as t (t)}
        <button class="chip" class:on={tagFilter === t} onclick={() => (tagFilter = tagFilter === t ? null : t)}>{t}</button>
      {/each}
      {#if tags.length > TAGS_SHOWN}
        <button class="chip" onclick={() => (moreTags = !moreTags)}>{moreTags ? "mniej" : `+${tags.length - TAGS_SHOWN} tagów`}</button>
      {/if}
    </div>
    <div class="grid list">
      {#each list as e (e.id)}<EntryCard entry={e} />{/each}
    </div>
  {/if}
{/if}

<style>
  .bar { margin: 0.5rem 0; gap: 1rem; }
  .filter { max-width: 260px; }
  .tags { margin: 0.5rem 0; gap: 0.35rem; }
  .kind { color: var(--accent); }
  .list { margin-top: 1rem; grid-template-columns: repeat(auto-fill, minmax(270px, 1fr)); }
</style>
