<script lang="ts">
  import { app, byId, effectiveFor, originalsFor, setNote, setResolution, toggleFavorite, user } from "../lib/app.svelte";
  import { adventureOf, editionNote, editionOf, entryTier } from "../lib/resolve";
  import type { Entry, OriginalPart, Ref } from "../lib/types";
  import AdventureBadge from "../components/AdventureBadge.svelte";
  import Markdown from "../components/Markdown.svelte";
  import TierBadge from "../components/TierBadge.svelte";

  let { id }: { id: string } = $props();

  const data = $derived(app.data!);
  const entry = $derived(byId(id));
  const cat = $derived(entry && data.categories.find((c) => c.id === entry.category));
  const effective = $derived(entry && effectiveFor(entry));
  const variants = $derived(
    entry?.topic ? ((data.topics[entry.topic] ?? []).map(byId).filter(Boolean) as Entry[]) : []
  );
  const userChoice = $derived(entry?.topic ? user.resolutions[entry.topic]?.v : null);

  let showOrig = $state(false);
  let originals = $state<OriginalPart[] | null>(null);
  let origError = $state("");
  let loading = $state(false);
  let revealed = $state(false);

  $effect(() => {
    void id;
    showOrig = false;
    originals = null;
    origError = "";
    revealed = false;
  });

  const hidden = $derived(Boolean(entry?.spoiler) && !revealed);
  const adventure = $derived(entry ? adventureOf(entry, data) : null);
  const edition = $derived(entry ? editionOf(entry, data) : null);
  /** Tagi pogrupowane wg faset słownika (sytuacja, typ, temat). */
  const tagGroups = $derived(
    data.taxonomy.facets
      .map((f) => ({ f, tags: (entry?.tags ?? []).filter((t) => data.taxonomy.tagFacet[t] === f.id) }))
      .filter((g) => g.tags.length)
  );

  async function toggleOriginal() {
    showOrig = !showOrig;
    if (!showOrig || originals || !entry) return;
    loading = true;
    try {
      originals = (await originalsFor(entry)) ?? [];
    } catch (e) {
      origError = (e as Error).message;
    } finally {
      loading = false;
    }
  }

  const srcOf = (r: Ref) => data.sources.find((s) => s.id === r.src);
  const pages = (r: { page: number; pageEnd?: number }) => (r.pageEnd && r.pageEnd !== r.page ? `s. ${r.page}–${r.pageEnd}` : `s. ${r.page}`);

  let noteTimer: ReturnType<typeof setTimeout>;
  function onNote(text: string) {
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => entry && setNote(entry.id, text), 600);
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === "o" && !(e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement)) void toggleOriginal();
  }
</script>

<svelte:window onkeydown={onKey} />

