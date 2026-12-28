<script lang="ts">
  import { app, effectiveFor, user } from "../lib/app.svelte";
  import { adventureOf, editionNote, editionOf, entryTier, sectionOf } from "../lib/resolve";
  import type { Entry } from "../lib/types";
  import AdventureBadge from "./AdventureBadge.svelte";
  import TierBadge from "./TierBadge.svelte";

  let { entry, compact = false }: { entry: Entry; compact?: boolean } = $props();

  const data = $derived(app.data!);
  const tier = $derived(entryTier(entry, data));
  const adventure = $derived(adventureOf(entry, data));
  const edition = $derived(editionOf(entry, data));
  const cat = $derived(data.categories.find((c) => c.id === entry.category));
  const superseded = $derived(effectiveFor(entry).id !== entry.id);
  const variants = $derived(entry.topic ? (data.topics[entry.topic]?.length ?? 1) : 1);
  /** Pierwsza linia skrótu bez znaczników markdown – podgląd na karcie. */
  const preview = $derived(
    entry.summary
      .split("\n")
      .find((l) => l.trim() && !l.startsWith("|"))
      ?.replace(/[*_#>`]|^\s*[-\d.]+\s/g, "")
      .slice(0, 180) ?? ""
  );
  const src = $derived(entry.refs?.[0]);
  const srcInfo = $derived(data.sources.find((s) => s.id === src?.src));
  const srcShort = $derived(srcInfo?.short);
</script>

<a class="card entry" class:superseded class:adv={adventure} href="#/e/{entry.id}">
  <div class="head">
    <span class="title">{entry.title}</span>
    {#if user.favorites[entry.id]?.v}<span title="Ulubione">★</span>{/if}
  </div>
  {#if !compact}<p class="preview muted small">{entry.spoiler ? `🔒 ${adventure ? "Fabuła przygody" : "Sekrety MG"} – treść ukryta, otwórz i kliknij „Pokaż treść”.` : preview}</p>{/if}
  <div class="row meta">
    {#if adventure}<AdventureBadge name={adventure} spoiler={entry.spoiler} />
    {:else if entry.spoiler}<span class="chip warn" title="Sekrety MG – treść ukryta">spoiler</span>{/if}
    {#if tier !== "starsze" && tier !== "nowsze"}<TierBadge {tier} />{/if}
    {#if edition && sectionOf(entry, data) !== "4ed"}<span class="chip warn" title={editionNote(entry, edition)}>{edition}</span>{/if}
    {#if entry.kind && entry.kind !== "zasada"}<span class="chip kind">{data.taxonomy.kinds[entry.kind]}</span>{/if}
    {#if srcShort}<span class="muted small">{srcShort}{edition ? ` (${edition})` : ""}{src?.page && srcInfo?.file ? ` s. ${src.page}` : ""}</span>{/if}
    {#if compact && cat}<span class="chip">{cat.icon} {cat.label}</span>{/if}
    {#if entry.status === "opcjonalne"}<span class="chip">opcjonalne</span>{/if}
    {#if variants > 1}<span class="chip" title="Warianty tej zasady">⚖️ {variants}</span>{/if}
    {#if entry.conflict}<span class="chip warn">⚠️ sprzeczne</span>{/if}
    {#if superseded}<span class="chip">zastąpione</span>{/if}
  </div>
</a>

<style>
  .entry { display: block; color: var(--text); padding: 0.75rem 0.95rem; transition: border-color 0.15s, transform 0.15s; }
  .entry:hover { border-color: var(--accent); text-decoration: none; transform: translateY(-1px); }
  .head { display: flex; justify-content: space-between; gap: 0.5rem; }
  .title { font-weight: 600; }
  .preview { margin: 0.25rem 0 0.45rem; }
  .meta { gap: 0.4rem; margin-top: 0.3rem; }
  .superseded { opacity: 0.6; }
  .adv { border-left: 4px solid var(--t-przygoda); }
  .warn { color: var(--warn); border-color: var(--warn); }
  .kind { color: var(--accent); border-color: var(--accent); }
</style>
