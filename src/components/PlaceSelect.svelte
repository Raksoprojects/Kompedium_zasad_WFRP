<script lang="ts">
  import { app } from "../lib/app.svelte";
  import type { Place } from "../lib/types";

  let { value, onchange }: { value: string | null; onchange: (id: string | null) => void } = $props();

  /** Płaska lista z wcięciem wg hierarchii. */
  const options = $derived.by(() => {
    const places = app.data?.places ?? [];
    const out: { p: Place; depth: number }[] = [];
    const walk = (parent: string | undefined, depth: number) => {
      for (const p of places.filter((x) => x.parent === parent).sort((a, b) => a.name.localeCompare(b.name, "pl"))) {
        out.push({ p, depth });
        walk(p.id, depth + 1);
      }
    };
    walk(undefined, 0);
    return out;
  });
</script>

<select class="input sel" value={value ?? ""} onchange={(e) => onchange(e.currentTarget.value || null)} aria-label="Miejsce">
  <option value="">— miejsce: dowolne —</option>
  {#each options as { p, depth } (p.id)}
    <option value={p.id}>{"  ".repeat(depth)}{p.name} ({p.type})</option>
  {/each}
</select>

<style>
  .sel { max-width: 340px; }
</style>
