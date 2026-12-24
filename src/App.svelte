<script lang="ts">
  import { app, loadData, route, setTheme } from "./lib/app.svelte";
  import { applyUi, SCALE, setScale, setSide, SIDE, toggleSide, ui } from "./lib/ui.svelte";
  import SearchPalette from "./components/SearchPalette.svelte";
  import BackNav from "./components/BackNav.svelte";
  import SideNav from "./components/SideNav.svelte";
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

  // Nowa wersja jest już pobrana, ale otwarta strona działa jeszcze na starej.
  let newVersion = $state(false);
  if (navigator.serviceWorker?.controller) navigator.serviceWorker.addEventListener("controllerchange", () => (newVersion = true));

  applyUi();
  loadData();

  // Zmiana szerokości menu: przeciąganie krawędzi albo strzałki na uchwycie.
  const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize);
  function dragSide(e: PointerEvent) {
    e.preventDefault(); // bez zaznaczania tekstu podczas przeciągania
    const grip = e.currentTarget as HTMLElement;
    grip.setPointerCapture(e.pointerId);
    const move = (m: PointerEvent) => setSide(m.clientX / rem());
    const up = (m: PointerEvent) => {
      if (m.type === "pointerup") move(m);
      grip.removeEventListener("pointermove", move);
      grip.removeEventListener("pointerup", up);
      grip.removeEventListener("pointercancel", up);
    };
    grip.addEventListener("pointermove", move);
    grip.addEventListener("pointerup", up);
    grip.addEventListener("pointercancel", up);
  }
  function keySide(e: KeyboardEvent) {
    if (e.key === "ArrowLeft") setSide(ui.side - 1);
    else if (e.key === "ArrowRight") setSide(ui.side + 1);
  }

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

  const quick = $derived(app.data?.categories.filter((c) => c.quick) ?? []);
</script>

<svelte:window onkeydown={onKey} />

