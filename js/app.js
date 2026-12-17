import { BASE_WORDS, LEVELS, PACKS, PACK_MAP, GRAMMAR_GUIDES } from './data/index.js';
import {
  buildDailyQueue,
  computeNextSchedule,
  createCardProgress,
  getCardStatus,
  markAsKnown,
  previewRatings,
  todayKey
} from './srs.js';
import {
  computeStreak,
  createInitialState,
  ensureTodayHistory,
  exportSyncCode,
  importSyncCode,
  loadState,
  saveState
} from './storage.js';
import { initAudio, speakGerman, speakWord } from './audio.js';
import {
  articleClass,
  displayGerman,
  escapeHtml,
  evaluateTypedAnswer,
  posLabel,
  shuffle
} from './utils.js';

// ==========================================================================
// Application State
// ==========================================================================

let state = loadState();
let currentTab = 'today';
let progressSubtab = 'stats';
let dictFilters = { q: '', level: 'ALL', status: 'ALL', pack: 'ALL' };
let trainScope = 'active'; // 'active' | 'studied' | 'all' | packId

// Active interactive session (null when browsing dashboards)
let activeSession = null;
// activeSession types: 'srs' | 'articles' | 'quiz' | 'typing'

const mainEl = document.getElementById('main-view');
const modalRoot = document.getElementById('modal-root');
const toastRoot = document.getElementById('toast-root');

function getAllWords() {
  return [...BASE_WORDS, ...(state.customWords || [])];
}

function getWordById(id) {
  return getAllWords().find((w) => w.id === id);
}

// ==========================================================================
// Theme & PWA Registration
// ==========================================================================

function applyTheme() {
  const pref = state.settings.theme || 'auto';
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const resolved = pref === 'auto' ? (prefersDark ? 'dark' : 'light') : pref;
  document.documentElement.setAttribute('data-theme', resolved);
  const icon = resolved === 'dark' ? '☀️' : '🌙';
  const dIcon = document.getElementById('theme-icon-desktop');
  const mBtn = document.getElementById('theme-toggle-mobile');
  if (dIcon) dIcon.textContent = icon;
  if (mBtn) mBtn.textContent = icon;
}

function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme') || 'light';
  state.settings.theme = current === 'dark' ? 'light' : 'dark';
  saveState(state);
  applyTheme();
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

// ==========================================================================
// Toast & Modal Helpers
// ==========================================================================

function showToast(msg) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  toastRoot.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 2600);
}

function openModal(html, onBind) {
  modalRoot.innerHTML = `<div class="modal-card" role="dialog" aria-modal="true">${html}</div>`;
  modalRoot.hidden = false;
  modalRoot.onclick = (e) => {
    if (e.target === modalRoot) closeModal();
  };
  if (onBind) onBind(modalRoot);
}

function closeModal() {
  modalRoot.hidden = true;
  modalRoot.innerHTML = '';
}

// ==========================================================================
// Shell Updates (Header Badges & Active Nav)
// ==========================================================================

function updateChrome() {
  const words = getAllWords();
  const todayStats = state.history[todayKey()] || { reviews: 0, newLearned: 0 };
  const daily = buildDailyQueue(words, state.progress, state.settings, todayStats);
  const totalToday = daily.queue.length;
  const streak = computeStreak(state.history);
  if (streak > (state.bestStreak || 0)) {
    state.bestStreak = streak;
    saveState(state);
  }

  const dueBadge = document.getElementById('nav-due-badge');
  const bDueDot = document.getElementById('bnav-due-badge');
  if (dueBadge) {
    dueBadge.textContent = String(totalToday);
    dueBadge.hidden = totalToday === 0;
  }
  if (bDueDot) {
    bDueDot.hidden = totalToday === 0;
  }

  const hChip = document.getElementById('header-focus-chip');
  if (hChip) {
    const lvls = state.settings.activeLevels || ['A1.2'];
    hChip.textContent = lvls.length === 1 ? lvls[0] : `${lvls.length} liv.`;
  }

  const hStreak = document.getElementById('header-streak');
  if (hStreak) {
    hStreak.textContent = `🔥 ${streak}`;
  }

  document.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === currentTab);
  });
}

// ==========================================================================
// Router & Render Dispatcher
// ==========================================================================

function navigate(tab) {
  activeSession = null;
  currentTab = tab;
  render();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function render() {
  updateChrome();

  if (activeSession) {
    if (activeSession.type === 'srs') renderSrsSession();
    else if (activeSession.type === 'articles') renderArticleSession();
    else if (activeSession.type === 'quiz') renderQuizSession();
    else if (activeSession.type === 'typing') renderTypingSession();
    return;
  }

  switch (currentTab) {
    case 'today': renderTodayView(); break;
    case 'train': renderTrainHub(); break;
    case 'packs': renderPacksView(); break;
    case 'dictionary': renderDictionaryView(); break;
    case 'progress': renderProgressView(); break;
    default: renderTodayView();
  }
}

// ==========================================================================
// View 1: OGGI (Dashboard & Daily SRS)
// ==========================================================================

function computeGlobalStats() {
  const words = getAllWords();
  let mastered = 0;
  let learning = 0;
  let newCount = 0;
  for (const w of words) {
    const st = getCardStatus(state.progress[w.id]);
    if (st === 'mastered') mastered += 1;
    else if (st === 'new') newCount += 1;
    else learning += 1;
  }
  return {
    total: words.length,
    mastered,
    learning,
    studied: mastered + learning,
    newCount
  };
}

function renderTodayView() {
  const words = getAllWords();
  const todayStats = state.history[todayKey()] || { reviews: 0, newLearned: 0 };
  const daily = buildDailyQueue(words, state.progress, state.settings, todayStats);
  const stats = computeGlobalStats();
  const streak = computeStreak(state.history);
  const activeLevels = state.settings.activeLevels || ['A1.2'];

  const queueLen = daily.queue.length;
  const heroTitle = queueLen > 0
    ? `${queueLen} parole pronte per oggi`
    : 'Obiettivo di oggi completato! 🎉';
  const heroDesc = queueLen > 0
    ? `${daily.dueCount > 0 ? `${daily.dueCount} da ripassare` : 'Nessun ripasso in coda'} · ${daily.newCount} parole nuove (${activeLevels.join(', ')}). Bastano 5–10 minuti costanti al giorno per costruire il tuo B2.`
    : `Hai già completato le ${state.settings.dailyNewGoal} parole nuove di oggi e tutti i ripassi in scadenza. Puoi fare 5 parole extra o un giro veloce su Der·Die·Das!`;

  const focusPacks = PACKS.filter((p) => activeLevels.includes(p.level)).slice(0, 4);

  mainEl.innerHTML = `
    <div class="stack-lg">
      <section class="hero-card">
        <div class="hero-top">
          <span class="hero-eyebrow">Sessione Spaced Repetition</span>
          <span class="hero-streak">🔥 ${streak} ${streak === 1 ? 'giorno' : 'giorni'} di fila</span>
        </div>
        <h1 class="hero-title">${escapeHtml(heroTitle)}</h1>
        <p class="hero-desc">${escapeHtml(heroDesc)}</p>
        <div class="hero-actions">
          ${queueLen > 0
            ? `<button class="btn btn-white btn-lg" id="btn-start-daily">▶ Inizia sessione (${queueLen})</button>`
            : `<button class="btn btn-white btn-lg" id="btn-extra-new">➕ Studia 5 parole extra</button>`
          }
          <button class="btn btn-ghost-white" id="btn-quick-articles">🔵🔴🟢 Der · Die · Das</button>
        </div>
      </section>

      <section class="grid-4">
        <div class="stat-tile">
          <div class="stat-label">Studiate</div>
          <div class="stat-value">${stats.studied}<span style="font-size:0.9rem;color:var(--text-soft)">/${stats.total}</span></div>
          <div class="stat-hint">${Math.round((stats.studied / Math.max(1, stats.total)) * 100)}% del percorso</div>
        </div>
        <div class="stat-tile">
          <div class="stat-label">Padroneggiate</div>
          <div class="stat-value" style="color:var(--ok)">${stats.mastered}</div>
          <div class="stat-hint">intervallo ≥ 21g o note</div>
        </div>
        <div class="stat-tile">
          <div class="stat-label">Oggi</div>
          <div class="stat-value">${todayStats.reviews || 0}</div>
          <div class="stat-hint">${todayStats.newLearned || 0}/${state.settings.dailyNewGoal} nuove oggi</div>
        </div>
        <div class="stat-tile">
          <div class="stat-label">In memoria</div>
          <div class="stat-value" style="color:var(--primary)">${stats.learning}</div>
          <div class="stat-hint">in consolidamento SRS</div>
        </div>
      </section>

      <section class="card stack-md">
        <div class="row-wrap" style="justify-content:space-between">
          <div>
            <h2 style="margin:0;font-size:1.05rem">Impostazioni rapide di studio</h2>
            <p class="page-sub" style="margin-top:2px">Scegli da quali livelli pescare le nuove parole di oggi.</p>
          </div>
          <button class="btn btn-secondary btn-sm" id="btn-add-word-home">＋ Nuova parola</button>
        </div>

        <div>
          <div class="form-label" style="margin-bottom:7px">Livelli attivi</div>
          <div class="chip-row" id="level-chips">
            ${LEVELS.map((l) => `
              <button class="chip ${activeLevels.includes(l.id) ? 'active' : ''}" data-lvl="${l.id}">
                ${escapeHtml(l.short)} · ${escapeHtml(l.badge)}
              </button>
            `).join('')}
          </div>
        </div>

        <div class="grid-2">
          <div>
            <div class="form-label" style="margin-bottom:7px">Nuove parole al giorno</div>
            <div class="chip-row">
              ${[5, 10, 15, 20].map((n) => `
                <button class="chip ${Number(state.settings.dailyNewGoal) === n ? 'active' : ''}" data-goal="${n}">
                  ${n}/giorno
                </button>
              `).join('')}
            </div>
          </div>
          <div>
            <div class="form-label" style="margin-bottom:7px">Direzione flashcard</div>
            <div class="chip-row">
              ${[
                { id: 'de-it', label: 'DE → IT' },
                { id: 'it-de', label: 'IT → DE' },
                { id: 'mixed', label: 'Mista' }
              ].map((d) => `
                <button class="chip ${state.settings.studyDirection === d.id ? 'active' : ''}" data-dir="${d.id}">
                  ${d.label}
                </button>
              `).join('')}
            </div>
          </div>
        </div>
      </section>

      <section class="stack-md">
        <div class="row-wrap" style="justify-content:space-between">
          <h2 style="margin:0;font-size:1.1rem">Pacchetti del tuo livello attuale</h2>
          <button class="btn btn-outline btn-sm" id="btn-see-all-packs">Vedi tutti i ${PACKS.length} pacchetti →</button>
        </div>
        <div class="grid-2">
          ${focusPacks.map((p) => renderPackCardHtml(p)).join('')}
        </div>
      </section>
    </div>
  `;

  document.getElementById('btn-start-daily')?.addEventListener('click', () => {
    startSrsSession(daily.queue, 'Sessione di oggi');
  });

  document.getElementById('btn-extra-new')?.addEventListener('click', () => {
    startExtraNewSession(5);
  });

  document.getElementById('btn-quick-articles')?.addEventListener('click', () => {
    startArticleSession('active');
  });

  document.getElementById('btn-add-word-home')?.addEventListener('click', openAddWordModal);
  document.getElementById('btn-see-all-packs')?.addEventListener('click', () => navigate('packs'));

  mainEl.querySelectorAll('[data-lvl]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.lvl;
      let cur = [...(state.settings.activeLevels || ['A1.2'])];
      if (cur.includes(id)) {
        if (cur.length === 1) {
          showToast('Tieni almeno un livello attivo!');
          return;
        }
        cur = cur.filter((x) => x !== id);
      } else {
        cur.push(id);
      }
      state.settings.activeLevels = cur;
      saveState(state);
      render();
    });
  });

  mainEl.querySelectorAll('[data-goal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.settings.dailyNewGoal = Number(btn.dataset.goal);
      saveState(state);
      render();
    });
  });

  mainEl.querySelectorAll('[data-dir]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.settings.studyDirection = btn.dataset.dir;
      saveState(state);
      render();
    });
  });

  bindPackCardActions();
}

