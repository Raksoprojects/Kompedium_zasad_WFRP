<script lang="ts">
  // Lista wpisów z filtrami: słowa kluczowe, wiele tagów naraz, forma i źródło.
  // Komputer: filtry w stałej kolumnie obok wyników. Telefon: filtry rozwijane przyciskiem.
  import { app, isSuperseded, replaceQuery, route } from "../lib/app.svelte";
  import { applyFilter, emptyFilter, filterFromQuery, filterToQuery, kindCounts, tagCounts } from "../lib/filter";
  import { fold } from "../lib/fold";
  import type { Entry } from "../lib/types";
  import EntryList from "./EntryList.svelte";

  let { entries, preset = [], compact = false, persist = true }: { entries: Entry[]; preset?: string[]; compact?: boolean; persist?: boolean } = $props();

  const TAGS_SHOWN = 14;
  const data = $derived(app.data!);
  const fromRoute = () => {
    if (!persist) return emptyFilter();
    const x = filterFromQuery(route.query);
    // Tag z adresu #/tag/… jest wybrany od razu, dopóki użytkownik nie zmieni filtrów.
    return route.query.size || !preset.length ? x : { ...x, tags: [...preset] };
  };
  let f = $state(fromRoute());
  let showAll = $state(false);
  let sort = $state<"ksiazka" | "nazwa">("ksiazka");
  let panel = $state(false);
  let tagText = $state("");
  let more = $state<Record<string, boolean>>({});

  $effect(() => {
    const query = filterToQuery(f);
    if (persist) replaceQuery(query);
  });

  const all = $derived(showAll ? entries : entries.filter((e) => !isSuperseded(e)));
  const hidden = $derived(entries.length - entries.filter((e) => !isSuperseded(e)).length);
  const found = $derived(applyFilter(all, f));
  const list = $derived(sort === "nazwa" ? [...found].sort((a, b) => a.title.localeCompare(b.title, "pl")) : found);

  const byName = (a: string, b: string) => a.localeCompare(b, "pl");
  const kindName = (k: string) => data.taxonomy.kinds[k] ?? k;
  const kinds = $derived.by(() => {
    const n = kindCounts(all, f);
    return [...new Set([...n.keys(), ...f.kinds])].sort((a, b) => byName(kindName(a), kindName(b))).map((k) => ({ k, n: n.get(k) ?? 0 }));
  });
  /** Tagi wg faset, w fasecie alfabetycznie; tagi wspólne dla całej listy niczego nie zawężają, więc pominięte. */
  const facets = $derived.by(() => {
    const n = tagCounts(all, f);
    const q = fold(tagText.trim());
    return data.taxonomy.facets
      .map((facet) => ({
        facet,
        picked: f.tags.filter((t) => data.taxonomy.tagFacet[t] === facet.id).length,
        tags: [...n]
          .filter(([t, c]) => data.taxonomy.tagFacet[t] === facet.id && !f.tags.includes(t) && (f.any || c < found.length) && (!q || fold(t).includes(q)))
          .sort((a, b) => byName(a[0], b[0]))
      }))
      .filter((x) => x.tags.length || x.picked);
  });
  const sources = $derived.by(() => {
    const n = new Map<string, number>();
    for (const e of applyFilter(all, f, "src")) for (const s of new Set(e.refs?.map((r) => r.src))) n.set(s, (n.get(s) ?? 0) + 1);
    return data.sources.filter((s) => n.has(s.id) || s.id === f.src).map((s) => ({ s, n: n.get(s.id) ?? 0 })).sort((a, b) => byName(a.s.title, b.s.title));
  });
  const active = $derived(f.tags.length + f.kinds.length + (f.src ? 1 : 0) + (f.text.trim() ? 1 : 0));

  const flip = (l: string[], v: string) => (l.includes(v) ? l.filter((x) => x !== v) : [...l, v]);
  const toggleTag = (t: string) => (f.tags = flip(f.tags, t));
  const toggleKind = (k: string) => (f.kinds = flip(f.kinds, k));
  const clear = () => (f = emptyFilter());
  /** Zmiana filtrów zaczyna listę od początku. */
  const listKey = $derived(filterToQuery(f) + sort);
