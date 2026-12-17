<script lang="ts">
  import { marked } from "marked";
  import { app, byId, effectiveFor, getLinker } from "../lib/app.svelte";
  import { linkSegments } from "../lib/autolink";

  // Skróty pochodzą z repozytorium (data/entries), nie od użytkownika – bezpieczne do renderowania.
  // `self` – id wpisu, którego treść renderujemy; włącza automatyczne odnośniki do innych wpisów.
  let { text, self }: { text: string; self?: string } = $props();

  /** Elementy, w których nie tworzymy odnośników. */
  const NO_LINK = new Set(["A", "CODE", "PRE", "H1", "H2", "H3", "H4"]);

  function autolink(html: string, selfId: string): string {
    const linker = getLinker();
    if (!linker.re) return html;
    const tpl = document.createElement("template");
    tpl.innerHTML = html;
    const me = byId(selfId);
    // Nie linkuj do siebie ani do innych wariantów tej samej zasady.
    const skip = new Set<string>([selfId, ...(me?.topic ? (app.data?.topics[me.topic] ?? []) : [])]);
    const walker = document.createTreeWalker(tpl.content, NodeFilter.SHOW_TEXT);
    const nodes: Text[] = [];
    for (let n = walker.nextNode(); n; n = walker.nextNode()) nodes.push(n as Text);
    for (const node of nodes) {
      let p = node.parentElement;
      let blocked = false;
      for (; p; p = p.parentElement) if (NO_LINK.has(p.tagName)) { blocked = true; break; }
      if (blocked) continue;
      const segs = linkSegments(node.data, linker, skip);
      if (segs.length === 1 && !segs[0].id) continue;
      const frag = document.createDocumentFragment();
      for (const s of segs) {
        if (!s.id) {
          frag.append(s.text);
          continue;
        }
        const target = byId(s.id);
        const a = document.createElement("a");
        a.href = `#/e/${target ? effectiveFor(target).id : s.id}`;
        a.className = "autolink";
        a.title = target?.title ?? "";
        a.textContent = s.text;
        frag.append(a);
      }
      node.replaceWith(frag);
    }
    return tpl.innerHTML;
  }

  const html = $derived.by(() => {
    const raw = marked.parse(text, { async: false, gfm: true }) as string;
    return self && app.data ? autolink(raw, self) : raw;
  });
</script>

<div class="md">{@html html}</div>

<style>
  .md :global(a.autolink) {
    color: inherit;
    text-decoration: underline dotted var(--accent);
    text-underline-offset: 0.18em;
  }
  .md :global(a.autolink:hover) {
    color: var(--accent);
    text-decoration-style: solid;
  }
</style>
