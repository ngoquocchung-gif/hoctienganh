(function () {
  'use strict';
  const W = window.AppWebView || {};
  const Lx = (k, v) => (window.AppI18n ? window.AppI18n.t(k, v) : String(k).split('.').pop());
  const TYPES = ['lesson', 'listening', 'speaking', 'writing', 'grammar', 'quiz', 'dialogue', 'exam'];
  const NEEDS_IMAGE = ['lesson', 'dialogue'];
  const NEEDS_AUDIO = ['lesson', 'listening', 'speaking', 'dialogue'];
  const IMG_SLOTS = ['cover_image', 'main_illustration'];
  const ASKED = 'app_cl_asked_v1';
  const esc = (v) => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const bridge = () => W.community || null;
  const locale = () => (window.AppI18n && window.AppI18n.support()) || 'en';
  const langName = (code) => { try { return window.AppI18n.nameOf ? window.AppI18n.nameOf(code) : code; } catch (_) { return code; } };

  function state() { const b = bridge(); try { return b ? b.state() : { enabled: false, consent: 'unset' }; } catch (_) { return { enabled: false, consent: 'unset' }; } }
  function call(name, ...args) { const b = bridge(); return b ? Promise.resolve(b.call(name, ...args)).catch(() => ({ ok: false, error: 'network_error' })) : Promise.resolve({ ok: false, error: 'disabled' }); }
  async function py(method, path, body) {
    const r = await fetch(path, { method, headers: { 'Content-Type': 'application/json', 'X-App-Session': W.initData || 'app-local' }, body: body === undefined ? undefined : JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || d.ok === false) { const e = new Error(d.message || ('HTTP ' + r.status)); e.data = d; throw e; }
    return d;
  }
  async function askConsent() { const b = bridge(); if (!b) return 'unset'; try { return await b.askConsent(); } catch (_) { return state().consent; } }
  async function sha256(text) { const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)); return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join(''); }

  function applyOverlay(doc, overlay) {
    const out = JSON.parse(JSON.stringify(doc || {}));
    Object.entries(overlay || {}).forEach(([path, value]) => {
      if (typeof value !== 'string') return;
      const parts = String(path).split('.');
      if (!parts.some((p) => /_vi$/.test(p))) return;
      let cur = out;
      for (let i = 0; i < parts.length - 1; i++) {
        const p = parts[i];
        cur = cur && typeof cur === 'object' && Object.prototype.hasOwnProperty.call(cur, p) ? cur[p] : null;
        if (!cur) return;
      }
      const last = parts[parts.length - 1];
      if (cur && typeof cur === 'object' && typeof cur[last] === 'string') cur[last] = value;
    });
    return out;
  }
  const jobIdFor = (id, loc) => 'cl_' + id + '_' + loc;
  function parseJob(jobId) { const m = /^cl_(master_[a-z0-9_]+)_([A-Za-z-]+)$/.exec(String(jobId || '')); return m ? { id: m[1], locale: m[2] } : null; }
  function errorText(r) {
    const e = (r && r.error) || 'network_error';
    if (/quota_full$/.test(e)) return Lx('cl.quota_full');
    if (e === 'network_error') return Lx('cl.offline');
    if (e === 'disabled') return Lx('cl.off');
    return Lx('cl.err_generic', { code: e });
  }

  async function offerLesson(jobId, lesson) {
    if (!lesson || !jobId || parseJob(jobId)) return null;
    try {
      const r = await py('POST', '/api/community/enqueue', { local_ref: 'vip:' + jobId, content_type: 'lesson', content: lesson, cefr: lesson.level, title: lesson.title || '', category: lesson.category || '', topic: lesson.situation || lesson.place || '' });
      const st = state();
      if (st.enabled && st.consent === 'unset') { let asked = false; try { asked = !!localStorage.getItem(ASKED); localStorage.setItem(ASKED, '1'); } catch (_) {} if (!asked) await askConsent(); }
      if (r && r.status === 'local_only' && state().consent === 'granted') await py('POST', '/api/community/retry', { local_ref: 'vip:' + jobId });
      const b = bridge(); if (b && b.sync && state().consent === 'granted') b.sync();
      return r;
    } catch (_) { return null; }
  }
  function whyText(reason) {
    const r = String(reason || '');
    if (/personal_reference/.test(r)) return Lx('cl.why_personal');
    if (/api_key|token|url_secret/.test(r)) return Lx('cl.why_secret');
    if (/email/.test(r)) return Lx('cl.why_email');
    return Lx('cl.why_other', { reason: r.replace(/^private:/, '') || '?' });
  }
  async function shareLesson(jobId, lesson) {
    if (!lesson || !jobId || parseJob(jobId)) return null;
    if (state().consent !== 'granted' && (await askConsent()) !== 'granted') return null;
    return offerLesson(jobId, lesson);
  }
  async function statusMap() { try { const d = await py('GET', '/api/community/items'); const m = {}; (d.items || []).forEach((x) => { m[x.local_ref] = x; }); return m; } catch (_) { return {}; } }
  async function shareAgain(localRef) {
    if (state().consent !== 'granted' && (await askConsent()) !== 'granted') return null;
    try { const r = await py('POST', '/api/community/retry', { local_ref: localRef }); const b = bridge(); if (b && b.sync) b.sync(); return r; } catch (_) { return null; }
  }

  async function localized(id, opts) {
    const loc = locale();
    const r = await call('lesson', loc, id, true);
    if (!r || !r.ok) return { error: r };
    const master = r.manifest.master;
    let overlay = r.localized_content ? r.localized_content.overlay : null;
    let loc10n = r.localization;
    let note = '';
    let title = (r.localized_content && r.localized_content.title) || '';
    if (!r.source_locale && (!overlay || (loc10n && loc10n.stale))) {
      if (opts && opts.onStage) opts.onStage(Lx('cl.localizing', { support_lang: langName(loc) }));
      try {
        const lr = await py('POST', '/api/community/localize', { master: r.content, meta: { title: master.title, cefr: master.cefr, content_type: master.content_type }, locale: loc, source_locale: master.source_support_lang });
        if (lr.ok && lr.overlay && Object.keys(lr.overlay).length) {
          overlay = lr.overlay; title = lr.title || title;
          note = Lx('cl.localized_local', { support_lang: langName(loc) });
          if (state().consent === 'granted') {
            const pub = await call('publishLocalization', loc, id, { source_content_version: master.content_version, translation_version: 1, learning_lang: master.learning_lang, quality_score: lr.quality_score, content: { overlay, title: lr.title || '', summary: lr.summary || '' } });
            if (pub.ok) { loc10n = pub.localization; note = Lx('cl.localized_saved', { support_lang: langName(loc) }); }
            else if (pub.error === 'duplicate' && pub.localization) { const again = await call('lesson', loc, id, true); if (again.ok && again.localized_content) { overlay = again.localized_content.overlay; loc10n = again.localization; note = ''; } }
          }
        } else if (!overlay) note = Lx('cl.source_lang_note', { lang: langName(master.source_support_lang) });
      } catch (_) { if (!overlay) note = Lx('cl.localize_failed', { support_lang: langName(loc) }); }
    }
    const lesson = overlay ? applyOverlay(r.content, overlay) : r.content;
    lesson.title = lesson.title || master.title;
    lesson.level = lesson.level || master.cefr;
    lesson.community = { master_lesson_id: id, locale: loc, content_version: master.content_version, asset_manifest_version: master.asset_manifest_version, localization_id: loc10n ? loc10n.localization_id : '', localized_title: title, audio_id: '' };
    return { lesson, manifest: r.manifest, note, master };
  }

  async function imageFrom(manifest) {
    const a = (manifest.assets || []).find((x) => IMG_SLOTS.includes(x.asset_slot)) || (manifest.assets || [])[0];
    if (!a) return null;
    try { return await call('blob', a.url); } catch (_) { return null; }
  }
  async function audioFrom(manifest) {
    const a = (manifest.audio || [])[0];
    if (!a) return null;
    try {
      const blob = await call('blob', a.url);
      let timeline = null;
      if (a.timeline_url) { try { timeline = JSON.parse(await (await call('blob', a.timeline_url)).text()); } catch (_) { timeline = null; } }
      return { blob, timeline, meta: a };
    } catch (_) { return null; }
  }

  async function download(id, store, opts) {
    const got = await localized(id, opts);
    if (got.error) return got;
    const jobId = jobIdFor(id, locale());
    const img = await imageFrom(got.manifest);
    const au = await audioFrom(got.manifest);
    if (au) got.lesson.community.audio_id = au.meta.audio_id;
    await store.saveLesson(jobId, got.lesson, img);
    if (au && au.blob) {
      await store.saveLessonAudio(jobId, au.blob, { audioTimeline: au.timeline, voiceProfile: au.meta.voice_profile || null, ttsModel: au.meta.tts_model_version || '', audioDurationMs: au.meta.duration_ms || 0, ttsStatus: 'ok', lastTtsStatus: 'ok', communityAudioId: au.meta.audio_id });
    }
    py('POST', '/api/community/downloaded', { master_lesson_id: id, locale: locale(), local_ref: jobId, title: got.lesson.title, cefr: got.master.cefr, content_type: got.master.content_type, content_version: got.master.content_version, asset_manifest_version: got.master.asset_manifest_version, localization_id: got.lesson.community.localization_id, audio_id: got.lesson.community.audio_id }).catch(() => {});
    call('countDownload', id);
    return { ok: true, jobId, note: got.note, hasImage: !!img, hasAudio: !!au };
  }

  async function refresh(jobId, store) {
    const j = parseJob(jobId); if (!j) return null;
    const row = await store.getLesson(jobId); if (!row) return null;
    const c = (row.lesson && row.lesson.community) || {};
    const m = await call('manifest', j.id, j.locale);
    if (!m || !m.ok) return null;
    const changes = [];
    if (m.master.content_version > (c.content_version || 1)) changes.push('content');
    if (m.master.asset_manifest_version > (c.asset_manifest_version || 0) && !row.imageBlob) {
      const img = await imageFrom(m);
      if (img) { const lesson = Object.assign({}, row.lesson, { community: Object.assign({}, c, { asset_manifest_version: m.master.asset_manifest_version }) }); await store.saveLesson(jobId, lesson, img); changes.push('assets'); }
    }
    const a = (m.audio || [])[0];
    const rec = await store.getAudio(jobId);
    if (a && !(rec && rec.audioBlob)) {
      const au = await audioFrom(m);
      if (au) { await store.saveLessonAudio(jobId, au.blob, { audioTimeline: au.timeline, voiceProfile: a.voice_profile || null, ttsModel: a.tts_model_version || '', audioDurationMs: a.duration_ms || 0, ttsStatus: 'ok', lastTtsStatus: 'ok', communityAudioId: a.audio_id }); changes.push('audio'); }
    }
    if (changes.length) py('POST', '/api/community/downloaded', { master_lesson_id: j.id, locale: j.locale, local_ref: jobId, title: row.title, cefr: m.master.cefr, content_type: m.master.content_type, content_version: c.content_version || 1, asset_manifest_version: m.master.asset_manifest_version, localization_id: c.localization_id || '', audio_id: a ? a.audio_id : '' }).catch(() => {});
    return changes;
  }

  async function afterAudio(jobId, store, target) {
    const j = target || parseJob(jobId); if (!j || state().consent !== 'granted') return null;
    const row = await store.getLesson(jobId); const rec = await store.getAudio(jobId);
    if (!row || !rec || !rec.audioBlob || !rec.audioTimeline || rec.communityAudioId) return null;
    const core = window.VipLessonCore;
    const script = core && core.buildLessonAudioScript ? core.buildLessonAudioScript(row.lesson) : row.lesson;
    const loc10n = (row.lesson.community && row.lesson.community.localization_id) || '';
    const r = await call('publishAudio', j.locale, j.id, { blob: rec.audioBlob, mime: rec.audioBlob.type, timeline: rec.audioTimeline, voice_profile: rec.voiceProfile || {}, tts_model: rec.ttsModel || 'unknown', script_hash: await sha256(JSON.stringify((script && script.segments) || script)), localization_id: loc10n, duration_ms: rec.audioDurationMs || 0 });
    const id = r.ok ? r.audio_id : (r.error === 'duplicate' && r.audio ? r.audio.audio_id : '');
    if (id) await store.saveLessonAudioMeta(jobId, { communityAudioId: id });
    return r.ok ? Lx('cl.audio_shared', { support_lang: langName(j.locale) }) : (r.error === 'duplicate' ? '' : Lx('cl.audio_local'));
  }

  async function afterImage(jobId, blob, store) {
    const j = parseJob(jobId); if (!j || !blob) return null;
    if (state().consent !== 'granted' && (await askConsent()) !== 'granted') return null;
    const yes = await new Promise((res) => { if (W.showConfirm) W.showConfirm(Lx('cl.img_confirm_q'), (ok) => res(!!ok)); else res(false); });
    if (!yes) return null;
    for (const slot of IMG_SLOTS) {
      const r = await call('contributeImage', j.id, slot, blob);
      if (r.ok) { const row = await store.getLesson(jobId); if (row) { row.lesson.community = Object.assign({}, row.lesson.community, { asset_manifest_version: r.manifest.master.asset_manifest_version }); await store.saveLesson(jobId, row.lesson, blob); } return Lx('cl.img_done'); }
      if (r.error === 'already_filled' && slot === IMG_SLOTS[0]) {
        const img = r.manifest ? await imageFrom(r.manifest) : null;
        if (img) { const row = await store.getLesson(jobId); if (row) await store.saveLesson(jobId, row.lesson, img); return Lx('cl.img_filled'); }
        continue;
      }
      return Lx('cl.img_failed', { reason: errorText(r) });
    }
    return Lx('cl.img_filled');
  }

  const coverCache = new Map();
  let coverObs = null;
  async function showCover(el) {
    const url = el.dataset.cover; if (!url) return;
    let u = coverCache.get(url);
    if (!u) {
      const b = await call('blob', url).catch(() => null);
      if (!b || !(b.size > 0)) return;
      u = URL.createObjectURL(b); coverCache.set(url, u);
    }
    el.innerHTML = `<img src="${u}" alt="">`;
  }
  function covers(root) {
    const els = [...root.querySelectorAll('.ico[data-cover]')];
    if (!('IntersectionObserver' in window)) { els.forEach(showCover); return; }
    coverObs = coverObs || new IntersectionObserver((list) => list.forEach((x) => { if (x.isIntersecting) { coverObs.unobserve(x.target); showCover(x.target); } }), { rootMargin: '200px' });
    els.forEach((el) => { if (coverCache.has(el.dataset.cover)) showCover(el); else coverObs.observe(el); });
  }
  let pushing = null;
  function pushOwnAssets(store, cloud) {
    if (pushing || state().consent !== 'granted' || !state().enabled) return pushing || Promise.resolve(0);
    pushing = (async () => {
      let n = 0;
      const map = cloud || await statusMap();
      for (const it of Object.values(map)) {
        const m = /^vip:(.+)$/.exec(it.local_ref || ''); if (!m || it.cloud_sync_status !== 'published' || !it.cloud_master_id) continue;
        const jobId = m[1], target = { id: it.cloud_master_id, locale: it.support_lang || locale() };
        const row = await store.getLesson(jobId); if (!row) continue;
        const done = (row.lesson.community && row.lesson.community.own_image) || '';
        if (row.imageBlob && !done) {
          const r = await call('contributeImage', target.id, IMG_SLOTS[0], row.imageBlob);
          if (r.ok || r.error === 'already_filled') {
            row.lesson.community = Object.assign({}, row.lesson.community, { master_lesson_id: target.id, own_image: r.ok ? 'shared' : 'filled' });
            await store.saveLesson(jobId, row.lesson, row.imageBlob); n++;
          }
        }
        const rec = await store.getAudio(jobId);
        if (rec && rec.audioBlob && rec.audioTimeline && !rec.communityAudioId && await afterAudio(jobId, store, target) !== null) n++;
      }
      return n;
    })().catch(() => 0).finally(() => { pushing = null; });
    return pushing;
  }

  async function report(target) {
    const reasons = ['wrong', 'bad_translation'];
    const id = await new Promise((res) => {
      if (!W.showPopup) return res('');
      W.showPopup({ title: Lx('cl.btn_report'), message: Lx('cl.report_q'), buttons: reasons.map((r) => ({ id: r, type: 'default', text: Lx('cl.reason_' + r) })).concat([{ id: 'cancel', type: 'cancel' }]) }, (x) => res(x));
    });
    if (!id || id === 'cancel') return null;
    const r = await call('report', Object.assign({ reason: id, support_lang: locale() }, target));
    return r.ok ? Lx('cl.report_done') : errorText(r);
  }

  function mount(p) {
    const $ = (id) => document.getElementById(id);
    let rows = [], cursor = null, busy = false, local = {}, getLevel = () => '';
    const f = { mine_lang: false, has_audio: false, has_image: false, missing: false };
    $('clType').innerHTML = `<option value="">${esc(Lx('cl.f_all_types'))}</option>` + TYPES.map((t) => `<option value="${t}">${esc(Lx('cl.type_' + t))}</option>`).join('');
    getLevel = p.levelChips('clLevels', () => load(true));
    $('clChips').querySelectorAll('[data-f]').forEach((b) => { b.onclick = () => { f[b.dataset.f] = !f[b.dataset.f]; b.classList.toggle('on', f[b.dataset.f]); load(true); }; });
    let t = 0;
    $('clSearch').oninput = () => { clearTimeout(t); t = setTimeout(() => load(true), 400); };
    $('clType').onchange = () => load(true);
    $('clMore').onclick = () => load(false);
    const note = (text) => { $('clMeta').textContent = text || ''; };
    function banner() {
      const st = state();
      const el = $('clNote');
      if (!st.enabled) { el.innerHTML = `<div class="cl-banner">${esc(Lx('cl.off'))}</div>`; return; }
      if (st.consent === 'granted') { el.innerHTML = ''; return; }
      el.innerHTML = `<div class="cl-banner"><span>${esc(Lx(st.consent === 'denied' ? 'cl.banner_off' : 'cl.banner_ask'))}</span><button type="button" class="secondary" id="clConsent">${esc(Lx('cl.banner_btn'))}</button></div>`;
      $('clConsent').onclick = async () => { await askConsent(); banner(); };
    }
    async function loadLocal() { local = {}; (await p.store.allLessons()).forEach((r) => { const j = parseJob(r.jobId); if (j && j.locale === locale()) local[j.id] = r; }); }
    async function load(reset) {
      if (busy) return;
      busy = true;
      if (reset) { rows = []; cursor = null; $('clGrid').innerHTML = ''; }
      banner();
      note(Lx('cl.loading'));
      const params = { locale: locale(), q: $('clSearch').value.trim(), type: $('clType').value, cefr: getLevel(), cursor: cursor || '', limit: 20 };
      Object.keys(f).forEach((k) => { if (f[k]) params[k] = '1'; });
      try {
        await loadLocal();
        const r = await call('search', params);
        if (!r.ok) { note(errorText(r)); return; }
        rows = rows.concat(r.items || []);
        cursor = r.next_cursor;
        note(rows.length ? '' : Lx('cl.empty'));
        render();
      } finally { busy = false; }
    }
    function pills(r) {
      const out = [];
      if (NEEDS_IMAGE.includes(r.content_type)) out.push(`<span class="cl-pill ${r.image_count > 0 ? 'ok' : 'warn'}">${esc(Lx(r.image_count > 0 ? 'cl.img_ok' : 'cl.img_missing'))}</span>`);
      if (NEEDS_AUDIO.includes(r.content_type)) out.push(`<span class="cl-pill ${r.audio_status === 'complete' ? 'ok' : 'warn'}">${esc(Lx(r.audio_status === 'complete' ? 'cl.audio_ok' : 'cl.audio_missing'))}</span>`);
      if (!r.localized) out.push(`<span class="cl-pill">${esc(Lx('cl.not_localized', { support_lang: langName(locale()) }))}</span>`);
      else if (r.localization_stale) out.push(`<span class="cl-pill warn">${esc(Lx('cl.stale'))}</span>`);
      return out.join('');
    }
    function render() {
      $('clGrid').innerHTML = rows.map((r) => {
        const mine = local[r.master_lesson_id];
        const c = (mine && mine.lesson && mine.lesson.community) || {};
        const fresh = mine && (r.content_version > (c.content_version || 1) || (r.asset_manifest_version > (c.asset_manifest_version || 0) && !mine.imageBlob));
        const title = r.localized_title || r.title;
        const desc = r.localized_summary || r.summary;
        const dl = !mine ? `<button type="button" data-act="download">${esc(Lx('cl.btn_download'))}</button>` : fresh ? `<button type="button" data-act="update">${esc(Lx('cl.btn_update'))}</button>` : `<button type="button" disabled>${esc(Lx('cl.btn_downloaded'))}</button>`;
        const img = NEEDS_IMAGE.includes(r.content_type) && !(r.image_count > 0) ? `<button type="button" data-act="image">${esc(Lx('cl.btn_add_image'))}</button>` : '';
        return `<div class="tile cl-tile" data-cl="${esc(r.master_lesson_id)}"><div class="top"><div class="ico"${r.cover_url ? ` data-cover="${esc(r.cover_url)}"` : ''}>${p.iconFor(r)}</div><div style="min-width:0"><div class="t">${esc(title)}</div><div class="m"><span class="lvl">${esc(r.cefr)}</span>${esc(Lx('cl.type_' + r.content_type))} · ${esc(Lx('cl.downloads', { n: r.downloads || 0 }))}</div></div></div>${desc ? `<div class="d">${esc(desc)}</div>` : ''}<div class="cl-pills">${pills(r)}</div><div class="acts"><button type="button" data-act="view">${esc(Lx('cl.btn_view'))}</button><button type="button" class="go" data-act="learn">${esc(Lx('cl.btn_learn'))}</button>${dl}${img}<button type="button" class="cl-flag" data-act="report" aria-label="${esc(Lx('cl.btn_report'))}">🚩</button></div></div>`;
      }).join('');
      $('clMore').classList.toggle('hide', !cursor);
      covers($('clGrid'));
      $('clGrid').querySelectorAll('[data-act]').forEach((b) => { b.onclick = () => act(b.closest('[data-cl]').dataset.cl, b.dataset.act, b); });
    }
    async function act(id, what, btn) {
      if (what === 'report') { const m = await report({ target_type: 'master', target_id: id, master_lesson_id: id }); if (m) note(m); return; }
      if (what === 'view') {
        btn.disabled = true; note(Lx('cl.opening'));
        try {
          const got = await localized(id, { onStage: note });
          if (got.error) { note(errorText(got.error)); return; }
          note('');
          p.preview(got.lesson, got.manifest, got.note, () => imageFrom(got.manifest), () => audioFrom(got.manifest));
        } finally { btn.disabled = false; }
        return;
      }
      btn.disabled = true;
      try {
        const have = local[id];
        if (!have || what === 'update') {
          note(Lx('cl.downloading'));
          const d = what === 'update' && have ? { ok: true, jobId: have.jobId, changes: await refresh(have.jobId, p.store) } : await download(id, p.store, { onStage: note });
          if (!d.ok) { note(errorText(d.error)); return; }
          if (d.changes && d.changes.includes('content')) { const again = await download(id, p.store, { onStage: note }); if (!again.ok) { note(errorText(again.error)); return; } }
          note(d.note || Lx('cl.downloaded_ok'));
          await loadLocal(); render();
        }
        const row = local[id];
        if (what === 'learn' && row) p.open(row.jobId);
        if (what === 'image' && row) p.makeImage(row.jobId);
      } finally { btn.disabled = false; }
    }
    return { show() { banner(); if (!rows.length) load(true); }, reload: () => load(true) };
  }

  window.CommunityLib = { mount, offerLesson, statusMap, shareAgain, shareLesson, whyText, pushOwnAssets, parseJob, afterAudio, afterImage, refresh, applyOverlay, state, report };
})();
