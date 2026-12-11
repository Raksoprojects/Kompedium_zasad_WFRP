<script lang="ts">
  import { app, isSuperseded } from "../lib/app.svelte";
  import EntryCard from "../components/EntryCard.svelte";

  let { id }: { id: string } = $props();
  const data = $derived(app.data!);
  const group = $derived(data.groups.find((g) => g.id === id));
  const roots = $derived(data.groups.filter((g) => !g.parent));
  const children = (gid: string) => data.groups.filter((g) => g.parent === gid);
  const inside = $derived(group ? [group.id, ...children(group.id).map((g) => g.id)] : []);
  const entries = $derived(data.entries.filter((e) => !isSuperseded(e) && e.groups?.some((g) => inside.includes(g))));
  const src = $derived(group?.ref && data.sources.find((s) => s.id === group.ref!.src));
</script>

<div class="layout">
  <aside class="card">
    {#each roots as r (r.id)}
      <div class="head"><a href="#/grupy/{r.id}" class:active={r.id === id}>{r.name}</a></div>
      <ul>
        {#each children(r.id) as g (g.id)}<li><a href="#/grupy/{g.id}" class:active={g.id === id}>{g.name}</a></li>{/each}
      </ul>
    {/each}
  </aside>
  <div>
    {#if !group}
      <h1>🛡️ Grupy i kulty</h1>
      <p class="muted">Rasy, kulty, kolegia, frakcje. Każda grupa zbiera powiązane zasady, wiedzę i miejsca.</p>
    {:else}
      <h1>{group.name}</h1>
      <div class="row">
        <span class="chip">{group.type}</span>
        {#each group.places ?? [] as p (p)}<a class="chip" href="#/miejsca/{p}">🗺️ {data.places.find((x) => x.id === p)?.name}</a>{/each}
        {#if src}<span class="muted small">{src.short}, s. {group.ref?.page}</span>{/if}
      </div>
      {#if children(group.id).length}
        <div class="row sec">{#each children(group.id) as g (g.id)}<a class="chip" href="#/grupy/{g.id}">{g.name}</a>{/each}</div>
      {/if}
      <h3 class="sec">Powiązane wpisy</h3>
      {#if entries.length}
        <div class="grid list">{#each entries as e (e.id)}<EntryCard entry={e} compact />{/each}</div>
      {:else}
        <p class="muted small">Brak opracowanych wpisów – w przygotowaniu.</p>
      {/if}
    {/if}
  </div>
</div>

<style>
  .layout { display: grid; grid-template-columns: 240px 1fr; gap: 1.2rem; align-items: start; }
  aside { position: sticky; top: 72px; max-height: calc(100vh - 90px); overflow-y: auto; }
  .head { font-weight: 600; margin-top: 0.5rem; }
  ul { list-style: none; margin: 0.2rem 0 0; padding-left: 0.9rem; }
  a.active { font-weight: 700; }
  .sec { margin: 1.2rem 0 0.5rem; }
  .list { grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); }
  @media (max-width: 860px) {
    .layout { grid-template-columns: 1fr; }
    aside { position: static; max-height: 40vh; }
  }
</style>
