export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function articleClass(word) {
  if (!word) return 'pos-expr';
  if (word.pos === 'nomen') {
    if (word.art === 'der') return 'art-der';
    if (word.art === 'die') return 'art-die';
    if (word.art === 'das') return 'art-das';
    return 'art-pl';
  }
  if (word.pos === 'verb') return 'pos-verb';
  if (word.pos === 'adj') return 'pos-adj';
  return 'pos-expr';
}

export function posLabel(pos) {
  switch (pos) {
    case 'nomen': return 'Sostantivo';
    case 'verb': return 'Verbo';
    case 'adj': return 'Aggettivo';
    default: return 'Espressione';
  }
}

export function displayGerman(word) {
  if (!word) return '';
  if (word.pos === 'nomen' && word.art) {
    const artDisplay = word.art === 'die (Pl.)' ? 'die' : word.art;
    return `${artDisplay} ${word.de}`;
  }
  return word.de;
}

/**
 * Strip optional parenthetical notes or slashes to get primary German targets for typing mode.
 * E.g. "WG (Wohngemeinschaft)" -> ["wg", "wohngemeinschaft"]
 *      "geöffnet / offen" -> ["geöffnet", "offen"]
 */
function extractVariants(raw) {
  const cleaned = String(raw || '').trim();
  const variants = new Set();
  variants.add(cleaned);

  // Extract parenthetical content if it looks like an alternative word (not grammar hint like (+ Dativ))
  const parenMatch = cleaned.match(/^(.+?)\s*\(([^+][^)]*)\)$/);
  if (parenMatch) {
    variants.add(parenMatch[1].trim());
    variants.add(parenMatch[2].trim());
  }

  // Strip grammar hints like "(+ Dativ)"
  const noGram = cleaned.replace(/\s*\(\+[^)]+\)/g, '').trim();
  variants.add(noGram);

  // Split slash alternatives
  for (const v of [...variants]) {
    if (v.includes('/')) {
      v.split('/').forEach((part) => {
        const p = part.trim();
        if (p) variants.add(p);
      });
    }
  }
  return [...variants].filter(Boolean);
}

function transliterateUmlauts(s) {
  return s
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[!?.,;:„“"']/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeExact(s) {
  return s
    .toLowerCase()
    .replace(/[!?.,;:„“"']/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Check a user's typed German answer against a word.
 * Supports:
 * - with or without article for nouns (notes if article was wrong or omitted!)
 * - exact umlaut match OR keyboard-friendly ae/oe/ue/ss transliteration
 */
export function evaluateTypedAnswer(inputRaw, word) {
  const input = (inputRaw || '').trim();
  if (!input) return { ok: false, kind: 'empty' };

  const lemmaVariants = extractVariants(word.de);
  const fullVariants = [];
  if (word.pos === 'nomen' && word.art && ['der', 'die', 'das'].includes(word.art)) {
    for (const v of lemmaVariants) {
      fullVariants.push(`${word.art} ${v}`);
    }
  }

  const normIn = normalizeExact(input);
  const transIn = transliterateUmlauts(input);

  // 1. Exact full match (with article for nouns, or lemma for non-nouns)
  const exactPool = fullVariants.length ? fullVariants : lemmaVariants;
  if (exactPool.some((v) => normalizeExact(v) === normIn)) {
    return { ok: true, kind: 'perfect', note: 'Perfetto!' };
  }
  if (exactPool.some((v) => transliterateUmlauts(v) === transIn)) {
    return { ok: true, kind: 'umlaut', note: 'Corretto! (Ricorda umlaut/ß nella grafia originale)' };
  }

  // 2. For nouns: check if user typed only the noun without article, or wrong article
  if (word.pos === 'nomen' && ['der', 'die', 'das'].includes(word.art)) {
    if (lemmaVariants.some((v) => normalizeExact(v) === normIn || transliterateUmlauts(v) === transIn)) {
      return {
        ok: true,
        kind: 'no-article',
        note: `Parola giusta! Ricorda anche l’articolo: ${word.art} ${word.de}`
      };
    }
    // Check wrong article + right noun
    const m = normIn.match(/^(der|die|das)\s+(.+)$/);
    if (m) {
      const [, typedArt, typedNoun] = m;
      const transNoun = transliterateUmlauts(typedNoun);
      if (lemmaVariants.some((v) => normalizeExact(v) === typedNoun || transliterateUmlauts(v) === transNoun)) {
        return {
          ok: false,
          kind: 'wrong-article',
          note: `Parola esatta, ma articolo sbagliato: hai scritto “${typedArt}”, invece è “${word.art}”!`
        };
      }
    }
  }

  // 3. Reflexive verb without 'sich'
  if (word.pos === 'verb' && word.de.startsWith('sich ')) {
    const bare = word.de.slice(5);
    if (normalizeExact(bare) === normIn || transliterateUmlauts(bare) === transIn) {
      return { ok: true, kind: 'partial', note: `Corretto! Ricorda il riflessivo: ${word.de}` };
    }
  }

  return { ok: false, kind: 'wrong', note: '' };
}
