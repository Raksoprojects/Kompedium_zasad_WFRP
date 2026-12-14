<script lang="ts">
  import { app, byId, isSuperseded, setContext, user } from "../lib/app.svelte";
  import { contextScore, tagLabel } from "../lib/context";
  import EntryCard from "../components/EntryCard.svelte";
  import PlaceSelect from "../components/PlaceSelect.svelte";
  import type { Entry } from "../lib/types";

  const data = $derived(app.data!);
  const ctx = $derived(user.context.v);
  const quick = $derived(data.categories.filter((c) => c.quick));

  function toggleSituation(id: string) {
    const tags = ctx.tags.includes(id) ? ctx.tags.filter((t) => t !== id) : [...ctx.tags, id];
    setContext(ctx.place, tags);
  }

  const relevant = $derived.by(() => {
    if (!ctx.place && !ctx.tags.length) return [];
    return data.entries
      .filter((e) => !isSuperseded(e))
      .map((e) => ({ e, s: contextScore(e, data, ctx.place, ctx.tags) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s || a.e.title.localeCompare(b.e.title, "pl"))
      .slice(0, 30)
      .map((x) => x.e);
  });

  const favorites = $derived(
    Object.entries(user.favorites)
      .filter(([, f]) => f.v)
      .map(([id]) => byId(id))
      .filter(Boolean) as Entry[]
  );
  const count = (cat: string) => data.entries.filter((e) => e.category === cat).length;
</script>

<section class="card context">
  <div class="row between">
    <h2>🎲 Kontekst sesji</h2>
    {#if ctx.place || ctx.tags.length}
      <button class="btn small" onclick={() => setContext(null, [])}>Wyczyść</button>
    {/if}
  </div>
  <p class="muted small">Gdzie są gracze i co się dzieje? Pokażę zasady, które mogą mieć zastosowanie – także lokalne.</p>
  <div class="row">
    <PlaceSelect value={ctx.place} onchange={(p) => setContext(p, ctx.tags)} />
  </div>
  <div class="row sits">
    {#each data.taxonomy.situations as s (s)}
      <button class="chip" class:on={ctx.tags.includes(s)} onclick={() => toggleSituation(s)}>{tagLabel(s)}</button>
    {/each}
  </div>
  {#if relevant.length}
    <div class="grid list">
      {#each relevant as e (e.id)}<EntryCard entry={e} compact />{/each}
    </div>
  {:else if ctx.place || ctx.tags.length}
    <p class="muted small">Brak opracowanych wpisów dla tego kontekstu (jeszcze).</p>
  {/if}
</section>

<h2 class="sec">Szybkie zasady</h2>
<div class="grid tiles">
  {#each quick as c (c.id)}
    <a class="card tile" href="#/k/{c.id}">
      <span class="big">{c.icon}</span>
      <span class="t">{c.label}</span>
      <span class="muted small">{count(c.id) ? `${count(c.id)} wpisów` : "w opracowaniu"}</span>
    </a>
  {/each}
</div>

{#if favorites.length}
  <h2 class="sec">★ Ulubione</h2>
  <div class="grid">{#each favorites as e (e.id)}<EntryCard entry={e} compact />{/each}</div>
{/if}

<p class="muted small foot">
  {data.entries.length} wpisów · {data.sources.length} źródeł · dane z {new Date(data.builtAt).toLocaleDateString("pl-PL")}
  · oryginały {app.unlocked ? "odblokowane 🔓" : "zablokowane 🔒"}
</p>

<style>
  .context h2 { margin: 0; }
  .between { justify-content: space-between; }
  .sits { margin: 0.6rem 0; }
  .list { margin-top: 0.8rem; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); }
  .sec { margin: 1.8rem 0 0.8rem; }
  .tiles { grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); }
  .tile { display: flex; flex-direction: column; gap: 0.2rem; color: var(--text); transition: border-color 0.15s, transform 0.15s; }
  .tile:hover { border-color: var(--accent); transform: translateY(-2px); text-decoration: none; }
  .big { font-size: 1.6rem; }
  .t { font-weight: 600; }
  .foot { margin-top: 2rem; }
</style>
