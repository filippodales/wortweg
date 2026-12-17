import {
  computeStats,
  loadState,
  pickNextCard,
  recordAnswer,
  saveState,
  unpackWord
} from './engine.js';
import { initAudio, speakWord } from './audio.js';

const appEl = document.getElementById('app');

let words = [];
let state = loadState();
let started = false;
let current = null;       // { word, dir, reason }
let revealed = false;
let pendingMiss = false;  // If user pressed "Non la so" before flipping, show answer first then advance on next tap
let animatingOut = false;

const SPEAKER_SVG = `
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
    <path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
    <path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path>
  </svg>
`;

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function artClass(art) {
  if (art === 'der') return 'art-der';
  if (art === 'die') return 'art-die';
  if (art === 'das') return 'art-das';
  if (art) return 'art-pl';
  return '';
}

function formatGermanHtml(word) {
  if (word.pos === 'n' && word.art) {
    return `<span class="${artClass(word.art)}">${esc(word.art)}</span> ${esc(word.w)}`;
  }
  return esc(word.w);
}

function formatPct(num) {
  return num.toFixed(1).replace('.', ',') + '%';
}

// ==========================================================================
// Rendering
// ==========================================================================

function renderLanding(loading = false) {
  const hasProgress = state.step > 0 && words.length > 0;
  let subLine = '4.000 parole · 95% del tedesco parlato';
  if (hasProgress) {
    const st = computeStats(words, state);
    subLine = `Copertura ${formatPct(st.coveragePct)} · ${st.knownCount} / ${st.total} parole`;
  }

  appEl.innerHTML = `
    <main class="landing">
      <img src="./assets/icon.svg" alt="" class="landing-logo" width="68" height="68">
      <div class="landing-copy">
        <h1 class="landing-title">WortWeg</h1>
        <p class="landing-sub">${esc(subLine)}</p>
      </div>
      <button class="start-btn" id="btn-start" ${loading ? 'disabled' : ''}>
        ${loading ? 'Caricamento…' : (hasProgress ? 'Continua' : 'Inizia')}
      </button>
    </main>
  `;

  if (!loading) {
    document.getElementById('btn-start').onclick = startFlow;
  }
}

function renderFlow() {
  if (!current) {
    current = pickNextCard(words, state);
  }
  const { word, dir } = current;
  const stats = computeStats(words, state);
  const barPct = Math.min(100, (stats.coveragePct / 95.3) * 100);
  const isDeFirst = dir === 'de-it';

  // For verbs: big Infinitiv + smaller 3 forms underneath right away on German side.
  // For pronouns: big word + case forms underneath.
  // For nouns: colored article + big noun; plural appears neatly upon reveal.
  const showSubOnFront = isDeFirst && word.sub && word.pos !== 'n';

  let footHint = '';
  if (pendingMiss) {
    footHint = 'tocca o scorri per continuare';
  } else if (!revealed && state.step < 3) {
    footHint = 'tocca la carta · scorri a destra o sinistra';
  }

  appEl.innerHTML = `
    <div class="top-progress" aria-hidden="true">
      <div class="top-progress-fill" style="width:${barPct.toFixed(2)}%"></div>
    </div>

    <header class="topbar">
      <button class="brand-btn" id="btn-home" aria-label="Torna all'inizio">
        <img src="./assets/icon.svg" alt="" width="22" height="22">
        <span>WortWeg</span>
      </button>
      <div class="coverage-stat" title="Probabilità stimata che una parola parlata sia nel tuo lessico">
        <span class="coverage-num">${formatPct(stats.coveragePct)}</span>
        <span>· ${stats.knownCount}</span>
      </div>
    </header>

    <main class="stage">
      <div class="deck-wrap">
        <div class="card-ghost" id="card-ghost"></div>
        <article class="word-card" id="word-card">
          <div class="swipe-stamp stamp-yes" id="stamp-yes">La so</div>
          <div class="swipe-stamp stamp-no" id="stamp-no">Ripassa</div>

          <div class="card-head">
            <span class="rank-tag">#${word.r}</span>
          </div>

          <div class="card-body">
            ${isDeFirst ? `
              <div class="word-main">${formatGermanHtml(word)}</div>
              ${showSubOnFront ? `<div class="word-forms">${esc(word.sub)}</div>` : ''}
            ` : `
              <div class="word-main">${esc(word.it)}</div>
            `}

            ${revealed ? `
              <div class="reveal-block">
                ${isDeFirst ? `
                  <div class="reveal-it">${esc(word.it)}</div>
                  ${word.pos === 'n' && word.sub ? `<div class="reveal-sub">${esc(word.sub)}</div>` : ''}
                ` : `
                  <div class="reveal-de">${formatGermanHtml(word)}</div>
                  ${word.sub ? `<div class="reveal-sub">${esc(word.sub)}</div>` : ''}
                `}
              </div>
            ` : ''}
          </div>

          <div class="card-foot">${esc(footHint)}</div>
        </article>
      </div>
    </main>

    <footer class="controls">
      <button class="act-btn act-no" id="btn-no">
        <span>✕</span>
        <span>${pendingMiss ? 'Avanti' : 'Non la so'}</span>
      </button>
      <button class="act-mid" id="btn-mid-audio" aria-label="Pronuncia tedesca" ${(!isDeFirst && !revealed) ? 'disabled style="opacity:0.35;cursor:default"' : ''}>
        ${SPEAKER_SVG}
      </button>
      <button class="act-btn act-yes" id="btn-yes" ${pendingMiss ? 'disabled style="opacity:0.4;cursor:default"' : ''}>
        <span>✓</span>
        <span>La so</span>
      </button>
    </footer>
    <div class="kbd-whisper">Spazio rivela · ← non la so · → la so · ↑ ascolta</div>
  `;

  bindFlowEvents();
}