<div class="shell" class:noside={ui.sideHidden}>
  <header class="top">
    <button class="icon only-mobile" aria-label="Menu" onclick={() => (navOpen = !navOpen)}>☰</button>
    <button class="icon only-desktop" aria-label="Pokaż lub ukryj menu boczne" title="Pokaż lub ukryj menu boczne" aria-pressed={!ui.sideHidden} onclick={toggleSide}>☰</button>
    <a href="#/" class="brand"><span class="logo">⚜</span> Kompendium <span class="muted">WFRP 4ed</span></a>
    <BackNav />
    <button class="search-btn" onclick={() => (paletteOpen = true)}>
      <span>🔍 Szukaj zasad, miejsc, tagów…</span><kbd>Ctrl K</kbd>
    </button>
    <span class="zoom" role="group" aria-label="Rozmiar tekstu">
      <button class="icon" title="Mniejszy tekst" aria-label="Mniejszy tekst" disabled={ui.scale <= SCALE.min} onclick={() => setScale(ui.scale - SCALE.step)}>A−</button>
      <button class="pct small muted" title="Przywróć 100%" onclick={() => setScale(1)}>{Math.round(ui.scale * 100)}%</button>
      <button class="icon" title="Większy tekst" aria-label="Większy tekst" disabled={ui.scale >= SCALE.max} onclick={() => setScale(ui.scale + SCALE.step)}>A+</button>
    </span>
    <button class="icon" title="Motyw jasny/ciemny" aria-label="Przełącz motyw" onclick={() => setTheme(dark ? "light" : "dark")}>
      {dark ? "☀️" : "🌙"}
    </button>
  </header>

  <nav class="side" class:open={navOpen} aria-label="Menu główne"><SideNav /></nav>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
  <div
    class="grip" role="separator" aria-orientation="vertical" aria-label="Szerokość menu" tabindex="0"
    aria-valuenow={ui.side} aria-valuemin={SIDE.min} aria-valuemax={SIDE.max}
    title="Przeciągnij, żeby zmienić szerokość menu. Dwuklik przywraca domyślną."
    onpointerdown={dragSide} onkeydown={keySide} ondblclick={() => setSide(SIDE.def)}
  ></div>
  {#if navOpen}<button class="scrim" aria-label="Zamknij menu" onclick={() => (navOpen = false)}></button>{/if}

  <main>
    {#if newVersion}
      <div class="banner row" role="status">Jest nowa wersja programu. <button class="btn small primary" onclick={() => location.reload()}>Odśwież</button></div>
    {/if}
    {#if app.error}
      <div class="banner warn">{app.error}</div>
    {:else if !app.data}
      <p class="muted">Wczytywanie…</p>
    {:else if route.view === "start"}
      <Start />
    {:else if route.view === "k"}
      <CategoryView path={route.arg} />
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
    {:else if route.view === "filtr"}
      <TagView all />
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
    grid-template-columns: var(--sidebar) minmax(0, 1fr);
    position: relative;
    grid-template-rows: auto 1fr;
    min-height: 100vh;
  }
  .top {
    grid-column: 1 / -1;
    position: sticky; top: 0; z-index: 20; height: var(--top);
    display: flex; align-items: center; gap: 0.8rem;
    padding: 0 1rem;
    background: color-mix(in srgb, var(--bg) 85%, transparent);
    backdrop-filter: blur(10px);
    border-bottom: 1px solid var(--border);
  }
  .brand { font-family: var(--font-serif); font-size: 1.15rem; font-weight: 600; color: var(--text); white-space: nowrap; }
  .brand:hover { text-decoration: none; }
  .logo { color: var(--accent); }
  .search-btn {
    flex: 1; min-width: 0; max-width: 42rem; margin-left: auto;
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
    position: sticky; top: var(--top); align-self: start;
    height: calc(100vh - var(--top)); overflow-y: auto; overflow-x: hidden; scrollbar-width: thin;
    padding: 0.8rem 0.6rem 2rem; border-right: 1px solid var(--border);
  }
  .noside .side, .noside .grip { display: none; }
  .grip {
    position: fixed; top: var(--top); bottom: 0; left: calc(var(--sidebar) - 4px); width: 8px; z-index: 15;
    cursor: col-resize; touch-action: none;
  }
  .grip:hover, .grip:focus-visible { background: color-mix(in srgb, var(--accent) 35%, transparent); outline: none; }
  .zoom { display: inline-flex; align-items: center; }
  .zoom .icon { font-size: 1rem; font-weight: 600; }
  .zoom .icon:disabled { opacity: 0.35; cursor: default; }
  .pct { background: none; border: none; padding: 0; min-width: 2.9rem; text-align: center; }

  main { padding: 1.5rem clamp(1rem, 3vw, 2.5rem) 5rem; width: 100%; min-width: 0; container-type: inline-size; }
  .noside main { grid-column: 1 / -1; }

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
    .only-desktop, .grip, .zoom { display: none; }
    .noside .side { display: block; }
    .shell { grid-template-columns: minmax(0, 1fr); }
    .search-btn span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    main { padding-bottom: 6rem; }
    .only-mobile { display: flex; }
    .brand .muted, kbd { display: none; }
    .top { gap: 0.5rem; }
    .side {
      position: fixed; top: 0; left: 0; bottom: 0; z-index: 40; width: min(21rem, 88vw); height: 100vh;
      background: var(--surface); transform: translateX(-100%); transition: transform 0.2s ease;
      box-shadow: var(--shadow);
    }
    .side.open { transform: none; }
    .scrim { display: block; position: fixed; inset: 0; z-index: 30; background: rgb(0 0 0 / 0.35); border: none; }
  }
  /* Telefon: szukanie jest w dolnym pasku. */
  @media (max-width: 560px) { .search-btn { visibility: hidden; padding: 0; } }
</style>
