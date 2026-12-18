import { Store } from './storage.js';
import { Vocab } from './vocabulary.js';
import { Lx } from './util.js';

const CLIP_TTL_MS = 30000;
const LOAD_LIMIT_MS = 8000;
const START_LIMIT_MS = 2500;
const MISS_KEY = 'v6_clip_miss';
const MISS_MS = 6 * 3600 * 1000;

export const Clips = {
  byId: {}, byWord: new Map(), loaded: 0, loading: null, urls: new Map(), audio: null, timer: 0, cur: null, wanted: new Set(),
  async get(path) {
    const r = await fetch(path, { headers: { 'X-App-Session': Store.initData || '' }, cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r;
  },
  reindex() {
    const m = new Map();
    for (const [id, acc] of Object.entries(this.byId || {})) {
      const w = Vocab.byId.get(id);
      if (w && w.word) m.set(w.word.trim().toLowerCase(), Object.assign(m.get(w.word.trim().toLowerCase()) || {}, acc));
    }
    this.byWord = m;
  },
  load(force) {
    if (this.loading) return this.loading;
    if (!force && Date.now() - this.loaded < CLIP_TTL_MS) return Promise.resolve();
    this.loading = (async () => {
      try { const j = await (await this.get('/api/v6/word_audio')).json(); if (j && j.ok) { this.byId = j.clips || {}; this.loaded = Date.now(); this.reindex(); } } catch {}
      finally { this.loading = null; }
    })();
    return this.loading;
  },
  find(text, accent) {
    if (!this.byWord.size && Vocab.byId.size && Object.keys(this.byId).length) this.reindex();
    const e = this.byWord.get(String(text || '').trim().toLowerCase());
    if (!e) return null;
    if (accent) return e[accent] || null;
    const pref = (Store.state.settings && Store.state.settings.accent) || 'us';
    return e[pref] || e.us || e.uk || null;
  },
  async url(key) {
    if (this.urls.has(key)) return this.urls.get(key);
    const p = this.get('/api/v6/list_audio/' + encodeURIComponent(key)).then((r) => r.blob()).then((b) => URL.createObjectURL(b));
    this.urls.set(key, p);
    try { return await p; } catch (e) { this.urls.delete(key); throw e; }
  },
  stop() {
    clearTimeout(this.timer); this.timer = 0;
    if (this.audio) { try { this.audio.pause(); } catch {} }
    const f = this.cur; this.cur = null;
    if (f) f(false, false);
  },
  play(clip, rate, onend) {
    this.stop();
    let done = false;
    const finish = (ok, retry = true) => { if (done) return; done = true; if (this.cur === finish) this.cur = null; clearTimeout(this.timer); onend && onend(ok, retry); };
    this.cur = finish;
    const giveUp = (ms) => { clearTimeout(this.timer); this.timer = setTimeout(() => { try { if (this.audio) this.audio.pause(); } catch {} finish(false); }, ms); };
    giveUp(LOAD_LIMIT_MS);
    this.url(clip.key).then((u) => {
      if (done) return;
      if (Pron.stopped) { finish(false); return; }
      giveUp(START_LIMIT_MS);
      const a = this.audio || (this.audio = new Audio());
      if (a.src !== u) a.src = u;
      a.playbackRate = Number(rate) || 1;
      const go = () => {
        a.currentTime = clip.s / 1000;
        a.play().then(() => {
          if (done) { try { a.pause(); } catch {} return; }
          clearTimeout(this.timer);
          this.timer = setTimeout(() => { try { a.pause(); } catch {} finish(true); }, (clip.e - clip.s) / a.playbackRate + 40);
        }, () => finish(false));
      };
      if (a.readyState >= 1) go(); else a.addEventListener('loadedmetadata', go, { once: true });
      a.onerror = () => finish(false);
    }, () => finish(false));
    return true;
  },
  misses() { try { return JSON.parse(localStorage.getItem(MISS_KEY) || '{}'); } catch { return {}; } },
  async prefetch(ids) {
    const list = (ids || []).filter(Boolean).slice(0, 200);
    if (!list.length) return;
    let j;
    try { j = await (await this.get('/api/v6/word_audio?ids=' + encodeURIComponent(list.join(',')))).json(); } catch { return; }
    const C = window.AppWebView && window.AppWebView.community;
    const miss = this.misses();
    const now = Date.now();
    const keys = ((j && j.want) || []).map((x) => x.key).filter((k) => !this.wanted.has(k) && !(miss[k] > now - MISS_MS));
    keys.forEach((k) => this.wanted.add(k));
    if (keys.length && C && C.state().enabled) {
      try {
        const r = await C.call('pullWordAudio', keys);
        (r && r.missing || []).forEach((k) => { miss[k] = now; });
        try { localStorage.setItem(MISS_KEY, JSON.stringify(Object.fromEntries(Object.entries(miss).filter(([, t]) => t > now - MISS_MS)))); } catch {}
      } catch {}
    }
    await this.load(true);
  },
};
Clips.load(true);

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
  speak(text, { accent, rate, onend, onboundary, clip: useClip } = {}) {
    if (useClip) Clips.load();
    const clip = useClip && text && !onboundary ? Clips.find(text, accent) : null;
    if (clip) {
      this.stopped = false;
      try { speechSynthesis.cancel(); } catch {}
      return Clips.play(clip, rate || Store.prefs.rate || 1, (ok, retry) => { if (ok || !retry || this.stopped) { onend && onend(ok); return; } this.ttsSpeak(text, { accent, rate, onend }); });
    }
    return this.ttsSpeak(text, { accent, rate, onend, onboundary });
  },
  ttsSpeak(text, { accent, rate, onend, onboundary } = {}) {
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
  stop() { this.stopped = true; Clips.stop(); try { speechSynthesis.cancel(); } catch {} },
};
