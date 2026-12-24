// Ustawienia wyglądu tylko dla tego urządzenia (nie są synchronizowane): rozmiar tekstu i menu boczne.
const LS_UI = "kompendium.ui";

export const SCALE = { min: 0.8, max: 1.6, step: 0.1 };
/** Szerokość menu bocznego w rem; `min` to dawna stała szerokość. */
export const SIDE = { min: 15.6, max: 32, def: 19 };

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const num = (v: unknown, def: number) => (typeof v === "number" && Number.isFinite(v) ? v : def);

function read() {
  let s: Record<string, unknown> = {};
  try {
    s = JSON.parse(localStorage.getItem(LS_UI) ?? "{}") ?? {};
  } catch {
    /* uszkodzony zapis – wartości domyślne */
  }
  return {
    scale: clamp(num(s.scale, 1), SCALE.min, SCALE.max),
    side: clamp(num(s.side, SIDE.def), SIDE.min, SIDE.max),
    sideHidden: s.sideHidden === true
  };
}

export const ui = $state(read());

/** Rozmiar czcionki dokumentu; wszystkie odstępy i szerokości są w rem, więc skaluje się cały układ. */
export function applyUi(): void {
  const st = document.documentElement.style;
  st.setProperty("--ui-scale", String(ui.scale));
  st.setProperty("--sidebar", ui.sideHidden ? "0rem" : `${ui.side}rem`);
}
function save() {
  applyUi();
  localStorage.setItem(LS_UI, JSON.stringify(ui));
}

export function setScale(v: number): void {
  ui.scale = clamp(Math.round(v * 100) / 100, SCALE.min, SCALE.max);
  save();
}
export function setSide(rem: number): void {
  ui.side = clamp(Math.round(rem * 10) / 10, SIDE.min, SIDE.max);
  save();
}
export function toggleSide(): void {
  ui.sideHidden = !ui.sideHidden;
  save();
}