// ==========================================================================
// SRS Flashcard Session
// ==========================================================================

function resolveCardDirection() {
  const dir = state.settings.studyDirection || 'de-it';
  if (dir === 'mixed') return Math.random() < 0.5 ? 'de-it' : 'it-de';
  return dir;
}

function startSrsSession(queue, title) {
  if (!queue.length) {
    showToast('Nessuna parola disponibile in questa coda.');
    return;
  }
  activeSession = {
    type: 'srs',
    title,
    queue: queue.map((item) => ({ ...item, dir: resolveCardDirection() })),
    index: 0,
    revealed: false,
    completed: 0,
    againCount: 0,
    newDone: 0,
    finished: false
  };
  render();
  maybeAutoPlayFront();
}

function startExtraNewSession(count = 5) {
  const activeLevels = new Set(state.settings.activeLevels || ['A1.2']);
  const all = getAllWords();
  const candidates = all.filter((w) => getCardStatus(state.progress[w.id]) === 'new' && (activeLevels.has(w.level) || w.custom));
  const fallback = all.filter((w) => getCardStatus(state.progress[w.id]) === 'new');
  const picked = (candidates.length ? candidates : fallback).slice(0, count);
  if (!picked.length) {
    showToast('Hai già iniziato tutte le parole del database! 🎉');
    return;
  }
  startSrsSession(picked.map((w) => ({ word: w, isNew: true })), 'Parole extra');
}

function startPackStudy(packId) {
  const pack = PACK_MAP[packId];
  const words = packId === 'custom'
    ? (state.customWords || [])
    : getAllWords().filter((w) => w.pack === packId);

  if (!words.length) {
    showToast('Questo pacchetto non contiene ancora parole.');
    return;
  }
  // Prioritize: due first, then new, then learning, then mastered for refresher
  const now = Date.now();
  const sorted = [...words].sort((a, b) => {
    const pa = state.progress[a.id];
    const pb = state.progress[b.id];
    const score = (p) => {
      if (!p || p.lastReviewed === 0) return 1; // new
      if (p.due <= now) return 0;               // due!
      if (p.known || p.interval >= 21) return 3;
      return 2;
    };
    return score(pa) - score(pb);
  });

  const batch = sorted.slice(0, 15).map((w) => ({
    word: w,
    isNew: getCardStatus(state.progress[w.id]) === 'new'
  }));

  startSrsSession(batch, pack ? pack.title : 'Le mie parole');
}

function maybeAutoPlayFront() {
  if (!state.settings.autoAudio || !activeSession || activeSession.type !== 'srs' || activeSession.finished) return;
  const item = activeSession.queue[activeSession.index];
  if (item && item.dir === 'de-it') {
    speakWord(item.word);
  }
}

function renderSrsSession() {
  const s = activeSession;
  if (s.finished || s.index >= s.queue.length) {
    s.finished = true;
    mainEl.innerHTML = `
      <div class="session-wrap">
        <div class="card empty-state">
          <div class="empty-ico">🎉</div>
          <h1 class="page-title" style="margin-bottom:8px">Sessione completata!</h1>
          <p class="page-sub" style="margin-bottom:20px">
            Ottimo lavoro: hai ripassato <strong>${s.completed}</strong> carte${s.newDone ? ` (di cui <strong>${s.newDone}</strong> nuove)` : ''}.
          </p>
          <div class="row-wrap" style="justify-content:center">
            <button class="btn btn-primary" id="btn-done-home">Torna a Oggi</button>
            <button class="btn btn-secondary" id="btn-done-articles">🔵🔴🟢 Giro Der·Die·Das</button>
            <button class="btn btn-outline" id="btn-done-extra">➕ Altre 5 parole</button>
          </div>
        </div>
      </div>
    `;
    document.getElementById('btn-done-home').onclick = () => navigate('today');
    document.getElementById('btn-done-articles').onclick = () => startArticleSession('active');
    document.getElementById('btn-done-extra').onclick = () => startExtraNewSession(5);
    return;
  }

  const item = s.queue[s.index];
  const w = item.word;
  const prog = state.progress[w.id];
  const previews = previewRatings(prog);
  const pct = Math.round((s.index / s.queue.length) * 100);

  // Do not spoil noun gender before reveal in IT -> DE mode!
  const hideGenderColor = item.dir === 'it-de' && !s.revealed;
  const stripeCls = hideGenderColor ? '' : `stripe-${articleClass(w).replace('art-', '').replace('pos-', '')}`;
  const artCls = articleClass(w);

  const germanDisplayHtml = w.pos === 'nomen' && w.art
    ? `<span class="${artCls}">${escapeHtml(w.art)}</span> ${escapeHtml(w.de)}`
    : `<span class="${artCls}">${escapeHtml(w.de)}</span>`;

  const subMeta = w.pos === 'nomen'
    ? (w.pl === 'Sg.' ? 'Solo singolare (Sg.)' : w.pl === 'Pl.' ? 'Solo plurale (Pl.)' : `Plurale: die ${w.pl}`)
    : (w.forms ? w.forms : '');

  mainEl.innerHTML = `
    <div class="session-wrap">
      <div class="session-topbar">
        <button class="btn btn-secondary btn-sm" id="btn-exit-session">✕ Esci</button>
        <div class="session-progress-wrap">
          <div class="session-counter">
            <span>${escapeHtml(s.title)}</span>
            <span>${s.index + 1} / ${s.queue.length}</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill fill-learning" style="width:${pct}%"></div>
          </div>
        </div>
        <button class="btn btn-outline btn-sm" id="btn-mark-known" title="Segna come già padroneggiata">✓ Già so</button>
      </div>

      <article class="flashcard ${stripeCls}">
        <div class="card-meta-row">
          <div class="row-wrap" style="gap:6px">
            <span class="badge badge-neutral">${escapeHtml(w.level)}</span>
            <span class="badge ${hideGenderColor ? 'badge-neutral' : artCls}">${escapeHtml(posLabel(w.pos))}</span>
            ${w.gram ? `<span class="badge badge-warn">${escapeHtml(w.gram)}</span>` : ''}
          </div>
          ${item.isNew ? '<span class="badge badge-ok">Nuova</span>' : '<span class="badge badge-neutral">Ripasso</span>'}
        </div>

        <div class="card-center">
          ${item.dir === 'de-it' ? `
            <div class="card-prompt-dir">Tedesco → Italiano</div>
            <div class="card-word">${germanDisplayHtml}</div>
            ${subMeta ? `<div class="card-subinfo">${escapeHtml(subMeta)}</div>` : ''}
            <div class="audio-controls">
              <button class="audio-btn" id="btn-audio-norm">🔊 Ascolta</button>
              <button class="audio-btn" id="btn-audio-slow">🐢 Lento</button>
            </div>
          ` : `
            <div class="card-prompt-dir">Italiano → Tedesco</div>
            <div class="card-word">${escapeHtml(w.it)}</div>
            <div class="card-subinfo">Pensa alla parola tedesca${w.pos === 'nomen' ? ' + articolo (der/die/das)' : ''}</div>
          `}
        </div>

        ${s.revealed ? `
          <hr class="card-divider">
          <div class="card-answer">
            ${item.dir === 'de-it' ? `
              <div class="card-translation">${escapeHtml(w.it)}</div>
            ` : `
              <div class="card-word" style="font-size:clamp(1.5rem,4.5vw,2.1rem);margin-bottom:4px">${germanDisplayHtml}</div>
              ${subMeta ? `<div class="card-subinfo" style="margin-bottom:10px">${escapeHtml(subMeta)}</div>` : ''}
              <div class="audio-controls" style="margin-top:4px;margin-bottom:8px">
                <button class="audio-btn" id="btn-audio-norm">🔊 Ascolta</button>
                <button class="audio-btn" id="btn-audio-slow">🐢 Lento</button>
              </div>
            `}

            ${w.exDe ? `
              <div class="example-box">
                <div class="example-de-row">
                  <div class="example-de">${escapeHtml(w.exDe)}</div>
                  <button class="icon-btn" id="btn-audio-ex" title="Ascolta frase" style="flex-shrink:0;width:32px;height:32px">🔊</button>
                </div>
                <div class="example-it">${escapeHtml(w.exIt || '')}</div>
              </div>
            ` : ''}

            ${w.tip ? `<div class="tip-box">💡 ${escapeHtml(w.tip)}</div>` : ''}
          </div>
        ` : ''}
      </article>

      ${!s.revealed ? `
        <button class="btn btn-primary btn-lg" id="btn-reveal" style="width:100%">
          Mostra risposta
        </button>
        <div class="kbd-hint">Scorciatoie tastiera: Spazio = mostra · A = ascolta · S = lento</div>
      ` : `
        <div class="rating-grid">
          <button class="rate-btn r1" data-rate="1">
            <span>Ripeti</span>
            <span class="rate-time">${previews[1]}</span>
          </button>
          <button class="rate-btn r2" data-rate="2">
            <span>Difficile</span>
            <span class="rate-time">${previews[2]}</span>
          </button>
          <button class="rate-btn r3" data-rate="3">
            <span>Bene</span>
            <span class="rate-time">${previews[3]}</span>
          </button>
          <button class="rate-btn r4" data-rate="4">
            <span>Facile</span>
            <span class="rate-time">${previews[4]}</span>
          </button>
        </div>
        <div class="kbd-hint">Tasti 1 (Ripeti) · 2 (Difficile) · 3 (Bene) · 4 (Facile) · A (Audio)</div>
      `}
    </div>
  `;

  document.getElementById('btn-exit-session').onclick = () => {
    activeSession = null;
    render();
  };

  document.getElementById('btn-mark-known').onclick = () => {
    state.progress[w.id] = markAsKnown(state.progress[w.id]);
    const h = ensureTodayHistory(state);
    h.reviews += 1;
    saveState(state);
    showToast(`“${w.de}” segnata come già padroneggiata ✓`);
    s.completed += 1;
    s.index += 1;
    s.revealed = false;
    render();
    maybeAutoPlayFront();
  };

  document.getElementById('btn-audio-norm')?.addEventListener('click', () => speakWord(w, { slow: false }));
  document.getElementById('btn-audio-slow')?.addEventListener('click', () => speakWord(w, { slow: true }));
  document.getElementById('btn-audio-ex')?.addEventListener('click', () => speakGerman(w.exDe, { slow: false }));

  document.getElementById('btn-reveal')?.addEventListener('click', revealCurrentCard);

  mainEl.querySelectorAll('[data-rate]').forEach((btn) => {
    btn.addEventListener('click', () => rateCurrentCard(Number(btn.dataset.rate)));
  });
}

