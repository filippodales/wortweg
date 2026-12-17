/**
 * Minimal German Text-to-Speech (de-DE) via Web Speech API.
 */

let cachedVoice = null;

function pickGermanVoice() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  const deVoices = voices.filter((v) => /^de(-|_|$)/i.test(v.lang));
  if (!deVoices.length) return null;

  const preferred = [/google deutsch/i, /anna/i, /katja/i, /conrad/i, /hedda/i, /markus/i, /de-de/i];
  for (const rx of preferred) {
    const match = deVoices.find((v) => rx.test(v.name) || rx.test(v.lang));
    if (match) return match;
  }
  return deVoices[0];
}

export function initAudio() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  const load = () => { cachedVoice = pickGermanVoice(); };
  load();
  window.speechSynthesis.onvoiceschanged = load;
}

export function speakWord(word) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || !word) return false;
  try {
    window.speechSynthesis.cancel();
    let phrase = word.w;
    if (word.pos === 'n' && word.art) {
      phrase = `${word.art === 'die (Pl.)' ? 'die' : word.art} ${word.w}`;
    }
    const utter = new SpeechSynthesisUtterance(phrase);
    utter.lang = 'de-DE';
    utter.rate = 0.94;
    if (!cachedVoice) cachedVoice = pickGermanVoice();
    if (cachedVoice) utter.voice = cachedVoice;
    window.speechSynthesis.speak(utter);
    return true;
  } catch {
    return false;
  }
}
