<script lang="ts">
  // Menu boczne: działy z rozwijanymi podgrupami.
  import { app, route, user } from "../lib/app.svelte";
  import { sectionOf } from "../lib/resolve";
  import { inSubgroup, parsePath } from "../lib/subgroups";
  import type { Entry, Subgroup } from "../lib/types";

  const LS_OPEN = "kompendium.nav";
  const readOpen = (): Record<string, boolean> => {
    try {
      return JSON.parse(localStorage.getItem(LS_OPEN) ?? "{}") ?? {};
    } catch {
      return {};
    }
  };
  let open = $state<Record<string, boolean>>(readOpen());

  const active = $derived(route.view === "k" ? route.arg : "");
  /** Gałąź jest otwarta, gdy użytkownik ją rozwinął albo gdy prowadzi do bieżącej strony (o ile jej nie zwinął). */
  const isOpen = (path: string) => open[path] ?? (active === path || active.startsWith(`${path}/`));
  function toggle(path: string) {
    open[path] = !isOpen(path);
    localStorage.setItem(LS_OPEN, JSON.stringify(open));
  }

  // Po wejściu na stronę działu menu przewija się do jej pozycji.
  $effect(() => {
    if (!active || !app.data) return;
    requestAnimationFrame(() => document.querySelector(".side a.active")?.scrollIntoView({ block: "nearest" }));
  });

  const variantCount = $derived(app.data ? Object.values(app.data.topics).filter((ids) => ids.length > 1).length : 0);
  const conflictCount = $derived(app.data?.entries.filter((e) => e.conflict).length ?? 0);
  const reviewLeft = $derived(app.data?.review.flatMap((g) => g.items).filter((i) => !user.reviewed[i.id]?.v).length ?? 0);
  const ctxActive = $derived(Boolean(user.context.v.place || user.context.v.tags.length));
  const groupsOfCats = $derived(app.data ? [...new Set(app.data.categories.map((c) => c.group))] : []);

  /** Wpisy głównej zakładki kategorii (mechanika starszych edycji i statystyki BN są osobno). */
  const byCat = $derived.by(() => {
    const m: Record<string, { main: Entry[]; all: Entry[] }> = {};
    const d = app.data;
    if (d)
      for (const e of d.entries) {
        const c = (m[e.category] ??= { main: [], all: [] });
        c.all.push(e);
        if (sectionOf(e, d) === "4ed") c.main.push(e);
      }
    return m;
  });
  /** Liczba wpisów podgrupy; gdy w 4 ed. nie ma żadnego, liczą się wszystkie. */
  function count(cat: string, chain: Subgroup[]): number {
    const c = byCat[cat];
    if (!c) return 0;
    const fits = (e: Entry) => chain.every((s) => inSubgroup(e, s));
    return c.main.filter(fits).length || c.all.filter(fits).length;
  }
</script>