function revealCurrentCard() {
  if (!activeSession || activeSession.type !== 'srs' || activeSession.revealed) return;
  activeSession.revealed = true;
  render();
  const item = activeSession.queue[activeSession.index];
  if (state.settings.autoAudio && item && item.dir === 'it-de') {
    speakWord(item.word);
  }
}

function rateCurrentCard(rating) {
  if (!activeSession || activeSession.type !== 'srs' || !activeSession.revealed) return;
  const s = activeSession;
  const item = s.queue[s.index];
  const w = item.word;
  const wasNew = getCardStatus(state.progress[w.id]) === 'new';

  const updated = computeNextSchedule(state.progress[w.id], rating);
  delete updated.label;
  state.progress[w.id] = updated;

  const h = ensureTodayHistory(state);
  h.reviews += 1;
  if (wasNew && rating >= 2) {
    h.newLearned += 1;
    s.newDone += 1;
  }
  saveState(state);

  if (rating === 1) {
    // Re-insert this card a few cards later in the same session so user actually learns it!
    s.againCount += 1;
    const insertAt = Math.min(s.queue.length, s.index + 4);
    s.queue.splice(insertAt, 0, { ...item, isNew: false });
  } else {
    s.completed += 1;
  }

  s.index += 1;
  s.revealed = false;
  render();
  maybeAutoPlayFront();
}

// ==========================================================================
// View 2: ALLENA (Der/Die/Das, Multiple Choice Quiz, Active Typing)
// ==========================================================================

function getScopedWords(scope) {
  const all = getAllWords();
  if (scope === 'all') return all;
  if (scope === 'studied') {
    const studied = all.filter((w) => getCardStatus(state.progress[w.id]) !== 'new');
    return studied.length >= 8 ? studied : all.filter((w) => (state.settings.activeLevels || ['A1.2']).includes(w.level));
  }
  if (scope === 'active') {
    const lvls = new Set(state.settings.activeLevels || ['A1.2']);
    return all.filter((w) => lvls.has(w.level) || w.custom);
  }
  if (scope === 'custom') {
    return state.customWords || [];
  }
  if (PACK_MAP[scope]) {
    return all.filter((w) => w.pack === scope);
  }
  return all;
}

function renderTrainHub() {
  const scoped = getScopedWords(trainScope);
  const singularNouns = scoped.filter((w) => w.pos === 'nomen' && ['der', 'die', 'das'].includes(w.art));

  mainEl.innerHTML = `
    <div class="stack-lg">
      <div class="page-header">
        <div>
          <h1 class="page-title">Palestra Lessicale</h1>
          <p class="page-sub">Allenati attivamente su articoli, riconoscimento rapido e scrittura con umlaut.</p>
        </div>
      </div>

      <section class="card stack-md">
        <div class="form-label">Su quali parole vuoi allenarti?</div>
        <div class="row-wrap">
          <select id="train-scope-select" class="select-input" style="max-width:380px">
            <option value="active" ${trainScope === 'active' ? 'selected' : ''}>Livelli attivi (${(state.settings.activeLevels || ['A1.2']).join(', ')})</option>
            <option value="studied" ${trainScope === 'studied' ? 'selected' : ''}>Parole già iniziate / studiate</option>
            <option value="all" ${trainScope === 'all' ? 'selected' : ''}>Tutto il vocabolario (${getAllWords().length} parole)</option>
            <optgroup label="Singolo pacchetto">
              ${PACKS.map((p) => `<option value="${p.id}" ${trainScope === p.id ? 'selected' : ''}>[${p.level}] ${escapeHtml(p.title)}</option>`).join('')}
            </optgroup>
          </select>
          <span class="badge badge-neutral">${scoped.length} parole · ${singularNouns.length} sostantivi</span>
        </div>
      </section>

      <section class="grid-3">
        <div class="mode-card">
          <div class="mode-icon">🔵🔴🟢</div>
          <h2 class="mode-title">Der · Die · Das Sprint</h2>
          <p class="mode-desc">
            15 sostantivi rapidi con priorità agli articoli che sbagli di più. Feedback immediato con regole e plurali.
          </p>
          <button class="btn btn-primary" id="btn-mode-articles" ${singularNouns.length < 3 ? 'disabled' : ''}>
            Avvia Sprint Articoli
          </button>
        </div>

        <div class="mode-card">
          <div class="mode-icon">🎯</div>
          <h2 class="mode-title">Quiz Rapido (4 opzioni)</h2>
          <p class="mode-desc">
            Perfetto in metro o dal telefono con una mano: 12 domande a scelta multipla con pronuncia e frasi d’esempio.
          </p>
          <button class="btn btn-primary" id="btn-mode-quiz" ${scoped.length < 4 ? 'disabled' : ''}>
            Avvia Quiz Rapido
          </button>
        </div>

        <div class="mode-card">
          <div class="mode-icon">⌨️</div>
          <h2 class="mode-title">Scrittura Attiva</h2>
          <p class="mode-desc">
            Traduci dall’italiano al tedesco scrivendo parola e articolo. Include barra <strong>ä ö ü ß</strong> e accetta anche <code>ae/oe/ue/ss</code>.
          </p>
          <button class="btn btn-primary" id="btn-mode-typing" ${scoped.length < 1 ? 'disabled' : ''}>
            Avvia Scrittura (10)
          </button>
        </div>
      </section>
    </div>
  `;

  document.getElementById('train-scope-select').onchange = (e) => {
    trainScope = e.target.value;
    render();
  };
  document.getElementById('btn-mode-articles').onclick = () => startArticleSession(trainScope);
  document.getElementById('btn-mode-quiz').onclick = () => startQuizSession(trainScope);
  document.getElementById('btn-mode-typing').onclick = () => startTypingSession(trainScope);
}

// --- Mode A: Der / Die / Das Sprint ---

function startArticleSession(scope) {
  const pool = getScopedWords(scope).filter((w) => w.pos === 'nomen' && ['der', 'die', 'das'].includes(w.art));
  if (pool.length < 3) {
    showToast('Servono almeno 3 sostantivi singolari in questo ambito.');
    return;
  }
  // Prioritize nouns with previous article mistakes, then shuffle
  const trouble = shuffle(pool.filter((w) => (state.progress[w.id]?.articleMistakes || 0) > 0));
  const rest = shuffle(pool.filter((w) => !(state.progress[w.id]?.articleMistakes > 0)));
  const items = [...trouble.slice(0, 6), ...rest].slice(0, 15);

  activeSession = {
    type: 'articles',
    scope,
    items: shuffle(items),
    index: 0,
    correct: 0,
    combo: 0,
    bestCombo: 0,
    answered: null, // { choice, ok }
    mistakes: []
  };
  render();
}

function renderArticleSession() {
  const s = activeSession;
  if (s.index >= s.items.length) {
    const pct = Math.round((s.correct / s.items.length) * 100);
    mainEl.innerHTML = `
      <div class="session-wrap">
        <div class="card empty-state">
          <div class="empty-ico">${pct >= 80 ? '🏆' : '💪'}</div>
          <h1 class="page-title">Der · Die · Das: ${s.correct} / ${s.items.length} (${pct}%)</h1>
          <p class="page-sub" style="margin-bottom:16px">Combo migliore: <strong>${s.bestCombo}</strong> di fila.</p>
          ${s.mistakes.length ? `
            <div class="card" style="text-align:left;margin-bottom:18px;background:var(--bg-subtle)">
              <div class="form-label" style="margin-bottom:8px">Da fissare bene:</div>
              <div class="stack-md" style="gap:8px">
                ${s.mistakes.map((w) => `
                  <div class="row-wrap" style="justify-content:space-between">
                    <span><strong class="${articleClass(w)}">${w.art}</strong> <strong>${escapeHtml(w.de)}</strong> — ${escapeHtml(w.it)}</span>
                    <button class="icon-btn" data-speak-id="${w.id}" style="width:30px;height:30px">🔊</button>
                  </div>
                `).join('')}
              </div>
            </div>
          ` : ''}
          <div class="row-wrap" style="justify-content:center">
            <button class="btn btn-primary" id="btn-art-again">↻ Altro giro</button>
            <button class="btn btn-secondary" id="btn-art-exit">Torna alla palestra</button>
          </div>
        </div>
      </div>
    `;
    mainEl.querySelectorAll('[data-speak-id]').forEach((b) => {
      b.onclick = () => speakWord(getWordById(b.dataset.speakId));
    });
    document.getElementById('btn-art-again').onclick = () => startArticleSession(s.scope);
    document.getElementById('btn-art-exit').onclick = () => navigate('train');
    return;
  }

  const w = s.items[s.index];
  const pct = Math.round((s.index / s.items.length) * 100);

  mainEl.innerHTML = `
    <div class="session-wrap">
      <div class="session-topbar">
        <button class="btn btn-secondary btn-sm" id="btn-exit-art">✕ Esci</button>
        <div class="session-progress-wrap">
          <div class="session-counter">
            <span>Der · Die · Das · Combo 🔥 ${s.combo}</span>
            <span>${s.index + 1} / ${s.items.length}</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill fill-learning" style="width:${pct}%"></div>
          </div>
        </div>
      </div>

      <article class="flashcard ${s.answered ? `stripe-${w.art}` : ''}">
        <div class="card-meta-row">
          <span class="badge badge-neutral">${escapeHtml(w.level)}</span>
          <span class="badge badge-neutral">${escapeHtml(PACK_MAP[w.pack]?.title || 'Personale')}</span>
        </div>

        <div class="card-center">
          <div class="card-prompt-dir">Qual è l’articolo giusto?</div>
          <div class="card-word">
            ${s.answered ? `<span class="art-${w.art}">${w.art}</span> ` : `<span style="opacity:0.35">___</span> `}${escapeHtml(w.de)}
          </div>
          <div class="card-subinfo" style="font-size:1rem;margin-top:10px">${escapeHtml(w.it)}</div>
          ${s.answered ? `
            <div class="card-subinfo" style="margin-top:6px">Plurale: ${w.pl === 'Sg.' ? 'solo singolare' : `die ${escapeHtml(w.pl)}`}</div>
            <div class="audio-controls">
              <button class="audio-btn" id="btn-art-speak">🔊 Ascolta</button>
            </div>
          ` : ''}
        </div>

        ${s.answered ? `
          <div>
            <div class="feedback-banner ${s.answered.ok ? 'feedback-ok' : 'feedback-bad'}">
              ${s.answered.ok ? `Esatto! È ${w.art} ${w.de}.` : `Quasi! Non “${s.answered.choice}”, è ${w.art} ${w.de}.`}
            </div>
            ${w.tip ? `<div class="tip-box">💡 ${escapeHtml(w.tip)}</div>` : ''}
          </div>
        ` : ''}
      </article>

      ${!s.answered ? `
        <div class="article-btns">
          <button class="article-choice ch-der" data-art="der">der</button>
          <button class="article-choice ch-die" data-art="die">die</button>
          <button class="article-choice ch-das" data-art="das">das</button>
        </div>
        <div class="kbd-hint">Tasti 1 = der · 2 = die · 3 = das</div>
      ` : `
        <button class="btn btn-primary btn-lg" id="btn-art-next" style="width:100%">
          ${s.index + 1 === s.items.length ? 'Vedi risultato →' : 'Prossimo sostantivo →'}
        </button>
      `}
    </div>
  `;

  document.getElementById('btn-exit-art').onclick = () => navigate('train');
  document.getElementById('btn-art-speak')?.addEventListener('click', () => speakWord(w));
  document.getElementById('btn-art-next')?.addEventListener('click', () => {
    s.index += 1;
    s.answered = null;
    render();
  });

  mainEl.querySelectorAll('[data-art]').forEach((btn) => {
    btn.onclick = () => answerArticle(btn.dataset.art);
  });
}

