export function N(id, art, de, pl, it, exDe, exIt, tip = '') {
  return {
    id,
    de,
    art,
    pl,
    pos: 'nomen',
    forms: null,
    gram: null,
    it,
    exDe,
    exIt,
    tip
  };
}

export function V(id, de, forms, it, exDe, exIt, gram = '', tip = '') {
  return {
    id,
    de,
    art: null,
    pl: null,
    pos: 'verb',
    forms,
    gram: gram || null,
    it,
    exDe,
    exIt,
    tip
  };
}

export function A(id, de, it, exDe, exIt, tip = '') {
  return {
    id,
    de,
    art: null,
    pl: null,
    pos: 'adj',
    forms: null,
    gram: null,
    it,
    exDe,
    exIt,
    tip
  };
}

export function E(id, de, it, exDe, exIt, gram = '', tip = '') {
  return {
    id,
    de,
    art: null,
    pl: null,
    pos: 'expr',
    forms: null,
    gram: gram || null,
    it,
    exDe,
    exIt,
    tip
  };
}

export function packWords(level, pack, items) {
  return items.map((item) => ({
    ...item,
    level,
    pack
  }));
}
