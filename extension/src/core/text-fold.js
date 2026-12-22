/* Copyright (c) 2026 Ehsan Enaloo. Released under the MIT License. */

// Letters that people type in more than one way for the same word.
const LETTERS = {
  'ي': 'ی', 'ى': 'ی', 'ئ': 'ی', 'ك': 'ک', 'ة': 'ه', 'ۀ': 'ه', 'أ': 'ا', 'إ': 'ا', 'آ': 'ا', 'ٱ': 'ا', 'ؤ': 'و',
  'ı': 'i', 'ß': 'ss', 'ø': 'o', 'đ': 'd', 'ł': 'l', 'æ': 'ae', 'œ': 'oe'
};
const LETTER_PATTERN = new RegExp(`[${Object.keys(LETTERS).join('')}]`, 'g');
// Accents, Arabic vowel signs, tatweel, and characters without a width.
const MARKS = /[\u0300-\u036f\u064b-\u065f\u0670\u0640\u200b-\u200f\u2060\ufeff]/g;
const DIGITS = /[\u0660-\u0669\u06f0-\u06f9]/g;

/**
 * Text for comparing, never for showing: lower case, without accents, with one
 * form for Arabic and Persian letters and for digits.
 */
export function foldText(value) {
  const lower = String(value ?? '').toLowerCase();
  // eslint-disable-next-line no-control-regex
  if (/^[\u0000-\u007f]*$/.test(lower)) return lower;
  return lower
    .replace(LETTER_PATTERN, (letter) => LETTERS[letter])
    .normalize('NFD').replace(MARKS, '').normalize('NFC')
    .replace(LETTER_PATTERN, (letter) => LETTERS[letter])
    .replace(DIGITS, (digit) => String(digit.charCodeAt(0) & 15));
}

/** Places in `text` that match `query` after folding, as [start, end] pairs of the original text. */
export function findFoldedRanges(text, query) {
  const source = String(text ?? '');
  const needle = foldText(String(query ?? '').trim());
  if (!needle || !foldText(source).includes(needle)) return [];
  let folded = '';
  // For each folded character, where its original character starts and ends.
  const starts = [];
  const ends = [];
  let position = 0;
  for (const character of source) {
    const part = foldText(character);
    for (let i = 0; i < part.length; i += 1) { starts.push(position); ends.push(position + character.length); }
    // A mark without a letter of its own belongs to the letter before it.
    if (!part && ends.length) ends[ends.length - 1] = position + character.length;
    folded += part;
    position += character.length;
  }
  const ranges = [];
  for (let at = folded.indexOf(needle); at !== -1; at = folded.indexOf(needle, at + needle.length)) ranges.push([starts[at], ends[at + needle.length - 1]]);
  return ranges;
}