function answerArticle(choice) {
  const s = activeSession;
  if (!s || s.type !== 'articles' || s.answered) return;
  const w = s.items[s.index];
  const ok = choice === w.art;
  s.answered = { choice, ok };

  const h = ensureTodayHistory(state);
  h.articleTotal = (h.articleTotal || 0) + 1;

  if (!state.progress[w.id]) {
    state.progress[w.id] = createCardProgress();
  }

  if (ok) {
    s.correct += 1;
    s.combo += 1;
    if (s.combo > s.bestCombo) s.bestCombo = s.combo;
    h.articleCorrect = (h.articleCorrect || 0) + 1;
    if (state.progress[w.id].articleMistakes > 0) {
      state.progress[w.id].articleMistakes -= 1;
    }
  } else {
    s.combo = 0;
    s.mistakes.push(w);
    state.progress[w.id].articleMistakes = (state.progress[w.id].articleMistakes || 0) + 1;
  }

  saveState(state);
  if (state.settings.autoAudio) speakWord(w);
  render();
}

// --- Mode B: Multiple Choice Quiz ---

function startQuizSession(scope) {
  const pool = getScopedWords(scope);
  if (pool.length < 4) {
    showToast('Servono almeno 4 parole in questo ambito.');
    return;
  }
  const all = getAllWords();
  const picked = shuffle(pool).slice(0, 12);
  const questions = picked.map((w) => {
    const dir = resolveCardDirection();
    // Distractors preferably same POS for realistic challenge
    const samePos = all.filter((x) => x.id !== w.id && x.pos === w.pos);
    const distractors = shuffle(samePos.length >= 3 ? samePos : all.filter((x) => x.id !== w.id)).slice(0, 3);
    const options = shuffle([w, ...distractors]);
    return { word: w, dir, options };
  });

  activeSession = {
    type: 'quiz',
    scope,
    questions,
    index: 0,
    correct: 0,
    pickedId: null,
    mistakes: []
  };
  render();
}

function renderQuizSession() {
  const s = activeSession;
  if (s.index >= s.questions.length) {
    const pct = Math.round((s.correct / s.questions.length) * 100);
    mainEl.innerHTML = `
      <div class="session-wrap">
        <div class="card empty-state">
          <div class="empty-ico">${pct >= 80 ? '🎯' : '📘'}</div>
          <h1 class="page-title">Quiz completato: ${s.correct} / ${s.questions.length} (${pct}%)</h1>
          <p class="page-sub" style="margin-bottom:18px">Ogni quiz rafforza il richiamo rapido delle parole.</p>
          <div class="row-wrap" style="justify-content:center">
            <button class="btn btn-primary" id="btn-q-again">↻ Nuovo Quiz</button>
            <button class="btn btn-secondary" id="btn-q-exit">Torna alla palestra</button>
          </div>
        </div>
      </div>
    `;
    document.getElementById('btn-q-again').onclick = () => startQuizSession(s.scope);
    document.getElementById('btn-q-exit').onclick = () => navigate('train');
    return;
  }

  const q = s.questions[s.index];
  const w = q.word;
  const answered = s.pickedId !== null;
  const pct = Math.round((s.index / s.questions.length) * 100);

  mainEl.innerHTML = `
    <div class="session-wrap">
      <div class="session-topbar">
        <button class="btn btn-secondary btn-sm" id="btn-exit-q">✕ Esci</button>
        <div class="session-progress-wrap">
          <div class="session-counter">
            <span>Quiz Rapido · Punti: ${s.correct}</span>
            <span>${s.index + 1} / ${s.questions.length}</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill fill-learning" style="width:${pct}%"></div>
          </div>
        </div>
      </div>

      <article class="flashcard" style="min-height:200px">
        <div class="card-meta-row">
          <span class="badge badge-neutral">${escapeHtml(w.level)}</span>
          <span class="badge badge-neutral">${escapeHtml(posLabel(w.pos))}</span>
        </div>
        <div class="card-center">
          <div class="card-prompt-dir">${q.dir === 'de-it' ? 'Scegli la traduzione italiana' : 'Scegli la parola tedesca'}</div>
          <div class="card-word">
            ${q.dir === 'de-it' ? escapeHtml(displayGerman(w)) : escapeHtml(w.it)}
          </div>
          ${q.dir === 'de-it' ? `
            <div class="audio-controls">
              <button class="audio-btn" id="btn-q-speak">🔊 Ascolta</button>
            </div>
          ` : ''}
        </div>
        ${answered && w.exDe ? `
          <div class="example-box">
            <div class="example-de">${escapeHtml(w.exDe)}</div>
            <div class="example-it">${escapeHtml(w.exIt || '')}</div>
          </div>
        ` : ''}
      </article>

      <div class="quiz-options">
        ${q.options.map((opt) => {
          let cls = '';
          if (answered) {
            if (opt.id === w.id) cls = 'is-correct';
            else if (opt.id === s.pickedId) cls = 'is-wrong';
          }
          const label = q.dir === 'de-it' ? opt.it : displayGerman(opt);
          return `
            <button class="quiz-opt ${cls}" data-opt="${opt.id}" ${answered ? 'disabled' : ''}>
              ${escapeHtml(label)}
            </button>
          `;
        }).join('')}
      </div>

      ${answered ? `
        <button class="btn btn-primary btn-lg" id="btn-q-next" style="width:100%">
          ${s.index + 1 === s.questions.length ? 'Vedi risultato →' : 'Prossima domanda →'}
        </button>
      ` : ''}
    </div>
  `;

  document.getElementById('btn-exit-q').onclick = () => navigate('train');
  document.getElementById('btn-q-speak')?.addEventListener('click', () => speakWord(w));
  document.getElementById('btn-q-next')?.addEventListener('click', () => {
    s.index += 1;
    s.pickedId = null;
    render();
  });

  mainEl.querySelectorAll('[data-opt]').forEach((btn) => {
    btn.onclick = () => {
      if (s.pickedId !== null) return;
      s.pickedId = btn.dataset.opt;
      const ok = s.pickedId === w.id;
      const h = ensureTodayHistory(state);
      h.quizTotal = (h.quizTotal || 0) + 1;
      if (ok) {
        s.correct += 1;
        h.quizCorrect = (h.quizCorrect || 0) + 1;
      } else {
        s.mistakes.push(w);
      }
      saveState(state);
      if (state.settings.autoAudio) speakWord(w);
      render();
    };
  });
}

// --- Mode C: Active Typing Mode (with Umlaut Bar) ---

function startTypingSession(scope) {
  const pool = getScopedWords(scope);
  if (!pool.length) {
    showToast('Nessuna parola disponibile.');
    return;
  }
  activeSession = {
    type: 'typing',
    scope,
    items: shuffle(pool).slice(0, 10),
    index: 0,
    correct: 0,
    result: null,
    userInput: ''
  };
  render();
}

