/**
 * Kyrgyz Cyrillic → Doske Latin.
 * English-style consonants (ng, sh, ch, j, kh), with ö and ü kept for the two vowels English lacks.
 * The letter y stands for both й and ы; е is written "ye" at the start of a word.
 */
const MAP: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "yo", ж: "j", з: "z", и: "i",
  й: "y", к: "k", л: "l", м: "m", н: "n", ң: "ng", о: "o", ө: "ö", п: "p", р: "r",
  с: "s", т: "t", у: "u", ү: "ü", ф: "f", х: "kh", ц: "ts", ч: "ch", ш: "sh", щ: "shch",
  ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya",
};

export const KYRGYZ_LETTERS = new Set(Object.keys(MAP));

export function isKyrgyzLetter(ch: string): boolean {
  return KYRGYZ_LETTERS.has(ch.toLowerCase());
}

export function transliterate(text: string): string {
  const chars = [...text.normalize("NFC")];
  let out = "";
  chars.forEach((ch, i) => {
    const lower = ch.toLowerCase();
    let latin = MAP[lower];
    if (latin === undefined) {
      out += ch;
      return;
    }
    const atWordStart = i === 0 || !isKyrgyzLetter(chars[i - 1]!);
    if (lower === "е" && atWordStart) latin = "ye";
    if (ch !== lower && latin.length > 0) {
      // Uppercase source: capitalize only the first Latin letter (Ш → Sh), or all of it
      // when the whole word is in capitals (ШАЙЫР → SHAYYR).
      const next = chars[i + 1];
      const wordIsCaps = next !== undefined && isKyrgyzLetter(next) && next !== next.toLowerCase();
      latin = wordIsCaps ? latin.toUpperCase() : latin[0]!.toUpperCase() + latin.slice(1);
    }
    out += latin;
  });
  return out;
}
