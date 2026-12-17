/**
 * SM-2 adapted Spaced Repetition Engine for WortWeg.
 * States:
 *  - 'new': never studied yet
 *  - 'learning': seen, interval < 6 days
 *  - 'review': interval >= 6 days and < 21 days
 *  - 'mastered': interval >= 21 days (or manually marked known)
 */

const DAY_MS = 24 * 60 * 60 * 1000;

export function todayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createCardProgress() {
  return {
    reps: 0,
    interval: 0,      // days
    ease: 2.5,
    lapses: 0,
    due: 0,           // epoch ms
    lastReviewed: 0,
    known: false,
    articleMistakes: 0
  };
}

export function getCardStatus(prog) {
  if (!prog || (prog.reps === 0 && !prog.known && prog.lastReviewed === 0)) {
    return 'new';
  }
  if (prog.known || prog.interval >= 21) {
    return 'mastered';
  }
  if (prog.interval >= 6) {
    return 'review';
  }
  return 'learning';
}

export function isDue(prog, now = Date.now()) {
  if (!prog) return false;
  if (prog.known && prog.due > now) return false;
  if (prog.lastReviewed === 0 && !prog.known) return false;
  return prog.due <= now;
}

/**
 * Preview intervals for the 4 rating buttons:
 * 1 = Ripeti (Again)
 * 2 = Difficile (Hard)
 * 3 = Bene (Good)
 * 4 = Facile (Easy)
 */
export function computeNextSchedule(existing, rating, now = Date.now()) {
  const card = { ...createCardProgress(), ...(existing || {}) };
  let { reps, interval, ease, lapses } = card;

  if (rating === 1) {
    // Again: re-queue in ~2 minutes (same session), reset reps
    lapses += 1;
    reps = 0;
    interval = 0;
    ease = Math.max(1.3, ease - 0.2);
    return {
      ...card,
      reps,
      interval,
      ease: round2(ease),
      lapses,
      known: false,
      due: now + 2 * 60 * 1000,
      lastReviewed: now,
      label: '2 min'
    };
  }

  if (rating === 2) {
    // Hard
    if (reps === 0) {
      interval = 1;
      reps = 1;
    } else if (reps === 1) {
      interval = 2;
      reps = 2;
    } else {
      interval = Math.max(interval + 1, Math.round(interval * 1.2));
      reps += 1;
    }
    ease = Math.max(1.3, ease - 0.15);
  } else if (rating === 3) {
    // Good
    if (reps === 0) {
      interval = 1;
      reps = 1;
    } else if (reps === 1) {
      interval = 3;
      reps = 2;
    } else {
      interval = Math.max(interval + 1, Math.round(interval * ease));
      reps += 1;
    }
  } else if (rating === 4) {
    // Easy
    if (reps === 0) {
      interval = 4;
      reps = 2;
    } else if (reps === 1) {
      interval = 7;
      reps = 3;
    } else {
      interval = Math.max(interval + 2, Math.round(interval * ease * 1.3));
      reps += 1;
    }
    ease = Math.min(3.0, ease + 0.15);
  }

  return {
    ...card,
    reps,
    interval,
    ease: round2(ease),
    lapses,
    known: interval >= 21,
    due: now + interval * DAY_MS,
    lastReviewed: now,
    label: formatInterval(interval)
  };
}

export function previewRatings(existing) {
  const now = Date.now();
  return {
    1: computeNextSchedule(existing, 1, now).label,
    2: computeNextSchedule(existing, 2, now).label,
    3: computeNextSchedule(existing, 3, now).label,
    4: computeNextSchedule(existing, 4, now).label
  };
}

export function formatInterval(days) {
  if (days <= 0) return '2 min';
  if (days === 1) return '1 giorno';
  if (days < 30) return `${days} giorni`;
  const months = Math.round(days / 30);
  if (months === 1) return '1 mese';
  if (months < 12) return `${months} mesi`;
  return '1 anno+';
}

export function markAsKnown(existing, now = Date.now()) {
  const card = { ...createCardProgress(), ...(existing || {}) };
  return {
    ...card,
    reps: Math.max(card.reps, 4),
    interval: Math.max(card.interval, 30),
    ease: Math.max(card.ease, 2.5),
    known: true,
    due: now + 30 * DAY_MS,
    lastReviewed: now
  };
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

/**
 * Build today's optimal study queue:
 * 1. Due reviews (prioritizing active levels, then oldest due)
 * 2. New cards up to remaining daily new-card quota (focusing on selected active levels first!)
 */
export function buildDailyQueue(allWords, progressMap, settings, todayStats) {
  const now = Date.now();
  const activeLevels = new Set(settings.activeLevels || ['A1.2']);
  const dailyNewGoal = Number(settings.dailyNewGoal || 10);
  const newAlreadyDone = Number(todayStats?.newLearned || 0);
  const remainingNew = Math.max(0, dailyNewGoal - newAlreadyDone);

  const dueCards = [];
  const newActive = [];
  const newFallback = [];

  for (const word of allWords) {
    const prog = progressMap[word.id];
    const status = getCardStatus(prog);
    if (status === 'new') {
      if (activeLevels.has(word.level) || word.custom) {
        newActive.push(word);
      } else {
        newFallback.push(word);
      }
    } else if (isDue(prog, now)) {
      dueCards.push({ word, prog });
    }
  }

  // Sort due cards: learning / lapsed first, then earliest due
  dueCards.sort((a, b) => {
    const aActive = activeLevels.has(a.word.level) ? 0 : 1;
    const bActive = activeLevels.has(b.word.level) ? 0 : 1;
    if (aActive !== bActive) return aActive - bActive;
    return (a.prog.due || 0) - (b.prog.due || 0);
  });

  const selectedDue = dueCards.slice(0, 40).map((d) => ({ word: d.word, isNew: false }));
  const poolNew = newActive.length > 0 ? newActive : newFallback;
  const selectedNew = poolNew.slice(0, remainingNew).map((word) => ({ word, isNew: true }));

  // Interleave gently so reviews and new words feel balanced
  const queue = [];
  let i = 0;
  let j = 0;
  while (i < selectedDue.length || j < selectedNew.length) {
    if (i < selectedDue.length) queue.push(selectedDue[i++]);
    if (i < selectedDue.length) queue.push(selectedDue[i++]);
    if (j < selectedNew.length) queue.push(selectedNew[j++]);
  }

  return {
    queue,
    dueCount: dueCards.length,
    newCount: selectedNew.length,
    remainingNew,
    availableNewInFocus: newActive.length
  };
}
