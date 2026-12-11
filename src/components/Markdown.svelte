<script lang="ts">
  import { marked } from "marked";

  // Skróty pochodzą z repozytorium (data/entries), nie od użytkownika – bezpieczne do renderowania.
  let { text }: { text: string } = $props();
  const html = $derived(marked.parse(text, { async: false, gfm: true }) as string);
</script>

<div class="md">{@html html}</div>
