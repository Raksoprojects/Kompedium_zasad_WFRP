<script lang="ts">
  import { app, route } from "../lib/app.svelte";
  import { inSubgroup, parsePath } from "../lib/subgroups";
  import Browser from "../components/Browser.svelte";

  /** Ścieżka z adresu: kategoria albo kategoria/podgrupa/podgrupa. */
  let { path }: { path: string } = $props();

  const data = $derived(app.data!);
  const at = $derived(parsePath(path, data));
  const cat = $derived(data.categories.find((c) => c.id === at.cat));
  const sub = $derived(at.chain[at.chain.length - 1]);
  // Najpierw zasady i tabele, potem katalog (talenty, mutacje…); w grupie kolejność z plików danych (jak w podręczniku).
  const isRule = (k?: string) => !k || k === "zasada" || k === "tabela";
  const all = $derived(
    data.entries
      .filter((e) => e.category === at.cat && at.chain.every((s) => inSubgroup(e, s)))
      .map((e, i) => ({ e, i }))
      .sort((a, b) => Number(!isRule(a.e.kind)) - Number(!isRule(b.e.kind)) || a.i - b.i)
      .map((x) => x.e)
  );
  /** Podgrupy niższego poziomu, a gdy ich nie ma – rodzeństwo bieżącej. */
  const nextLevel = $derived(sub ? (sub.children ?? []) : (data.subgroups[at.cat] ?? []));
  const base = $derived([at.cat, ...at.chain.map((s) => s.id)].join("/"));
</script>

{#if !cat}
  <p>Nieznana kategoria.</p>
{:else}
  {#if sub}
    <p class="crumbs small muted">
      <a href="#/k/{cat.id}">{cat.icon} {cat.label}</a>
      {#each at.chain.slice(0, -1) as s, i (s.id)}
        › <a href="#/k/{[cat.id, ...at.chain.slice(0, i + 1).map((x) => x.id)].join('/')}">{s.label}</a>
      {/each}
    </p>
  {/if}
  <h1>{cat.icon} {sub?.label ?? cat.label}</h1>
  {#if !sub}<p class="muted">{cat.desc}</p>{/if}
  {#if nextLevel.length}
    <nav class="row subs" aria-label="Podgrupy">
      {#each nextLevel as s (s.id)}<a class="btn small" href="#/k/{base}/{s.id}">{s.label}</a>{/each}
    </nav>
  {/if}
  {#key `${path}?${route.query}`}<Browser entries={all} />{/key}
{/if}

<style>
  .crumbs { margin: 0 0 0.3rem; }
  .subs { gap: 0.4rem; margin-bottom: 0.8rem; }
  .subs a { color: var(--text); }
  .subs a:hover { text-decoration: none; }
  /* Telefon: jeden przewijany rząd zamiast kilku wierszy nad listą. */
  @media (max-width: 700px) {
    .subs { flex-wrap: nowrap; overflow-x: auto; padding-bottom: 0.3rem; }
    .subs a { flex: none; }
  }
</style>