{#if !entry}
  <p>Nie znaleziono wpisu „{id}”.</p>
{:else}
  <nav class="crumbs small"><a href="#/k/{entry.category}">{cat?.icon} {cat?.label}</a></nav>
  <div class="row head">
    <h1>{entry.title}</h1>
    <button class="star" class:on={user.favorites[entry.id]?.v} title="Ulubione" onclick={() => toggleFavorite(entry.id)}>
      {user.favorites[entry.id]?.v ? "★" : "☆"}
    </button>
  </div>
  <div class="row">
    {#if adventure}<AdventureBadge name={adventure} spoiler={entry.spoiler} />
    {:else if entry.spoiler}<span class="chip warn">spoiler</span>{/if}
    <TierBadge tier={entryTier(entry, data)} />
    {#if edition}<span class="chip warn" title={editionNote(entry, edition)}>{edition}</span>{/if}
    {#if entry.kind && entry.kind !== "zasada"}<span class="chip kind">{data.taxonomy.kinds[entry.kind]}</span>{/if}
    {#if entry.status === "opcjonalne"}<span class="chip">zasada opcjonalna</span>{/if}
    {#if entry.status === "dom"}<span class="chip">[dom] zasada domowa</span>{/if}
    {#if entry.status === "do-sprawdzenia"}<span class="chip">do sprawdzenia</span>{/if}
  </div>

  {#if effective && effective.id !== entry.id}
    <div class="banner info gap">
      ⚖️ Ten wariant jest <b>zastąpiony</b>. Obowiązuje: <a href="#/e/{effective.id}">{effective.title}</a>
      ({userChoice ? "Twój wybór" : "wg hierarchii źródeł"}).
      <button class="btn small" onclick={() => setResolution(entry.topic!, entry.id)}>Używaj tego wariantu</button>
    </div>
  {/if}

  {#if entry.conflict}
    <div class="banner warn gap">
      <b>⚠️ Sprzeczność ze źródłem kanonicznym – do sprawdzenia.</b>
      <p class="small">{entry.conflict.note}</p>
      <ul class="small">
        {#each entry.conflict.with.map(byId).filter(Boolean) as Entry[] as other (other.id)}
          <li>
            <a href="#/e/{other.id}">{other.title}</a> —
            {#each other.refs ?? [] as r, i (i)}{srcOf(r)?.title}, {pages(r)} <span class="muted">({srcOf(r)?.file})</span>{/each}
          </li>
        {/each}
      </ul>
    </div>
  {/if}

  <div class="cols">
  <div class="text">
  {#if hidden}
    <div class="banner warn gap">
      🔒 <b>Spoiler.</b> {adventure ? `Ten wpis zdradza fabułę przygody „${adventure}”.` : "Ten wpis zdradza sekrety przeznaczone dla MG."}
      <button class="btn small" onclick={() => (revealed = true)}>Pokaż treść</button>
    </div>
  {:else}
  {#if entry.facts}
    <table class="facts gap">
      <tbody>
        {#each Object.entries(entry.facts) as [k, v] (k)}<tr><th>{k}</th><td>{v}</td></tr>{/each}
      </tbody>
    </table>
  {/if}

  <article class="card summary gap">
    <Markdown text={entry.summary} self={entry.id} />
  </article>
  {/if}

  <section class="gap">
    <button class="btn" aria-expanded={showOrig} disabled={hidden} onclick={toggleOriginal}>
      📜 {showOrig ? "Ukryj" : "Pokaż"} oryginalny tekst <span class="muted small">(O)</span>
    </button>
    {#if showOrig}
      <div class="card orig-box">
        {#if loading}
          <p class="muted">Wczytywanie…</p>
        {:else if origError}
          <p class="muted">Błąd: {origError}</p>
        {:else if originals?.length}
          {#each originals as part, i (i)}
            <div class="part">
              <div class="muted small">{data.sources.find((s) => s.id === part.src)?.title}, {pages(part)}</div>
              <div class="orig">{part.text}</div>
            </div>
          {/each}
        {:else}
          <p class="muted">Brak oryginału dla tego wpisu.</p>
        {/if}
      </div>
    {/if}
  </section>

  </div>
  <aside class="info">
  <section class="gap">
    <h3>Źródła</h3>
    <ul class="refs">
      {#each entry.refs ?? [] as r, i (i)}
        {@const s = srcOf(r)}
        <li>
          {#if s}<TierBadge tier={s.tier} />{/if}
          <b>{s?.title ?? r.src}</b>{s ? `, ${s.edition.replace(/^(\d)ed$/, "$1 ed.")}` : ""}{s && !s.file ? "" : `, ${pages(r)}`}
          {#if s?.file}<div class="muted small path">Sources/{s.file}</div>{/if}
        </li>
      {:else}
        <li class="muted">Zasada domowa – bez źródła w podręcznikach.</li>
      {/each}
    </ul>
  </section>

  {#if variants.length > 1}
    <section class="gap">
      <h3>⚖️ Warianty tej zasady</h3>
      <div class="variants">
        {#each variants as v (v.id)}
          <div class="card variant" class:current={effective?.id === v.id}>
            <div class="row">
              <TierBadge tier={entryTier(v, data)} />
              {#if effective?.id === v.id}<span class="chip on">obowiązuje</span>{/if}
            </div>
            <a href="#/e/{v.id}"><b>{v.title}</b></a>
            <div class="muted small">{v.refs?.map((r) => `${srcOf(r)?.short} ${pages(r)}`).join(", ") || "zasada domowa"}</div>
            {#if effective?.id !== v.id}
              <button class="btn small" onclick={() => setResolution(entry.topic!, v.id)}>Wybierz</button>
            {/if}
          </div>
        {/each}
      </div>
      {#if userChoice}
        <button class="btn small" onclick={() => setResolution(entry.topic!, null)}>Przywróć wybór wg hierarchii</button>
      {/if}
    </section>
  {/if}

  {#each tagGroups as g (g.f.id)}
    <div class="gap row tagrow">
      <span class="muted small facet">{g.f.icon} {g.f.label}:</span>
      {#each g.tags as t (t)}<a class="chip" href="#/tag/{encodeURIComponent(t)}">{t}</a>{/each}
    </div>
  {/each}
  <section class="gap row">
    {#each entry.places ?? [] as p (p)}<a class="chip" href="#/miejsca/{p}">🗺️ {data.places.find((x) => x.id === p)?.name}</a>{/each}
    {#each entry.groups ?? [] as g (g)}<a class="chip" href="#/grupy/{g}">🛡️ {data.groups.find((x) => x.id === g)?.name}</a>{/each}
  </section>

  {#if entry.see?.length}
    <section class="gap">
      <h3>Zobacz też</h3>
      <div class="row">
        {#each entry.see.map(byId).filter(Boolean) as Entry[] as s (s.id)}<a class="chip" href="#/e/{s.id}">{s.title}</a>{/each}
      </div>
    </section>
  {/if}

  <section class="gap">
    <h3>Moje notatki</h3>
    <textarea
      class="input note"
      rows="3"
      placeholder="Notatki MG – synchronizowane między urządzeniami, zaszyfrowane."
      value={user.notes[entry.id]?.v ?? ""}
      oninput={(e) => onNote(e.currentTarget.value)}
    ></textarea>
  </section>
  </aside>
  </div>
{/if}

<style>
  .crumbs { margin-bottom: 0.4rem; }
  /* Komputer: treść obok kolumny ze źródłami, tagami i notatkami. Telefon: wszystko pod sobą. */
  .cols { display: grid; grid-template-columns: minmax(0, 1fr) minmax(18rem, 24rem); gap: 0 1.8rem; align-items: start; }
  @container (max-width: 56rem) { .cols { grid-template-columns: minmax(0, 1fr); } }
  .head { justify-content: space-between; flex-wrap: nowrap; align-items: flex-start; }
  .head h1 { margin: 0; }
  .star { font-size: 1.6rem; background: none; border: none; color: var(--muted); line-height: 1; }
  .star.on { color: #d4a017; }
  .gap { margin-top: 1rem; }
  .summary { font-size: 1.02rem; }
  .orig-box { margin-top: 0.6rem; max-height: 70vh; overflow-y: auto; }
  .part + .part { margin-top: 1rem; padding-top: 1rem; border-top: 1px dashed var(--border); }
  .refs { list-style: none; padding: 0; margin: 0; }
  .refs li { padding: 0.35rem 0; }
  .path { word-break: break-all; }
  .variants { display: grid; gap: 0.6rem; grid-template-columns: repeat(auto-fill, minmax(min(100%, 14rem), 1fr)); margin-bottom: 0.6rem; }
  .variant { display: flex; flex-direction: column; gap: 0.35rem; padding: 0.7rem; }
  .variant.current { border-color: var(--accent); }
  .note { resize: vertical; }
  .kind { color: var(--accent); border-color: var(--accent); }
  .warn.chip { color: var(--warn); border-color: var(--warn); }
  .facts { border-collapse: collapse; font-size: 0.95rem; }
  .facts th { text-align: left; padding: 0.2rem 0.9rem 0.2rem 0; color: var(--muted); font-weight: 600; vertical-align: top; }
  .facts td { padding: 0.2rem 0; }
  .tagrow { gap: 0.35rem; margin-top: 0.5rem; }
  .facet { min-width: 6.5rem; }
</style>