function renderTypingSession() {
  const s = activeSession;
  if (s.index >= s.items.length) {
    const pct = Math.round((s.correct / s.items.length) * 100);
    mainEl.innerHTML = `
      <div class="session-wrap">
        <div class="card empty-state">
          <div class="empty-ico">⌨️</div>
          <h1 class="page-title">Scrittura completata: ${s.correct} / ${s.items.length} (${pct}%)</h1>
          <p class="page-sub" style="margin-bottom:18px">Scrivere le parole è il modo più rapido per fissarle nella memoria attiva!</p>
          <div class="row-wrap" style="justify-content:center">
            <button class="btn btn-primary" id="btn-t-again">↻ Altre 10 parole</button>
            <button class="btn btn-secondary" id="btn-t-exit">Torna alla palestra</button>
          </div>
        </div>
      </div>
    `;
    document.getElementById('btn-t-again').onclick = () => startTypingSession(s.scope);
    document.getElementById('btn-t-exit').onclick = () => navigate('train');
    return;
  }

  const w = s.items[s.index];
  const pct = Math.round((s.index / s.items.length) * 100);
  const answered = s.result !== null;

  // Mask target word inside example sentence as subtle context clue
  const maskedEx = w.exDe
    ? w.exDe.replace(new RegExp(w.de.split(' ')[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '_____')
    : '';

  mainEl.innerHTML = `
    <div class="session-wrap">
      <div class="session-topbar">
        <button class="btn btn-secondary btn-sm" id="btn-exit-t">✕ Esci</button>
        <div class="session-progress-wrap">
          <div class="session-counter">
            <span>Scrittura Attiva · Corrette: ${s.correct}</span>
            <span>${s.index + 1} / ${s.items.length}</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill fill-learning" style="width:${pct}%"></div>
          </div>
        </div>
      </div>

      <article class="flashcard ${answered ? `stripe-${articleClass(w).replace('art-', '').replace('pos-', '')}` : ''}" style="min-height:220px">
        <div class="card-meta-row">
          <span class="badge badge-neutral">${escapeHtml(w.level)}</span>
          <span class="badge badge-neutral">${escapeHtml(posLabel(w.pos))}</span>
        </div>

        <div class="card-center">
          <div class="card-prompt-dir">
            Scrivi in tedesco${w.pos === 'nomen' && ['der', 'die', 'das'].includes(w.art) ? ' (con articolo der/die/das)' : ''}
          </div>
          <div class="card-word">${escapeHtml(w.it)}</div>
          ${maskedEx && !answered ? `<div class="card-subinfo" style="margin-top:10px">Contesto: ${escapeHtml(maskedEx)}</div>` : ''}
        </div>

        ${answered ? `
          <div class="stack-md" style="gap:10px">
            <div class="feedback-banner ${s.result.ok ? (s.result.kind === 'perfect' ? 'feedback-ok' : 'feedback-warn') : 'feedback-bad'}">
              ${s.result.ok
                ? `✓ ${escapeHtml(s.result.note)}`
                : `✕ ${escapeHtml(s.result.note || `Risposta corretta: ${displayGerman(w)}`)}`
              }
            </div>
            <div class="card-center" style="padding:4px 0">
              <div style="font-size:1.35rem;font-weight:800">
                <span class="${articleClass(w)}">${escapeHtml(displayGerman(w))}</span>
              </div>
              ${w.forms ? `<div class="card-subinfo">${escapeHtml(w.forms)}</div>` : ''}
              ${w.pl && w.pl !== 'Sg.' && w.pl !== 'Pl.' ? `<div class="card-subinfo">Plurale: die ${escapeHtml(w.pl)}</div>` : ''}
              <div class="audio-controls" style="margin-top:8px">
                <button class="audio-btn" id="btn-t-speak">🔊 Ascolta</button>
              </div>
            </div>
            ${w.exDe ? `
              <div class="example-box">
                <div class="example-de">${escapeHtml(w.exDe)}</div>
                <div class="example-it">${escapeHtml(w.exIt || '')}</div>
              </div>
            ` : ''}
          </div>
        ` : `
          <form id="typing-form">
            <div class="type-input-wrap">
              <input
                type="text"
                id="typing-input"
                class="text-input"
                autocomplete="off"
                autocapitalize="off"
                autocorrect="off"
                spellcheck="false"
                placeholder="${w.pos === 'nomen' ? 'Es. der Tisch' : 'Scrivi in tedesco…'}"
                value="${escapeHtml(s.userInput)}"
              >
              <button type="submit" class="btn btn-primary">Verifica</button>
            </div>
            <div class="umlaut-bar">
              ${['ä', 'ö', 'ü', 'ß', 'Ä', 'Ö', 'Ü'].map((ch) => `
                <button type="button" class="umlaut-key" data-ch="${ch}">${ch}</button>
              `).join('')}
              <button type="button" class="umlaut-key" id="btn-t-skip" style="font-size:0.82rem;padding:0 12px">Non la so</button>
            </div>
          </form>
        `}
      </article>

      ${answered ? `
        <button class="btn btn-primary btn-lg" id="btn-t-next" style="width:100%">
          ${s.index + 1 === s.items.length ? 'Vedi risultato →' : 'Prossima parola →'}
        </button>
      ` : ''}
    </div>
  `;

  document.getElementById('btn-exit-t').onclick = () => navigate('train');
  document.getElementById('btn-t-speak')?.addEventListener('click', () => speakWord(w));

  const inputEl = document.getElementById('typing-input');
  if (inputEl && !answered) {
    inputEl.focus();
    mainEl.querySelectorAll('[data-ch]').forEach((btn) => {
      btn.onclick = () => {
        const start = inputEl.selectionStart ?? inputEl.value.length;
        const end = inputEl.selectionEnd ?? inputEl.value.length;
        const ch = btn.dataset.ch;
        inputEl.value = inputEl.value.slice(0, start) + ch + inputEl.value.slice(end);
        inputEl.focus();
        inputEl.setSelectionRange(start + ch.length, start + ch.length);
      };
    });
    document.getElementById('btn-t-skip').onclick = () => {
      s.result = { ok: false, kind: 'skip', note: `Risposta corretta: ${displayGerman(w)}` };
      const h = ensureTodayHistory(state);
      h.quizTotal = (h.quizTotal || 0) + 1;
      saveState(state);
      render();
    };
    document.getElementById('typing-form').onsubmit = (e) => {
      e.preventDefault();
      s.userInput = inputEl.value;
      const res = evaluateTypedAnswer(inputEl.value, w);
      if (res.kind === 'empty') return;
      s.result = res;
      const h = ensureTodayHistory(state);
      h.quizTotal = (h.quizTotal || 0) + 1;
      if (res.ok) {
        s.correct += 1;
        h.quizCorrect = (h.quizCorrect || 0) + 1;
      } else if (res.kind === 'wrong-article') {
        if (!state.progress[w.id]) state.progress[w.id] = createCardProgress();
        state.progress[w.id].articleMistakes = (state.progress[w.id].articleMistakes || 0) + 1;
      }
      saveState(state);
      if (state.settings.autoAudio) speakWord(w);
      render();
    };
  }

  document.getElementById('btn-t-next')?.addEventListener('click', () => {
    s.index += 1;
    s.result = null;
    s.userInput = '';
    render();
  });
}

// ==========================================================================
// View 3: PACCHETTI
// ==========================================================================

function getPackStats(packId) {
  const words = packId === 'custom'
    ? (state.customWords || [])
    : getAllWords().filter((w) => w.pack === packId);
  let mastered = 0;
  let learning = 0;
  for (const w of words) {
    const st = getCardStatus(state.progress[w.id]);
    if (st === 'mastered') mastered += 1;
    else if (st !== 'new') learning += 1;
  }
  return { total: words.length, mastered, learning, remaining: words.length - mastered - learning };
}

function renderPackCardHtml(pack) {
  const st = getPackStats(pack.id);
  const mPct = st.total ? Math.round((st.mastered / st.total) * 100) : 0;
  const lPct = st.total ? Math.round((st.learning / st.total) * 100) : 0;

  return `
    <div class="pack-card">
      <div class="pack-head">
        <div class="pack-ico">${pack.icon}</div>
        <div style="flex:1;min-width:0">
          <div class="row-wrap" style="justify-content:space-between;gap:6px">
            <h3 class="pack-title">${escapeHtml(pack.title)}</h3>
            <span class="badge badge-neutral">${escapeHtml(pack.level)}</span>
          </div>
          <p class="pack-sub">${escapeHtml(pack.subtitle)}</p>
        </div>
      </div>

      <div>
        <div class="pack-stats">
          <span>${st.mastered} padroneggiate · ${st.learning} in corso</span>
          <span>${st.total} parole</span>
        </div>
        <div class="progress-track" style="margin-top:5px">
          <div class="progress-fill fill-mastered" style="width:${mPct}%"></div>
          <div class="progress-fill fill-learning" style="width:${lPct}%"></div>
        </div>
      </div>

      <div class="pack-actions">
        <button class="btn btn-primary btn-sm" data-pack-study="${pack.id}">▶ Studia</button>
        <button class="btn btn-secondary btn-sm" data-pack-dict="${pack.id}">Lista</button>
        <button class="btn btn-outline btn-sm" data-pack-art="${pack.id}" title="Allenati su der/die/das di questo pacchetto">der/die/das</button>
        ${st.mastered < st.total ? `<button class="btn btn-outline btn-sm" data-pack-known="${pack.id}" title="Segna tutto questo pacchetto come già conosciuto">✓ Già so</button>` : ''}
      </div>
    </div>
  `;
}

function renderPacksView() {
  const customCount = (state.customWords || []).length;

  mainEl.innerHTML = `
    <div class="stack-lg">
      <div class="page-header">
        <div>
          <h1 class="page-title">Pacchetti Tematici (${PACKS.length})</h1>
          <p class="page-sub">${getAllWords().length} parole organizzate da A1.1 fino al ponte B1/B2. Segna “✓ Già so” sui pacchetti base che già conosci.</p>
        </div>
        <button class="btn btn-primary btn-sm" id="btn-add-word-packs">＋ Aggiungi parola</button>
      </div>

      ${customCount > 0 ? `
        <section class="level-section">
          <div class="level-heading">
            <h2 style="margin:0;font-size:1.12rem">✨ Le mie parole personalizzate</h2>
            <span class="badge badge-ok">${customCount} parole</span>
          </div>
          <div class="grid-2">
            ${renderPackCardHtml({
              id: 'custom',
              level: 'Custom',
              icon: '✍️',
              title: 'Le mie parole di classe',
              subtitle: 'Parole aggiunte manualmente da te durante il corso'
            })}
          </div>
        </section>
      ` : ''}

      ${LEVELS.map((lvl) => {
        const lvlPacks = PACKS.filter((p) => p.level === lvl.id);
        return `
          <section class="level-section">
            <div class="level-heading">
              <div>
                <h2 style="margin:0;font-size:1.15rem">${escapeHtml(lvl.name)}</h2>
                <p class="page-sub" style="margin-top:2px">${escapeHtml(lvl.description)}</p>
              </div>
              <span class="badge badge-neutral">${escapeHtml(lvl.badge)}</span>
            </div>
            <div class="grid-2">
              ${lvlPacks.map((p) => renderPackCardHtml(p)).join('')}
            </div>
          </section>
        `;
      }).join('')}
    </div>
  `;

  document.getElementById('btn-add-word-packs').onclick = openAddWordModal;
  bindPackCardActions();
}

function bindPackCardActions() {
  mainEl.querySelectorAll('[data-pack-study]').forEach((btn) => {
    btn.onclick = () => startPackStudy(btn.dataset.packStudy);
  });
  mainEl.querySelectorAll('[data-pack-art]').forEach((btn) => {
    btn.onclick = () => startArticleSession(btn.dataset.packArt);
  });
  mainEl.querySelectorAll('[data-pack-dict]').forEach((btn) => {
    btn.onclick = () => {
      dictFilters = { q: '', level: 'ALL', status: 'ALL', pack: btn.dataset.packDict };
      navigate('dictionary');
    };
  });
  mainEl.querySelectorAll('[data-pack-known]').forEach((btn) => {
    btn.onclick = () => {
      const pid = btn.dataset.packKnown;
      const words = pid === 'custom' ? (state.customWords || []) : getAllWords().filter((w) => w.pack === pid);
      const packName = PACK_MAP[pid]?.title || 'Le mie parole';
      if (!confirm(`Segnare tutte le ${words.length} parole di “${packName}” come già conosciute? (Potrai comunque ripassarle quando vuoi)`)) {
        return;
      }
      for (const w of words) {
        state.progress[w.id] = markAsKnown(state.progress[w.id]);
      }
      saveState(state);
      showToast(`Pacchetto “${packName}” segnato come conosciuto ✓`);
      render();
    };
  });
}

// ==========================================================================
// View 4: DIZIONARIO & PAROLE PERSONALIZZATE
// ==========================================================================

function getFilteredDictionaryWords() {
  const all = getAllWords();
  const q = dictFilters.q.trim().toLowerCase();

  return all.filter((w) => {
    if (dictFilters.level === 'CUSTOM' && !w.custom) return false;
    if (dictFilters.level !== 'ALL' && dictFilters.level !== 'CUSTOM' && w.level !== dictFilters.level) return false;
    if (dictFilters.pack !== 'ALL') {
      if (dictFilters.pack === 'custom' && !w.custom) return false;
      if (dictFilters.pack !== 'custom' && w.pack !== dictFilters.pack) return false;
    }
    const st = getCardStatus(state.progress[w.id]);
    if (dictFilters.status === 'trouble') {
      if (!(state.progress[w.id]?.articleMistakes > 0)) return false;
    } else if (dictFilters.status !== 'ALL' && st !== dictFilters.status) {
      return false;
    }
    if (q) {
      const hay = `${w.art || ''} ${w.de} ${w.pl || ''} ${w.forms || ''} ${w.it} ${w.exDe || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function updateDictionaryResults() {
  const filtered = getFilteredDictionaryWords();
  const shown = filtered.slice(0, 120);

  const countEl = document.getElementById('dict-count');
  if (countEl) countEl.textContent = String(filtered.length);

  const listEl = document.getElementById('dict-results');
  if (!listEl) return;

  listEl.innerHTML = `
    <div class="word-list">
      ${shown.length ? shown.map((w) => renderWordRowHtml(w)).join('') : `
        <div class="empty-state">
          <div class="empty-ico">🔍</div>
          <p class="page-sub">Nessuna parola trovata con questi filtri.</p>
        </div>
      `}
    </div>
    ${filtered.length > shown.length ? `
      <p class="page-sub" style="text-align:center;margin-top:12px">Mostrate le prime ${shown.length} di ${filtered.length} parole. Usa la ricerca per restringere.</p>
    ` : ''}
  `;

  listEl.querySelectorAll('[data-speak]').forEach((btn) => {
    btn.onclick = () => speakWord(getWordById(btn.dataset.speak));
  });
  listEl.querySelectorAll('[data-toggle-known]').forEach((btn) => {
    btn.onclick = () => {
      const id = btn.dataset.toggleKnown;
      const st = getCardStatus(state.progress[id]);
      if (st === 'mastered') {
        delete state.progress[id];
        showToast('Parola rimessa in coda di studio.');
      } else {
        state.progress[id] = markAsKnown(state.progress[id]);
        showToast('Segnata come già conosciuta ✓');
      }
      saveState(state);
      updateChrome();
      updateDictionaryResults();
    };
  });
  listEl.querySelectorAll('[data-del-custom]').forEach((btn) => {
    btn.onclick = () => {
      const id = btn.dataset.delCustom;
      if (!confirm('Eliminare questa parola personalizzata?')) return;
      state.customWords = state.customWords.filter((w) => w.id !== id);
      delete state.progress[id];
      saveState(state);
      showToast('Parola eliminata.');
      updateChrome();
      updateDictionaryResults();
    };
  });
}

function renderDictionaryView() {
  const initialCount = getFilteredDictionaryWords().length;

  mainEl.innerHTML = `
    <div class="stack-md">
      <div class="page-header">
        <div>
          <h1 class="page-title">Dizionario (<span id="dict-count">${initialCount}</span> parole)</h1>
          <p class="page-sub">Cerca in tedesco o italiano, ascolta la pronuncia o aggiungi parole dal tuo corso.</p>
        </div>
        <button class="btn btn-primary btn-sm" id="btn-add-word-dict">＋ Aggiungi parola</button>
      </div>

      <div class="search-bar">
        <input type="search" id="dict-search" class="text-input" placeholder="Cerca parola, articolo o traduzione…" value="${escapeHtml(dictFilters.q)}">
        <select id="dict-level" class="select-input">
          <option value="ALL" ${dictFilters.level === 'ALL' ? 'selected' : ''}>Tutti i livelli</option>
          ${LEVELS.map((l) => `<option value="${l.id}" ${dictFilters.level === l.id ? 'selected' : ''}>${l.id}</option>`).join('')}
          <option value="CUSTOM" ${dictFilters.level === 'CUSTOM' ? 'selected' : ''}>Solo mie parole</option>
        </select>
        <select id="dict-status" class="select-input">
          <option value="ALL" ${dictFilters.status === 'ALL' ? 'selected' : ''}>Tutti gli stati</option>
          <option value="new" ${dictFilters.status === 'new' ? 'selected' : ''}>Nuove</option>
          <option value="learning" ${dictFilters.status === 'learning' ? 'selected' : ''}>In studio</option>
          <option value="review" ${dictFilters.status === 'review' ? 'selected' : ''}>In consolidamento</option>
          <option value="mastered" ${dictFilters.status === 'mastered' ? 'selected' : ''}>Padroneggiate</option>
          <option value="trouble" ${dictFilters.status === 'trouble' ? 'selected' : ''}>Articoli da ripassare</option>
        </select>
      </div>

      ${dictFilters.pack !== 'ALL' ? `
        <div class="row-wrap">
          <span class="badge badge-warn">Pacchetto filtrato: ${escapeHtml(PACK_MAP[dictFilters.pack]?.title || 'Le mie parole')}</span>
          <button class="btn btn-outline btn-sm" id="btn-clear-pack-filter">✕ Rimuovi filtro pacchetto</button>
        </div>
      ` : ''}

      <div id="dict-results"></div>
    </div>
  `;

  document.getElementById('btn-add-word-dict').onclick = openAddWordModal;
  document.getElementById('dict-search').oninput = (e) => {
    dictFilters.q = e.target.value;
    updateDictionaryResults();
  };
  document.getElementById('dict-level').onchange = (e) => {
    dictFilters.level = e.target.value;
    updateDictionaryResults();
  };
  document.getElementById('dict-status').onchange = (e) => {
    dictFilters.status = e.target.value;
    updateDictionaryResults();
  };
  document.getElementById('btn-clear-pack-filter')?.addEventListener('click', () => {
    dictFilters.pack = 'ALL';
    renderDictionaryView();
  });

  updateDictionaryResults();
}

function renderWordRowHtml(w) {
  const st = getCardStatus(state.progress[w.id]);
  const artCls = articleClass(w);
  const statusBadge = st === 'mastered'
    ? '<span class="badge badge-ok">Nota ✓</span>'
    : st === 'new'
      ? '<span class="badge badge-neutral">Nuova</span>'
      : '<span class="badge badge-warn">In studio</span>';

  const meta = w.pos === 'nomen'
    ? (w.pl === 'Sg.' ? 'Sg.' : w.pl === 'Pl.' ? 'Pl.' : `Pl. die ${w.pl}`)
    : (w.forms || '');

  return `
    <div class="word-row">
      <div class="word-row-top">
        <div class="row-wrap" style="gap:8px">
          <span class="word-row-de">
            ${w.pos === 'nomen' && w.art
              ? `<span class="${artCls}">${escapeHtml(w.art)}</span> ${escapeHtml(w.de)}`
              : `<span class="${artCls}">${escapeHtml(w.de)}</span>`}
          </span>
          ${meta ? `<span class="word-row-meta">(${escapeHtml(meta)})</span>` : ''}
          ${w.gram ? `<span class="badge badge-warn">${escapeHtml(w.gram)}</span>` : ''}
        </div>
        <div class="row-wrap" style="gap:6px">
          <span class="badge badge-neutral">${escapeHtml(w.level)}</span>
          ${statusBadge}
          <button class="icon-btn" data-speak="${w.id}" title="Ascolta pronuncia" style="width:32px;height:32px">🔊</button>
          <button class="btn btn-outline btn-sm" data-toggle-known="${w.id}" style="padding:5px 9px">
            ${st === 'mastered' ? '↺ Ripassa' : '✓ Già so'}
          </button>
          ${w.custom ? `<button class="btn btn-danger btn-sm" data-del-custom="${w.id}" style="padding:5px 9px">🗑</button>` : ''}
        </div>
      </div>
      <div class="word-row-it">${escapeHtml(w.it)}</div>
      ${w.exDe ? `<div class="word-row-ex">“${escapeHtml(w.exDe)}” — ${escapeHtml(w.exIt || '')}</div>` : ''}
      ${w.tip ? `<div class="word-row-ex" style="color:var(--warn)">💡 ${escapeHtml(w.tip)}</div>` : ''}
    </div>
  `;
}

// ==========================================================================
// Modal: Add Custom Word
// ==========================================================================

function openAddWordModal() {
  openModal(`
    <div class="modal-header">
      <h2 class="modal-title">＋ Aggiungi una parola tua</h2>
      <button class="icon-btn" id="m-close" aria-label="Chiudi">✕</button>
    </div>
    <form id="custom-word-form">
      <div class="grid-2" style="gap:10px">
        <div class="form-group">
          <label class="form-label">Tipo</label>
          <select id="cw-pos" class="select-input">
            <option value="nomen">Sostantivo</option>
            <option value="verb">Verbo</option>
            <option value="adj">Aggettivo</option>
            <option value="expr">Espressione / Connettore</option>
          </select>
        </div>
        <div class="form-group" id="cw-art-wrap">
          <label class="form-label">Articolo</label>
          <select id="cw-art" class="select-input">
            <option value="der">der (maschile)</option>
            <option value="die">die (femminile)</option>
            <option value="das">das (neutro)</option>
            <option value="die (Pl.)">die (Pl.)</option>
          </select>
        </div>
      </div>

      <div class="form-group">
        <label class="form-label">Parola in tedesco *</label>
        <input type="text" id="cw-de" class="text-input" required placeholder="Es. Prüfung (senza articolo se sostantivo)">
        <div class="umlaut-bar" style="justify-content:flex-start;margin-top:6px">
          ${['ä', 'ö', 'ü', 'ß', 'Ä', 'Ö', 'Ü'].map((ch) => `<button type="button" class="umlaut-key" data-mch="${ch}">${ch}</button>`).join('')}
        </div>
      </div>

      <div class="form-group">
        <label class="form-label">Traduzione italiana *</label>
        <input type="text" id="cw-it" class="text-input" required placeholder="Es. esame">
      </div>

      <div class="grid-2" style="gap:10px">
        <div class="form-group">
          <label class="form-label" id="cw-extra-lbl">Plurale</label>
          <input type="text" id="cw-extra" class="text-input" placeholder="Es. Prüfungen">
        </div>
        <div class="form-group">
          <label class="form-label">Livello</label>
          <select id="cw-level" class="select-input">
            <option value="A1.2" selected>A1.2</option>
            <option value="A1.1">A1.1</option>
            <option value="A2.1">A2.1</option>
            <option value="A2.2">A2.2</option>
          </select>
        </div>
      </div>

      <div class="form-group">
        <label class="form-label">Frase d’esempio (opzionale)</label>
        <input type="text" id="cw-exde" class="text-input" placeholder="Es. Morgen habe ich eine Prüfung.">
      </div>

      <div class="form-group">
        <label class="form-label">Traduzione esempio / nota (opzionale)</label>
        <input type="text" id="cw-exit" class="text-input" placeholder="Es. Domani ho un esame.">
      </div>

      <div class="row-wrap" style="justify-content:flex-end;margin-top:14px">
        <button type="button" class="btn btn-secondary" id="m-cancel">Annulla</button>
        <button type="submit" class="btn btn-primary">Salva parola</button>
      </div>
    </form>
  `, (root) => {
    root.querySelector('#m-close').onclick = closeModal;
    root.querySelector('#m-cancel').onclick = closeModal;
    const posSel = root.querySelector('#cw-pos');
    const artWrap = root.querySelector('#cw-art-wrap');
    const extraLbl = root.querySelector('#cw-extra-lbl');
    const extraInp = root.querySelector('#cw-extra');
    const deInp = root.querySelector('#cw-de');

    posSel.onchange = () => {
      const p = posSel.value;
      artWrap.style.display = p === 'nomen' ? '' : 'none';
      if (p === 'nomen') {
        extraLbl.textContent = 'Plurale';
        extraInp.placeholder = 'Es. Prüfungen o Sg.';
      } else if (p === 'verb') {
        extraLbl.textContent = '3ª pers. · Perfekt';
        extraInp.placeholder = 'Es. geht · ist gegangen';
      } else {
        extraLbl.textContent = 'Nota grammaticale';
        extraInp.placeholder = 'Es. + Dativ / contrario';
      }
    };

    root.querySelectorAll('[data-mch]').forEach((b) => {
      b.onclick = () => {
        deInp.value += b.dataset.mch;
        deInp.focus();
      };
    });

    root.querySelector('#custom-word-form').onsubmit = (e) => {
      e.preventDefault();
      const pos = posSel.value;
      const de = deInp.value.trim();
      const it = root.querySelector('#cw-it').value.trim();
      if (!de || !it) return;

      const extra = extraInp.value.trim();
      const newWord = {
        id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        de,
        art: pos === 'nomen' ? root.querySelector('#cw-art').value : null,
        pl: pos === 'nomen' ? (extra || 'Sg.') : null,
        pos,
        forms: pos === 'verb' ? (extra || null) : null,
        gram: pos !== 'nomen' && pos !== 'verb' ? (extra || null) : null,
        it,
        exDe: root.querySelector('#cw-exde').value.trim(),
        exIt: root.querySelector('#cw-exit').value.trim(),
        tip: '',
        level: root.querySelector('#cw-level').value,
        pack: 'custom',
        custom: true
      };

      state.customWords.unshift(newWord);
      saveState(state);
      closeModal();
      showToast(`“${displayGerman(newWord)}” aggiunta alle tue parole!`);
      render();
    };
  });
}

// ==========================================================================
// View 5: PROGRESSO, GUIDA TEDESCO & SYNC
// ==========================================================================

function renderProgressView() {
  mainEl.innerHTML = `
    <div class="stack-lg">
      <div class="page-header">
        <div>
          <h1 class="page-title">Progresso, Guida &amp; Sync</h1>
          <p class="page-sub">Monitora il tuo percorso verso il B2, ripassa le regole d’oro e sincronizza tra i tuoi dispositivi.</p>
        </div>
        <div class="subtabs">
          <button class="subtab-btn ${progressSubtab === 'stats' ? 'active' : ''}" data-psub="stats">📊 Statistiche</button>
          <button class="subtab-btn ${progressSubtab === 'guide' ? 'active' : ''}" data-psub="guide">🧭 Guida Tedesco</button>
          <button class="subtab-btn ${progressSubtab === 'sync' ? 'active' : ''}" data-psub="sync">☁️ Sync &amp; Opzioni</button>
        </div>
      </div>

      <div id="progress-subview"></div>
    </div>
  `;

  mainEl.querySelectorAll('[data-psub]').forEach((btn) => {
    btn.onclick = () => {
      progressSubtab = btn.dataset.psub;
      renderProgressView();
    };
  });

  const host = document.getElementById('progress-subview');
  if (progressSubtab === 'stats') renderStatsSubtab(host);
  else if (progressSubtab === 'guide') renderGuideSubtab(host);
  else renderSyncSubtab(host);
}

function renderStatsSubtab(host) {
  const all = getAllWords();
  const streak = computeStreak(state.history);
  const dailyPace = Number(state.settings.dailyNewGoal || 10);
  const daysTo4000 = Math.round(3500 / Math.max(1, dailyPace));
  const monthsToB2 = Math.max(6, Math.round(daysTo4000 / 30));

  // Build last 28 days heatmap
  const cells = [];
  for (let i = 27; i >= 0; i -= 1) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const k = todayKey(d);
    const h = state.history[k];
    const total = (h?.reviews || 0) + (h?.articleTotal || 0) + (h?.quizTotal || 0);
    let cls = '';
    if (total >= 25) cls = 'hm-l3';
    else if (total >= 10) cls = 'hm-l2';
    else if (total >= 1) cls = 'hm-l1';
    cells.push(`<div class="hm-cell ${cls}" title="${k}: ${total} attività"></div>`);
  }

  // Trouble articles
  const troubleNouns = all
    .filter((w) => (state.progress[w.id]?.articleMistakes || 0) > 0)
    .sort((a, b) => (state.progress[b.id].articleMistakes || 0) - (state.progress[a.id].articleMistakes || 0))
    .slice(0, 10);

  host.innerHTML = `
    <div class="stack-lg">
      <div class="grid-2">
        <div class="card">
          <div class="row-wrap" style="justify-content:space-between">
            <h2 style="margin:0;font-size:1.05rem">Attività ultimi 28 giorni</h2>
            <span class="badge badge-warn">🔥 ${streak}g · Record: ${state.bestStreak || streak}g</span>
          </div>
          <div class="heatmap">${cells.join('')}</div>
          <p class="page-sub" style="margin-top:10px;font-size:0.82rem">
            Ogni quadratino colorato è un giorno in cui hai fatto almeno una sessione di ripasso o quiz.
          </p>
        </div>

        <div class="card">
          <h2 style="margin:0 0 8px;font-size:1.05rem">Proiezione verso il B2</h2>
          <p class="page-sub" style="margin-bottom:12px">
            Al tuo ritmo attuale di <strong>${dailyPace} parole nuove/giorno</strong>:
          </p>
          <ul class="guide-list">
            <li>Completamento di tutto WortWeg (${all.length} parole A1→A2.2): <strong>~${Math.max(1, Math.round(all.length / dailyPace / 30 * 10) / 10)} mesi</strong></li>
            <li>Quota lessicale B2 (~4.000 parole attive con costanza): <strong>~${monthsToB2} mesi</strong></li>
            <li>Tempo medio stimato al giorno: <strong>${Math.round(dailyPace * 0.8 + 4)} minuti</strong></li>
          </ul>
        </div>
      </div>

      <div class="card stack-md">
        <h2 style="margin:0;font-size:1.05rem">Avanzamento per livello</h2>
        ${LEVELS.map((lvl) => {
          const lw = all.filter((w) => w.level === lvl.id);
          const m = lw.filter((w) => getCardStatus(state.progress[w.id]) === 'mastered').length;
          const l = lw.filter((w) => {
            const st = getCardStatus(state.progress[w.id]);
            return st === 'learning' || st === 'review';
          }).length;
          const mp = lw.length ? Math.round((m / lw.length) * 100) : 0;
          const lp = lw.length ? Math.round((l / lw.length) * 100) : 0;
          return `
            <div>
              <div class="pack-stats" style="margin-bottom:5px">
                <strong style="color:var(--text)">${escapeHtml(lvl.name)}</strong>
                <span>${m} note · ${l} in corso · ${lw.length} tot.</span>
              </div>
              <div class="progress-track">
                <div class="progress-fill fill-mastered" style="width:${mp}%"></div>
                <div class="progress-fill fill-learning" style="width:${lp}%"></div>
              </div>
            </div>
          `;
        }).join('')}
      </div>

      <div class="card stack-md">
        <div class="row-wrap" style="justify-content:space-between">
          <h2 style="margin:0;font-size:1.05rem">Articoli su cui inciampi di più</h2>
          ${troubleNouns.length ? `<button class="btn btn-primary btn-sm" id="btn-fix-articles">Allenali ora</button>` : ''}
        </div>
        ${troubleNouns.length ? `
          <div class="word-list">
            ${troubleNouns.map((w) => `
              <div class="row-wrap" style="justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--border)">
                <span><strong class="${articleClass(w)}">${w.art}</strong> <strong>${escapeHtml(w.de)}</strong> — ${escapeHtml(w.it)}</span>
                <span class="badge badge-warn">${state.progress[w.id].articleMistakes} err.</span>
              </div>
            `).join('')}
          </div>
        ` : `<p class="page-sub">Nessun articolo critico registrato finora. Fai un giro di Der · Die · Das per scoprirli!</p>`}
      </div>
    </div>
  `;

  document.getElementById('btn-fix-articles')?.addEventListener('click', () => startArticleSession('all'));
}

function renderGuideSubtab(host) {
  host.innerHTML = `
    <div class="stack-lg">
      <section class="stack-md">
        <h2 style="margin:0;font-size:1.15rem">1. Trucchi per ricordare der · die · das</h2>
        <div class="grid-2">
          ${GRAMMAR_GUIDES.articles.map((g) => `
            <div class="card">
              <span class="badge art-${g.color}" style="margin-bottom:8px">${escapeHtml(g.art)}</span>
              <h3 style="margin:0 0 6px;font-size:1rem">${escapeHtml(g.title)}</h3>
              <ul class="guide-list">
                ${g.rules.map((r) => `<li>${escapeHtml(r)}</li>`).join('')}
              </ul>
            </div>
          `).join('')}
        </div>
      </section>

      <section class="stack-md">
        <h2 style="margin:0;font-size:1.15rem">2. Perfekt: haben o sein?</h2>
        <div class="grid-2">
          ${GRAMMAR_GUIDES.perfekt.map((g) => `
            <div class="card">
              <h3 style="margin:0 0 6px;font-size:1rem">${escapeHtml(g.title)}</h3>
              <ul class="guide-list">
                ${g.items.map((r) => `<li>${escapeHtml(r)}</li>`).join('')}
              </ul>
            </div>
          `).join('')}
        </div>
      </section>

      <section class="card stack-md">
        <h2 style="margin:0;font-size:1.1rem">3. I 10 Verbi + Dativ da sapere a memoria (A1.2)</h2>
        <div class="table-scroll">
          <table class="clean-table">
            <thead>
              <tr><th>Verbo</th><th>Forme</th><th>Significato</th><th>Esempio</th></tr>
            </thead>
            <tbody>
              ${GRAMMAR_GUIDES.dativVerbs.map((v) => `
                <tr>
                  <td><strong class="pos-verb">${escapeHtml(v.verb)}</strong></td>
                  <td style="font-family:var(--font-mono);font-size:0.82rem">${escapeHtml(v.forms)}</td>
                  <td>${escapeHtml(v.it)}</td>
                  <td>${escapeHtml(v.ex)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </section>

      <section class="card stack-md">
        <h2 style="margin:0;font-size:1.1rem">4. Falsi amici Italia ↔ Germania</h2>
        <div class="table-scroll">
          <table class="clean-table">
            <thead>
              <tr><th>Tedesco</th><th>NON significa</th><th>Significa davvero</th></tr>
            </thead>
            <tbody>
              ${GRAMMAR_GUIDES.falseFriends.map((f) => `
                <tr>
                  <td><strong>${escapeHtml(f.de)}</strong></td>
                  <td style="color:var(--bad)">${escapeHtml(f.wrong)}</td>
                  <td style="color:var(--ok)"><strong>${escapeHtml(f.right)}</strong></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </section>

      <section class="card stack-md">
        <h2 style="margin:0;font-size:1.1rem">5. Roadmap realistica A1 → B2 (24 mesi)</h2>
        <div class="table-scroll">
          <table class="clean-table">
            <thead>
              <tr><th>Tappa</th><th>Lessico</th><th>Orizzonte</th><th>Focus</th></tr>
            </thead>
            <tbody>
              ${GRAMMAR_GUIDES.roadmap.map((r) => `
                <tr>
                  <td><strong>${escapeHtml(r.stage)}</strong></td>
                  <td style="font-family:var(--font-mono)">${escapeHtml(r.words)}</td>
                  <td>${escapeHtml(r.months)}</td>
                  <td>${escapeHtml(r.desc)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  `;
}

function renderSyncSubtab(host) {
  host.innerHTML = `
    <div class="stack-lg">
      <section class="card stack-md">
        <h2 style="margin:0;font-size:1.08rem">Preferenze App</h2>
        <div class="row-wrap" style="justify-content:space-between">
          <div>
            <strong>Pronuncia automatica flashcard</strong>
            <div class="page-sub" style="margin:0;font-size:0.84rem">Legge automaticamente la parola tedesca quando compare.</div>
          </div>
          <button class="chip ${state.settings.autoAudio ? 'active' : ''}" id="btn-toggle-autoaudio">
            ${state.settings.autoAudio ? 'Attiva ✓' : 'Disattiva'}
          </button>
        </div>

        <div class="row-wrap" style="justify-content:space-between">
          <div>
            <strong>Tema interfaccia</strong>
            <div class="page-sub" style="margin:0;font-size:0.84rem">Chiaro, scuro o automatico di sistema.</div>
          </div>
          <div class="chip-row">
            ${['auto', 'light', 'dark'].map((t) => `
              <button class="chip ${state.settings.theme === t ? 'active' : ''}" data-theme-pref="${t}">
                ${t === 'auto' ? 'Auto' : t === 'light' ? '☀️ Chiaro' : '🌙 Scuro'}
              </button>
            `).join('')}
          </div>
        </div>
      </section>

      <section class="card stack-md">
        <h2 style="margin:0;font-size:1.08rem">📲 Sincronizza tra Telefono, Tablet e PC</h2>
        <p class="page-sub" style="margin:0">
          WortWeg salva tutto in locale sul dispositivo (funziona anche offline in aereo o metro, senza login!).
          Per trasferire progressi e parole aggiunte su un altro dispositivo, copia il codice di sync o esporta il file JSON.
        </p>

        <div class="row-wrap">
          <button class="btn btn-primary btn-sm" id="btn-copy-sync">📋 Copia codice Sync</button>
          <button class="btn btn-secondary btn-sm" id="btn-download-json">⬇️ Scarica backup .json</button>
          <label class="btn btn-outline btn-sm" style="cursor:pointer">
            ⬆️ Carica file .json
            <input type="file" id="input-import-file" accept=".json,application/json" hidden>
          </label>
        </div>

        <div class="form-group" style="margin-bottom:0">
          <label class="form-label">Incolla qui un codice Sync (o JSON) ricevuto da un altro dispositivo</label>
          <textarea id="sync-paste-box" class="textarea-input" rows="3" placeholder="WW1:eyJ2Ijox…"></textarea>
        </div>
        <div>
          <button class="btn btn-secondary btn-sm" id="btn-apply-sync">Importa codice Sync</button>
        </div>
      </section>

      <section class="card stack-md">
        <h2 style="margin:0;font-size:1.08rem">📱 Installala come App su Telefono &amp; Tablet</h2>
        <ul class="guide-list">
          <li><strong>iPhone / iPad (Safari):</strong> tocca il pulsante <em>Condividi</em> (quadrato con freccia in su) → <em>Aggiungi alla schermata Home</em>.</li>
          <li><strong>Android (Chrome):</strong> tocca i tre puntini in alto a destra → <em>Installa app</em> o <em>Aggiungi a schermata Home</em>.</li>
          <li><strong>Computer (Chrome / Edge):</strong> clicca l’icona di installazione nella barra degli indirizzi. Funziona anche offline!</li>
        </ul>
      </section>

      <section class="card stack-md">
        <h2 style="margin:0;font-size:1.05rem;color:var(--bad)">Zona Reset</h2>
        <p class="page-sub" style="margin:0">Cancella i progressi locali e riparti da zero (consigliato fare prima un backup JSON).</p>
        <div>
          <button class="btn btn-danger btn-sm" id="btn-reset-all">🗑 Azzera tutti i progressi</button>
        </div>
      </section>
    </div>
  `;

  document.getElementById('btn-toggle-autoaudio').onclick = () => {
    state.settings.autoAudio = !state.settings.autoAudio;
    saveState(state);
    renderSyncSubtab(host);
  };

  host.querySelectorAll('[data-theme-pref]').forEach((b) => {
    b.onclick = () => {
      state.settings.theme = b.dataset.themePref;
      saveState(state);
      applyTheme();
      renderSyncSubtab(host);
    };
  });

  document.getElementById('btn-copy-sync').onclick = async () => {
    const code = exportSyncCode(state);
    try {
      await navigator.clipboard.writeText(code);
      showToast('Codice Sync copiato negli appunti! 📋');
    } catch {
      document.getElementById('sync-paste-box').value = code;
      showToast('Codice inserito nella casella qui sotto: selezionalo e copialo.');
    }
  };

  document.getElementById('btn-download-json').onclick = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `wortweg-backup-${todayKey()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup JSON scaricato!');
  };

  document.getElementById('input-import-file').onchange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        state = importSyncCode(String(reader.result || ''));
        saveState(state);
        applyTheme();
        showToast('Backup importato con successo! 🎉');
        render();
      } catch (err) {
        showToast(`Errore importazione: ${err.message}`);
      }
    };
    reader.readAsText(file);
  };

  document.getElementById('btn-apply-sync').onclick = () => {
    const raw = document.getElementById('sync-paste-box').value;
    try {
      state = importSyncCode(raw);
      saveState(state);
      applyTheme();
      showToast('Progressi sincronizzati con successo! 🎉');
      render();
    } catch (err) {
      showToast(`Errore: ${err.message}`);
    }
  };

  document.getElementById('btn-reset-all').onclick = () => {
    if (!confirm('Sei sicuro di voler cancellare TUTTI i progressi e le parole aggiunte su questo dispositivo?')) return;
    state = createInitialState();
    saveState(state);
    applyTheme();
    showToast('Progressi azzerati.');
    render();
  };
}

// ==========================================================================
// Keyboard Shortcuts (Desktop ergonomics)
// ==========================================================================

function handleGlobalKeydown(e) {
  if (!modalRoot.hidden) {
    if (e.key === 'Escape') closeModal();
    return;
  }
  const tag = (e.target?.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

  if (!activeSession) return;

  if (activeSession.type === 'srs' && !activeSession.finished) {
    const item = activeSession.queue[activeSession.index];
    if (e.code === 'Space' || e.key === 'Enter') {
      e.preventDefault();
      if (!activeSession.revealed) revealCurrentCard();
    } else if (activeSession.revealed && ['1', '2', '3', '4'].includes(e.key)) {
      rateCurrentCard(Number(e.key));
    } else if (e.key.toLowerCase() === 'a' && item) {
      speakWord(item.word, { slow: false });
    } else if (e.key.toLowerCase() === 's' && item) {
      speakWord(item.word, { slow: true });
    }
  } else if (activeSession.type === 'articles' && activeSession.index < activeSession.items.length) {
    if (!activeSession.answered) {
      if (e.key === '1') answerArticle('der');
      else if (e.key === '2') answerArticle('die');
      else if (e.key === '3') answerArticle('das');
    } else if (e.code === 'Space' || e.key === 'Enter') {
      e.preventDefault();
      activeSession.index += 1;
      activeSession.answered = null;
      render();
    }
  } else if (activeSession.type === 'typing' && activeSession.result && (e.key === 'Enter' || e.code === 'Space')) {
    e.preventDefault();
    activeSession.index += 1;
    activeSession.result = null;
    activeSession.userInput = '';
    render();
  }
}

// ==========================================================================
// Bootstrap
// ==========================================================================

function init() {
  applyTheme();
  initAudio();
  registerServiceWorker();

  document.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.tab));
  });

  document.getElementById('theme-toggle-desktop')?.addEventListener('click', toggleTheme);
  document.getElementById('theme-toggle-mobile')?.addEventListener('click', toggleTheme);
  document.addEventListener('keydown', handleGlobalKeydown);

  if (window.matchMedia) {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
  }

  render();
}

init();
