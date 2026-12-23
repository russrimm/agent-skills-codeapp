const LETTER = /\p{L}/gu
const LATIN_LETTER = /\p{Script=Latin}/gu

/**
 * The catalog is in English, so a description written mostly in another script (Chinese, Japanese, Korean,
 * Russian, Arabic, and so on) is left out. This measures script, not language: it cannot tell English from another
 * Latin-script language, and none of the current sources has one.
 *
 * The cutoff is high on purpose. Counting letters flatters English, because a Chinese character is a whole word
 * and an English word is five letters. A mostly Chinese description that names English products still scores
 * 0.5 to 0.65, while an English description with a few Chinese trigger words scores 0.93 or more.
 */
export const MIN_LATIN_SHARE = 0.8

/** The share of the letters in `text` that are Latin script. Text without letters counts as fully Latin. */
export function latinShare(text: string): number {
  const letters = text.match(LETTER)?.length ?? 0
  if (letters === 0) return 1
  return (text.match(LATIN_LETTER)?.length ?? 0) / letters
}

/** True when `text` is mostly Latin script. */
export function isMostlyLatin(text: string): boolean {
  return latinShare(text) >= MIN_LATIN_SHARE
}
