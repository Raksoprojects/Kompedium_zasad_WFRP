<script lang="ts">
  import { app, byId, go, goBack, historyLabel, nav, searchEntries } from "../lib/app.svelte";
  import { fold } from "../lib/fold";
  import { adventureOf, editionOf, sectionOf } from "../lib/resolve";

  let { onclose }: { onclose: () => void } = $props();
  let q = $state("");
  let sel = $state(0);
  let input: HTMLInputElement;

  interface Hit { href: string; label: string; kind: string; icon: string; sub?: string; adv?: boolean }

  /** Ostatnio oglądane widoki (najnowsze pierwsze). */
  const recent = $derived(nav.history.map((h, i) => ({ h, i, ...historyLabel(h) })).reverse());

  const hits = $derived.by((): Hit[] => {
    const data = app.data;
    if (!data || q.trim().length < 2) return [];
    const f = fold(q.trim());
    const out: Hit[] = [];
    for (const c of data.categories) if (fold(c.label).includes(f)) out.push({ href: `#/k/${c.id}`, label: c.label, kind: "Kategoria", icon: c.icon });
    for (const p of data.places)
      if ([p.name, ...(p.aliases ?? [])].some((n) => fold(n).includes(f))) out.push({ href: `#/miejsca/${p.id}`, label: p.name, kind: "Miejsce", icon: "🗺️", sub: p.type });
    for (const g of data.groups) if (fold(g.name).includes(f)) out.push({ href: `#/grupy/${g.id}`, label: g.name, kind: "Grupa", icon: "🛡️", sub: g.type });
    const tags = new Set(data.entries.flatMap((e) => e.tags ?? []));
    for (const t of tags) if (fold(t).startsWith(f)) out.push({ href: `#/tag/${encodeURIComponent(t)}`, label: `#${t}`, kind: "Tag", icon: "🏷️" });
    const top = out.slice(0, 5);
    // Kolejność: 4 ed., starsze edycje, statystyki BN, przygody; każda grupa z własnym limitem.
    const old: Hit[] = [];
    const npc: Hit[] = [];
    const adv: Hit[] = [];
    const room = top.length + 12;
    for (const r of searchEntries(q).slice(0, 80)) {
      const e = byId(String(r.id));
      if (!e) continue;
      const cat = data.categories.find((c) => c.id === e.category);
      const a = adventureOf(e, data);
      const s = sectionOf(e, data);
      const ed = editionOf(e, data);
      if (a) {
        if (adv.length < 4) adv.push({ href: `#/e/${e.id}`, label: e.title, kind: `🎭 ${a}`, icon: "🎭", sub: e.spoiler ? "spoiler" : cat?.label, adv: true });
      } else if (s === "bn") {
        if (npc.length < 3) npc.push({ href: `#/e/${e.id}`, label: e.title, kind: `Statystyki BN${ed ? ` · ${ed}` : ""}`, icon: "👤" });
      } else if (s === "starsze") {
        if (old.length < 4) old.push({ href: `#/e/${e.id}`, label: e.title, kind: `📜 ${ed} · ${cat?.label ?? ""}`, icon: cat?.icon ?? "📄" });
      } else if (top.length < room) top.push({ href: `#/e/${e.id}`, label: e.title, kind: cat?.label ?? "", icon: cat?.icon ?? "📄" });
    }
    return [...top, ...old, ...npc, ...adv];
  });

  $effect(() => {
    void q;
    sel = 0;
  });
  $effect(() => input?.focus());

  function choose(h?: Hit) {
    if (h) go(h.href);
    else if (q.trim()) go(`#/szukaj?q=${encodeURIComponent(q.trim())}`);
    onclose();
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === "Escape") onclose();
    else if (e.key === "ArrowDown") { e.preventDefault(); sel = Math.min(sel + 1, hits.length); }
    else if (e.key === "ArrowUp") { e.preventDefault(); sel = Math.max(sel - 1, 0); }
    else if (e.key === "Enter") { e.preventDefault(); choose(sel < hits.length ? hits[sel] : undefined); }
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="overlay" onclick={onclose}>
  <div class="palette card" role="dialog" tabindex="-1" aria-label="Wyszukiwanie" onclick={(e) => e.stopPropagation()}>
    <input
      bind:this={input}
      bind:value={q}
      onkeydown={onKey}
      class="input big"
      placeholder="Np. pościg, leczenie złamań, Ostland, kult Morra…"
      aria-label="Szukaj"
    />
    {#if hits.length}
      <ul>
        {#each hits as h, i (h.href)}
          <li>
            <button class:sel={i === sel} class:adv={h.adv} onmouseenter={() => (sel = i)} onclick={() => choose(h)}>
              <span class="ic">{h.icon}</span>
              <span class="lbl">{h.label}</span>
              <span class="small" class:muted={!h.adv}>{h.kind}{h.sub ? ` · ${h.sub}` : ""}</span>
            </button>
          </li>
        {/each}
        <li>
          <button class:sel={sel === hits.length} onclick={() => choose()}>
            <span class="ic">↵</span><span class="lbl">Wszystkie wyniki dla „{q}”</span>
            <span class="muted small">{app.unlocked ? "+ pełny tekst źródeł" : ""}</span>
          </button>
        </li>
      </ul>
    {:else if q.trim().length >= 2 && !app.searchReady}
      <p class="muted small pad">Przygotowuję wyszukiwarkę…</p>
    {:else if q.trim().length >= 2}
      <p class="muted small pad">Brak trafień w skrótach. <button class="btn small" onclick={() => choose()}>Szukaj dalej</button></p>
    {:else}
      {#if recent.length}
        <ul>
          <li class="muted small pad">Ostatnio oglądane</li>
          {#each recent as r (r.h)}
            <li>
              <button onclick={() => { goBack(r.i); onclose(); }}>
                <span class="ic">{r.icon}</span><span class="lbl">{r.label}</span>
              </button>
            </li>
          {/each}
        </ul>
      {/if}
      <p class="muted small pad">Wpisz co najmniej 2 znaki. Polskie znaki są opcjonalne, literówki wybaczane. ↑↓ wybór, Enter otwórz, Esc zamknij.</p>
    {/if}
  </div>
</div>

<style>
  .overlay {
    position: fixed; inset: 0; z-index: 100; background: rgb(0 0 0 / 0.4);
    display: flex; justify-content: center; align-items: flex-start; padding: 10vh 1rem 1rem;
  }
  .palette { width: min(640px, 100%); padding: 0.6rem; max-height: 75vh; overflow-y: auto; }
  .big { font-size: 1.1rem; padding: 0.7em 0.9em; }
  ul { list-style: none; margin: 0.5rem 0 0; padding: 0; }
  li button {
    width: 100%; display: flex; gap: 0.6rem; align-items: center; text-align: left;
    padding: 0.5em 0.7em; border: none; border-radius: 8px; background: none;
  }
  li button.sel { background: var(--accent-soft); }
  li button.adv { border-left: 3px solid var(--t-przygoda); }
  li button.adv .small { color: var(--t-przygoda); }
  .ic { width: 1.4em; text-align: center; }
  .lbl { flex: 1; font-weight: 500; }
  .pad { padding: 0.6rem 0.4rem 0.2rem; }
</style>