// ==========================================================================
// Flow Logic & Horizontal Swipe Physics
// ==========================================================================

function startFlow() {
  if (!words.length) return;
  started = true;
  current = pickNextCard(words, state);
  revealed = false;
  pendingMiss = false;
  renderFlow();
}

function revealCard() {
  if (revealed || animatingOut) return;
  revealed = true;
  renderFlow();
}

function commitDecision(knew, swipeDir = null) {
  if (animatingOut || !current) return;

  // If user clicked "Non la so" button before seeing the translation, show it first so they actually learn it!
  if (!knew && !revealed && swipeDir === null) {
    revealed = true;
    pendingMiss = true;
    renderFlow();
    return;
  }

  animatingOut = true;
  const cardEl = document.getElementById('word-card');
  const ghostEl = document.getElementById('card-ghost');
  const direction = knew ? 1 : -1;

  if (cardEl) {
    cardEl.classList.add('animating');
    const exitX = direction * Math.max(window.innerWidth * 0.85, 420);
    cardEl.style.transform = `translate3d(${exitX}px, 16px, 0) rotate(${direction * 14}deg)`;
    cardEl.style.opacity = '0';
  }
  if (ghostEl) {
    ghostEl.style.transform = 'scale(1) translateY(0)';
    ghostEl.style.opacity = '0.9';
  }

  const instant = knew && !revealed;
  recordAnswer(state, current.word, knew, { instant, reason: current.reason });
  saveState(state);

  setTimeout(() => {
    current = pickNextCard(words, state);
    revealed = false;
    pendingMiss = false;
    animatingOut = false;
    renderFlow();
  }, 230);
}

