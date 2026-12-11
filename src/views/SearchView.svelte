<script lang="ts">
  import { app, byId, fullTextAvailable, go, loadFullText, searchEntries, searchFullText, sectionText } from "../lib/app.svelte";
  import { snippet } from "../lib/search";
  import EntryCard from "../components/EntryCard.svelte";
  import type { Entry } from "../lib/types";

  let { q }: { q: string } = $props();
  let query = $state("");
  $effect(() => {
    query = q;
  });

  const data = $derived(app.data!);
  const entries = $derived(searchEntries(q).map((r) => byId(String(r.id))).filter(Boolean) as Entry[]);

  // Pełny tekst: domyślnie źródła kanoniczne; fanowskie na życzenie.
  let includeFan = $state(false);
  let loadingFt = $state(false);
  const ftSources = $derived(
    data.sources.filter((s) => fullTextAvailable(s.id) && (includeFan || data.tiers[s.tier].canon)).map((s) => s.id)
  );
  $effect(() => {
    if (!app.unlocked || !q) return;
    const ids = ftSources;
    loadingFt = true;
    loadFullText(ids).finally(() => (loadingFt = false));
  });
  const ftHits = $derived.by(() => {
    void app.fullTextReady.length;
    if (!app.unlocked || !q) return [];
    return searchFullText(q)
      .filter((r) => ftSources.includes(r.src as string))
      .slice(0, 40);
  });

  let expanded = $state<string | null>(null);
  let expandedText = $state("");
  async function expand(docId: string) {
    if (expanded === docId) {
      expanded = null;
      return;
    }
    expandedText = (await sectionText(docId))?.text ?? "";
    expanded = docId;
  }
</script>

<form class="row" onsubmit={(e) => { e.preventDefault(); go(`#/szukaj?q=${encodeURIComponent(query)}`); }}>
  <input class="input" bind:value={query} placeholder="Szukaj…" aria-label="Szukaj" />
  <button class="btn primary">Szukaj</button>
</form>

<h2 class="sec">Opracowane wpisy <span class="muted small">({entries.length})</span></h2>
{#if entries.length}
  <div class="grid list">{#each entries as e (e.id)}<EntryCard entry={e} compact />{/each}</div>
{:else}
  <p class="muted">Brak trafień w skrótach.</p>
{/if}

<h2 class="sec">Pełny tekst źródeł</h2>
{#if !app.unlocked}
  <p class="muted">Odblokuj oryginały w <a href="#/ustawienia">Ustawieniach</a>, aby przeszukiwać pełny tekst podręczników.</p>
{:else}
  <label class="row small muted"><input type="checkbox" bind:checked={includeFan} /> uwzględnij źródła fanowskie i przygody</label>
  {#if loadingFt}<p class="muted small">Wczytywanie źródeł… ({app.fullTextReady.length})</p>{/if}
  <ul class="ft">
    {#each ftHits as h (h.id)}
      {@const s = data.sources.find((x) => x.id === h.src)}
      <li class="card">
        <button class="hit" onclick={() => expand(String(h.id))}>
          <b>{h.title}</b>
          <span class="muted small">{s?.short}, s. {h.page}{h.pageEnd !== h.page ? `–${h.pageEnd}` : ""}</span>
        </button>
        {#if expanded === h.id}
          <div class="orig small">{expandedText}</div>
        {:else}
          <p class="small muted">{snippet(String(h.text ?? ""), q)}</p>
        {/if}
      </li>
    {:else}
      {#if !loadingFt}<li class="muted">Brak trafień.</li>{/if}
    {/each}
  </ul>
{/if}

<style>
  .row .input { flex: 1; }
  .sec { margin: 1.6rem 0 0.6rem; }
  .list { grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); }
  .ft { list-style: none; padding: 0; display: grid; gap: 0.5rem; }
  .hit { background: none; border: none; padding: 0; text-align: left; display: flex; gap: 0.6rem; flex-wrap: wrap; align-items: baseline; }
  .orig { margin-top: 0.5rem; max-height: 50vh; overflow-y: auto; }
</style>
