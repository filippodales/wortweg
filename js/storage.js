import { todayKey } from './srs.js';

const STORAGE_KEY = 'wortweg_state_v1';

export const DEFAULT_SETTINGS = {
  activeLevels: ['A1.2'],      // Default tuned for mid-A1.2 learner!
  dailyNewGoal: 10,            // ~10 new words/day → B2 pace in ~2 years
  studyDirection: 'de-it',     // 'de-it' | 'it-de' | 'mixed'
  autoAudio: false,
  theme: 'auto'                // 'auto' | 'light' | 'dark'
};

export function createInitialState() {
  return {
    version: 1,
    settings: { ...DEFAULT_SETTINGS },
    progress: {},              // wordId -> CardProgress
    customWords: [],           // User-added words
    history: {},               // 'YYYY-MM-DD' -> { reviews, newLearned, articleRuns, quizCorrect }
    bestStreak: 0,
    updatedAt: Date.now()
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
      settings: {
        ...DEFAULT_SETTINGS,
        ...(parsed.settings || {})
      },
      progress: parsed.progress || {},
      customWords: Array.isArray(parsed.customWords) ? parsed.customWords : [],
      history: parsed.history || {}
    };
  } catch (err) {
    console.warn('WortWeg: failed to load local state, resetting.', err);
    return createInitialState();
  }
}

export function saveState(state) {
  try {
    state.updatedAt = Date.now();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.error('WortWeg: unable to save state to localStorage', err);
  }
}

export function ensureTodayHistory(state) {
  const key = todayKey();
  if (!state.history[key]) {
    state.history[key] = {
      reviews: 0,
      newLearned: 0,
      articleCorrect: 0,
      articleTotal: 0,
      quizCorrect: 0,
      quizTotal: 0
    };
  }
  return state.history[key];
}

export function computeStreak(history) {
  const activeDays = new Set(
    Object.entries(history || {})
      .filter(([, h]) => (h.reviews || 0) + (h.articleTotal || 0) + (h.quizTotal || 0) > 0)
      .map(([k]) => k)
  );
  if (activeDays.size === 0) return 0;

  let streak = 0;
  const cursor = new Date();
  // If user hasn't studied today yet, check starting from yesterday so streak doesn't look broken before evening study
  if (!activeDays.has(todayKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (activeDays.has(todayKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

/**
 * Compact cross-device sync code (Unicode-safe Base64 of JSON payload).
 * Lets the user copy/paste progress between phone, tablet, and PC without any backend server.
 */
export function exportSyncCode(state) {
  const payload = {
    v: 1,
    s: state.settings,
    p: state.progress,
    c: state.customWords,
    h: state.history,
    b: state.bestStreak || 0
  };
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) {
    bin += String.fromCharCode(bytes[i]);
  }
  return 'WW1:' + btoa(bin);
}

export function importSyncCode(rawInput) {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) throw new Error('Inserisci un codice o un JSON di backup.');

  // Also allow raw JSON paste!
  if (trimmed.startsWith('{')) {
    const parsed = JSON.parse(trimmed);
    return normalizeImported(parsed);
  }

  const body = trimmed.startsWith('WW1:') ? trimmed.slice(4) : trimmed;
  const bin = atob(body);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  const json = new TextDecoder().decode(bytes);
  const parsed = JSON.parse(json);
  return normalizeImported(parsed);
}

function normalizeImported(parsed) {
  const base = createInitialState();
  if (parsed.v === 1 && parsed.p) {
    return {
      ...base,
      settings: { ...DEFAULT_SETTINGS, ...(parsed.s || {}) },
      progress: parsed.p || {},
      customWords: Array.isArray(parsed.c) ? parsed.c : [],
      history: parsed.h || {},
      bestStreak: Number(parsed.b || 0),
      updatedAt: Date.now()
    };
  }
  if (parsed.progress) {
    return {
      ...base,
      ...parsed,
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
      progress: parsed.progress || {},
      customWords: Array.isArray(parsed.customWords) ? parsed.customWords : [],
      history: parsed.history || {},
      updatedAt: Date.now()
    };
  }
  throw new Error('Formato backup non riconosciuto.');
}