</script>

<div class="bar row">
  <input class="input words" type="search" placeholder="Słowa kluczowe: nazwa, tag, PZ, zasięg…" aria-label="Słowa kluczowe" bind:value={f.text} />
  <button class="btn open-panel" aria-expanded={panel} onclick={() => (panel = !panel)}>☷ Filtry{active ? ` (${active})` : ""}</button>
  <label class="row small muted chk"><input type="checkbox" bind:checked={f.body} /> szukaj też w treści</label>
  <label class="row small muted chk">Kolejność
    <select class="input sel" bind:value={sort}><option value="ksiazka">jak w książce</option><option value="nazwa">alfabetycznie</option></select>
  </label>
  <span class="muted small count" aria-live="polite">{list.length} z {all.length}</span>
</div>

{#if active}
  <div class="row picked">
    {#each f.kinds as k (k)}<button class="chip on" onclick={() => toggleKind(k)} title="Usuń filtr">{kindName(k)} ✕</button>{/each}
    {#each f.tags as t, i (t)}
      {#if i}<span class="muted small">{f.any ? "lub" : "i"}</span>{/if}
      <button class="chip on" onclick={() => toggleTag(t)} title="Usuń filtr">#{t} ✕</button>
    {/each}
    {#if f.src}<button class="chip on" onclick={() => (f.src = "")} title="Usuń filtr">📚 {data.sources.find((s) => s.id === f.src)?.short} ✕</button>{/if}
    {#if f.tags.length > 1}
      <span class="seg" role="group" aria-label="Łączenie tagów">
        <button class:on={!f.any} aria-pressed={!f.any} onclick={() => (f.any = false)}>wszystkie tagi</button>
        <button class:on={f.any} aria-pressed={f.any} onclick={() => (f.any = true)}>dowolny tag</button>
      </span>
    {/if}
    <button class="btn small" onclick={clear}>Wyczyść filtry</button>
  </div>
{/if}

<div class="cols">
  <aside class="panel" class:open={panel} aria-label="Filtry">
    {#if kinds.length > 1}
      <details open>
        <summary>Rodzaj wpisu</summary>
        <div class="opts">
          {#each kinds as { k, n } (k)}
            <button class="opt" class:on={f.kinds.includes(k)} aria-pressed={f.kinds.includes(k)} onclick={() => toggleKind(k)}><span>{kindName(k)}</span><span class="n">{n}</span></button>
          {/each}
        </div>
      </details>
    {/if}
    <label class="block small muted">Źródło
      <select class="input" bind:value={f.src}>
        <option value="">wszystkie</option>
        {#each sources as { s, n } (s.id)}<option value={s.id}>{s.title} ({n})</option>{/each}
      </select>
    </label>
    <input class="input tagq" type="search" placeholder="Znajdź tag…" aria-label="Znajdź tag" bind:value={tagText} />
    {#each facets as { facet, tags, picked } (facet.id)}
      <details open={Boolean(tagText.trim()) || Boolean(picked) || facet.id === facets[0].facet.id}>
        <summary>{facet.icon} {facet.label} <span class="n">{tags.length}</span></summary>
        <div class="opts">
          {#each f.tags.filter((t) => data.taxonomy.tagFacet[t] === facet.id) as t (t)}
            <button class="opt on" aria-pressed="true" onclick={() => toggleTag(t)}><span>{t}</span><span class="n">✕</span></button>
          {/each}
          {#each more[facet.id] || tagText.trim() ? tags : tags.slice(0, TAGS_SHOWN) as [t, n] (t)}
            <button class="opt" aria-pressed="false" onclick={() => toggleTag(t)}><span>{t}</span><span class="n">{n}</span></button>
          {/each}
          {#if tags.length > TAGS_SHOWN && !tagText.trim()}
            <button class="btn small more" onclick={() => (more[facet.id] = !more[facet.id])}>{more[facet.id] ? "Pokaż mniej" : `Pokaż wszystkie (${tags.length})`}</button>
          {/if}
        </div>
      </details>
    {:else}
      <p class="muted small">Brak tagów do wyboru.</p>
    {/each}
    <button class="btn primary done" onclick={() => (panel = false)}>Pokaż wyniki ({list.length})</button>
  </aside>
  <div class="results">
    {#if hidden}
      <button class="btn small" aria-pressed={showAll} onclick={() => (showAll = !showAll)}>{showAll ? "Ukryj" : "Pokaż"} zastąpione warianty ({hidden})</button>
    {/if}
    {#if list.length}
      {#key listKey}<EntryList entries={list} {compact} min={18} />{/key}
    {:else}
      <p class="muted">Nic nie pasuje do wybranych filtrów. {#if active}<button class="btn small" onclick={clear}>Wyczyść filtry</button>{/if}</p>
    {/if}
  </div>
</div>

<style>
  .bar { margin: 0.6rem 0; gap: 0.6rem 1rem; }
  .words { flex: 1 1 16rem; max-width: 34rem; }
  .chk { gap: 0.4rem; white-space: nowrap; }
  .sel { width: auto; padding: 0.3em 0.5em; }
  .count { margin-left: auto; }
  .open-panel, .done { display: none; }
  .picked { margin: 0.4rem 0 0.8rem; gap: 0.35rem; }
  .seg { display: inline-flex; border: 1px solid var(--border); border-radius: 999px; overflow: hidden; margin: 0 0.4rem; }
  .seg button { border: none; background: var(--surface); padding: 0.15em 0.8em; font-size: 0.82em; color: var(--muted); }
  .seg button.on { background: var(--accent-soft); color: var(--text); }

  .cols { display: grid; grid-template-columns: 16rem minmax(0, 1fr); gap: 1.4rem; align-items: start; }
  .panel {
    position: sticky; top: calc(var(--top) + 0.8rem); max-height: calc(100vh - var(--top) - 1.6rem); overflow-y: auto;
    display: flex; flex-direction: column; gap: 0.5rem; padding: 0.7rem;
    background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius);
  }
  .block { display: block; }
  .block .input, .tagq { margin-top: 0.2rem; padding: 0.35em 0.6em; font-size: 0.95em; color: var(--text); }
  summary { cursor: pointer; font-weight: 600; font-size: 0.92em; padding: 0.25rem 0; }
  .n { color: var(--muted); font-size: 0.8em; font-weight: 400; }
  .opts { display: flex; flex-direction: column; margin: 0.1rem 0 0.4rem; }
  .opt {
    display: flex; justify-content: space-between; align-items: baseline; gap: 0.5rem; text-align: left;
    background: none; border: none; border-radius: 6px; padding: 0.18em 0.5em; font-size: 0.92em;
  }
  .opt:hover { background: var(--surface-2); }
  .opt.on { background: var(--accent-soft); color: var(--accent); font-weight: 600; }
  .more { align-self: flex-start; margin-top: 0.3rem; }

  /* Za mało miejsca na kolumnę (telefon, szerokie menu, duży tekst): filtry pod przyciskiem. */
  @container (max-width: 46rem) {
    .cols { grid-template-columns: minmax(0, 1fr); gap: 0.6rem; }
    .open-panel { display: inline-flex; }
    .panel { display: none; position: static; max-height: none; }
    .panel.open { display: flex; }
    .done { display: inline-flex; justify-content: center; }
    .opts { flex-direction: row; flex-wrap: wrap; gap: 0.35rem; }
    .opt { border: 1px solid var(--border); border-radius: 999px; padding: 0.3em 0.8em; }
    .words { max-width: none; }
  }
</style>
