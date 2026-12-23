'use strict';
(function () {
  const STATE_KEY = 'app_cl_stock_v1';
  const DB_NAME = 'english_coach_vip_audio', DB_VERSION = 3;
  const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
  const CFG = { target: 10, reach: 2, pages: 10, firstMs: 8000, tickMs: 3 * 60000, retryMs: 2 * 60000, emptyMs: 6 * 3600000, minFreeBytes: 300 * 1048576 };
  let host = null, running = null, filling = false, timer = 0, retryAt = 0;
  const misses = new Map();

  const online = () => typeof navigator === 'undefined' || navigator.onLine !== false;
  const community = () => window.AppCommunity;
  const jobIdFor = (id, locale) => 'cl_' + id + '_' + locale;
  function parseJob(jobId) { const m = /^cl_(master_[a-z0-9_]+)_([A-Za-z-]+)$/.exec(String(jobId || '')); return m ? { id: m[1], locale: m[2] } : null; }
  const levelOf = (id) => { const m = /^master_([abc][12])_/.exec(id); return m ? m[1].toUpperCase() : ''; };

  function load() {
    let o = null;
    try { o = JSON.parse(localStorage.getItem(STATE_KEY) || 'null'); } catch (_) {}
    o = o && typeof o === 'object' ? o : {};
    return { seen: Array.isArray(o.seen) ? o.seen : [], audio: Array.isArray(o.audio) ? o.audio : [], wait: o.wait && typeof o.wait === 'object' ? o.wait : {} };
  }
  function save(change) {
    const s = load();
    change(s);
    s.seen = [...new Set(s.seen)].slice(-3000);
    s.audio = [...new Set(s.audio)].slice(-200);
    try { localStorage.setItem(STATE_KEY, JSON.stringify(s)); } catch (_) {}
  }
  function opened(jobId) { try { return localStorage.getItem('lv_prog_' + ('job:' + jobId).slice(0, 120)) !== null; } catch (_) { return false; } }

  function openDb() {
    return new Promise((resolve, reject) => {
      const r = indexedDB.open(DB_NAME, DB_VERSION);
      r.onupgradeneeded = () => { for (const n of ['audio', 'lessons']) if (!r.result.objectStoreNames.contains(n)) r.result.createObjectStore(n, { keyPath: 'jobId' }); };
      r.onsuccess = () => { const db = r.result; db.onversionchange = () => db.close(); resolve(db); };
      r.onerror = () => reject(r.error);
      r.onblocked = () => reject(new Error('IndexedDB blocked'));
    });
  }
  async function idb(store, mode, fn) {
    const db = await openDb();
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(store, mode);
        const req = fn(tx.objectStore(store));
        tx.oncomplete = () => resolve(req.result);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error || new Error('IndexedDB aborted'));
      });
    } finally { db.close(); }
  }
  const jobs = () => idb('lessons', 'readonly', (s) => s.getAllKeys());

  async function roomy() {
    try { const e = await navigator.storage.estimate(); return !e.quota || e.quota - e.usage > CFG.minFreeBytes; } catch (_) { return true; }
  }
  function onWifi() {
    const c = typeof navigator !== 'undefined' && navigator.connection;
    return !!c && !c.saveData && (c.type === 'wifi' || c.type === 'ethernet');
  }

  function shelf(keys, locale, level) {
    const fresh = keys.map((k) => ({ k, j: parseJob(k) })).filter((x) => x.j && x.j.locale === locale && !opened(x.k));
    return { total: fresh.length, own: fresh.filter((x) => levelOf(x.j.id) === level).length };
  }
  function levelOrder(level) {
    const at = LEVELS.indexOf(level);
    return LEVELS.filter((l) => Math.abs(LEVELS.indexOf(l) - at) <= CFG.reach).sort((a, b) => Math.abs(LEVELS.indexOf(a) - at) - Math.abs(LEVELS.indexOf(b) - at) || LEVELS.indexOf(a) - LEVELS.indexOf(b));
  }
  const score = (r) => (r.audio_status === 'complete' ? 2 : 0) + (r.image_count > 0 ? 1 : 0);

  async function addLesson(id, locale) {
    const api = community().api;
    const r = await api.lesson(locale, id, true);
    if (!r.ok) return r;
    const lesson = r.content, master = r.manifest.master;
    if (!lesson || typeof lesson !== 'object') return { ok: false, error: 'invalid_content' };
    lesson.title = lesson.title || master.title;
    lesson.level = lesson.level || master.cefr;
    const assets = r.manifest.assets || [];
    const pic = assets.find((a) => a.asset_slot === 'cover_image' || a.asset_slot === 'main_illustration') || assets[0];
    const image = pic ? await api.blob(pic.url).catch(() => null) : null;
    const imageBlob = image && image.size > 0 ? image : null;
    lesson.community = { master_lesson_id: id, locale, content_version: master.content_version, asset_manifest_version: pic && !imageBlob ? 0 : master.asset_manifest_version, audio_id: '' };
    const jobId = jobIdFor(id, locale);
    await idb('lessons', 'readwrite', (s) => s.put({ jobId, lesson, imageBlob, createdAt: Date.now(), title: String(lesson.title || 'English Lesson'), level: String(lesson.level || '') }));
    save((s) => { s.seen.push(id); if ((r.manifest.audio || []).length) s.audio.push(jobId); });
    await host.http('POST', '/api/community/downloaded', { master_lesson_id: id, locale, local_ref: jobId, title: lesson.title, cefr: master.cefr, content_type: master.content_type, content_version: master.content_version, asset_manifest_version: master.asset_manifest_version, audio_id: '' }).catch(() => {});
    return { ok: true };
  }

  async function fill(locale, level) {
    const api = community().api;
    const known = await host.http('GET', '/api/community/items').catch(() => null);
    const keys = await jobs();
    const seen = new Set(load().seen);
    for (const it of (known && known.items) || []) if (it.cloud_master_id) seen.add(it.cloud_master_id);
    for (const k of keys) { const j = parseJob(k); if (j) seen.add(j.id); }
    save((s) => { s.seen.push(...seen); });
    const have = shelf(keys, locale, level);
    let added = 0;
    for (const cefr of levelOrder(level)) {
      let need = CFG.target - (cefr === level ? have.own : have.total + added);
      let cursor = '';
      for (let page = 0; need > 0 && page < CFG.pages; page++) {
        const r = await api.search({ locale, type: 'lesson', cefr, limit: 30, cursor });
        if (!r.ok) return { added, error: r.error };
        const picks = (r.items || []).filter((x) => !seen.has(x.master_lesson_id)).sort((a, b) => score(b) - score(a));
        for (const x of picks) {
          if (need <= 0) break;
          if (host.locale() !== locale) return { added, error: 'locale_changed' };
          seen.add(x.master_lesson_id);
          const got = await addLesson(x.master_lesson_id, locale);
          if (got.error === 'not_found' || got.error === 'invalid_content') continue;
          if (!got.ok) return { added, error: got.error };
          need--;
          if (++added === 1) host.changed();
        }
        cursor = r.next_cursor;
        if (!cursor) break;
      }
    }
    return { added, error: '' };
  }

  async function fetchAudio(jobId) {
    const j = parseJob(jobId), api = community().api;
    const has = async () => { const rec = await idb('audio', 'readonly', (s) => s.get(jobId)); return !!(rec && rec.audioBlob); };
    if (!j || !(await idb('lessons', 'readonly', (s) => s.count(jobId))) || await has()) return true;
    const m = await api.manifest(j.id, j.locale);
    if (!m.ok) return m.error === 'not_found';
    const a = (m.audio || [])[0];
    if (!a) return true;
    const blob = await api.blob(a.url);
    let timeline = null;
    if (a.timeline_url) { const text = await (await api.blob(a.timeline_url)).text(); try { timeline = JSON.parse(text); } catch (_) {} }
    if (!(blob.size > 0) || await has() || !(await idb('lessons', 'readonly', (s) => s.count(jobId)))) return true;
    await idb('audio', 'readwrite', (s) => s.put({ jobId, audioBlob: blob, audioTimeline: timeline, voiceProfile: a.voice_profile || null, ttsModel: a.tts_model_version || '', audioDurationMs: a.duration_ms || 0, ttsStatus: 'ok', lastTtsStatus: 'ok', communityAudioId: a.audio_id, createdAt: Date.now() }));
    return true;
  }

  async function work() {
    await community().ready;
    if (!community().enabled() || !host.allowed() || !online() || Date.now() < retryAt || !(await roomy())) return { added: 0 };
    const locale = host.locale(), level = await host.level(), slot = locale + '|' + level;
    const have = shelf(await jobs(), locale, level);
    let added = 0;
    if (have.own < CFG.target && Date.now() >= (load().wait[slot] || 0)) {
      filling = true;
      let r;
      try { r = await fill(locale, level); } finally { filling = false; host.changed(); }
      added = r.added;
      if (r.error && r.error !== 'locale_changed') { retryAt = Date.now() + CFG.retryMs; return { added, error: r.error }; }
      if (!r.error && shelf(await jobs(), locale, level).own < CFG.target) save((s) => { s.wait = { [slot]: Date.now() + CFG.emptyMs }; });
    }
    for (const jobId of load().audio) {
      if (!onWifi()) break;
      if (!(await fetchAudio(jobId).catch(() => false))) {
        misses.set(jobId, (misses.get(jobId) || 0) + (online() ? 1 : 0));
        if (misses.get(jobId) < 3) { retryAt = Date.now() + CFG.retryMs; break; }
      }
      save((s) => { s.audio = s.audio.filter((x) => x !== jobId); });
    }
    return { added };
  }

  function run() {
    if (!host || !community()) return Promise.resolve({ added: 0 });
    if (!running) running = work().catch((e) => { console.warn('[lesson-stock]', e && e.message); retryAt = Date.now() + CFG.retryMs; return { added: 0, error: 'failed' }; }).finally(() => { running = null; });
    return running;
  }
  function kick(ms) {
    if (!host) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(async () => { timer = 0; await run(); if (!timer) kick(CFG.tickMs); }, ms);
  }
  function attach(h) {
    host = h;
    kick(CFG.firstMs);
    window.addEventListener('online', () => { retryAt = 0; kick(3000); });
  }

  window.AppLessonStock = { attach, run, kick, filling: () => filling };
})();
