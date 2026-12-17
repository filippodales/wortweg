/**
 * WortWeg Adaptive Zipf + FSRS Memory Engine
 *
 * Zero manual levels or categories:
 * 1. Words are ranked 1..4000 by real spoken German frequency (OpenSubtitles Zipf distribution, ~95.3% coverage).
 * 2. Frontier estimation (mu, sigma) starts at the most probable words and automatically detects the user's
 *    real vocabulary boundary via adaptive probing, then advances steadily into less frequent words.
 * 3. Missed words enter short-term working-memory recovery (reappear in ~3 cards, then ~8 cards)
 *    before graduating into real-time FSRS-inspired forgetting-curve review (R(t) = 2^(-dt / S)).
 * 4. Due reviews are prioritized by expected Zipf probability loss: (1 - R) * log(1 + freqWeight).
 * 5. Active recall (IT -> DE) activates automatically on mature reviews (reps >= 2).
 */

const STORAGE_KEY = 'wortweg_adaptive_v2';
const HOUR_MS = 3600 * 1000;

export function createInitialState() {
  return {
    v: 2,
    step: 0,
    frontier: 1,
    fastStreak: 0,
    probeMode: true,
    probeMisses: 0,
    sinceReview: 0,
    recent: [],
    cards: {} // rank (string) -> { s, t, reps, lapses, mode, dueStep, ok }
  };
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw);
    return {
      ...createInitialState(),
      ...parsed,
      recent: Array.isArray(parsed.recent) ? parsed.recent : [],
      cards: parsed.cards || {}
    };
  } catch {
    return createInitialState();
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors in private browsing
  }
}

/**
 * Unpack compact tuple [r, w, pos, art, sub, it, ppm] into a clean word object.
 */
export function unpackWord(row) {
  return {
    r: row[0],
    w: row[1],
    pos: row[2],
    art: row[3],
    sub: row[4],
    it: row[5],
    ppm: row[6]
  };
}

/**
 * Ebbinghaus / FSRS retrievability R(t) in [0, 1].
 */
export function retrievability(card, now = Date.now()) {
  if (!card || !card.s || !card.t) return 0;
  const elapsedHours = Math.max(0, (now - card.t) / HOUR_MS);
  return Math.pow(2, -elapsedHours / card.s);
}

/**
 * Box-Muller standard normal sample N(0, 1).
 */
