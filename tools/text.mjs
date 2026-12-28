// Czyszczenie i łamanie tekstu wyciągniętego z PDF.

const RUNNING_HEADER = /^(WARHAMMER FANTASY ROLEPLAY|[IVXL]{1,4}|[A-ZĄĆĘŁŃÓŚŹŻ][A-ZĄĆĘŁŃÓŚŹŻ ,–-]{2,40} [IVXL]{1,4}|[IVXL]{1,4} [A-ZĄĆĘŁŃÓŚŹŻ][A-ZĄĆĘŁŃÓŚŹŻ ,–-]{2,40}|\d{1,3})$/;
const WATERMARK = /\(\s*Order\s*#\s*\d+\s*\)/;
const SENTENCE_END = /[.!?:;)»”"]$/;

/** Usuwa żywą paginę, numery stron i znaki wodne. */
export function stripHeaders(text) {
  return text
    .split("\n")
    .filter((line) => {
      const l = line.trim();
      return !RUNNING_HEADER.test(l) && !WATERMARK.test(l);
    })
    .join("\n");
}

// Podpisy ilustracji i stopki stron, które wpadają w środek albo na koniec cytatu (Wampiry PL, Talenty LAW).
const PAGE_FURNITURE = /licensed under\s+CC BY|NIEOFICJALNE ZASADY DOMOWE DO WFRP$|^Pobrano za darmo ze strony|^WAMPIRY$/;

/** Usuwa z cytatu podpisy ilustracji, stopki stron i literę następnego działu; skleja słowa przeniesione znakiem „‐”. Pełny tekst książki zostaje bez zmian. */
export function stripFurniture(text) {
  return text.split("\n").filter((line) => !PAGE_FURNITURE.test(line.trim())).join("\n")
    .replace(/‐\s*\n\s*(?:\d{1,3}\s*\n\s*)?(?=[a-ząćęłńóśźż])/g, "")
    .replace(/\n\s*[ĆŁÓŚŹŻ]\s*$/, "");
}

const looksLikeHeading = (l) =>
  l.length > 0 && l.length <= 48 && !SENTENCE_END.test(l) && /^[A-ZĄĆĘŁŃÓŚŹŻ0-9•]/.test(l) && !/[,]$/.test(l);

/** Znaki prywatne fontów (punktory ze starych PDF-ów) i wielka polska litera w środku słowa po OCR. */
export function fixGlyphs(text) {
  return text
    .replace(/[\uE000-\uF8FF]/g, "•")
    .replace(/(?<=\p{Ll})[ĄĆĘŁŃÓŚŹŻ](?=\p{Ll}|[ĄĆĘŁŃÓŚŹŻ]?(?!\p{L}))/gu, (c) => c.toLowerCase());
}

/**
 * Skleja wiersze w akapity. Nowy akapit: po kropce/dwukropku na końcu wiersza,
 * przed punktorem, przed i po krótkim wierszu wyglądającym jak nagłówek.
 */
export function reflow(text) {
  const lines = stripHeaders(fixGlyphs(text)).split("\n").map((l) => l.trim()).filter(Boolean);
  const out = [];
  let buf = "";
  const flush = () => { if (buf) out.push(buf); buf = ""; };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const next = lines[i + 1] ?? "";
    const listItem = /^(•|\d{1,2}[:.)]\s)/.test(line);
    if (listItem || (looksLikeHeading(line) && (!buf || SENTENCE_END.test(buf)))) {
      flush();
    }
    if (buf && buf.endsWith("-") && /^[a-ząćęłńóśźż]/.test(line)) buf = buf.slice(0, -1) + line;
    else buf = buf ? `${buf} ${line}` : line;
    if (SENTENCE_END.test(line) && (/^[A-ZĄĆĘŁŃÓŚŹŻ•„"(]/.test(next) || !next)) flush();
    else if (looksLikeHeading(line) && buf === line && /^[A-ZĄĆĘŁŃÓŚŹŻ]/.test(next)) flush();
  }
  flush();
  return out.join("\n");
}

const norm = (s) => s.toLowerCase().replace(/\s+/g, " ");

/**
 * Wycina fragment od nagłówka `from` (włącznie) do `to` (wyłącznie). Dopasowanie bez wielkości liter,
 * odporne na łamanie wierszy. Zwraca null, gdy znacznika nie znaleziono.
 */
export function sliceSection(text, from, to) {
  const flat = text.replace(/\s+/g, " ");
  const lower = norm(flat);
  let start = 0;
  if (from) {
    start = lower.indexOf(norm(from));
    if (start < 0) return null;
  }
  let end = flat.length;
  if (to) {
    end = lower.indexOf(norm(to), start + (from ? from.length : 0));
    if (end < 0) return null;
  }
  // Odtwórz podział na wiersze z oryginału, żeby reflow wiedział, gdzie były nagłówki.
  return mapBack(text, start, end);
}

function mapBack(text, start, end) {
  // Indeksy w tekście ze zwiniętymi białymi znakami -> indeksy w oryginale.
  let flatPos = 0;
  let origStart = 0;
  let origEnd = text.length;
  let prevSpace = false;
  for (let i = 0; i <= text.length; i++) {
    if (flatPos === start && origStart === 0 && start > 0) origStart = i;
    if (flatPos === end) { origEnd = i; break; }
    const ch = text[i];
    if (ch === undefined) break;
    const isSpace = /\s/.test(ch);
    if (isSpace && prevSpace) continue;
    prevSpace = isSpace;
    flatPos++;
  }
  return text.slice(origStart, origEnd);
}
