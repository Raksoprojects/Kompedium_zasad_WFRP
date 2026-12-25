<script lang="ts">
  import { app, byId, toggleReviewed, user } from "../lib/app.svelte";

  const groups = $derived(app.data!.review);
  const all = $derived(groups.flatMap((g) => g.items));
  const done = (id: string) => Boolean(user.reviewed[id]?.v);
  const doneCount = $derived(all.filter((i) => done(i.id)).length);
  const waiting = $derived(all.filter((i) => !i.settled && !done(i.id)).length);
  let onlyOpen = $state(false);
</script>

<h1>📝 Do przejrzenia <span class="muted small">({doneCount} z {all.length})</span></h1>
<p class="muted">
  Decyzje podjęte przy przenoszeniu treści z 1. i 2. edycji. Część ma już odpowiedź z 4. edycji albo z Twoich zasad;
  na Twoją decyzję czeka {waiting}. Odhacz to, co pasuje. Odpowiedzi wpisuj w pliku <code>DO-PRZEJRZENIA.md</code> w repozytorium. Zakładka jest tymczasowa.
</p>
<label class="row small muted"><input type="checkbox" bind:checked={onlyOpen} /> tylko czekające na decyzję</label>

{#each groups as g (g.title)}
  {@const items = onlyOpen ? g.items.filter((i) => !i.settled && !done(i.id)) : g.items}
  {#if items.length}
    <h2>{g.title} <span class="muted small">({items.length})</span></h2>
    <div class="table">
      {#each items as i (i.id)}
        <div class="item" class:done={done(i.id)}>
          <input type="checkbox" checked={done(i.id)} aria-label="Przejrzane: {i.text}" onchange={() => toggleReviewed(i.id)} />
          <div>
            {i.text}
            {#if i.answer}
              <div class="small answer" class:settled={i.settled}><b>{i.settled ? "Odpowiedź" : "Podpowiedź"}:</b> {i.answer}</div>
            {/if}
            {#if i.refs.length}
              <div class="small refs">
                {#each i.refs as id (id)}<a href="#/e/{id}">{byId(id)?.title ?? id}</a>{/each}
              </div>
            {/if}
          </div>
        </div>
      {/each}
    </div>
  {/if}
{/each}

<style>
  h2 { margin: 1.6rem 0 0.5rem; }
  .table { border: 1px solid var(--border); border-radius: var(--radius); background: var(--surface); }
  .item { display: flex; gap: 0.7rem; align-items: flex-start; padding: 0.55rem 0.9rem; }
  .item + .item { border-top: 1px solid var(--border); }
  .item input { margin-top: 0.3rem; flex: none; }
  .done { opacity: 0.55; }
  .answer { margin: 0.3rem 0; padding-left: 0.6rem; border-left: 3px solid var(--border); }
  .answer.settled { border-left-color: var(--accent); }
  .refs { display: flex; flex-wrap: wrap; gap: 0.2rem 0.9rem; margin-top: 0.2rem; }
</style>
