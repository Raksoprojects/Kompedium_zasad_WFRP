<script lang="ts">
  /** Znacznik treści z przygody/kampanii; przy fabule dodatkowo „spoiler”. */
  let { name, spoiler = false }: { name: string; spoiler?: boolean } = $props();
</script>

<span class="adv" title={spoiler ? `Fabuła przygody „${name}” – treść ukryta do kliknięcia` : `Z przygody/kampanii „${name}”`}>
  🎭 {name}{#if spoiler}<b> · spoiler</b>{/if}
</span>

<style>
  .adv {
    display: inline-block; font-size: 0.72em; font-weight: 600; white-space: nowrap;
    padding: 0.05em 0.55em; border-radius: 999px;
    color: var(--t-przygoda); border: 1px solid color-mix(in srgb, var(--t-przygoda) 55%, transparent);
    background: color-mix(in srgb, var(--t-przygoda) 14%, transparent);
  }
  b { color: var(--warn); }
</style>
