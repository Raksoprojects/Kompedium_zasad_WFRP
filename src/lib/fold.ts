/** Zwija polskie znaki i wielkość liter: „Pościg” -> „poscig”, „Łódź” -> „lodz”. */
export function fold(text: string): string {
  return text
    .toLowerCase()
    .replace(/ł/g, "l")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}
