import { LEVELS, PACKS, GRAMMAR_GUIDES } from './packs.js';
import { WORDS_A1_1 } from './a1_1.js';
import { WORDS_A1_2 } from './a1_2.js';
import { WORDS_A2_1 } from './a2_1.js';
import { WORDS_A2_2 } from './a2_2.js';

export { LEVELS, PACKS, GRAMMAR_GUIDES };

export const BASE_WORDS = [
  ...WORDS_A1_1,
  ...WORDS_A1_2,
  ...WORDS_A2_1,
  ...WORDS_A2_2
];

export const PACK_MAP = Object.fromEntries(PACKS.map((p) => [p.id, p]));
export const LEVEL_MAP = Object.fromEntries(LEVELS.map((l) => [l.id, l]));