{#snippet branch(cat: string, chain: Subgroup[], subs: Subgroup[])}
  <div class="kids">
    {#each subs as s (s.id)}
      {@const path = [cat, ...chain.map((x) => x.id), s.id].join("/")}
      <div class="line">
        {#if s.children}
          <button class="tw" aria-expanded={isOpen(path)} aria-label="{isOpen(path) ? 'Zwiń' : 'Rozwiń'}: {s.label}" onclick={() => toggle(path)}>{isOpen(path) ? "▾" : "▸"}</button>
        {:else}<span class="tw"></span>{/if}
        <a href="#/k/{path}" class:active={active === path}>{s.label}<span class="n">{count(cat, [...chain, s])}</span></a>
      </div>
      {#if s.children && isOpen(path)}{@render branch(cat, [...chain, s], s.children)}{/if}
    {/each}
  </div>
{/snippet}

<a href="#/" class:active={route.view === "start"}>🏠 Start {#if ctxActive}<span class="dot" title="Aktywny kontekst sesji"></span>{/if}</a>
<a href="#/filtr" class:active={route.view === "filtr"}>🔎 Wszystkie wpisy</a>
<a href="#/tag/" class:active={route.view === "tag"}>🏷️ Tagi</a>
<a href="#/miejsca" class:active={route.view === "miejsca"}>🗺️ Miejsca</a>
<a href="#/grupy" class:active={route.view === "grupy"}>🛡️ Grupy i kulty</a>
<a href="#/warianty" class:active={route.view === "warianty"}>
  ⚖️ Warianty zasad {#if variantCount}<span class="count">{variantCount}</span>{/if}
</a>
<a href="#/konflikty" class:active={route.view === "konflikty"}>
  ⚠️ Konflikty {#if conflictCount}<span class="count">{conflictCount}</span>{/if}
</a>
{#each groupsOfCats as g (g)}
  <div class="nav-head">{g}</div>
  {#each app.data?.categories.filter((c) => c.group === g) ?? [] as c (c.id)}
    {@const subs = app.data?.subgroups[c.id]}
    <div class="line">
      {#if subs}
        <button class="tw" aria-expanded={isOpen(c.id)} aria-label="{isOpen(c.id) ? 'Zwiń' : 'Rozwiń'}: {c.label}" onclick={() => toggle(c.id)}>{isOpen(c.id) ? "▾" : "▸"}</button>
      {:else}<span class="tw"></span>{/if}
      <a href="#/k/{c.id}" class:active={active === c.id} class:within={parsePath(active, app.data!).cat === c.id && active !== c.id}>
        <span class="ic">{c.icon}</span> {c.label}
        <span class="n">{byCat[c.id]?.main.length ?? ""}</span>
      </a>
    </div>
    {#if subs && isOpen(c.id)}{@render branch(c.id, [], subs)}{/if}
  {/each}
{/each}
<div class="nav-head">Aplikacja</div>
<a href="#/przeglad" class:active={route.view === "przeglad"}>
  📝 Do przejrzenia {#if reviewLeft}<span class="count">{reviewLeft}</span>{/if}
</a>
<a href="#/zrodla" class:active={route.view === "zrodla"}>📚 Źródła</a>
<a href="#/ustawienia" class:active={route.view === "ustawienia"}>⚙️ Ustawienia {app.unlocked ? "🔓" : "🔒"}</a>

<style>
  a {
    display: flex; align-items: center; gap: 0.5em; flex: 1; min-width: 0;
    padding: 0.32em 0.7em; border-radius: 8px; color: var(--text); font-size: 0.95em;
  }
  a:hover { background: var(--surface-2); text-decoration: none; }
  a.active { background: var(--accent-soft); color: var(--accent); font-weight: 600; }
  a.within { color: var(--accent); }
  .line { display: flex; align-items: center; }
  .line a { padding-left: 0.3em; }
  .tw {
    flex: 0 0 1.5rem; height: 1.7rem; padding: 0; border: none; background: none; border-radius: 6px;
    color: var(--muted); font-size: 0.9rem; text-align: center;
  }
  button.tw:hover { background: var(--surface-2); color: var(--accent); }
  .kids { margin-left: 0.9rem; border-left: 1px solid var(--border); }
  .kids a { font-size: 0.88em; padding-top: 0.2em; padding-bottom: 0.2em; }
  .kids .kids a { font-size: 0.86em; }
  .ic { width: 1.3em; text-align: center; }
  .n { margin-left: auto; color: var(--muted); font-size: 0.8em; font-weight: 400; }
  .count { margin-left: auto; background: var(--accent); color: var(--accent-text); border-radius: 999px; font-size: 0.75em; padding: 0 0.5em; }
  .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--accent); margin-left: auto; }
  .nav-head { margin: 1rem 0.7rem 0.3rem; font-size: 0.75em; text-transform: uppercase; letter-spacing: 0.08em; color: var(--muted); }
</style>
