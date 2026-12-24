<script lang="ts">
  import { app, loadData, route, setTheme, user } from "./lib/app.svelte";
  import { sectionOf } from "./lib/resolve";
  import SearchPalette from "./components/SearchPalette.svelte";
  import BackNav from "./components/BackNav.svelte";
  import Start from "./views/Start.svelte";
  import CategoryView from "./views/CategoryView.svelte";
  import EntryView from "./views/EntryView.svelte";
  import SearchView from "./views/SearchView.svelte";
  import PlaceView from "./views/PlaceView.svelte";
  import GroupView from "./views/GroupView.svelte";
  import TagView from "./views/TagView.svelte";
  import Conflicts from "./views/Conflicts.svelte";
  import Sources from "./views/Sources.svelte";
  import Review from "./views/Review.svelte";
  import Settings from "./views/Settings.svelte";

  let paletteOpen = $state(false);
  let navOpen = $state(false);

  loadData();

  const systemDark = window.matchMedia("(prefers-color-scheme: dark)");
  let prefersDark = $state(systemDark.matches);
  systemDark.addEventListener("change", (e) => (prefersDark = e.matches));
  const dark = $derived(app.theme ? app.theme === "dark" : prefersDark);
  $effect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  });

  $effect(() => {
    void route.view;
    navOpen = false;
  });

  function onKey(e: KeyboardEvent) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      paletteOpen = true;
    } else if (e.key === "/" && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
      e.preventDefault();
      paletteOpen = true;
    }
  }

  const variantCount = $derived(
    app.data ? Object.values(app.data.topics).filter((ids) => ids.length > 1).length : 0
  );
  const conflictCount = $derived(app.data?.entries.filter((e) => e.conflict).length ?? 0);
  const reviewLeft = $derived(
    app.data?.review.flatMap((g) => g.items).filter((i) => !user.reviewed[i.id]?.v).length ?? 0
  );
  const quick = $derived(app.data?.categories.filter((c) => c.quick) ?? []);
  /** Liczba wpisów głównej zakładki kategorii (mechanika starszych edycji i statystyki BN są osobno). */
  const catCount = $derived.by(() => {
    const n: Record<string, number> = {};
    const d = app.data;
    if (d) for (const e of d.entries) if (sectionOf(e, d) === "4ed") n[e.category] = (n[e.category] ?? 0) + 1;
    return n;
  });
  const groupsOfCats = $derived(
    app.data ? [...new Set(app.data.categories.map((c) => c.group))] : []
  );
  const ctxActive = $derived(Boolean(user.context.v.place || user.context.v.tags.length));
</script>

<svelte:window onkeydown={onKey} />

