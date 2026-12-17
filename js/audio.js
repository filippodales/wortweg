/**
 * German Text-to-Speech helper using Web Speech API (de-DE).
 * Automatically chooses the cleanest available German voice on desktop, iOS, and Android.
 */

let cachedVoice = null;

function pickGermanVoice() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  if (!voices.length) return null;

  const deVoices = voices.filter((v) => /^de(-|_|$)/i.test(v.lang));
  if (!deVoices.length) return null;

  // Prefer natural/local high-quality German voices
  const preferredMatchers = [
    /google deutsch/i,
    /anna/i,
    /katja/i,
    /conrad/i,
    /amala/i,
    /hedda/i,
    /stefan/i,
    /markus/i,
    /petra/i,
    /de-de/i
  ];
  for (const rx of preferredMatchers) {
    const found = deVoices.find((v) => rx.test(v.name) || rx.test(v.lang));
    if (found) return found;
  }
  return deVoices[0];
}

export function initAudio() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  const load = () => {
    cachedVoice = pickGermanVoice();
  };
  load();
  window.speechSynthesis.onvoiceschanged = load;
}

export function isAudioSupported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function speakGerman(text, { slow = false } = {}) {
  if (!isAudioSupported() || !text) return false;
  try {
    window.speechSynthesis.cancel();
    // Clean parenthetical hints or slash annotations for smoother pronunciation
    const cleanText = String(text)
      .replace(/\(\+[^)]+\)/g, '')
      .replace(/\bPl\.\b/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    const utter = new SpeechSynthesisUtterance(cleanText);
    utter.lang = 'de-DE';
    utter.rate = slow ? 0.72 : 0.96;
    utter.pitch = 1.0;

    if (!cachedVoice) cachedVoice = pickGermanVoice();
    if (cachedVoice) utter.voice = cachedVoice;

    window.speechSynthesis.speak(utter);
    return true;
  } catch (err) {
    console.warn('TTS error:', err);
    return false;
  }
}

export function speakWord(word, opts = {}) {
  if (!word) return false;
  let phrase = word.de;
  if (word.pos === 'nomen' && word.art) {
    if (word.art === 'der' || word.art === 'die' || word.art === 'das') {
      phrase = `${word.art} ${word.de}`;
    } else if (word.art === 'die (Pl.)') {
      phrase = `die ${word.de}`;
    }
  }
  return speakGerman(phrase, opts);
}
