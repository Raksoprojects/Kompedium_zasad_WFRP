<script lang="ts">
  import { app, route } from "../lib/app.svelte";
  import Browser from "../components/Browser.svelte";

  /** Pusty tag = spis wszystkich tagów; `all` = przeglądanie wszystkich wpisów z filtrami. */
  let { tag = "", all = false }: { tag?: string; all?: boolean } = $props();
  const data = $derived(app.data!);
  const real = $derived(data.taxonomy.aliases[tag] ?? tag);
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

{#if all || real}
  <h1>{all ? "🔎 Wszystkie wpisy" : `#${real}`}</h1>
  <p class="muted">Zaznacz tagi w filtrach. Kilka tagów naraz zawęża listę, np. <i>magia tajemna</i> i <i>ogień</i>.</p>
  {#key `${real}?${route.query}`}<Browser entries={data.entries} preset={real ? [real] : []} />{/key}
{:else}
  <h1>🏷️ Tagi</h1>
  <p class="muted">Kliknij tag, żeby zobaczyć wpisy. Na stronie tagu możesz dołożyć następne.</p>
  <div class="facets">
    {#each byFacet as g (g.f.id)}
      {#if g.tags.length}
        <section class="card">
          <h2>{g.f.icon} {g.f.label}</h2>
          <ul>
            {#each g.tags as t (t)}<li><a href="#/tag/{encodeURIComponent(t)}">{t}</a> <span class="muted small">{counts[t]}</span></li>{/each}
          </ul>
        </section>
      {/if}
    {/each}
  </div>
{/if}

<style>
  .facets { display: grid; gap: 1rem; }
  ul { list-style: none; margin: 0; padding: 0; columns: 11rem; column-gap: 1.5rem; }
  li { break-inside: avoid; padding: 0.1rem 0; }
</style>