<div class="shell">
  <header class="top">
    <button class="icon only-mobile" aria-label="Menu" onclick={() => (navOpen = !navOpen)}>☰</button>
    <a href="#/" class="brand"><span class="logo">⚜</span> Kompendium <span class="muted">WFRP 4ed</span></a>
    <BackNav />
    <button class="search-btn" onclick={() => (paletteOpen = true)}>
      <span>🔍 Szukaj zasad, miejsc, tagów…</span><kbd>Ctrl K</kbd>
    </button>
    <button class="icon" title="Motyw jasny/ciemny" aria-label="Przełącz motyw" onclick={() => setTheme(dark ? "light" : "dark")}>
      {dark ? "☀️" : "🌙"}
    </button>
  </header>

  <nav class="side" class:open={navOpen}>
    <a href="#/" class:active={route.view === "start"}>🏠 Start {#if ctxActive}<span class="dot" title="Aktywny kontekst sesji"></span>{/if}</a>
    <a href="#/warianty" class:active={route.view === "warianty"}>
      ⚖️ Warianty zasad {#if variantCount}<span class="count">{variantCount}</span>{/if}
    </a>
    <a href="#/konflikty" class:active={route.view === "konflikty"}>
      ⚠️ Konflikty {#if conflictCount}<span class="count">{conflictCount}</span>{/if}
    </a>
    <a href="#/miejsca" class:active={route.view === "miejsca"}>🗺️ Miejsca</a>
    <a href="#/grupy" class:active={route.view === "grupy"}>🛡️ Grupy i kulty</a>
    <a href="#/tag/" class:active={route.view === "tag"}>🏷️ Tagi</a>
    {#each groupsOfCats as g (g)}
      <div class="nav-head">{g}</div>
      {#each app.data?.categories.filter((c) => c.group === g) ?? [] as c (c.id)}
        <a href="#/k/{c.id}" class:active={route.view === "k" && route.arg === c.id}>
          <span class="ic">{c.icon}</span> {c.label}
          <span class="n">{catCount[c.id] ?? ""}</span>
        </a>
      {/each}
    {/each}
    <div class="nav-head">Aplikacja</div>
    <a href="#/przeglad" class:active={route.view === "przeglad"}>
      📝 Do przejrzenia {#if reviewLeft}<span class="count">{reviewLeft}</span>{/if}
    </a>
    <a href="#/zrodla" class:active={route.view === "zrodla"}>📚 Źródła</a>
    <a href="#/ustawienia" class:active={route.view === "ustawienia"}>⚙️ Ustawienia {app.unlocked ? "🔓" : "🔒"}</a>
  </nav>
  {#if navOpen}<button class="scrim" aria-label="Zamknij menu" onclick={() => (navOpen = false)}></button>{/if}

  <main>
    {#if app.error}
      <div class="banner warn">{app.error}</div>
    {:else if !app.data}
      <p class="muted">Wczytywanie…</p>
    {:else if route.view === "start"}
      <Start />
    {:else if route.view === "k"}
      <CategoryView id={route.arg} />
    {:else if route.view === "e"}
      <EntryView id={route.arg} />
    {:else if route.view === "szukaj"}
      <SearchView q={route.query.get("q") ?? ""} />
    {:else if route.view === "miejsca"}
      <PlaceView id={route.arg} />
    {:else if route.view === "grupy"}
      <GroupView id={route.arg} />
    {:else if route.view === "tag"}
      <TagView tag={route.arg} />
    {:else if route.view === "warianty" || route.view === "konflikty"}
      <Conflicts mode={route.view} />
    {:else if route.view === "przeglad"}
      <Review />
    {:else if route.view === "zrodla"}
      <Sources />
    {:else if route.view === "ustawienia"}
      <Settings />
    {:else}
      <p>Nie ma takiej strony. <a href="#/">Wróć na start</a>.</p>
    {/if}
  </main>

  <nav class="tabs only-mobile">
    <a href="#/" class:active={route.view === "start"}>🏠<span>Start</span></a>
    <button onclick={() => (paletteOpen = true)}>🔍<span>Szukaj</span></button>
    {#each quick.slice(0, 2) as c (c.id)}
      <a href="#/k/{c.id}" class:active={route.arg === c.id}>{c.icon}<span>{c.label.split(" ")[0]}</span></a>
    {/each}
    <a href="#/warianty" class:active={route.view === "warianty"}>⚖️<span>Warianty</span></a>
  </nav>
</div>

{#if paletteOpen}
  <SearchPalette onclose={() => (paletteOpen = false)} />
{/if}

<style>
  .shell {
    display: grid;
    grid-template-columns: var(--sidebar) 1fr;
    grid-template-rows: auto 1fr;
    min-height: 100vh;
  }
  .top {
    grid-column: 1 / -1;
    position: sticky; top: 0; z-index: 20;
    display: flex; align-items: center; gap: 0.8rem;
    padding: 0.6rem 1rem;
    background: color-mix(in srgb, var(--bg) 85%, transparent);
    backdrop-filter: blur(10px);
    border-bottom: 1px solid var(--border);
  }
  .brand { font-family: var(--font-serif); font-size: 1.15rem; font-weight: 600; color: var(--text); white-space: nowrap; }
  .brand:hover { text-decoration: none; }
  .logo { color: var(--accent); }
  .search-btn {
    flex: 1; min-width: 0; max-width: 560px; margin-left: auto;
    display: flex; justify-content: space-between; align-items: center;
    padding: 0.5em 0.8em; border-radius: 999px;
    border: 1px solid var(--border); background: var(--surface); color: var(--muted);
    text-align: left;
  }
  .search-btn:hover { border-color: var(--accent); }
  kbd { font-size: 0.75em; border: 1px solid var(--border); border-radius: 5px; padding: 0.05em 0.4em; }
  .icon { border: none; background: none; font-size: 1.2rem; padding: 0.3rem; border-radius: 8px; }
  .icon:hover { background: var(--surface-2); }

  .side {
    position: sticky; top: 57px; align-self: start;
    height: calc(100vh - 57px); overflow-y: auto;
    padding: 0.8rem 0.6rem 2rem; border-right: 1px solid var(--border);
  }
  .side a {
    display: flex; align-items: center; gap: 0.5em;
    padding: 0.32em 0.7em; border-radius: 8px; color: var(--text); font-size: 0.95em;
  }
  .side a:hover { background: var(--surface-2); text-decoration: none; }
  .side a.active { background: var(--accent-soft); color: var(--accent); font-weight: 600; }
  .ic { width: 1.3em; text-align: center; }
  .n { margin-left: auto; color: var(--muted); font-size: 0.8em; }
  .count { margin-left: auto; background: var(--accent); color: var(--accent-text); border-radius: 999px; font-size: 0.75em; padding: 0 0.5em; }
  .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--accent); margin-left: auto; }
  .nav-head { margin: 1rem 0.7rem 0.3rem; font-size: 0.75em; text-transform: uppercase; letter-spacing: 0.08em; color: var(--muted); }

  main { padding: 1.5rem clamp(1rem, 3vw, 2.5rem) 5rem; max-width: 980px; width: 100%; min-width: 0; }

  .only-mobile { display: none; }
  .tabs {
    position: fixed; bottom: 0; left: 0; right: 0; z-index: 20;
    justify-content: space-around;
    padding: 0.3rem 0 calc(0.3rem + env(safe-area-inset-bottom));
    background: var(--surface); border-top: 1px solid var(--border);
  }
  .tabs a, .tabs button {
    display: flex; flex-direction: column; align-items: center; gap: 0.1rem;
    font-size: 1.15rem; color: var(--muted); background: none; border: none; padding: 0.2rem 0.5rem;
  }
  .tabs span { font-size: 0.68rem; }
  .tabs a.active { color: var(--accent); }
  .scrim { display: none; }

  @media (max-width: 860px) {
    .shell { grid-template-columns: minmax(0, 1fr); }
    .search-btn span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    main { padding-bottom: 6rem; }
    .only-mobile { display: flex; }
    .brand .muted, kbd { display: none; }
    .side {
      position: fixed; top: 0; left: 0; bottom: 0; z-index: 40; width: 280px; height: 100vh;
      background: var(--surface); transform: translateX(-100%); transition: transform 0.2s ease;
      box-shadow: var(--shadow);
    }
    .side.open { transform: none; }
    .scrim { display: block; position: fixed; inset: 0; z-index: 30; background: rgb(0 0 0 / 0.35); border: none; }
  }
</style>
