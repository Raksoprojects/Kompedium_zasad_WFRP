<script lang="ts">
  import { marked } from "marked";
  import { app, byId, effectiveFor, getLinker } from "../lib/app.svelte";
  import { linkSegments } from "../lib/autolink";

  // Skróty pochodzą z repozytorium (data/entries), nie od użytkownika – bezpieczne do renderowania.
  // `self` – id wpisu, którego treść renderujemy; włącza automatyczne odnośniki do innych wpisów.
  let { text, self }: { text: string; self?: string } = $props();

  /** Elementy, w których nie tworzymy odnośników. */
  const NO_LINK = new Set(["A", "CODE", "PRE", "H1", "H2", "H3", "H4"]);
  /** Bloki wyznaczające kontekst (etykieta listy działa w obrębie bloku). */
  const BLOCK = new Set(["P", "LI", "TD", "TH", "DD", "DT", "BLOCKQUOTE"]);

  /** Nagłówek kolumny tabeli dla komórki. */
  function columnHeader(cell: Element): string | undefined {
    if (cell.tagName !== "TD") return undefined;
    const row = cell.parentElement;
    const table = cell.closest("table");
    if (!row || !table) return undefined;
    const idx = Array.prototype.indexOf.call(row.children, cell);
    const head = table.querySelector("thead tr") ?? table.querySelector("tr");
    return head?.children[idx]?.textContent ?? undefined;
  }

  function autolink(html: string, selfId: string): string {
    const linker = getLinker();
    if (!linker.size) return html;
    const tpl = document.createElement("template");
    tpl.innerHTML = html;
    const me = byId(selfId);
    // Nie linkuj do siebie ani do innych wariantów tej samej zasady.
    const skip = new Set<string>(
      [selfId, ...(me?.topic ? (app.data?.topics[me.topic] ?? []) : [])].map((id) => `e:${id}`)
    );
    const walker = document.createTreeWalker(tpl.content, NodeFilter.SHOW_TEXT);
    const nodes: Text[] = [];
    for (let n = walker.nextNode(); n; n = walker.nextNode()) nodes.push(n as Text);
    // tekst bloku przed bieżącym węzłem (węzły idą w kolejności dokumentu)
    const seen = new Map<Element | null, string>();
    for (const node of nodes) {
      let p = node.parentElement;
      let blocked = false;
      let block: Element | null = null;
      for (; p; p = p.parentElement) {
        if (NO_LINK.has(p.tagName)) blocked = true;
        if (!block && BLOCK.has(p.tagName)) block = p;
      }
      const prefix = seen.get(block) ?? "";
      seen.set(block, (prefix + node.data).slice(-300));
      if (blocked) continue;
      const segs = linkSegments(node.data, linker, skip, {
        prefix,
        header: block ? columnHeader(block) : undefined
      });
      if (segs.length === 1 && !segs[0].href) continue;
      const frag = document.createDocumentFragment();
      for (const s of segs) {
        if (!s.href) {
          frag.append(s.text);
          continue;
        }
        const a = document.createElement("a");
        const target = s.key?.startsWith("e:") ? byId(s.key.slice(2)) : undefined;
        a.href = target ? `#/e/${effectiveFor(target).id}` : s.href;
        a.className = "autolink";
        a.title = s.title ?? "";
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