function bindFlowEvents() {
  document.getElementById('btn-home').onclick = () => {
    started = false;
    renderLanding(false);
  };

  const playCurrent = (e) => {
    if (e) e.stopPropagation();
    if (current) speakWord(current.word);
  };

  document.getElementById('btn-card-audio')?.addEventListener('click', playCurrent);
  document.getElementById('btn-mid-audio')?.addEventListener('click', playCurrent);

  document.getElementById('btn-no').onclick = () => {
    if (pendingMiss) {
      commitDecision(false, 'left');
    } else {
      commitDecision(false, null);
    }
  };

  document.getElementById('btn-yes').onclick = () => {
    if (pendingMiss) {
      // User already missed this card; advancing still records miss honestly
      commitDecision(false, 'left');
    } else {
      commitDecision(true, 'right');
    }
  };

  const cardEl = document.getElementById('word-card');
  const ghostEl = document.getElementById('card-ghost');
  const stampYes = document.getElementById('stamp-yes');
  const stampNo = document.getElementById('stamp-no');

  if (!cardEl) return;

  let dragging = false;
  let startX = 0;
  let startY = 0;
  let startTime = 0;
  let dx = 0;
  let dy = 0;

  cardEl.addEventListener('pointerdown', (e) => {
    if (animatingOut) return;
    if (e.target.closest('button')) return;
    dragging = true;
    startX = e.clientX;
    startY = e.clientY;
    startTime = Date.now();
    dx = 0;
    dy = 0;
    cardEl.classList.remove('animating');
    cardEl.setPointerCapture(e.pointerId);
  });

  cardEl.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    dx = e.clientX - startX;
    dy = e.clientY - startY;

    const rot = dx * 0.045;
    cardEl.style.transform = `translate3d(${dx}px, ${dy * 0.14}px, 0) rotate(${rot}deg)`;

    const progress = Math.min(1, Math.abs(dx) / 110);
    if (ghostEl) {
      const s = 0.94 + progress * 0.05;
      const y = 14 - progress * 10;
      ghostEl.style.transform = `scale(${s}) translateY(${y}px)`;
      ghostEl.style.opacity = String(0.45 + progress * 0.35);
    }

    if (dx > 12) {
      stampYes.style.opacity = String(progress);
      stampNo.style.opacity = '0';
    } else if (dx < -12) {
      stampNo.style.opacity = String(progress);
      stampYes.style.opacity = '0';
    } else {
      stampYes.style.opacity = '0';
      stampNo.style.opacity = '0';
    }
  });

  const finishDrag = (e) => {
    if (!dragging) return;
    dragging = false;
    try { cardEl.releasePointerCapture(e.pointerId); } catch {}

    const dt = Math.max(1, Date.now() - startTime);
    const velocity = Math.abs(dx) / dt; // px/ms

    // Tap (no drag) -> reveal translation or advance after pendingMiss
    if (Math.abs(dx) < 10 && Math.abs(dy) < 10) {
      if (pendingMiss) {
        commitDecision(false, 'left');
      } else {
        revealCard();
      }
      return;
    }

    // Horizontal swipe threshold (distance or brisk flick)
    if (Math.abs(dx) >= 88 || (Math.abs(dx) >= 42 && velocity > 0.45)) {
      const swipedRight = dx > 0;
      commitDecision(pendingMiss ? false : swipedRight, swipedRight ? 'right' : 'left');
      return;
    }

    // Snap cleanly back to center
    cardEl.classList.add('animating');
    cardEl.style.transform = 'translate3d(0, 0, 0) rotate(0deg)';
    stampYes.style.opacity = '0';
    stampNo.style.opacity = '0';
    if (ghostEl) {
      ghostEl.style.transform = 'scale(0.94) translateY(14px)';
      ghostEl.style.opacity = '0.45';
    }
  };

  cardEl.addEventListener('pointerup', finishDrag);
  cardEl.addEventListener('pointercancel', finishDrag);
}

// ==========================================================================
// Keyboard Controls (Desktop)
// ==========================================================================

document.addEventListener('keydown', (e) => {
  if (!started) {
    if ((e.key === 'Enter' || e.code === 'Space') && words.length) {
      e.preventDefault();
      startFlow();
    }
    return;
  }

  if (e.code === 'Space' || e.key === 'Enter') {
    e.preventDefault();
    if (pendingMiss) commitDecision(false, 'left');
    else revealCard();
  } else if (e.key === 'ArrowRight') {
    e.preventDefault();
    if (pendingMiss) commitDecision(false, 'left');
    else commitDecision(true, 'right');
  } else if (e.key === 'ArrowLeft') {
    e.preventDefault();
    commitDecision(false, pendingMiss ? 'left' : null);
  } else if (e.key === 'ArrowUp' || e.key.toLowerCase() === 'a') {
    e.preventDefault();
    if (current) speakWord(current.word);
  }
});

// ==========================================================================
// Bootstrap
// ==========================================================================

async function bootstrap() {
  initAudio();

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  renderLanding(true);

  try {
    const res = await fetch('./data/words.json');
    const raw = await res.json();
    words = raw.map(unpackWord);
    renderLanding(false);
  } catch (err) {
    appEl.innerHTML = `
      <main class="landing">
        <h1 class="landing-title">WortWeg</h1>
        <p class="landing-sub">Impossibile caricare il lessico. Ricarica la pagina.</p>
      </main>
    `;
    console.error('WortWeg load error:', err);
  }
}

bootstrap();
