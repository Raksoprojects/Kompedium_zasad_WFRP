<script lang="ts">
  import { app } from "../lib/app.svelte";
  import type { TierId } from "../lib/types";

  let { tier }: { tier: TierId } = $props();
  const label = $derived(app.data?.tiers[tier]?.label ?? tier);
</script>

<span class="tier" style="--c: var(--t-{tier})" title={label}>{label}</span>

<style>
  .tier {
    display: inline-block; font-size: 0.72em; font-weight: 600; letter-spacing: 0.02em;
    padding: 0.05em 0.55em; border-radius: 999px; white-space: nowrap;
    color: var(--c); border: 1px solid color-mix(in srgb, var(--c) 45%, transparent);
    background: color-mix(in srgb, var(--c) 10%, transparent);
  }
</style>
