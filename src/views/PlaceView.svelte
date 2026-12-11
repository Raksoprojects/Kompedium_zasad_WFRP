<script lang="ts">
  import { app, isSuperseded, setContext, user } from "../lib/app.svelte";
  import { ancestors, descendants } from "../lib/context";
  import EntryCard from "../components/EntryCard.svelte";

  let { id }: { id: string } = $props();
  const data = $derived(app.data!);
  const place = $derived(data.places.find((p) => p.id === id));
  const roots = $derived(data.places.filter((p) => !p.parent));
  const children = (pid: string) => data.places.filter((p) => p.parent === pid);
  const path = $derived(place ? ancestors(place.id, data.places).reverse() : []);

  /** Wpisy tego miejsca i wszystkich miejsc wewnątrz niego + wpisy grup z nim związanych. */
  const inside = $derived(place ? descendants(place.id, data.places) : []);
  const direct = $derived(data.entries.filter((e) => !isSuperseded(e) && e.places?.some((p) => inside.includes(p))));
  const groupsHere = $derived(data.groups.filter((g) => g.places?.some((p) => inside.includes(p))));
  const viaGroups = $derived(
    data.entries.filter(
      (e) => !isSuperseded(e) && !direct.includes(e) && e.groups?.some((g) => groupsHere.some((x) => x.id === g))
    )
  );
  // Zasady z miejsc nadrzędnych (np. ogólnoimperialne) też obowiązują tutaj.
  const inherited = $derived(
    place
      ? data.entries.filter(
          (e) => !isSuperseded(e) && !direct.includes(e) && e.places?.some((p) => path.slice(0, -1).includes(p))
        )
      : []
  );
</script>

{#snippet tree(pid: string | undefined, depth: number)}
  <ul class="tree" data-depth={depth}>
    {#each pid ? children(pid) : roots as p (p.id)}
      <li>
        <a href="#/miejsca/{p.id}" class:active={p.id === id}>{p.name}</a> <span class="muted small">{p.type}</span>
        {#if children(p.id).length}{@render tree(p.id, depth + 1)}{/if}
      </li>
    {/each}
  </ul>
{/snippet}

<div class="layout">
  <aside class="card">{@render tree(undefined, 0)}</aside>
  <div>
    {#if !place}
      <h1>🗺️ Miejsca</h1>
      <p class="muted">Wybierz miejsce z drzewa. Każde zbiera zasady i wiedzę z nim związane – także z miejsc, które leżą w jego granicach, oraz z działających tam grup.</p>
    {:else}
      <nav class="small muted">
        {#each path.slice(0, -1) as pid (pid)}<a href="#/miejsca/{pid}">{data.places.find((p) => p.id === pid)?.name}</a> › {/each}
      </nav>
      <h1>{place.name}</h1>
      <div class="row">
        <span class="chip">{place.type}</span>
        {#each place.aliases ?? [] as a (a)}<span class="chip">{a}</span>{/each}
        <button class="btn small" disabled={user.context.v.place === place.id} onclick={() => setContext(place.id, user.context.v.tags)}>
          🎲 Ustaw jako miejsce sesji
        </button>
      </div>

      {#if groupsHere.length}
        <h3 class="sec">Grupy i kulty</h3>
        <div class="row">{#each groupsHere as g (g.id)}<a class="chip" href="#/grupy/{g.id}">🛡️ {g.name}</a>{/each}</div>
      {/if}

      <h3 class="sec">Wpisy o tym miejscu</h3>
      {#if direct.length}
        <div class="grid list">{#each direct as e (e.id)}<EntryCard entry={e} compact />{/each}</div>
      {:else}
        <p class="muted small">Brak opracowanych wpisów – w przygotowaniu.</p>
      {/if}
      {#if viaGroups.length}
        <h3 class="sec">Przez grupy działające tutaj</h3>
        <div class="grid list">{#each viaGroups as e (e.id)}<EntryCard entry={e} compact />{/each}</div>
      {/if}
      {#if inherited.length}
        <h3 class="sec">Obowiązujące z regionów nadrzędnych</h3>
        <div class="grid list">{#each inherited as e (e.id)}<EntryCard entry={e} compact />{/each}</div>
      {/if}
    {/if}
  </div>
</div>

<style>
  .layout { display: grid; grid-template-columns: 240px 1fr; gap: 1.2rem; align-items: start; }
  aside { position: sticky; top: 72px; max-height: calc(100vh - 90px); overflow-y: auto; }
  .tree { list-style: none; margin: 0; padding-left: 0.9rem; }
  aside > .tree { padding-left: 0; }
  .tree li { margin: 0.15rem 0; }
  .tree a.active { font-weight: 700; }
  .sec { margin: 1.3rem 0 0.5rem; }
  .list { grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); }
  @media (max-width: 860px) {
    .layout { grid-template-columns: 1fr; }
    aside { position: static; max-height: 40vh; }
  }
</style>
