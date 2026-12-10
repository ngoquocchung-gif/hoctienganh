import { Store } from './storage.js';
import { Lx } from './util.js';

let voices = [];
function loadVoices() { try { voices = window.speechSynthesis ? speechSynthesis.getVoices() : []; } catch { voices = []; } return voices; }
if (window.speechSynthesis) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }

export const Pron = {
  supported() { return 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window; },
  voices(accent) {
    const lang = accent === 'uk' ? 'en-GB' : 'en-US';
    const all = loadVoices();
    const exact = all.filter((v) => v.lang && v.lang.replace('_', '-').toLowerCase() === lang.toLowerCase());
    return exact.length ? exact : all.filter((v) => /^en/i.test(v.lang || ''));
  },
  pick(accent) {
    const list = this.voices(accent);
    const want = Store.prefs[accent === 'uk' ? 'voice_uk' : 'voice_us'];
    return list.find((v) => v.name === want) || list[0] || null;
  },
  label(accent) {
    if (!this.supported()) return Lx('v6.pronunciation.trinh_duyet_khong_ho_tro_doc');
    const v = this.pick(accent);
    return v ? Lx('v6.pronunciation.giong_trinh_duyet', { name: v.name, lang: v.lang }) : Lx('v6.pronunciation.khong_tim_thay_giong_tren_thiet', { x: accent === 'uk' ? 'en-GB' : 'en-US' });
  },
  speak(text, { accent, rate, onend, onboundary } = {}) {
    if (!this.supported() || !text) { onend && onend(false); return false; }
    accent = accent || Store.state.settings.accent || 'us';
    this.stopped = false;
    try { speechSynthesis.cancel(); } catch {}
    const u = new SpeechSynthesisUtterance(text);
    const v = this.pick(accent);
    if (v) u.voice = v;
    u.lang = v ? v.lang : (accent === 'uk' ? 'en-GB' : 'en-US');
    u.rate = Number(rate || Store.prefs.rate || 1);
    if (onboundary) u.onboundary = (e) => { if (e.name === undefined || e.name === 'word') onboundary(e.charIndex, e.charLength); };
    u.onend = () => onend && onend(true);
    u.onerror = () => onend && onend(false);
    speechSynthesis.speak(u);
    return true;
  },
  speakAsync(text, opts = {}) { return new Promise((res) => { if (!this.speak(text, { ...opts, onend: res })) res(false); }); },
  stop() { this.stopped = true; try { speechSynthesis.cancel(); } catch {} },
};