function randNormal() {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

/**
 * Compute live spoken-German coverage (%) directly from words in memory.
 */
export function computeStats(words, state, now = Date.now()) {
  let knownCount = 0;
  let seenCount = 0;
  let coveragePpm = 0;
  let dueCount = 0;

  for (let i = 0; i < words.length; i += 1) {
    const w = words[i];
    const c = state.cards[w.r];
    if (!c) continue;
    seenCount += 1;
    if (c.ok === 1) {
      knownCount += 1;
      const r = c.mode === 'short' ? 0.65 : Math.max(0.35, retrievability(c, now));
      coveragePpm += w.ppm * r;
    }
    if (c.mode === 'short' && c.dueStep <= state.step) {
      dueCount += 1;
    } else if (c.mode === 'review') {
      const thresh = c.lapses > 0 ? 0.88 : 0.84;
      if (retrievability(c, now) < thresh) dueCount += 1;
    }
  }

  const coveragePct = Math.min(95.3, coveragePpm / 10000);
  return {
    total: words.length,
    seenCount,
    knownCount,
    dueCount,
    coveragePct,
    frontier: Math.round(state.frontier)
  };
}

/**
 * Core adaptive selector: chooses the single optimal next card + direction ('de-it' or 'it-de').
 */
export function pickNextCard(words, state, now = Date.now()) {
  const recentSet = new Set(state.recent.slice(-3));
  const lastRank = state.recent.length ? state.recent[state.recent.length - 1] : null;
  const total = words.length;

  // 1. Highest priority: short-term lapse recovery (missed 3 or 8 cards ago)
  let bestShort = null;
  for (let i = 0; i < total; i += 1) {
    const w = words[i];
    const c = state.cards[w.r];
    if (!c || c.mode !== 'short') continue;
    if (w.r === lastRank) continue;
    if (c.dueStep <= state.step) {
      if (!bestShort || c.dueStep < bestShort.c.dueStep) {
        bestShort = { word: w, c };
      }
    }
  }
  if (bestShort) {
    return { word: bestShort.word, dir: 'de-it', reason: 'recovery' };
  }

  // 2. Collect real-time due spaced-repetition reviews (prioritized by Zipf probability loss)
  let bestReview = null;
  let dueReviewCount = 0;
  for (let i = 0; i < total; i += 1) {
    const w = words[i];
    const c = state.cards[w.r];
    if (!c || c.mode !== 'review') continue;
    if (recentSet.has(w.r)) continue;
    const r = retrievability(c, now);
    const thresh = c.lapses > 0 ? 0.88 : 0.84;
    if (r < thresh) {
      dueReviewCount += 1;
      const risk = (1 - r) * (1 + Math.log1p(w.ppm)) * (1 + 0.35 * c.lapses);
      if (!bestReview || risk > bestReview.risk) {
        bestReview = { word: w, c, risk };
      }
    }
  }

  // Interleave reviews naturally with new words (never monotonous, never neglects memory)
  const shouldServeReview = bestReview && (
    (dueReviewCount >= 12 && state.sinceReview >= 1) ||
    (dueReviewCount >= 3 && state.sinceReview >= 2) ||
    (dueReviewCount >= 1 && state.sinceReview >= 3)
  );

  if (shouldServeReview) {
    const c = bestReview.c;
    // Automatically test active recall (IT -> DE) on mature words (40% chance)
    const dir = (c.reps >= 2 && c.s >= 24 && Math.random() < 0.4) ? 'it-de' : 'de-it';
    return { word: bestReview.word, dir, reason: 'review' };
  }

  // 3. New word selection along the Zipf frequency curve
  const frontier = Math.max(1, Math.min(total, state.frontier));
  const frontierIdx = Math.floor(frontier) - 1;

  // 3a. High-frequency gap audit: if we probed ahead, quietly check unseen high-frequency words below frontier
  const gapAuditProb = state.probeMode ? 0.12 : 0.30;
  if (frontier > 12 && Math.random() < gapAuditProb) {
    const unseenBelow = [];
    let weightSum = 0;
    const cap = Math.min(frontierIdx, total);
    for (let i = 0; i < cap; i += 1) {
      const w = words[i];
      if (!state.cards[w.r] && !recentSet.has(w.r)) {
        const wt = Math.pow(w.ppm, 0.72);
        unseenBelow.push({ word: w, wt });
        weightSum += wt;
      }
    }
    if (unseenBelow.length > 0) {
      let pick = Math.random() * weightSum;
      for (let i = 0; i < unseenBelow.length; i += 1) {
        pick -= unseenBelow[i].wt;
        if (pick <= 0) {
          return { word: unseenBelow[i].word, dir: 'de-it', reason: 'gap' };
        }
      }
      return { word: unseenBelow[0].word, dir: 'de-it', reason: 'gap' };
    }
  }

  // 3b. Gaussian exploration centered around frontier (starts at rank 1 for new users!)
  if (state.step === 0) {
    return { word: words[0], dir: 'de-it', reason: 'frontier' };
  }

  const sigma = state.probeMode
    ? Math.max(4, frontier * 0.08)
    : Math.max(10, Math.min(180, frontier * 0.14));

  // Draw target rank around frontier (Gaussian) and locate nearest unseen word
  const targetRank = Math.max(1, Math.min(total, Math.round(frontier + randNormal() * sigma)));
  const startIdx = targetRank - 1;

  for (let delta = 0; delta < total; delta += 1) {
    const right = startIdx + delta;
    if (right < total && !state.cards[words[right].r] && !recentSet.has(words[right].r)) {
      return { word: words[right], dir: 'de-it', reason: 'frontier' };
    }
    const left = startIdx - delta;
    if (delta > 0 && left >= 0 && !state.cards[words[left].r] && !recentSet.has(words[left].r)) {
      return { word: words[left], dir: 'de-it', reason: 'frontier' };
    }
  }

  // 4. All 4,000 words have been seen! Serve lowest-retrievability card in the entire deck.
  let weakest = null;
  for (let i = 0; i < total; i += 1) {
    const w = words[i];
    if (recentSet.has(w.r)) continue;
    const c = state.cards[w.r];
    const r = c ? retrievability(c, now) : 0;
    if (!weakest || r < weakest.r) {
      weakest = { word: w, c, r };
    }
  }
  const chosen = weakest ? weakest.word : words[0];
  const dir = (weakest?.c?.reps >= 2 && Math.random() < 0.45) ? 'it-de' : 'de-it';
  return { word: chosen, dir, reason: 'mastery-review' };
}

/**
 * Record user swipe/decision on a card and update both memory state and Zipf frontier.
 * @param {object} state - mutable state object
 * @param {object} word - unpacked word
 * @param {boolean} knew - true = "La so" (right), false = "Non la so" (left)
 * @param {object} meta - { instant: boolean, reason: string }
 */
export function recordAnswer(state, word, knew, { instant = false, reason = 'frontier' } = {}, now = Date.now()) {
  state.step += 1;

  // Update recent ring buffer (last 6)
  state.recent.push(word.r);
  if (state.recent.length > 6) state.recent.shift();

  if (reason === 'review' || reason === 'mastery-review') {
    state.sinceReview = 0;
  } else {
    state.sinceReview += 1;
  }

  const prev = state.cards[word.r];
  const isNew = !prev;

  if (!knew) {
    // --- MISS ("Non la so") ---
    const prevS = prev ? prev.s : 1;
    const lapses = (prev ? prev.lapses : 0) + 1;
    state.cards[word.r] = {
      s: Math.max(0.25, prevS * 0.35),
      t: now,
      reps: 0,
      lapses,
      mode: 'short',
      dueStep: state.step + 3, // Immediate working-memory reinforcement in 3 cards!
      ok: 0
    };

    state.fastStreak = 0;

    // Adaptive frontier calibration on miss
    if (isNew || reason === 'frontier') {
      if (state.probeMode) {
        state.probeMisses += 1;
        // Pull frontier smoothly back toward the missed rank (binary-search style)
        state.frontier = Math.max(1, Math.min(state.frontier, word.r * 0.78));
        if (state.probeMisses >= 2) {
          state.probeMode = false;
        }
      } else if (word.r >= state.frontier * 0.85) {
        const pull = Math.max(1, Math.min(14, state.frontier * 0.025));
        state.frontier = Math.max(1, state.frontier - pull);
      }
    }
    return;
  }

  // --- KNOW ("La so") ---
  if (prev && prev.mode === 'short') {
    // Recovering a recently missed word: confirm twice in short-term memory, then graduate to 12h review
    if (prev.reps === 0) {
      state.cards[word.r] = {
        ...prev,
        t: now,
        reps: 1,
        mode: 'short',
        dueStep: state.step + 8,
        ok: 1
      };
    } else {
      state.cards[word.r] = {
        ...prev,
        s: Math.max(12, prev.s * 3),
        t: now,
        reps: 2,
        mode: 'review',
        dueStep: 0,
        ok: 1
      };
    }
    return;
  }

  if (isNew) {
    // Brand-new word known on first encounter!
    const stabilityHours = instant ? 24 * 14 : 24 * 2; // 14d if instant confident swipe, 2d if needed peek
    state.cards[word.r] = {
      s: stabilityHours,
      t: now,
      reps: instant ? 2 : 1,
      lapses: 0,
      mode: 'review',
      dueStep: 0,
      ok: 1
    };

    state.fastStreak += 1;

    // Adaptive frontier progression
    if (state.probeMode) {
      // Exponential placement probe so intermediate learners reach their real edge in ~10-15 swipes!
      const boost = Math.min(220, Math.round(3 * Math.pow(1.65, Math.min(state.fastStreak, 9))));
      state.frontier = Math.min(4000, Math.max(state.frontier + boost, word.r + Math.ceil(boost * 0.5)));
    } else {
      // Steady progression, with gentle acceleration if user hits a hot streak of easy words
      let stepUp = Math.max(1.5, Math.min(10, state.frontier * 0.015));
      if (state.fastStreak >= 6) {
        stepUp = Math.min(90, stepUp * (instant ? 3.5 : 2.2));
      } else if (instant) {
        stepUp *= 1.6;
      }
      state.frontier = Math.min(4000, state.frontier + stepUp);
    }
    return;
  }

  // Successful spaced-repetition review!
  const elapsedHours = Math.max(0.1, (now - prev.t) / HOUR_MS);
  const r = retrievability(prev, now);
  // Reward recall more when memory was genuinely tested (lower R) and penalize past lapses gently
  const difficultyFactor = Math.max(1.35, (instant ? 2.7 : 2.15) - 0.14 * prev.lapses);
  const timingBonus = r < 0.85 ? 1.15 : (elapsedHours < prev.s * 0.3 ? 0.65 : 1.0);
  const nextS = Math.min(24 * 365, Math.max(prev.s * 1.25, prev.s * difficultyFactor * timingBonus));

  state.cards[word.r] = {
    ...prev,
    s: Math.round(nextS * 10) / 10,
    t: now,
    reps: prev.reps + 1,
    mode: 'review',
    dueStep: 0,
    ok: 1
  };
}
