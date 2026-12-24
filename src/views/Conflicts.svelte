<script lang="ts">
  import { app, byId, effectiveFor, setPolicy, setResolution, setResolutions, user } from "../lib/app.svelte";
  import { choicesForTier, entryTier, POLICY_LABEL, type Policy } from "../lib/resolve";
  import type { Entry, TierId } from "../lib/types";
  import Markdown from "../components/Markdown.svelte";
  import TierBadge from "../components/TierBadge.svelte";

  let { mode }: { mode: "warianty" | "konflikty" } = $props();

  const data = $derived(app.data!);
  const topics = $derived(
    Object.entries(data.topics)
      .filter(([, ids]) => ids.length > 1)
      .map(([topic, ids]) => ({ topic, variants: ids.map(byId).filter(Boolean) as Entry[] }))
  );
  const conflicts = $derived(data.entries.filter((e) => e.conflict));
  const tiersPresent = $derived(
    [...new Set(topics.flatMap((t) => t.variants.map((v) => entryTier(v, data))))].sort(
      (a, b) => data.tiers[a].rank - data.tiers[b].rank
    ) as TierId[]
  );
  const chosenCount = $derived(Object.values(user.resolutions).filter((r) => r.v).length);
  let onlyOpen = $state(false);
  const shown = $derived(onlyOpen ? topics.filter((t) => !user.resolutions[t.topic]?.v) : topics);

  function pickTier(tier: TierId) {
    const byIdMap = new Map(data.entries.map((e) => [e.id, e]));
    setResolutions(choicesForTier(data.topics, byIdMap, data, tier));
  }
  function clearAll() {
    setResolutions(Object.fromEntries(topics.map((t) => [t.topic, null])));
  }
  const srcLine = (e: Entry) =>
    e.refs?.map((r) => `${data.sources.find((s) => s.id === r.src)?.short} s. ${r.page}${r.pageEnd ? `–${r.pageEnd}` : ""}`).join(", ") ||
    "zasada domowa";
</script>

{#if mode === "warianty"}
<h1>⚖️ Warianty zasad</h1>
<p class="muted">
  Tu zbierają się zasady opisane w kilku źródłach. Ustal politykę dla wszystkich naraz, a potem popraw pojedyncze wyjątki.
  Wybory synchronizują się między urządzeniami.
</p>

<section class="card stack">
  <h3>1. Polityka domyślna</h3>
  {#each Object.entries(POLICY_LABEL) as [p, label] (p)}
    <label class="row"><input type="radio" name="policy" checked={user.policy.v === p} onchange={() => setPolicy(p as Policy)} /> {label}</label>
  {/each}
  <h3>2. Hurtowo: wybierz wszędzie wariant z…</h3>
  <div class="row">
    {#each tiersPresent as t (t)}<button class="btn small" onclick={() => pickTier(t)}><TierBadge tier={t} /></button>{/each}
    <button class="btn small" disabled={!chosenCount} onclick={clearAll}>Wyczyść moje wybory ({chosenCount})</button>
  </div>
  <p class="muted small">Tematy bez wariantu z wybranego poziomu zostają przy polityce domyślnej.</p>
</section>

<div class="row bar">
  <h2>3. Tematy <span class="muted small">({topics.length})</span></h2>
  <label class="row small muted"><input type="checkbox" bind:checked={onlyOpen} /> tylko bez mojego wyboru</label>
</div>

{#each shown as { topic, variants } (topic)}
  {@const eff = effectiveFor(variants[0])}
  <section class="card topic">
    <div class="row between">
      <h3>{eff.title}</h3>
      <span class="muted small">{user.resolutions[topic]?.v ? "Twój wybór" : "wg polityki"}</span>
    </div>
    <div class="cols">
      {#each variants as v (v.id)}
        <label class="variant" class:current={eff.id === v.id}>
          <div class="row">
            <input type="radio" name={topic} checked={eff.id === v.id} onchange={() => setResolution(topic, v.id)} />
            <TierBadge tier={entryTier(v, data)} />
            <span class="muted small">{srcLine(v)}</span>
          </div>
          <a href="#/e/{v.id}" class="vt">{v.title}</a>
          <div class="small"><Markdown text={v.summary} /></div>
        </label>
      {/each}
    </div>
  </section>
{:else}
  <p class="muted">Brak tematów z wieloma wariantami – pojawią się w miarę opracowywania źródeł.</p>
{/each}
{:else}

<h1>⚠️ Konflikty do sprawdzenia <span class="muted small">({conflicts.length})</span></h1>
<p class="muted">
  Materiały fanowskie i przygody, które zmieniają albo przeczą kanonowi – ze źródłem, ścieżką i stroną obu stron.
  Lista jest też w pliku <code>KONFLIKTY.md</code> w repozytorium.
</p>
{#each conflicts as e (e.id)}
  <div class="banner warn item">
    <a href="#/e/{e.id}"><b>{e.title}</b></a> <span class="small">({srcLine(e)})</span>
    <p class="small">{e.conflict?.note}</p>
    <div class="small">Kanon: {#each e.conflict?.with ?? [] as w (w)}<a href="#/e/{w}">{byId(w)?.title ?? w}</a> ({byId(w) ? srcLine(byId(w)!) : "?"}) {/each}</div>
  </div>
{:else}
  <p class="muted">Brak oznaczonych sprzeczności.</p>
{/each}
{/if}

<style>
  .stack h3 { margin-top: 0.5rem; }
  .bar { justify-content: space-between; margin: 1.6rem 0 0.6rem; }
  .bar h2 { margin: 0; }
  .between { justify-content: space-between; }
  .topic { margin-bottom: 1rem; }
  .cols { display: grid; gap: 0.7rem; grid-template-columns: repeat(auto-fit, minmax(min(100%, 17rem), 1fr)); margin-top: 0.5rem; }
  .variant {
    display: block; padding: 0.7rem; border: 1px solid var(--border); border-radius: 8px; cursor: pointer;
    background: var(--surface-2);
  }
  .variant.current { border-color: var(--accent); background: var(--accent-soft); }
  .vt { display: block; font-weight: 600; margin: 0.3rem 0; }
  .item { margin-bottom: 0.6rem; }
</style>
