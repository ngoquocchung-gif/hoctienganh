(function (root) {
  'use strict';

  var GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/models/';

  function redact(value) {
    return String(value == null ? '' : value)
      .replace(/AIza[0-9A-Za-z_\-]{8,}/g, '[API key]')
      .replace(/(key|token|bearer)([=:\s]+)[0-9A-Za-z_\-.]{16,}/gi, '$1$2[hidden]');
  }
  function sleepMs(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function uid() {
    var s = '';
    for (var i = 0; i < 4; i++) s += Math.floor((1 + Math.random()) * 0x10000000).toString(36);
    return s.slice(0, 24) + Date.now().toString(36);
  }

  function LessonError(kind, message, extra) {
    var e = new Error(redact(message));
    e.name = 'LessonError';
    e.kind = kind;
    if (extra) for (var k in extra) e[k] = extra[k];
    return e;
  }

  function classifyHttp(status, message, apiStatus) {
    var m = String(message || '').toLowerCase(), s = String(apiStatus || '').toUpperCase();
    if (/user location is not supported|not available in your country|unsupported country/.test(m) && (status === 400 || status === 403)) return 'region_blocked';
    if (status === 400) {
      if (/api key not valid|api_key_invalid|api key expired|invalid api key/.test(m) || s === 'API_KEY_INVALID') return 'key_invalid';
      if (/is not found for api version|not supported for generatecontent|unknown model|model.*not found/.test(m)) return 'model_not_found';
      if (/response_?mime_?type|json mode|responsemimetype/.test(m)) return 'json_mode_unsupported';
      return 'bad_request';
    }
    if (status === 401) return 'key_invalid';
    if (status === 403) {
      if (/leaked|suspended|api key not valid|api_key_invalid|api key expired|key.*(revoked|deleted|blocked)/.test(m)) return 'key_invalid';
      return 'forbidden';
    }
    if (status === 404) return 'model_not_found';
    if (status === 429) return 'quota';
    if (status === 500) return 'server';
    if (status === 503) return 'overloaded';
    if (status === 504 || status === 408) return 'timeout';
    if (status >= 500) return 'server';
    return 'bad_request';
  }

  var KIND_VI = {
    no_key: 'Bạn chưa thêm Gemini API key. Hãy mở 🔑 Quản lý API Key để thêm key.',
    key_invalid: 'Gemini API key không hợp lệ, đã hết hạn hoặc bị khóa. Hãy kiểm tra lại trong 🔑 Quản lý API Key.',
    all_keys_invalid: 'Tất cả Gemini API key đang lưu đều không dùng được. Hãy thêm key mới trong 🔑 Quản lý API Key.',
    quota: 'Gemini API key đã hết lượt (quota/giới hạn tốc độ). Hãy chờ vài phút, hoặc thêm một key khác.',
    model_not_found: 'Model Gemini không còn tồn tại hoặc key của bạn không được dùng model này.',
    no_model: 'Không còn model Gemini nào dùng được. Hãy báo quản trị viên kiểm tra GEMINI_TEXT_MODELS.',
    bad_request: 'Gemini từ chối yêu cầu (dữ liệu gửi đi không hợp lệ).',
    region_blocked: 'Gemini API không hỗ trợ khu vực mạng hiện tại của bạn.',
    forbidden: 'API key của bạn không có quyền dùng model Gemini này.',
    server: 'Máy chủ Gemini đang lỗi. Hãy thử lại sau ít phút.',
    overloaded: 'Gemini đang quá tải. Hãy thử lại sau ít phút.',
    timeout: 'Gemini phản hồi quá lâu (hết thời gian chờ).',
    network: 'Không kết nối được tới Gemini. Hãy kiểm tra mạng.',
    max_tokens: 'Bài học Gemini viết bị cắt giữa chừng (vượt giới hạn độ dài).',
    bad_json: 'Gemini trả về dữ liệu sai định dạng JSON.',
    empty: 'Gemini không trả về nội dung.',
    blocked: 'Gemini từ chối nội dung này (bộ lọc an toàn). Hãy thử chủ đề khác.',
    budget: 'Đã thử nhiều lần nhưng Gemini vẫn chưa tạo được. Hãy thử lại sau.',
    bad_audio: 'Gemini trả về audio không hợp lệ.',
  };
  function explain(err) {
    if (!err) return 'Lỗi không xác định.';
    var base = KIND_VI[err.kind];
    if (!base) return redact(err.message || String(err));
    if (err.httpStatus) base += ' (HTTP ' + err.httpStatus + (err.model ? ', ' + err.model : '') + ')';
    return base;
  }

  function sliceOuterObject(s) {
    var start = s.indexOf('{');
    if (start < 0) return s;
    var depth = 0, inStr = false, esc = false;
    for (var i = start; i < s.length; i++) {
      var ch = s[i];
      if (inStr) { if (esc) esc = false; else if (ch === '\\') esc = true; else if (ch === '"') inStr = false; continue; }
      if (ch === '"') inStr = true;
      else if (ch === '{') depth++;
      else if (ch === '}') { depth--; if (depth === 0) return s.slice(start, i + 1); }
    }
    return s.slice(start);
  }
  function escapeControlCharsInStrings(s) {
    var out = '', inStr = false, esc = false;
    for (var i = 0; i < s.length; i++) {
      var ch = s[i], code = s.charCodeAt(i);
      if (inStr) {
        if (esc) { esc = false; out += ch; continue; }
        if (ch === '\\') { esc = true; out += ch; continue; }
        if (ch === '"') { inStr = false; out += ch; continue; }
        if (code < 0x20) { out += ch === '\n' ? '\\n' : ch === '\r' ? '\\r' : ch === '\t' ? '\\t' : ' '; continue; }
        out += ch;
      } else { if (ch === '"') inStr = true; out += ch; }
    }
    return out;
  }
  function parseLessonJson(raw) {
    var s = String(raw == null ? '' : raw).replace(/^﻿/, '').trim();
    if (!s) throw LessonError('empty', 'Gemini không trả nội dung.');
    var attempts = [];
    attempts.push(s);
    var fenced = s.replace(/^```[a-zA-Z]*\s*/, '').replace(/```\s*$/, '').trim();
    var m = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (m) fenced = m[1].trim();
    attempts.push(fenced);
    var outer = sliceOuterObject(fenced);
    attempts.push(outer);
    var cleaned = escapeControlCharsInStrings(outer).replace(/,\s*([}\]])/g, '$1');
    attempts.push(cleaned);
    for (var i = 0; i < attempts.length; i++) {
      try {
        var v = JSON.parse(attempts[i]);
        if (Array.isArray(v) && v.length === 1 && v[0] && typeof v[0] === 'object') v = v[0];
        if (v && typeof v === 'object' && !Array.isArray(v)) return v;
      } catch (e) {  }
    }
    throw LessonError('bad_json', 'Gemini trả JSON sai định dạng.');
  }

  function fetchWithTimeout(fetchFn, url, options, ms) {
    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = setTimeout(function () { if (controller) controller.abort(); }, ms);
    var opts = Object.assign({}, options, controller ? { signal: controller.signal } : {});
    return Promise.resolve().then(function () { return fetchFn(url, opts); }).then(
      function (r) { clearTimeout(timer); return r; },
      function (e) {
        clearTimeout(timer);
        if (e && (e.name === 'AbortError' || /abort/i.test(String(e.message || '')))) throw LessonError('timeout', 'Hết thời gian chờ sau ' + Math.round(ms / 1000) + ' giây.');
        throw LessonError('network', 'Không kết nối được: ' + (e && e.message || 'network error'));
      });
  }

  function httpError(r, d, model) {
    var err = (d && d.error) || {};
    var kind = classifyHttp(r.status, err.message, err.status);
    var retry = 0;
    (err.details || []).forEach(function (x) { var t = x && x.retryDelay && parseFloat(x.retryDelay); if (t > 0) retry = t; });
    return LessonError(kind, 'Gemini HTTP ' + r.status + ': ' + String(err.message || 'request failed').slice(0, 240), { httpStatus: r.status, model: model, retryAfter: retry });
  }

  function createGemini(options) {
    var fetchFn = options.fetch, sleep = options.sleep || sleepMs, log = options.log || function () {};
    var limits = Object.assign({ max_output_tokens: 32768, text_timeout_ms: 150000, tts_timeout_ms: 120000, max_gemini_calls: 6 }, options.limits || {});
    var state = options.state || {};
    state.badKeys = state.badKeys || {}; state.deadModels = state.deadModels || {}; state.quota = state.quota || {};
    state.noJsonMode = state.noJsonMode || {}; state.ttsShape = state.ttsShape || {}; state.denied = state.denied || {}; state.rr = state.rr || 0;
    var now = options.now || Date.now;

    function keys() {
      var seen = {}, out = [];
      (options.getKeys() || []).forEach(function (k) { k = String(k || '').trim(); if (k && !seen[k]) { seen[k] = 1; out.push(k); } });
      return out;
    }
    function usableKeys() { return keys().filter(function (k) { return !state.badKeys[k]; }); }
    function alive(models) { return (models || []).map(function (m) { return String(m || '').trim(); }).filter(function (m, i, a) { return m && a.indexOf(m) === i && !(state.deadModels[m] > now()); }); }
    function quotaBlocked(key, model) { return (state.quota[key + '|' + model] || 0) > now(); }
    function rotate(list) { if (!list.length) return list; var n = state.rr++ % list.length; return list.slice(n).concat(list.slice(0, n)); }

    async function post(model, key, body, timeoutMs) {
      var r = await fetchWithTimeout(fetchFn, GEMINI_BASE + encodeURIComponent(model) + ':generateContent',
        { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body) }, timeoutMs);
      var d = await r.json().catch(function () { return {}; });
      if (!r.ok) throw httpError(r, d, model);
      return d;
    }

    async function textCall(prompt, key, model, jsonMode) {
      var gen = { maxOutputTokens: limits.max_output_tokens };
      if (jsonMode) gen.responseMimeType = 'application/json';
      var d = await post(model, key, { contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: gen }, limits.text_timeout_ms);
      if (d && d.promptFeedback && d.promptFeedback.blockReason) throw LessonError('blocked', 'Gemini chặn yêu cầu: ' + d.promptFeedback.blockReason, { model: model });
      var cand = (d && d.candidates && d.candidates[0]) || {};
      var text = ((cand.content && cand.content.parts) || []).filter(function (p) { return p && !p.thought && typeof p.text === 'string'; }).map(function (p) { return p.text; }).join('').trim();
      var finish = String(cand.finishReason || '');
      if (finish === 'MAX_TOKENS') throw LessonError('max_tokens', 'Gemini output bị cắt do MAX_TOKENS.', { model: model });
      if (/SAFETY|RECITATION|PROHIBITED|BLOCKLIST|SPII/.test(finish) && !text) throw LessonError('blocked', 'Gemini dừng vì ' + finish, { model: model });
      if (!text) throw LessonError('empty', 'Gemini không trả nội dung.', { model: model });
      return text;
    }

    async function rotateCalls(models, budget, attempt, label) {
      var calls = 0, spent = 0, last = null, counts = {};
      var bump = function (k) { counts[k] = (counts[k] || 0) + 1; return counts[k]; };
      if (!keys().length) throw LessonError('no_key', 'Chưa có Gemini API key.');
      var order = alive(models);
      if (!order.length) throw LessonError('no_model', 'Không có model khả dụng.');
      for (var mi = 0; mi < order.length; mi++) {
        var model = order[mi], retriedServer = false, retriedParse = false;
        var ks = rotate(usableKeys());
        if (!ks.length) throw LessonError('all_keys_invalid', 'Không còn key hợp lệ.', { calls: calls });
        var ki = 0;
        while (ki < ks.length) {
          var key = ks[ki];
          if (state.badKeys[key] || quotaBlocked(key, model) || state.denied[key + '|' + model]) { ki++; continue; }
          if (spent >= budget) { if (last) { last.budgetExhausted = true; throw last; } throw LessonError('budget', 'Đã dùng hết số lần thử.', { calls: calls }); }
          calls++; spent++;
          try {
            var value = await attempt(model, key);
            return { value: value, model: model, keyIndex: keys().indexOf(key), calls: calls };
          } catch (e) {
            last = e; e.calls = calls;
            log(label + ' ' + model + ' key#' + (keys().indexOf(key) + 1) + ': ' + (e.kind || 'error') + (e.httpStatus ? ' ' + e.httpStatus : ''));
            var kind = e.kind || 'unknown';
            if (kind === 'key_invalid' || kind === 'quota' || kind === 'model_not_found' || kind === 'forbidden') spent--;
            if (kind === 'key_invalid') { state.badKeys[key] = true; ki++; if (!usableKeys().length) throw LessonError('all_keys_invalid', 'Không còn key hợp lệ.', { httpStatus: e.httpStatus, calls: calls }); continue; }
            if (kind === 'quota') { state.quota[key + '|' + model] = now() + Math.min(600, Math.max(30, e.retryAfter || 60)) * 1000; ki++; continue; }
            if (kind === 'model_not_found') { state.deadModels[model] = now() + 6 * 3600 * 1000; break; }
            if (kind === 'json_mode_unsupported' && !state.noJsonMode[model]) { state.noJsonMode[model] = true; continue; }
            if (kind === 'region_blocked' || kind === 'blocked' && bump('blocked') >= 2) throw e;
            if (kind === 'forbidden') { state.denied[key + '|' + model] = true; ki++; continue; }
            if (kind === 'bad_request') { if (bump('bad') >= 2) throw e; break; }
            if (kind === 'server' || kind === 'overloaded') {
              if (!retriedServer && bump('server') <= 2) { retriedServer = true; await sleep(1500); continue; }
              break;
            }
            if (kind === 'timeout') { if (bump('timeout') >= 2) throw e; break; }
            if (kind === 'network') { if (bump('network') >= 2) throw e; await sleep(1000); continue; }
            if (kind === 'max_tokens') { if (bump('max_tokens') >= 2) throw e; break; }
            if (kind === 'bad_json' || kind === 'empty' || kind === 'bad_audio') { if (!retriedParse) { retriedParse = true; continue; } break; }
            if (kind === 'blocked') break;
            if (bump('unknown') >= 2) throw e;
            break;
          }
        }
      }
      if (last) throw last;
      throw LessonError('quota', 'Tất cả key đang bị giới hạn.', { calls: calls });
    }

    async function generateJson(prompt, opts) {
      opts = opts || {};
      var budget = opts.maxCalls || limits.max_gemini_calls;
      var r = await rotateCalls(opts.models || options.models, budget, async function (model, key) {
        var jsonMode = !state.noJsonMode[model];
        var raw = await textCall(prompt + '\n\nReturn exactly one valid JSON object and nothing else. No Markdown fences.', key, model, jsonMode);
        return parseLessonJson(raw);
      }, opts.label || 'text');
      return { data: r.value, model: r.model, keyIndex: r.keyIndex, calls: r.calls };
    }

    var SHAPES = ['voice', 'prebuilt_lang', 'prebuilt'];
    function defaultShape(model) { return /gemini-(2\.\d|3\.[0-7])-/.test(model) ? 'prebuilt_lang' : 'voice'; }
    function ttsBody(text, voice, languageCode, shape) {
      var speech = shape === 'voice' ? { voiceConfig: { voice: voice } } : { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } };
      if (shape === 'prebuilt_lang' && languageCode) speech.languageCode = languageCode;
      return { contents: [{ role: 'user', parts: [{ text: text }] }], generationConfig: { responseModalities: ['AUDIO'], speechConfig: speech } };
    }
    async function ttsCall(text, key, model, voice, languageCode) {
      var tried = {}, shape = state.ttsShape[model] || defaultShape(model), lastErr = null;
      for (var n = 0; n < SHAPES.length; n++) {
        tried[shape] = true;
        try {
          var d = await post(model, key, ttsBody(text, voice, languageCode, shape), limits.tts_timeout_ms);
          state.ttsShape[model] = shape;
          var part = extractAudio(d);
          if (!part) throw LessonError('bad_audio', 'Gemini TTS không trả audio.', { model: model });
          return decodeAudio(part.data, part.mime);
        } catch (e) {
          lastErr = e;
          if (e.kind !== 'bad_request') throw e;
          shape = SHAPES.filter(function (s) { return !tried[s]; })[0];
          if (!shape) break;
        }
      }
      throw lastErr;
    }

    async function synthesize(text, opts) {
      opts = opts || {};
      text = String(text || '').trim();
      if (!text) throw LessonError('bad_audio', 'Không có nội dung để đọc.');
      var voices = (options.ttsVoices || []).filter(Boolean);
      var voice = opts.voice || voices[Math.floor(Math.random() * voices.length)] || 'Kore';
      var chunks = splitForTts(text, opts.maxChars || 2800);
      var models = options.ttsModels || [], parts = [], used = null, calls = 0;
      for (var i = 0; i < chunks.length; i++) {
        var r = await rotateCalls(used ? [used].concat(models.filter(function (m) { return m !== used; })) : models, opts.maxCalls || 4, function (model, key) {
          return ttsCall(chunks[i], key, model, voice, opts.languageCode);
        }, 'tts');
        used = r.model; calls += r.calls; parts.push(r.value);
      }
      var audio = joinAudio(parts);
      audio.model = used; audio.voice = voice; audio.calls = calls; audio.chunks = chunks.length;
      return audio;
    }

    // ------------------------------------------------------------ TTS MỘT REQUEST DUY NHẤT (audio bài học mới)
    // Khác synthesize(): không chia chunk, không ghép audio, không xoay key/model, không thử payload khác,
    // không retry. Chọn đúng 1 cặp (model, key) trước khi gửi, gửi đúng 1 HTTP POST, lỗi thì dừng.
    async function synthesizeOnce(text, opts) {
      opts = opts || {};
      text = String(text || '').trim();
      var info = { httpRequestCount: 0, model: '', voice: '', shape: '', status: 'not_sent' };
      var stop = function (kind, msg) { return LessonError(kind, msg, { ttsInfo: info, ttsStatus: 'failed' }); };
      if (!text) throw stop('bad_audio', 'Không có nội dung để đọc.');
      if (!keys().length) throw stop('no_key', 'Chưa có Gemini API key.');
      var ks = usableKeys();
      if (!ks.length) throw stop('all_keys_invalid', 'Không còn key hợp lệ.');
      var order = alive(options.ttsModels || []);
      if (!order.length) throw stop('no_model', 'Không có model TTS khả dụng.');
      var model = '', key = '';
      for (var mi = 0; mi < order.length && !model; mi++) {
        for (var ki = 0; ki < ks.length; ki++) {
          if (!quotaBlocked(ks[ki], order[mi]) && !state.denied[ks[ki] + '|' + order[mi]]) { model = order[mi]; key = ks[ki]; break; }
        }
      }
      if (!model) throw stop('quota', 'Tất cả key đang bị giới hạn cho model TTS.');
      var voices = (options.ttsVoices || []).filter(Boolean);
      var voice = opts.voice || voices[Math.floor(Math.random() * voices.length)] || 'Kore';
      var shape = state.ttsShape[model] || defaultShape(model);
      // Không gửi languageCode: script trộn Việt–Anh, model TTS tự nhận diện ngôn ngữ từng đoạn.
      var body = ttsBody(text, voice, opts.languageCode || '', shape);
      info.model = model; info.voice = voice; info.shape = shape;
      var timeout = opts.timeoutMs || limits.single_tts_timeout_ms || Math.max(limits.tts_timeout_ms || 0, 240000);
      info.httpRequestCount = 1; info.status = 'sent'; info.sentAt = now();
      if (opts.jobId) { state.ttsHttpCount = state.ttsHttpCount || {}; state.ttsHttpCount[opts.jobId] = (state.ttsHttpCount[opts.jobId] || 0) + 1; }
      if (typeof opts.onHttpRequest === 'function') { try { opts.onHttpRequest(info); } catch (x) {} }
      var d;
      try {
        d = await post(model, key, body, timeout);
      } catch (e) {
        // Timeout / mất mạng: không biết Google đã xử lý hay chưa -> 'unknown'. Tuyệt đối không gửi lại.
        info.status = (e.kind === 'timeout' || e.kind === 'network') ? 'unknown' : 'failed';
        if (e.kind === 'key_invalid') state.badKeys[key] = true;
        if (e.kind === 'quota') state.quota[key + '|' + model] = now() + Math.min(600, Math.max(30, e.retryAfter || 60)) * 1000;
        if (e.kind === 'model_not_found') state.deadModels[model] = now() + 6 * 3600 * 1000;
        e.ttsInfo = info; e.ttsStatus = info.status;
        throw e;
      }
      state.ttsShape[model] = shape;
      var cand = (d && d.candidates && d.candidates[0]) || {};
      info.finishReason = String(cand.finishReason || '');
      var part = extractAudio(d);
      if (!part) { info.status = 'failed'; throw LessonError('bad_audio', 'Gemini TTS không trả audio' + (info.finishReason ? ' (' + info.finishReason + ')' : '') + '.', { model: model, ttsInfo: info, ttsStatus: 'failed' }); }
      var dec;
      try { dec = decodeAudio(part.data, part.mime); } catch (e) { info.status = 'failed'; e.ttsInfo = info; e.ttsStatus = 'failed'; throw e; }
      info.status = 'ok';
      if (dec.pcm) {
        var wav = pcmToWav([dec.pcm], dec.rate, dec.channels);
        return { bytes: wav, mime: 'audio/wav', seconds: dec.pcm.length / (dec.rate * dec.channels * 2), sourceMime: part.mime, model: model, voice: voice, info: info, httpRequestCount: 1 };
      }
      return { bytes: dec.opaque, mime: dec.mime, seconds: 0, sourceMime: part.mime, model: model, voice: voice, info: info, httpRequestCount: 1 };
    }

    return { generateJson: generateJson, synthesize: synthesize, synthesizeOnce: synthesizeOnce, fetch: fetchFn, state: state, limits: limits, usableKeys: usableKeys, keys: keys };
  }

  function splitForTts(text, maxChars) {
    var lines = String(text).split(/\n+/).map(function (x) { return x.trim(); }).filter(Boolean), out = [], cur = '';
    lines.forEach(function (line) {
      while (line.length > maxChars) {
        var cut = line.lastIndexOf('. ', maxChars); if (cut < maxChars * 0.4) cut = maxChars;
        var head = line.slice(0, cut + 1).trim(); line = line.slice(cut + 1).trim();
        if (cur) { out.push(cur); cur = ''; }
        out.push(head);
      }
      if (cur && (cur.length + line.length + 2) > maxChars) { out.push(cur); cur = ''; }
      cur = cur ? cur + '\n\n' + line : line;
    });
    if (cur) out.push(cur);
    return out;
  }
  function extractAudio(d) {
    var parts = (d && d.candidates && d.candidates[0] && d.candidates[0].content && d.candidates[0].content.parts) || [];
    for (var i = 0; i < parts.length; i++) {
      var x = parts[i] && (parts[i].inlineData || parts[i].inline_data);
      if (x && x.data) return { data: x.data, mime: x.mimeType || x.mime_type || '' };
    }
    return null;
  }
  function b64ToBytes(b64) {
    var bin = atob(String(b64).replace(/\s+/g, '')), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function ascii(bytes, o, n) { var s = ''; for (var i = 0; i < n; i++) s += String.fromCharCode(bytes[o + i]); return s; }
  function decodeAudio(b64, mime) {
    var bytes;
    try { bytes = b64ToBytes(b64); } catch (e) { throw LessonError('bad_audio', 'Dữ liệu audio không phải base64 hợp lệ.'); }
    mime = String(mime || '').toLowerCase();
    if (bytes.length > 60 * 1024 * 1024) throw LessonError('bad_audio', 'Audio quá lớn.');
    if (bytes.length >= 44 && ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WAVE') {
      var view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), pos = 12, fmt = null, data = null;
      while (pos + 8 <= bytes.length) {
        var id = ascii(bytes, pos, 4), size = view.getUint32(pos + 4, true), body = pos + 8;
        if (id === 'fmt ' && body + 16 <= bytes.length) fmt = { format: view.getUint16(body, true), channels: view.getUint16(body + 2, true), rate: view.getUint32(body + 4, true), bits: view.getUint16(body + 14, true) };
        if (id === 'data') { data = bytes.subarray(body, Math.min(bytes.length, body + size)); break; }
        pos = body + size + (size % 2);
      }
      if (!fmt || !data) throw LessonError('bad_audio', 'Tệp WAV thiếu phần fmt/data.');
      if (fmt.format !== 1 || fmt.bits !== 16) return checkOpaque(bytes, 'audio/wav');
      return checkPcm(data, fmt.rate, fmt.channels);
    }
    if (/audio\/(l16|pcm|linear16|x-raw)/.test(mime) || !mime) {
      var rm = mime.match(/rate=(\d+)/), cm = mime.match(/channels=(\d+)/);
      return checkPcm(bytes, rm ? parseInt(rm[1], 10) : 24000, cm ? parseInt(cm[1], 10) : 1);
    }
    return checkOpaque(bytes, mime);
  }
  function checkOpaque(bytes, mime) {
    if (bytes.length < 1000) throw LessonError('bad_audio', 'Audio rỗng hoặc quá ngắn.');
    return { opaque: bytes, mime: mime || 'audio/wav' };
  }
  function checkPcm(pcm, rate, channels) {
    if (!(rate >= 8000 && rate <= 48000)) rate = 24000;
    if (!(channels >= 1 && channels <= 2)) channels = 1;
    if (pcm.length % 2) pcm = pcm.subarray(0, pcm.length - 1);
    if (pcm.length < rate * channels * 2 * 0.25) throw LessonError('bad_audio', 'Audio rỗng hoặc quá ngắn.');
    var step = Math.max(2, Math.floor(pcm.length / 4000) & ~1), loud = false;
    for (var i = 0; i + 1 < pcm.length; i += step) {
      var v = pcm[i] | (pcm[i + 1] << 8); if (v & 0x8000) v -= 0x10000;
      if (v > 64 || v < -64) { loud = true; break; }
    }
    if (!loud) throw LessonError('bad_audio', 'Audio chỉ có khoảng lặng.');
    return { pcm: pcm, rate: rate, channels: channels };
  }
  function pcmToWav(chunks, rate, channels) {
    var total = chunks.reduce(function (n, c) { return n + c.length; }, 0);
    var buffer = new ArrayBuffer(44 + total), view = new DataView(buffer), out = new Uint8Array(buffer);
    var put = function (o, s) { for (var i = 0; i < s.length; i++) view.setUint8(o + i, s.charCodeAt(i)); };
    put(0, 'RIFF'); view.setUint32(4, 36 + total, true); put(8, 'WAVE'); put(12, 'fmt '); view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); view.setUint16(22, channels, true); view.setUint32(24, rate, true);
    view.setUint32(28, rate * channels * 2, true); view.setUint16(32, channels * 2, true); view.setUint16(34, 16, true);
    put(36, 'data'); view.setUint32(40, total, true);
    var off = 44; chunks.forEach(function (c) { out.set(c, off); off += c.length; });
    return out;
  }
  function joinAudio(parts) {
    if (!parts.length) throw LessonError('bad_audio', 'Không có audio.');
    var pcmParts = parts.filter(function (p) { return p.pcm; });
    if (pcmParts.length === parts.length) {
      var rate = pcmParts[0].rate, ch = pcmParts[0].channels;
      var same = pcmParts.filter(function (p) { return p.rate === rate && p.channels === ch; });
      var bytes = pcmToWav(same.map(function (p) { return p.pcm; }), rate, ch);
      return { bytes: bytes, mime: 'audio/wav', seconds: (bytes.length - 44) / (rate * ch * 2) };
    }
    var first = parts[0];
    if (parts.length > 1) throw LessonError('bad_audio', 'Không ghép được các đoạn audio định dạng ' + (first.mime || '?'));
    return { bytes: first.opaque || pcmToWav([first.pcm], first.rate, first.channels), mime: first.mime || 'audio/wav', seconds: 0 };
  }

  function lessonAudioText(lesson) {
    var lines = [], src = Array.isArray(lesson && lesson.audio_script) && lesson.audio_script.length ? lesson.audio_script : (lesson && lesson.dialogue);
    (src || []).forEach(function (t) { if (t && t.text) lines.push(String(t.text).trim()); });
    if (!lines.length) ((lesson && lesson.situations) || []).forEach(function (s) { ((s && s.dialogue) || []).forEach(function (t) { if (t && t.text) lines.push(String(t.text).trim()); }); });
    return lines.join('\n\n');
  }
  // ------------------------------------------------------------------ hướng dẫn học tiếng Việt (mỗi bài một kiểu)
  // Ưu tiên study_guide_vi do Gemini viết riêng cho bài; bài cũ/bài kho không có thì tự soạn từ chính nội dung bài,
  // chọn 1 trong nhiều "cách dạy" theo mã băm của bài nên mỗi bài một lộ trình, một lời dẫn khác nhau.
  function gs(v) { return v == null ? '' : String(v).replace(/\s+/g, ' ').trim(); }
  function gHash(s) { var h = 2166136261; s = String(s || ''); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul ? Math.imul(h, 16777619) : (h * 16777619) | 0; } return h >>> 0; }
  function gPick(arr, seed, salt) { return arr.length ? arr[gHash(String(seed) + '|' + (salt || '')) % arr.length] : ''; }
  function gQuote(t) { t = gs(t).replace(/^["“”']+|["“”']+$/g, ''); return t ? '“' + t + '”' : ''; }
  function gDot(t) { t = gs(t); return t && !/[.!?…:]["”')]?$/.test(t) ? t + '.' : t; }
  function gFacts(lesson) {
    lesson = lesson || {};
    var level = gs(lesson.level || 'A2').toUpperCase();
    var mode = (level === 'C1' || level === 'C2') ? 'immersion' : (level === 'B1' || level === 'B2') ? 'balanced' : 'support';
    var vocab = (Array.isArray(lesson.vocabulary) ? lesson.vocabulary : []).filter(function (v) { return v && gs(v.word); });
    var sits = (Array.isArray(lesson.situations) ? lesson.situations : []).filter(function (s) { return s && typeof s === 'object'; });
    var lines = [];
    sits.forEach(function (s) { (Array.isArray(s.dialogue) ? s.dialogue : []).forEach(function (t) { if (t && gs(t.text)) lines.push({ speaker: gs(t.speaker), text: gs(t.text) }); }); });
    if (!lines.length) (Array.isArray(lesson.dialogue) ? lesson.dialogue : []).forEach(function (t) { if (t && gs(t.text)) lines.push({ speaker: gs(t.speaker), text: gs(t.text) }); });
    var speakers = []; lines.forEach(function (l) { if (l.speaker && speakers.indexOf(l.speaker) < 0) speakers.push(l.speaker); });
    var gp = lesson.grammar_point && typeof lesson.grammar_point === 'object' ? lesson.grammar_point : {};
    var pr = lesson.pronunciation && typeof lesson.pronunciation === 'object' ? lesson.pronunciation : {};
    var sp = lesson.speaking && typeof lesson.speaking === 'object' ? lesson.speaking : {};
    var spp = lesson.speaking_prompt, prompts = [];
    (Array.isArray(sp.prompts) ? sp.prompts : []).forEach(function (p) { p = gs(typeof p === 'object' && p ? (p.question || p.prompt) : p); if (p) prompts.push(p); });
    if (spp && typeof spp === 'object') [spp.prompt_1, spp.prompt_2].forEach(function (p) { p = gs(p); if (p && prompts.indexOf(p) < 0) prompts.push(p); });
    else if (gs(spp) && prompts.indexOf(gs(spp)) < 0) prompts.push(gs(spp));
    var words = vocab.map(function (v) { return gs(v.word); });
    var good = lines.filter(function (l) { return l.text.length >= 12 && l.text.length <= 95; });
    var w0 = (words[0] || '').toLowerCase();
    var keyLine = (good.filter(function (l) { return w0 && l.text.toLowerCase().indexOf(w0) >= 0; })[0] || good[1] || good[0] || lines[0] || {}).text || '';
    var mistakes = vocab.filter(function (v) { return gs(v.common_mistake); });
    return {
      seed: gs(lesson.title) + '|' + gs(lesson.place) + '|' + gs(lesson.situation) + '|' + words.slice(0, 3).join(','),
      title: gs(lesson.title) || 'bài học này', place: gs(lesson.place), situation: gs(lesson.situation), level: level, mode: mode,
      minutes: parseInt(lesson.estimated_time, 10) || 0,
      vocab: vocab, words: words, sits: sits, sit1: sits[0] ? gs(sits[0].title) : '', sitCount: sits.length,
      lines: lines, speakers: speakers, keyLine: keyLine, firstLine: (lines[0] || {}).text || '',
      gTitle: gs(gp.title), gStruct: gs(gp.structure), gMistake: gs(gp.common_mistake), gExample: gs((Array.isArray(gp.examples) ? gp.examples : [])[0]),
      prTarget: gs(pr.target), prTip: gs(pr.mouth_tip), prDrill: gs((Array.isArray(pr.drill_sentences) ? pr.drill_sentences : [])[0]),
      pairs: (Array.isArray(pr.minimal_pairs) ? pr.minimal_pairs : []).map(gs).filter(Boolean),
      prompts: prompts, p1: prompts[0] || '', mistakes: mistakes,
      instr: gs(sp.instruction_vi) || gs(spp && typeof spp === 'object' ? spp.instruction_vi : ''),
      tip: gs(lesson.lesson_tip),
    };
  }
  function gWords(f, n) { return f.words.slice(0, n).map(function (w) { return '“' + w + '”'; }).join(', '); }
  function gWhere(f) { return f.place ? (f.situation ? f.place + ' (' + f.situation + ')' : f.place) : (f.situation || f.title); }
  function gModeLine(f, seed) {
    if (f.mode === 'immersion') return gPick(['Cố gắng nghĩ thẳng bằng tiếng Anh, đừng dịch từng câu trong đầu.', 'Nếu quên từ, hãy diễn đạt vòng bằng tiếng Anh thay vì dừng lại.', 'Hãy nói liền mạch như đang trò chuyện thật, chấp nhận vài lỗi nhỏ.'], seed, 'm');
    if (f.mode === 'balanced') return gPick(['Ưu tiên nói bằng tiếng Anh; bí ý thì nói những gì bạn chắc trước rồi thêm dần.', 'Đừng chờ câu hoàn hảo, nói ra trước rồi tự sửa lại cho tự nhiên hơn.', 'Hãy cố gắng nói cả câu, nếu vấp thì nói lại từ đầu cụm từ đó.'], seed, 'm');
    return gPick(['Lần đầu cứ nói chậm và rõ từng cụm, sai cũng không sao.', 'Hãy tách câu thành từng cụm ngắn, nói chắc từng cụm rồi mới ghép lại.', 'Nghe mẫu một lần, nhẩm theo khẽ, rồi mới nói to cả câu.'], seed, 'm');
  }
  var G_APPROACHES = [
    { id: 'mission', icon: '🎭', name: 'Nhiệm vụ nhập vai', ok: function (f) { return f.lines.length >= 2; }, build: function (f, s) {
      var YOU = /^(you|me|i|learner|student|bạn|tôi)$/i;
      var you = f.speakers.filter(function (x) { return YOU.test(x); })[0];
      var me = you || f.speakers[1] || f.speakers[0] || 'nhân vật chính';
      var other = f.speakers.filter(function (x) { return x !== me; })[0] || 'người đối diện';
      var meName = YOU.test(me) ? 'bạn (vai “' + me + '”)' : me;
      return {
        hook: gPick([YOU.test(me) ? 'Hôm nay bạn không chỉ học: bạn là người trực tiếp lên tiếng ở ' + gWhere(f) + '.' : 'Hôm nay bạn không chỉ học, bạn sẽ "vào vai" ' + me + ' ở ' + gWhere(f) + '.', 'Tưởng tượng bạn đang đứng ở ' + gWhere(f) + ' và người cần lên tiếng chính là bạn.', 'Nhiệm vụ của bạn: xử lý trọn vẹn tình huống ở ' + gWhere(f) + ' bằng tiếng Anh.'], s, 'h'),
        steps: [
          { title: 'Quan sát cảnh', action: 'Đọc tình huống' + (f.sit1 ? ' “' + f.sit1 + '”' : '') + ' và nghe hội thoại một lượt, chỉ để nắm ai cần gì.' },
          { title: 'Nhặt "vũ khí"', action: 'Thuộc ' + (f.words.length ? gWords(f, 3) : 'các từ khóa của bài') + ' — đây là những từ ' + meName + ' dùng nhiều nhất.' },
          { title: 'Tập lời thoại', action: 'Đọc to phần của ' + meName + ', chú ý câu ' + (gQuote(f.keyLine) || 'quan trọng nhất') + '.' },
          { title: 'Diễn thật', action: 'Che lời thoại, tự nói phần của ' + meName + ' khi ' + other + ' hỏi. Ghi âm lại nếu được.' },
        ],
        coach: (YOU.test(me) ? 'Bạn sẽ nói phần của chính mình trong hội thoại. ' : 'Bạn sẽ đóng vai ' + me + '. ') + (f.keyLine ? 'Câu quan trọng nhất cần nói được là: ' + gDot(f.keyLine) + ' ' : '') + gModeLine(f, s) + ' Khi đã trôi chảy, hãy thử đổi một chi tiết nhỏ như tên, giờ hay số lượng rồi nói lại.',
        challenge: 'Đóng vai trọn tình huống một lần mà không nhìn lời thoại.',
      };
    } },
    { id: 'detective', icon: '🕵️', name: 'Thám tử săn lỗi sai', ok: function (f) { return f.mistakes.length >= 1 || !!f.gMistake; }, build: function (f, s) {
      var m = f.mistakes[0], mtxt = m ? gs(m.common_mistake) : f.gMistake;
      return {
        hook: gPick(['Người Việt hay "vấp" ở vài chỗ trong bài này. Hôm nay bạn là thám tử đi tìm chúng trước khi chúng tìm ra bạn.', 'Bài này giấu vài cái bẫy quen thuộc với người Việt. Tìm ra bẫy là bạn đã giỏi hơn một nửa.'], s, 'h'),
        steps: [
          { title: 'Đọc hồ sơ vụ án', action: 'Lướt từ vựng và ngữ pháp, để ý các dòng ⚠️ lỗi thường gặp.' },
          { title: 'Manh mối số 1', action: (m ? '“' + gs(m.word) + '”: ' : '') + gDot(mtxt) },
          f.gTitle ? { title: 'Manh mối số 2', action: 'Điểm ngữ pháp “' + f.gTitle + '”' + (f.gStruct ? ' theo khuôn ' + f.gStruct : '') + '. Tìm nó trong hội thoại.' } : { title: 'Truy vết', action: 'Tìm các từ mới trong hội thoại và xem chúng được dùng thế nào.' },
          { title: 'Phá án', action: 'Làm phần Luyện tập và Mini quiz, câu nào sai thì quay lại đúng "manh mối" đó.' },
        ],
        coach: 'Trong bài này có một lỗi người Việt rất hay mắc: ' + gDot(mtxt) + ' ' + (f.keyLine ? 'Hãy nói thật chuẩn câu: ' + gDot(f.keyLine) + ' ' : '') + gModeLine(f, s) + ' Nghe lại bản ghi của mình và tự bắt lỗi trước khi xem đáp án.',
        challenge: 'Tự đặt 2 câu mới dùng đúng chỗ dễ sai nhất của bài.',
      };
    } },
    { id: 'shadow', icon: '🎧', name: 'Nghe và nói đuổi', ok: function (f) { return f.lines.length >= 3; }, build: function (f, s) {
      return {
        hook: gPick(['Cách người bản xứ học nói rất đơn giản: nghe thật nhiều và nói đuổi theo. Bài ' + f.title + ' rất hợp để thử cách này.', 'Hôm nay tai sẽ dẫn đường cho miệng: nghe kỹ hội thoại rồi nói đuổi theo từng câu.'], s, 'h'),
        steps: [
          { title: 'Nghe không nhìn chữ', action: 'Bật audio hội thoại, đoán xem ' + (f.speakers.length ? f.speakers.slice(0, 2).join(' và ') : 'hai người') + ' đang giải quyết chuyện gì.' },
          { title: 'Nghe có chữ', action: 'Đọc theo lời thoại, gạch chân ' + (f.words.length ? gWords(f, 3) : 'các từ mới') + '.' },
          { title: 'Nói đuổi', action: 'Bấm 🔊 từng câu, nói lặp lại ngay sau mẫu, bắt chước cả ngữ điệu.' },
          { title: 'Nói đè', action: 'Bật lại audio và nói cùng lúc với người đọc, không nhìn chữ.' },
        ],
        coach: 'Hãy nghe hội thoại một lần mà không nhìn chữ. Sau đó nói đuổi theo từng câu, bắt chước cả nhịp và ngữ điệu. ' + (f.firstLine ? 'Bắt đầu với câu: ' + gDot(f.firstLine) + ' ' : '') + gModeLine(f, s),
        challenge: 'Nói đè trọn đoạn hội thoại cùng audio mà không bị bỏ lại phía sau.',
      };
    } },
    { id: 'story', icon: '📖', name: 'Kể lại câu chuyện', ok: function (f) { return f.sitCount >= 1 && f.words.length >= 3; }, build: function (f, s) {
      return {
        hook: gPick(['Mỗi tình huống trong bài là một câu chuyện nhỏ ở ' + gWhere(f) + '. Hiểu câu chuyện thì nhớ từ rất lâu.', 'Thay vì học thuộc từng từ, hôm nay bạn sẽ biến bài học thành một câu chuyện của chính mình.'], s, 'h'),
        steps: [
          { title: 'Đọc truyện', action: 'Đọc ' + (f.sitCount > 1 ? f.sitCount + ' tình huống' : 'tình huống') + ' và hội thoại; tóm tắt bằng tiếng Việt trong 1 câu.' },
          { title: 'Chọn 3 từ', action: 'Chọn ' + gWords(f, 3) + ' làm "xương sống" của câu chuyện.' },
          { title: 'Kể lại', action: 'Kể lại chuyện bằng tiếng Anh trong 3–4 câu, dùng đủ 3 từ đã chọn.' },
          { title: 'Đổi góc nhìn', action: 'Kể lại lần nữa nhưng từ góc nhìn ' + (f.speakers[0] ? 'của ' + f.speakers[0] : 'nhân vật còn lại') + '.' },
        ],
        coach: 'Sau khi đọc xong hội thoại, hãy kể lại câu chuyện bằng tiếng Anh trong ba, bốn câu. Cố gắng dùng các từ ' + f.words.slice(0, 3).join(', ') + '. ' + gModeLine(f, s) + ' Kể lần hai sẽ luôn tự nhiên hơn lần một.',
        challenge: 'Kể lại câu chuyện trong 45 giây, dùng ít nhất 4 từ mới.',
      };
    } },
    { id: 'sprint', icon: '⏱️', name: 'Thử thách tốc độ', ok: function (f) { return f.words.length >= 4; }, build: function (f, s) {
      var mins = f.minutes || 15;
      return {
        hook: gPick(['Bài này chia thành các "hiệp" ngắn. Đặt đồng hồ và xem bạn chinh phục ' + f.title + ' nhanh đến đâu.', 'Không cần ngồi lâu: khoảng ' + mins + ' phút tập trung là đủ để làm chủ bài này.'], s, 'h'),
        steps: [
          { title: 'Hiệp 1 · 3 phút', action: 'Lướt ' + f.words.length + ' từ vựng, che nghĩa và tự đoán, lật lại kiểm tra.' },
          { title: 'Hiệp 2 · 4 phút', action: 'Nghe và đọc hội thoại, tìm nhanh các từ vừa học.' },
          { title: 'Hiệp 3 · 3 phút', action: f.gTitle ? 'Nắm khuôn “' + f.gTitle + '” và đặt ngay 2 câu.' : 'Đặt 2 câu với từ mới.' },
          { title: 'Hiệp chót', action: 'Làm Mini quiz, đặt mục tiêu đúng từ 80% trở lên.' },
        ],
        coach: 'Hãy tự bấm giờ một phút và trả lời gợi ý' + (f.p1 ? ': ' + gDot(f.p1) : ' trong bài.') + ' ' + gModeLine(f, s) + ' Hết giờ, nghe lại và nói thêm một lần nữa, lần này cố gắng không ngắt quãng.',
        challenge: 'Trong 1 phút nói được ít nhất 5 câu về chủ đề, dùng 3 từ mới.',
      };
    } },
    { id: 'teach', icon: '👩‍🏫', name: 'Dạy lại cho người khác', ok: function (f) { return !!f.gTitle; }, build: function (f, s) {
      return {
        hook: gPick(['Cách nhớ lâu nhất là dạy lại cho người khác. Học xong bài này, bạn sẽ là "giáo viên" giải thích “' + f.gTitle + '”.', 'Hôm nay bạn học để có thể giảng lại cho một người bạn, đó là cách hiểu sâu nhất.'], s, 'h'),
        steps: [
          { title: 'Hiểu khuôn câu', action: 'Đọc kỹ “' + f.gTitle + '”' + (f.gStruct ? ': ' + f.gStruct : '') + '.' },
          { title: 'Tìm ví dụ thật', action: 'Tìm 2 câu trong hội thoại dùng đúng khuôn này' + (f.gExample ? ', ví dụ ' + gQuote(f.gExample) : '') + '.' },
          { title: 'Giảng thử', action: 'Giải thích bằng tiếng Việt trong 3 câu: dùng khi nào, ghép ra sao, hay sai ở đâu.' },
          { title: 'Ra đề', action: 'Tự đặt 2 câu đố cho "học trò" rồi tự trả lời bằng tiếng Anh.' },
        ],
        coach: 'Điểm ngữ pháp trọng tâm hôm nay là ' + f.gTitle + '. ' + (f.gExample ? 'Ví dụ: ' + gDot(f.gExample) + ' ' : '') + 'Hãy nói một câu của riêng bạn theo đúng khuôn này. ' + gModeLine(f, s),
        challenge: 'Giải thích “' + f.gTitle + '” cho một người bạn và đưa 2 ví dụ của riêng bạn.',
      };
    } },
    { id: 'wordmap', icon: '🗺️', name: 'Bản đồ từ vựng', ok: function (f) { return f.words.length >= 5; }, build: function (f, s) {
      return {
        hook: gPick(['Từ vựng hôm nay sẽ không nằm rời rạc: bạn sẽ xếp chúng thành một tấm bản đồ quanh ' + gWhere(f) + '.', f.words.length + ' từ mới của bài là ' + f.words.length + ' "địa điểm" trên bản đồ. Hãy vẽ đường nối chúng lại.'], s, 'h'),
        steps: [
          { title: 'Đặt tâm bản đồ', action: 'Viết “' + (f.place || f.title) + '” ở giữa giấy hoặc trong đầu.' },
          { title: 'Chia nhánh', action: 'Xếp các từ ' + gWords(f, 5) + ' vào 2–3 nhóm: người, việc làm, đồ vật…' },
          { title: 'Gắn câu', action: 'Mỗi nhóm chọn 1 câu ví dụ từ bài để "neo" lại.' },
          { title: 'Đi một vòng', action: 'Nhìn bản đồ, nói một đoạn ngắn đi qua mọi nhánh.' },
        ],
        coach: 'Hãy nhìn danh sách từ và nói một câu cho mỗi nhóm từ. Ví dụ, bắt đầu với từ ' + gDot(f.words[0]) + ' ' + gModeLine(f, s) + ' Sau đó ghép các câu lại thành một đoạn ngắn.',
        challenge: 'Che danh sách từ, tự nhớ lại ít nhất ' + Math.min(f.words.length, 6) + ' từ và đặt câu với từng từ.',
      };
    } },
    { id: 'sound', icon: '👄', name: 'Chuẩn âm trước, nói sau', ok: function (f) { return !!f.prTarget; }, build: function (f, s) {
      return {
        hook: gPick(['Nói đúng nhưng phát âm lệch thì người nghe vẫn khó hiểu. Bài này bắt đầu từ âm “' + f.prTarget + '”.', 'Hôm nay ta "sửa miệng" trước: âm “' + f.prTarget + '” sẽ xuất hiện khắp bài ' + f.title + '.'], s, 'h'),
        steps: [
          { title: 'Làm quen âm', action: 'Đọc phần Phát âm, ' + (f.prTip ? 'chú ý: ' + gDot(f.prTip) : 'quan sát khẩu hình.') },
          f.pairs.length ? { title: 'Phân biệt cặp âm', action: 'Đọc to: ' + f.pairs.slice(0, 3).join(' · ') + '.' } : { title: 'Luyện chậm', action: 'Nói từng từ mới thật chậm, rõ âm cuối.' },
          { title: 'Đưa âm vào câu', action: 'Nói câu ' + (gQuote(f.prDrill || f.keyLine) || 'luyện tập') + ' ba lần, nhanh dần.' },
          { title: 'Vào hội thoại', action: 'Đọc to hội thoại, giữ đúng âm vừa luyện.' },
        ],
        coach: 'Trọng tâm phát âm của bài là ' + gDot(f.prTarget) + ' ' + (f.prTip ? gDot(f.prTip) + ' ' : '') + ((f.prDrill || f.keyLine) ? 'Hãy nói câu: ' + gDot((f.prDrill || f.keyLine)) + ' ' : '') + gModeLine(f, s),
        challenge: 'Ghi âm cả đoạn hội thoại và nghe lại xem âm “' + f.prTarget + '” đã chuẩn chưa.',
      };
    } },
  ];
  function lessonGuide(lesson) {
    lesson = lesson || {};
    var ai = lesson.study_guide_vi;
    if (ai && typeof ai === 'object' && (gs(ai.hook) || gs(ai.speaking_coach) || (Array.isArray(ai.steps) && ai.steps.length))) {
      var steps = (Array.isArray(ai.steps) ? ai.steps : []).map(function (x) { return typeof x === 'object' && x ? { title: gs(x.title), action: gs(x.action) } : { title: '', action: gs(x) }; }).filter(function (x) { return x.title || x.action; });
      return { source: 'ai', icon: '🧭', approach: gs(ai.approach) || 'Lộ trình riêng cho bài này', hook: gs(ai.hook), steps: steps, coach: gs(ai.speaking_coach), challenge: gs(ai.challenge) };
    }
    var f = gFacts(lesson), seed = f.seed;
    var pool = G_APPROACHES.filter(function (a) { try { return a.ok(f); } catch (e) { return false; } });
    if (!pool.length) {
      return { source: 'auto', icon: '🧭', approach: 'Học từng bước', hook: (f.title === 'bài học này' ? 'Bài học này' : 'Bài ' + f.title) + ' giúp bạn xử lý một tình huống thật bằng tiếng Anh.',
        steps: [{ title: 'Đọc', action: 'Đọc phần giới thiệu và hội thoại.' }, { title: 'Học từ', action: 'Học các từ mới và câu mẫu.' }, { title: 'Nói', action: 'Nói lại các câu mẫu thật rõ.' }],
        coach: (f.instr ? gDot(f.instr) + ' ' : '') + (f.p1 ? 'Gợi ý để bắt đầu: ' + gDot(f.p1) + ' ' : '') + gModeLine(f, seed), challenge: 'Tự nói lại 3 câu quan trọng nhất của bài mà không nhìn.' };
    }
    var a = pool[gHash(seed) % pool.length], g = a.build(f, seed);
    if (f.tip && gHash(seed + 'tip') % 2 === 0) g.challenge = g.challenge + ' Mẹo: ' + gDot(f.tip);
    var fix = function (t) { return gs(t).replace(/([.!?…])”\./g, '$1”').replace(/([.!?…])\./g, '$1'); };
    return { source: 'auto', icon: a.icon, approach: a.name, hook: fix(g.hook), steps: g.steps.filter(Boolean).map(function (x) { return { title: x.title, action: fix(x.action) }; }), coach: fix(g.coach), challenge: fix(g.challenge) };
  }
  function lessonGuidanceVi(lesson) {
    var g = lessonGuide(lesson);
    var parts = [g.hook, g.coach || '', g.challenge ? 'Thử thách cuối bài: ' + gDot(g.challenge) : ''];
    if (!g.coach) parts.splice(1, 0, g.steps.map(function (s, i) { return 'Bước ' + (i + 1) + (s.title ? ', ' + s.title : '') + ': ' + gDot(s.action); }).join(' '));
    return parts.map(gDot).filter(Boolean).join(' ');
  }
  function imagePromptRequest(lesson) {
    var compact = JSON.stringify({ title: lesson.title, place: lesson.place, situation: lesson.situation, introduction_en: lesson.introduction_en,
      vocabulary: (lesson.vocabulary || []).map(function (v) { return v && v.word; }).slice(0, 10),
      situations: (lesson.situations || []).map(function (s) { return s && { title: s.title, context_en: s.context_en }; }).slice(0, 6), image_scene: lesson.image_scene });
    return 'Create ONE production-ready English-learning illustration prompt for FLUX.2 Klein 4B based on this lesson. Return a JSON object with exactly one key named prompt. The prompt must be in English, under 120 words. No text, letters, logos, watermark, UI, poster, fake statistics. Make a clear realistic educational scene that helps a learner understand the lesson immediately. Lesson: ' + compact;
  }

  var STEPS = [
    { id: 'vip', label: 'Xác thực VIP' },
    { id: 'prepare', label: 'Chuẩn bị nội dung' },
    { id: 'generate', label: 'Gemini đang tạo bài học' },
    { id: 'validate', label: 'Đang kiểm tra chất lượng' },
    { id: 'image', label: 'Đang tạo ảnh minh họa' },
    { id: 'save', label: 'Đang lưu bài học' },
    { id: 'audio', label: 'Đang tạo audio bài học' },
    { id: 'sync', label: 'Đang căn thời gian từng đoạn' },
    { id: 'done', label: 'Hoàn tất' },
  ];

  function apiErrorVi(e, what) {
    if (!e) return what + ' thất bại.';
    if (e.kind === 'network' || e.kind === 'timeout') return 'Không kết nối được máy chủ WebApp. Hãy kiểm tra mạng rồi bấm Thử lại.';
    if (e.httpStatus === 401) return 'Phiên làm việc đã hết hạn. Hãy đóng trang này rồi mở lại.';
    return redact(e.message || (what + ' thất bại.'));
  }

  async function createLesson(deps, request) {
    request = request || {};
    var ui = deps.ui, api = deps.api, result = { ok: false, jobId: '', lesson: null, image: 'none', saved: false, audio: { main: 'none', transcribe: 'none', alignment: 'none' } };
    function fail(step, message, extra) { ui.step(step, 'fail', message); return Object.assign(result, { failedStep: step, error: message }, extra || {}); }

    ui.step('vip', 'run');
    var ctx;
    try {
      ctx = await api.post('/api/vip/lesson/context', { topic: request.topic || '', client_request_id: request.requestId || uid(), resume_job_id: request.resumeJobId || '' });
    } catch (e) {
      if (e.httpStatus === 403 && e.data && e.data.vip === false) return fail('vip', 'Tính năng này chỉ dành cho thành viên VIP đang còn hạn.', { code: 'vip_required' });
      return fail('vip', apiErrorVi(e, 'Xác thực VIP'), { code: e.kind || 'api', retry: 'restart' });
    }
    result.jobId = ctx.job_id;
    if (deps.onJob) deps.onJob(ctx.job_id, ctx);
    ui.step('vip', 'ok', ctx.resumed ? 'Tiếp tục bài đang tạo dở.' : '');

    ui.step('prepare', 'run');
    var lesson = null, model = '', gemini = null;
    if (ctx.already_done && ctx.lesson) { lesson = ctx.lesson; ui.step('generate', 'skip', 'Bài này đã được tạo trước đó.'); ui.step('validate', 'skip'); }
    try { gemini = deps.makeGemini(ctx); } catch (e) { return fail('prepare', redact(e.message)); }
    if (!lesson) {
      if (!gemini.keys().length) return fail('prepare', KIND_VI.no_key, { code: 'no_key', retry: 'resume' });
      if (!Array.isArray(ctx.models) || !ctx.models.length) return fail('prepare', KIND_VI.no_model, { code: 'no_model' });
    }
    var draft = null;
    try { draft = !lesson && deps.drafts ? await deps.drafts.get(ctx.job_id) : null; } catch (e) { draft = null; }
    ui.step('prepare', 'ok', ctx.context && ctx.context.place ? 'Bối cảnh: ' + ctx.context.place : (ctx.topic ? 'Chủ đề: ' + ctx.topic : ''));

    var feedback = '', rewrites = 0;
    while (!lesson) {
      var generated = draft; draft = null;
      if (generated && generated.lesson) {
        ui.step('generate', 'ok', 'Dùng lại nội dung đã tạo trước đó (không gọi lại Gemini).');
      } else {
        ui.step('generate', 'run', rewrites ? 'Gemini đang viết lại bài học...' : '');
        api.post('/api/vip/lesson/stage', { job_id: ctx.job_id, stage: 'GENERATING' }).catch(function () {});
        try {
          var g = await gemini.generateJson(ctx.prompt + feedback, { label: 'lesson' });
          generated = { lesson: g.data, model: g.model };
        } catch (e) {
          var msg = explain(e);
          api.post('/api/vip/lesson/stage', { job_id: ctx.job_id, stage: 'FAILED', failed_step: 'generate', error: (e.kind || 'error') + ': ' + redact(e.message) }).catch(function () {});
          return fail('generate', msg, { code: e.kind || 'gemini', retry: 'resume' });
        }
        if (ctx.personal && (!generated.lesson.personal_plan || typeof generated.lesson.personal_plan !== 'object')) {
          generated.lesson.personal_plan = { objective: ctx.personal.objective || '', why_vi: ctx.personal.why_vi || '', recall_items: ctx.personal.review || [] };
        }
        try { if (deps.drafts) await deps.drafts.set(ctx.job_id, generated); } catch (e) {  }
        ui.step('generate', 'ok', 'Model: ' + generated.model);
      }
      model = generated.model || '';
      ui.step('validate', 'run');
      try {
        var saved = await api.post('/api/vip/lesson/submit', { job_id: ctx.job_id, lesson: generated.lesson, model: model, defer_image: true });
        lesson = saved.lesson;
        try { if (deps.drafts) await deps.drafts.del(ctx.job_id); } catch (e) {}
        ui.step('validate', 'ok', (saved.repaired && saved.repaired.length) ? 'Đã tự bổ sung ' + saved.repaired.length + ' phần phụ còn thiếu.' : 'Đạt.');
      } catch (e) {
        var d = e.data || {};
        if (e.httpStatus === 422 && d.error_code === 'validation_failed') {
          try { if (deps.drafts) await deps.drafts.del(ctx.job_id); } catch (x) {}
          if (d.retryable && rewrites < 1) {
            rewrites++;
            feedback = '\n\nYOUR PREVIOUS ANSWER WAS REJECTED BY THE QUALITY CHECK (' + String(d.reason || '').slice(0, 120) + '). Write the complete lesson again and fix exactly that problem.';
            ui.step('validate', 'run', redact(d.message || '') + ' Đang yêu cầu Gemini viết lại...');
            continue;
          }
          return fail('validate', redact(d.message || 'Bài học chưa đạt kiểm tra chất lượng.') + ' Hãy bấm tạo bài mới.', { code: 'validation_failed', retry: 'new' });
        }
        if (e.httpStatus === 403 && d.vip === false) return fail('validate', 'VIP của bạn không còn hoạt động.', { code: 'vip_required' });
        if (e.httpStatus === 404 || e.httpStatus === 409) {
          try { if (deps.drafts) await deps.drafts.del(ctx.job_id); } catch (x) {}
          return fail('validate', redact(d.message || 'Job không còn hợp lệ.') + ' Hãy bấm tạo bài mới.', { code: d.error_code || 'job', retry: 'new' });
        }
        return fail('validate', apiErrorVi(e, 'Lưu bài học') + ' Nội dung Gemini đã tạo vẫn được giữ lại.', { code: e.kind || 'api', retry: 'resume' });
      }
    }
    result.lesson = lesson;
    ui.lesson(ctx.job_id, lesson, { model: model });

    await finishLesson(deps, ctx.job_id, lesson, gemini, result, ctx.already_done ? ctx : null);
    return result;
  }

  async function finishLesson(deps, jobId, lesson, gemini, result, known) {
    var ui = deps.ui, imageBlob = null;
    result = result || { ok: false, jobId: jobId, lesson: lesson, image: 'none', saved: false, audio: { main: 'none', transcribe: 'none', alignment: 'none' } };

    ui.step('image', 'run');
    try { imageBlob = await makeImage(deps, jobId, lesson, gemini, known); result.image = 'ok'; ui.image(jobId, imageBlob); ui.step('image', 'ok'); }
    catch (e) { result.image = 'fail'; result.imageError = apiErrorVi(e, 'Tạo ảnh'); ui.step('image', 'warn', result.imageError.replace(/[.\s]*$/, '.') + ' Bài học vẫn được giữ; bạn có thể tạo lại ảnh.'); }

    ui.step('save', 'run');
    try { await deps.store.saveLesson(jobId, lesson, imageBlob); result.saved = true; ui.step('save', 'ok', 'Đã lưu vĩnh viễn trên máy này.'); }
    catch (e) { result.saved = false; ui.step('save', 'warn', 'Chưa ghi được bài vào bộ nhớ máy (có thể bộ nhớ đầy). Bài vẫn còn bản sao trong dữ liệu app và sẽ tự khôi phục khi bạn mở lại.'); }

    // Một file audio duy nhất (1 request TTS) + Gemini 3.5 Transcribe để căn thời gian từng đoạn.
    var au = await makeLessonAudio(deps, jobId, lesson, gemini, {});
    result.audio = { main: au.tts, transcribe: au.transcribe, alignment: au.alignment, ttsHttpRequestCount: au.httpRequestCount, error: au.error || '' };
    var audioOk = au.tts === 'ok', syncOk = au.alignment === 'ok';

    result.ok = true;
    var allOk = result.image === 'ok' && audioOk && syncOk && result.saved;
    ui.step('done', allOk ? 'ok' : 'warn',
      allOk ? 'Bài học, ảnh và audio (đã đồng bộ từng câu) đã sẵn sàng.'
        : (audioOk && !syncOk && result.image === 'ok' && result.saved) ? 'Audio đã sẵn sàng; phần căn thời gian từng câu chưa hoàn tất.'
        : 'Bài học đã sẵn sàng. Một số phần phụ chưa xong, xem các bước phía trên để thử lại riêng phần đó.');
    return result;
  }

  async function makeImage(deps, jobId, lesson, gemini, known) {
    var info = known && known.image_status === 'READY' && known.image_url ? known : null;
    if (!info) {
      var prompt = '';
      if (gemini && gemini.keys().length) {
        try { var r = await gemini.generateJson(imagePromptRequest(lesson), { label: 'image-prompt', maxCalls: 2 }); prompt = String((r.data && (r.data.prompt || r.data.image_prompt)) || '').trim(); }
        catch (e) { prompt = ''; }
      }
      info = await deps.api.post('/api/vip/lesson/image', { job_id: jobId, image_prompt: prompt });
    }
    var blob = await deps.api.blob(info.image_url);
    if (!blob || !(blob.size > 1000) || (blob.type && !/^image\//.test(blob.type))) throw LessonError('bad_image', 'Ảnh tải về không hợp lệ.');
    return blob;
  }

  async function makeAudio(deps, jobId, lesson, gemini, kind) {
    try {
      var text = kind === 'vi' ? lessonGuidanceVi(lesson) : lessonAudioText(lesson);
      var a = await gemini.synthesize(text, { languageCode: kind === 'vi' ? 'vi-VN' : 'en-US' });
      var blob = new Blob([a.bytes], { type: a.mime });
      deps.ui.audio(jobId, kind, blob, null);
      try { await deps.store.saveAudio(jobId, kind, blob); } catch (e) {  }
      return blob;
    } catch (e) {
      deps.ui.audio(jobId, kind, null, explain(e));
      if (deps.log) deps.log('[audio ' + kind + '] ' + (e.kind || '') + ' ' + redact(e.message));
      return null;
    }
  }


  // ==================================================================== MỘT FILE AUDIO + TIMELINE (v3)
  // Luồng bài học mới: buildLessonAudioScript -> 1 request TTS (synthesizeOnce) -> lưu 1 Blob
  // -> gemini-3.5-transcribe (word timestamps, VERBATIM) -> alignLessonTimeline -> lưu timeline theo jobId.
  var AUDIO_SCRIPT_VERSION = 3, AUDIO_TIMELINE_VERSION = 1, TRANSCRIBE_MODEL = 'gemini-3.5-transcribe';
  var GEMINI_ROOT = 'https://generativelanguage.googleapis.com/';
  var SINGLE_AUDIO_DEFAULTS = {
    single_tts_max_chars: 9000,            // chặn trước khi gửi; không tự chia nhỏ
    single_tts_max_minutes: 25,            // ước lượng; word timestamps của Transcribe giới hạn 30 phút
    transcribe_max_minutes: 30,
    transcribe_timeout_ms: 240000,
    chars_per_second: 14,                  // ước lượng tốc độ đọc để cảnh báo trước
  };
  function singleLimits(gemini) { return Object.assign({}, SINGLE_AUDIO_DEFAULTS, (gemini && gemini.limits) || {}); }

  // Nguồn hội thoại chuẩn (dùng chung với LessonView để ID khớp nhau):
  // situations[].dialogue[] nếu có ít nhất một câu; nếu không, dialogue[] gốc. Không bao giờ đọc cả hai
  // (vip_lesson.py tự sinh dialogue[] gốc bằng cách flatten situations, nên đọc cả hai sẽ trùng câu).
  function lessonDialogueScenes(lesson) {
    lesson = lesson || {};
    var sits = (Array.isArray(lesson.situations) ? lesson.situations : []), scenes = [], total = 0;
    sits.forEach(function (st, i) {
      if (!st || typeof st !== 'object') return;
      var turns = [];
      (Array.isArray(st.dialogue) ? st.dialogue : []).forEach(function (t, j) { if (t && gs(t.text)) turns.push({ speaker: gs(t.speaker), text: gs(t.text), line_index: j }); });
      total += turns.length;
      scenes.push({ situation_index: i, title: gs(st.title), context_vi: gs(st.context_vi), context_en: gs(st.context_en), turns: turns, source: 'situations', raw: st });
    });
    if (!total && Array.isArray(lesson.dialogue)) {
      var turns = [];
      lesson.dialogue.forEach(function (t, j) { if (t && gs(t.text)) turns.push({ speaker: gs(t.speaker), text: gs(t.text), line_index: j }); });
      if (turns.length) scenes = [{ situation_index: 0, title: '', context_vi: '', context_en: '', turns: turns, source: 'dialogue', raw: null }];
    }
    return scenes;
  }
  function dialogueSegmentId(scene, turn) { return scene.source === 'dialogue' ? 'dlg-root-l' + (turn.line_index + 1) : 'dlg-s' + (scene.situation_index + 1) + '-l' + (turn.line_index + 1); }
  function contextSegmentId(scene) { return 'ctx-s' + (scene.situation_index + 1); }

  function buildLessonAudioScript(lesson) {
    lesson = lesson || {};
    var segs = [], seq = 0;
    function add(seg) { seg.text = gDot(seg.text); if (!gs(seg.text)) return; seq++; seg.sequence = seq; segs.push(seg); }
    var g = lessonGuide(lesson), guideSrc = g.source === 'ai' ? 'study_guide_vi' : 'auto_guide';
    if (gs(lesson.introduction_vi)) add({ id: 'guide-intro', type: 'guide_intro', language: 'vi-VN', section_id: 'guide', speaker: 'Teacher', text: gs(lesson.introduction_vi), source_path: 'introduction_vi' });
    if (g.hook) add({ id: 'guide-hook', type: 'guide_hook', language: 'vi-VN', section_id: 'guide', speaker: 'Teacher', text: g.hook, source_path: guideSrc + '.hook' });
    (g.steps || []).forEach(function (st, i) {
      add({ id: 'guide-step-' + (i + 1), type: 'guide_step', language: 'vi-VN', section_id: 'guide', speaker: 'Teacher', step_index: i,
        text: 'Bước ' + (i + 1) + (st.title ? ', ' + st.title : '') + ': ' + gDot(st.action), source_path: guideSrc + '.steps[' + i + ']' });
    });
    if (g.coach) add({ id: 'guide-coach', type: 'guide_coach', language: 'vi-VN', section_id: 'guide', speaker: 'Teacher', text: g.coach, source_path: guideSrc + (g.source === 'ai' ? '.speaking_coach' : '.coach') });
    if (g.challenge) add({ id: 'guide-challenge', type: 'guide_challenge', language: 'vi-VN', section_id: 'guide', speaker: 'Teacher', text: 'Thử thách cuối bài: ' + gDot(g.challenge), source_path: guideSrc + '.challenge' });
    lessonDialogueScenes(lesson).forEach(function (sc) {
      var section = sc.source === 'dialogue' ? 'dialogue' : 'situation-' + (sc.situation_index + 1);
      if (sc.source === 'situations' && (sc.context_vi || sc.context_en)) {
        add({ id: contextSegmentId(sc), type: 'dialogue_context', language: sc.context_vi ? 'vi-VN' : 'en-US', section_id: section, speaker: 'Narrator', situation_index: sc.situation_index,
          text: sc.context_vi || sc.context_en, source_path: 'situations[' + sc.situation_index + '].' + (sc.context_vi ? 'context_vi' : 'context_en') });
      }
      sc.turns.forEach(function (t) {
        add({ id: dialogueSegmentId(sc, t), type: 'dialogue_line', language: 'en-US', section_id: section, speaker: t.speaker, situation_index: sc.situation_index, line_index: t.line_index,
          text: t.text, source_path: sc.source === 'dialogue' ? 'dialogue[' + t.line_index + ']' : 'situations[' + sc.situation_index + '].dialogue[' + t.line_index + ']' });
      });
    });
    // Chỉ nội dung thật được đọc: không nhãn kỹ thuật, không ID, không tên người nói.
    var ttsText = segs.map(function (x) { return x.text; }).join('\n\n');
    var chars = ttsText.length;
    return { version: AUDIO_SCRIPT_VERSION, audio_script_version: AUDIO_SCRIPT_VERSION, segments: segs, ttsText: ttsText, charCount: chars,
      expectedDurationHint: Math.round(chars / SINGLE_AUDIO_DEFAULTS.chars_per_second * 1000) };
  }

  function preflightSingleTts(script, limits) {
    limits = Object.assign({}, SINGLE_AUDIO_DEFAULTS, limits || {});
    if (!script || !script.segments || !script.segments.length || !gs(script.ttsText)) return { ok: false, code: 'empty_script', message: 'Bài học không có lời hướng dẫn hay hội thoại để đọc.' };
    if (script.charCount > limits.single_tts_max_chars) return { ok: false, code: 'too_long', message: 'Bài học quá dài để tạo trong một lần đọc (' + script.charCount + ' ký tự, tối đa ' + limits.single_tts_max_chars + '). App không tự chia nhỏ để tránh tốn thêm lượt TTS.' };
    var est = script.charCount / limits.chars_per_second / 60;
    if (est > limits.single_tts_max_minutes) return { ok: false, code: 'too_long', message: 'Audio ước tính khoảng ' + Math.round(est) + ' phút, vượt giới hạn ' + limits.single_tts_max_minutes + ' phút.' };
    return { ok: true, estimatedMinutes: est };
  }

  // Đúng 1 HTTP POST TTS. Không chunk, không join, không fallback. Ném lỗi kèm ttsInfo.httpRequestCount (0 hoặc 1).
  async function createSingleLessonAudio(gemini, script, opts) {
    opts = opts || {};
    var pre = preflightSingleTts(script, singleLimits(gemini));
    if (!pre.ok) throw LessonError(pre.code, pre.message, { ttsInfo: { httpRequestCount: 0, status: 'not_sent' }, ttsStatus: 'failed' });
    if (!gemini || typeof gemini.synthesizeOnce !== 'function') throw LessonError('bad_audio', 'Thiếu cấu hình TTS.', { ttsInfo: { httpRequestCount: 0, status: 'not_sent' }, ttsStatus: 'failed' });
    var a = await gemini.synthesizeOnce(script.ttsText, { jobId: opts.jobId, voice: opts.voice, onHttpRequest: opts.onHttpRequest });
    return { bytes: a.bytes, mime: a.mime, seconds: a.seconds, sourceMime: a.sourceMime, model: a.model, voice: a.voice, finishReason: a.info && a.info.finishReason, httpRequestCount: 1 };
  }

  // ------------------------------------------------------------ Gemini 3.5 Transcribe (Interactions API + Files API)
  function offsetMs(v) {
    if (v == null || v === '') return NaN;
    if (typeof v === 'number') return Math.round(v * 1000);
    if (typeof v === 'object') return Math.round((parseFloat(v.seconds || 0) + parseFloat(v.nanos || 0) / 1e9) * 1000);
    var m = String(v).trim().match(/^(-?\d+(?:\.\d+)?)\s*(ms|s)?$/i);
    if (!m) return NaN;
    return Math.round(parseFloat(m[1]) * (String(m[2] || 's').toLowerCase() === 'ms' ? 1 : 1000));
  }
  function parseTranscribeWords(d) {
    var words = [], text = '';
    (d && Array.isArray(d.steps) ? d.steps : []).forEach(function (st) {
      (st && Array.isArray(st.content) ? st.content : []).forEach(function (c) {
        if (c && typeof c.text === 'string') text += (text ? ' ' : '') + c.text;
        (c && Array.isArray(c.annotations) ? c.annotations : []).forEach(function (a) {
          if (!a || (a.type && a.type !== 'word_info')) return;
          var s0 = offsetMs(a.start_offset != null ? a.start_offset : a.startOffset), e0 = offsetMs(a.end_offset != null ? a.end_offset : a.endOffset);
          var w = gs(a.text != null ? a.text : a.word);
          if (!w || !(s0 >= 0) || !(e0 >= s0)) return;
          words.push({ word: w, start_ms: s0, end_ms: e0, speaker: a.speaker || '' });
        });
      });
    });
    if (!text && d && typeof d.output_text === 'string') text = d.output_text;
    words.sort(function (a, b) { return a.start_ms - b.start_ms; });
    return { words: words, text: text };
  }
  async function geminiJson(fetchFn, url, init, ms, model) {
    var r = await fetchWithTimeout(fetchFn, url, init, ms);
    var d = await r.json().catch(function () { return {}; });
    if (!r.ok) throw httpError(r, d, model);
    return { r: r, d: d };
  }
  async function uploadAudioFile(fetchFn, key, blob, mime, ms, counter) {
    var size = blob.size;
    counter.upload++;
    var start = await fetchWithTimeout(fetchFn, GEMINI_ROOT + 'upload/v1beta/files', { method: 'POST', headers: {
      'x-goog-api-key': key, 'X-Goog-Upload-Protocol': 'resumable', 'X-Goog-Upload-Command': 'start',
      'X-Goog-Upload-Header-Content-Length': String(size), 'X-Goog-Upload-Header-Content-Type': mime, 'Content-Type': 'application/json' },
      body: JSON.stringify({ file: { display_name: 'lesson-audio' } }) }, ms);
    if (!start.ok) { var d0 = await start.json().catch(function () { return {}; }); throw httpError(start, d0, 'files'); }
    var uploadUrl = start.headers && start.headers.get && (start.headers.get('x-goog-upload-url') || start.headers.get('X-Goog-Upload-URL'));
    if (!uploadUrl) throw LessonError('upload_blocked', 'Files API không trả URL upload (có thể WebView chặn header CORS).');
    counter.upload++;
    var up = await geminiJson(fetchFn, uploadUrl, { method: 'POST', headers: { 'X-Goog-Upload-Offset': '0', 'X-Goog-Upload-Command': 'upload, finalize', 'Content-Length': String(size) }, body: blob }, ms, 'files');
    var file = up.d && (up.d.file || up.d);
    if (!file || !file.uri) throw LessonError('upload_failed', 'Files API không trả URI của tệp audio.');
    return file;
  }
  async function waitFileActive(fetchFn, key, file, sleep, ms) {
    for (var i = 0; i < 20 && file && file.state && file.state !== 'ACTIVE'; i++) {
      if (file.state === 'FAILED') throw LessonError('upload_failed', 'Google không xử lý được tệp audio đã upload.');
      await sleep(1500);
      file = (await geminiJson(fetchFn, GEMINI_ROOT + 'v1beta/' + file.name, { method: 'GET', headers: { 'x-goog-api-key': key } }, ms, 'files')).d || file;
    }
    return file;
  }
  function transcribeBody(model, uri, mime, opts) {
    var tc = { mode: { type: 'verbatim', timestamp_granularities: ['word'] } };
    // Không đặt language_codes cố định: tài liệu Google cho biết để trống = tự nhận diện + hỗ trợ code-switching (Việt–Anh).
    if (Array.isArray(opts.languageCodes) && opts.languageCodes.length) tc.language_codes = opts.languageCodes.slice();
    return { model: model, input: [{ type: 'audio', uri: uri, mime_type: mime }], generation_config: { transcription_config: tc } };
  }
  async function transcribeLessonAudio(blob, opts) {
    opts = opts || {};
    var fetchFn = opts.fetch, sleep = opts.sleep || sleepMs, model = opts.model || TRANSCRIBE_MODEL;
    var ms = opts.timeoutMs || SINGLE_AUDIO_DEFAULTS.transcribe_timeout_ms;
    var counter = opts.counter || { upload: 0, transcribe: 0 };
    if (!blob || !(blob.size > 0)) throw LessonError('bad_audio', 'Không có file audio để căn thời gian.');
    if (opts.durationMs && opts.durationMs > (opts.maxMinutes || SINGLE_AUDIO_DEFAULTS.transcribe_max_minutes) * 60000) throw LessonError('too_long', 'Audio dài hơn giới hạn word timestamps của ' + model + '.');
    var keys = (opts.keys || []).filter(Boolean);
    if (!keys.length) throw LessonError('no_key', 'Chưa có Gemini API key.');
    var mime = String(blob.type || 'audio/wav').split(';')[0].trim() || 'audio/wav', last = null;
    for (var i = 0; i < keys.length; i++) {
      var key = keys[i], file = null;
      try {
        file = await uploadAudioFile(fetchFn, key, blob, mime, ms, counter);
        file = await waitFileActive(fetchFn, key, file, sleep, ms);
        counter.transcribe++;
        var res = await geminiJson(fetchFn, GEMINI_ROOT + 'v1beta/interactions', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify(transcribeBody(model, file.uri, mime, opts)) }, ms, model);
        var d = res.d || {};
        for (var p = 0; p < 40 && d && d.id && /^(in_progress|queued|running|pending)$/i.test(String(d.status || '')); p++) {
          await sleep(2000);
          d = (await geminiJson(fetchFn, GEMINI_ROOT + 'v1beta/interactions/' + encodeURIComponent(d.id), { method: 'GET', headers: { 'x-goog-api-key': key } }, ms, model)).d || d;
        }
        if (d.status && /^(failed|cancelled|incomplete)$/i.test(String(d.status))) throw LessonError('transcribe_failed', 'Transcribe trả trạng thái ' + d.status + '.', { model: model });
        var out = parseTranscribeWords(d);
        if (!out.words.length) throw LessonError('no_timestamps', 'Transcribe không trả word timestamps.', { model: model });
        return { words: out.words, text: out.text, model: model, rawMetadata: { id: d.id || '', status: d.status || '' }, counter: counter };
      } catch (e) {
        last = e;
        if (!(e.kind === 'key_invalid' || e.kind === 'quota' || e.kind === 'forbidden')) throw e;
      } finally {
        if (file && file.name) { try { fetchFn(GEMINI_ROOT + 'v1beta/' + file.name, { method: 'DELETE', headers: { 'x-goog-api-key': key } }).catch(function () {}); } catch (x) {} }
      }
    }
    throw last || LessonError('transcribe_failed', 'Không gọi được Transcribe.');
  }

  // ------------------------------------------------------------ alignment word -> segment
  var CONTRACTIONS = { "i'm": 'i am', "you're": 'you are', "we're": 'we are', "they're": 'they are', "he's": 'he is', "she's": 'she is', "it's": 'it is',
    "that's": 'that is', "there's": 'there is', "what's": 'what is', "where's": 'where is', "who's": 'who is', "how's": 'how is', "let's": 'let us',
    "i've": 'i have', "you've": 'you have', "we've": 'we have', "they've": 'they have', "i'll": 'i will', "you'll": 'you will', "we'll": 'we will',
    "they'll": 'they will', "he'll": 'he will', "she'll": 'she will', "it'll": 'it will', "i'd": 'i would', "you'd": 'you would', "we'd": 'we would',
    "they'd": 'they would', "he'd": 'he would', "she'd": 'she would', "don't": 'do not', "doesn't": 'does not', "didn't": 'did not', "can't": 'can not',
    "cannot": 'can not', "won't": 'will not', "wouldn't": 'would not', "shouldn't": 'should not', "couldn't": 'could not', "isn't": 'is not',
    "aren't": 'are not', "wasn't": 'was not', "weren't": 'were not', "haven't": 'have not', "hasn't": 'has not', "hadn't": 'had not', "y'all": 'you all',
    "gonna": 'going to', "wanna": 'want to', "gotta": 'got to' };
  var NUMS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
  function alignTokens(text) {
    var out = [];
    String(text == null ? '' : text).normalize('NFC').toLowerCase().replace(/[’‘`´]/g, "'").split(/[\s\-–—\/]+/).forEach(function (raw) {
      var w = raw.replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu, '').replace(/^'+|'+$/g, '');
      if (!w) return;
      if (CONTRACTIONS[w]) { CONTRACTIONS[w].split(' ').forEach(function (x) { out.push(x); }); return; }
      if (/^\d+$/.test(w) && parseInt(w, 10) <= 20) { out.push(NUMS[parseInt(w, 10)]); return; }
      w = w.replace(/'s$/, 's').replace(/[^\p{L}\p{N}]+/gu, '');
      if (w) out.push(w);
    });
    return out;
  }
  function foldTok(w) { return String(w).normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd'); }
  function editRatio(a, b) {
    if (a === b) return 1;
    var la = a.length, lb = b.length; if (!la || !lb) return 0;
    if (Math.abs(la - lb) > 2) return 0;
    var prev = [], cur = [], i, j;
    for (j = 0; j <= lb; j++) prev[j] = j;
    for (i = 1; i <= la; i++) { cur[0] = i; for (j = 1; j <= lb; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); var t = prev; prev = cur; cur = t; }
    return 1 - prev[lb] / Math.max(la, lb);
  }
  function tokScore(a, b) {
    if (a.t === b.t) return 3;
    if (a.f === b.f) return 2;
    if (a.f.length >= 3 && b.f.length >= 3 && editRatio(a.f, b.f) >= 0.75) return 1;
    return -2;
  }
  // Global alignment (Needleman–Wunsch) giữa chuỗi token của toàn bộ script và chuỗi từ Transcribe.
  function alignLessonTimeline(scriptSegments, words, durationMs, opts) {
    opts = opts || {};
    var segs = (scriptSegments || []).slice().sort(function (a, b) { return (a.sequence || 0) - (b.sequence || 0); });
    var S = [], T = [];
    segs.forEach(function (sg, si) { alignTokens(sg.text).forEach(function (t) { S.push({ t: t, f: foldTok(t), seg: si }); }); });
    (words || []).forEach(function (w, wi) {
      if (!(w && w.end_ms >= w.start_ms && w.start_ms >= 0)) return;
      alignTokens(w.word).forEach(function (t) { T.push({ t: t, f: foldTok(t), w: wi, s: w.start_ms, e: w.end_ms }); });
    });
    var maxWordEnd = T.reduce(function (m, x) { return Math.max(m, x.e); }, 0);
    var dur = durationMs > 0 ? durationMs : maxWordEnd;
    var summary = { segments: segs.length, matched: 0, low_confidence: 0, unmatched: 0, script_tokens: S.length, transcript_tokens: T.length, duration_ms: dur, duration_source: durationMs > 0 ? 'audio' : 'words' };
    var out = segs.map(function (sg) { return { id: sg.id, type: sg.type, start_ms: null, end_ms: null, timing_status: 'unmatched', alignment_confidence: 0 }; });
    var N = S.length, M = T.length;
    if (!N || !M || N * M > 12000000) {
      summary.unmatched = segs.length; summary.reason = !M ? 'no_words' : !N ? 'no_script' : 'too_large';
      return { segments: out, summary: summary, status: 'failed' };
    }
    var GAP = -1, W = M + 1, H = new Float32Array((N + 1) * W), B = new Uint8Array((N + 1) * W), i, j;
    for (i = 1; i <= N; i++) { H[i * W] = i * GAP; B[i * W] = 1; }
    for (j = 1; j <= M; j++) { H[j] = j * GAP; B[j] = 2; }
    for (i = 1; i <= N; i++) {
      var si = S[i - 1];
      for (j = 1; j <= M; j++) {
        var dg = H[(i - 1) * W + j - 1] + tokScore(si, T[j - 1]), up = H[(i - 1) * W + j] + GAP, lf = H[i * W + j - 1] + GAP;
        if (dg >= up && dg >= lf) { H[i * W + j] = dg; B[i * W + j] = 0; } else if (up >= lf) { H[i * W + j] = up; B[i * W + j] = 1; } else { H[i * W + j] = lf; B[i * W + j] = 2; }
      }
    }
    var pairOf = new Int32Array(N).fill(-1), good = new Uint8Array(N);
    i = N; j = M;
    while (i > 0 && j > 0) {
      var b = B[i * W + j];
      if (b === 0) { pairOf[i - 1] = j - 1; if (tokScore(S[i - 1], T[j - 1]) > 0) good[i - 1] = 1; i--; j--; }
      else if (b === 1) i--; else j--;
    }
    var segTok = segs.map(function () { return { n: 0, m: 0, s: Infinity, e: -Infinity }; });
    for (i = 0; i < N; i++) { segTok[S[i].seg].n++; if (good[i]) segTok[S[i].seg].m++; }
    // Biên đoạn lấy từ các từ khớp tốt; từ bị nhận sai nằm sát một từ khớp tốt (cùng đoạn) cũng được tính để không cắt mất âm đầu/cuối.
    for (i = 0; i < N; i++) {
      if (pairOf[i] < 0) continue;
      var near = (i > 0 && S[i - 1].seg === S[i].seg && good[i - 1]) || (i + 1 < N && S[i + 1].seg === S[i].seg && good[i + 1]);
      if (!good[i] && !near) continue;
      var st = segTok[S[i].seg], tw = T[pairOf[i]];
      st.s = Math.min(st.s, tw.s); st.e = Math.max(st.e, tw.e);
    }
    var minConf = opts.minConfidence || 0.5, lowConf = opts.lowConfidence || 0.25;
    segTok.forEach(function (st, k) {
      var o = out[k]; if (!st.n) return;
      var conf = st.m / st.n;
      o.alignment_confidence = Math.round(conf * 100) / 100;
      if (st.m === 0 || conf < lowConf || !(st.e > st.s)) return;
      o.raw_start_ms = st.s; o.raw_end_ms = st.e;
      o.timing_status = conf >= minConf ? 'matched' : 'low_confidence';
    });
    // Thứ tự thời gian phải tăng dần theo sequence; chồng lấn nhỏ được cắt, lớn thì hạ cấp.
    var prevEnd = 0;
    out.forEach(function (o) {
      if (o.raw_start_ms == null) return;
      if (o.raw_start_ms < prevEnd) {
        if (prevEnd - o.raw_start_ms <= 300 && o.raw_end_ms > prevEnd) o.raw_start_ms = prevEnd;
        else { o.timing_status = 'low_confidence'; o.overlap = true; }
      }
      if (o.timing_status === 'matched') prevEnd = Math.max(prevEnd, o.raw_end_ms);
    });
    // Đệm nhỏ (≤120ms đầu, ≤180ms cuối) nhưng không lấn sang đoạn liền kề.
    var timed = out.filter(function (o) { return o.raw_start_ms != null; });
    timed.forEach(function (o, k) {
      var prev = timed[k - 1], next = timed[k + 1];
      var lo = prev ? Math.max(prev.raw_end_ms, o.raw_start_ms - 120) : Math.max(0, o.raw_start_ms - 120);
      var hi = next ? Math.min(next.raw_start_ms, o.raw_end_ms + 180) : Math.min(dur, o.raw_end_ms + 180);
      o.start_ms = Math.max(0, Math.min(o.raw_start_ms, lo));
      o.end_ms = Math.min(dur, Math.max(o.raw_end_ms, hi));
      if (o.start_ms > o.raw_start_ms) o.start_ms = o.raw_start_ms;
      if (!(o.start_ms >= 0 && o.start_ms < o.end_ms && o.end_ms <= dur)) { o.start_ms = null; o.end_ms = null; o.timing_status = 'unmatched'; }
    });
    out.forEach(function (o) {
      delete o.raw_start_ms; delete o.raw_end_ms;
      if (o.timing_status === 'unmatched') { o.start_ms = null; o.end_ms = null; }
      summary[o.timing_status]++;
    });
    var status = summary.matched === segs.length ? 'ok' : summary.matched > 0 ? 'partial' : 'failed';
    return { segments: out, summary: summary, status: status };
  }
  function segmentPlayable(seg, durationMs) {
    return !!seg && seg.timing_status === 'matched' && seg.start_ms >= 0 && seg.end_ms > seg.start_ms && (!(durationMs > 0) || seg.end_ms <= durationMs);
  }

  function measureBlobDuration(blob) {
    return new Promise(function (resolve) {
      try {
        if (typeof document === 'undefined' || !blob || typeof URL === 'undefined') { resolve(0); return; }
        var a = document.createElement('audio'), url = URL.createObjectURL(blob), done = false;
        var fin = function (v) { if (done) return; done = true; try { URL.revokeObjectURL(url); } catch (e) {} resolve(v > 0 && isFinite(v) ? Math.round(v * 1000) : 0); };
        a.preload = 'metadata'; a.onloadedmetadata = function () { fin(a.duration); }; a.onerror = function () { fin(0); };
        setTimeout(function () { fin(0); }, 10000); a.src = url;
      } catch (e) { resolve(0); }
    });
  }
  function wavDurationMs(bytes) {
    try {
      if (!bytes || bytes.length < 44 || ascii(bytes, 0, 4) !== 'RIFF' || ascii(bytes, 8, 4) !== 'WAVE') return 0;
      var v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), pos = 12, byteRate = 0;
      while (pos + 8 <= bytes.length) {
        var id = ascii(bytes, pos, 4), size = v.getUint32(pos + 4, true);
        if (id === 'fmt ') byteRate = v.getUint32(pos + 16, true);
        if (id === 'data') return byteRate ? Math.round(Math.min(size, bytes.length - pos - 8) / byteRate * 1000) : 0;
        pos += 8 + size + (size % 2);
      }
    } catch (e) {}
    return 0;
  }

  function audioLog(deps, msg) { try { if (deps.log) deps.log('[audio] ' + redact(msg)); } catch (e) {} }

  // Luồng chính: 1 request TTS rồi căn thời gian. opts.manual=true khi người dùng chủ động bấm "Tạo lại audio".
  async function makeLessonAudio(deps, jobId, lesson, gemini, opts) {
    opts = opts || {};
    var ui = deps.ui || {}, res = { tts: 'none', transcribe: 'none', alignment: 'none', httpRequestCount: 0, error: '' };
    var step = function (id, st, text) { try { if (ui.step) ui.step(id, st, text); } catch (e) {} };
    var emit = function (p) { try { if (ui.lessonAudio) ui.lessonAudio(jobId, p); } catch (e) {} };
    step('audio', 'run', 'Đang chuẩn bị kịch bản audio...');
    var script = buildLessonAudioScript(lesson);
    emit({ phase: 'tts', script: script });
    var meta = { audioScriptVersion: AUDIO_SCRIPT_VERSION, ttsStatus: 'unknown', transcribeStatus: 'none', audioCreatedAt: Date.now(), manual: !!opts.manual };
    var a;
    try {
      if (!gemini) throw LessonError('no_key', 'Chưa có cấu hình Gemini.', { ttsInfo: { httpRequestCount: 0 }, ttsStatus: 'failed' });
      step('audio', 'run', 'Đang tạo một file audio duy nhất...');
      a = await createSingleLessonAudio(gemini, script, { jobId: jobId });
      res.httpRequestCount = 1;
    } catch (e) {
      res.httpRequestCount = (e.ttsInfo && e.ttsInfo.httpRequestCount) || 0;
      res.tts = e.ttsStatus === 'unknown' ? 'unknown' : 'fail';
      res.error = e.ttsStatus === 'unknown'
        ? 'Không rõ Gemini đã nhận yêu cầu tạo audio hay chưa (' + explain(e) + '). App không tự gửi lại để tránh tốn thêm lượt TTS.'
        : explain(e);
      audioLog(deps, 'job=' + jobId + ' tts_http_request_count=' + res.httpRequestCount + ' tts_status=' + (e.ttsStatus || 'failed') + ' kind=' + (e.kind || '') + ' model=' + ((e.ttsInfo && e.ttsInfo.model) || '') + ' msg=' + e.message);
      try { if (deps.store && deps.store.saveLessonAudioMeta) await deps.store.saveLessonAudioMeta(jobId, { ttsStatus: e.ttsStatus === 'unknown' ? 'unknown' : 'failed', ttsError: res.error, ttsHttpRequestCount: res.httpRequestCount, ttsAttemptAt: Date.now() }); } catch (x) {}
      step('audio', 'warn', res.error + ' Bài học không bị ảnh hưởng; bạn có thể bấm “Tạo lại audio” trong bài.');
      step('sync', 'skip');
      emit({ phase: 'error', stage: 'tts', ttsStatus: res.tts, message: res.error });
      return res;
    }
    var blob = new Blob([a.bytes], { type: a.mime });
    var durationMs = Math.round((a.seconds || 0) * 1000) || wavDurationMs(a.bytes) || await measureBlobDuration(blob);
    audioLog(deps, 'job=' + jobId + ' tts_http_request_count=1 tts_status=ok model=' + a.model + ' voice=' + a.voice + ' mime=' + a.mime + ' bytes=' + blob.size + ' duration_ms=' + durationMs + (a.finishReason ? ' finish=' + a.finishReason : ''));
    Object.assign(meta, { ttsStatus: 'ok', ttsError: '', ttsModel: a.model, ttsVoice: a.voice, ttsHttpRequestCount: 1, audioMime: a.mime, audioDurationMs: durationMs, audioBytes: blob.size, audioScript: script.segments, audioTimeline: null, audioTimelineVersion: AUDIO_TIMELINE_VERSION });
    if (script.expectedDurationHint && durationMs && durationMs < script.expectedDurationHint * 0.4) meta.ttsWarning = 'audio_shorter_than_expected';
    var saved = false;
    try { await deps.store.saveLessonAudio(jobId, blob, meta); saved = true; } catch (e) { audioLog(deps, 'job=' + jobId + ' save_failed ' + (e && e.message)); }
    res.tts = 'ok'; res.saved = saved;
    step('audio', saved ? 'ok' : 'warn', saved ? 'Đã tạo audio (1 lượt TTS). ' + (durationMs ? Math.round(durationMs / 1000) + ' giây.' : '') : 'Đã tạo audio nhưng chưa lưu được vào bộ nhớ máy (có thể bộ nhớ đầy). Audio chỉ nghe được trong lần mở này.');
    emit({ phase: 'tts_done', blob: blob, durationMs: durationMs, saved: saved, meta: meta });
    var sync = await syncLessonAudio(deps, jobId, gemini, blob, durationMs, script, { saved: saved });
    res.transcribe = sync.transcribe; res.alignment = sync.alignment; res.timeline = sync.timeline;
    return res;
  }

  // Chỉ Transcribe + alignment trên file đã có. KHÔNG bao giờ gọi TTS.
  async function syncLessonAudio(deps, jobId, gemini, blob, durationMs, script, opts) {
    opts = opts || {};
    var ui = deps.ui || {}, out = { transcribe: 'none', alignment: 'none', timeline: null, error: '' };
    var step = function (id, st, text) { try { if (ui.step) ui.step(id, st, text); } catch (e) {} };
    var emit = function (p) { try { if (ui.lessonAudio) ui.lessonAudio(jobId, p); } catch (e) {} };
    step('sync', 'run', 'Đã tạo audio. Đang căn thời gian từng đoạn...');
    emit({ phase: 'sync' });
    var timeline = { audio_timeline_version: AUDIO_TIMELINE_VERSION, audio_script_version: AUDIO_SCRIPT_VERSION, transcribe_model: TRANSCRIBE_MODEL,
      transcribe_status: 'failed', alignment_status: 'failed', audio_duration_ms: durationMs || 0, created_at: Date.now(), segments: [], summary: null, error: '' };
    var counter = { upload: 0, transcribe: 0 };
    try {
      var keys = gemini && gemini.usableKeys ? gemini.usableKeys() : [];
      var tr = await transcribeLessonAudio(blob, { fetch: deps.fetch || (gemini && gemini.fetch) || (typeof fetch !== 'undefined' ? fetch.bind(root) : null), keys: keys, durationMs: durationMs, counter: counter, sleep: deps.sleep, timeoutMs: (gemini && gemini.limits && gemini.limits.transcribe_timeout_ms) || 0 });
      timeline.transcribe_status = 'completed'; out.transcribe = 'ok';
      var al = alignLessonTimeline(script.segments, tr.words, durationMs);
      timeline.segments = al.segments; timeline.summary = al.summary; timeline.alignment_status = al.status;
      if (!(durationMs > 0)) timeline.audio_duration_ms = al.summary.duration_ms;
      out.alignment = al.status;
    } catch (e) {
      out.transcribe = 'fail'; out.alignment = 'failed';
      timeline.error = (e.kind || 'error') + ': ' + redact(explain(e)).slice(0, 240);
      out.error = explain(e);
    }
    timeline.transcribe_http = counter;
    out.timeline = timeline;
    audioLog(deps, 'job=' + jobId + ' transcribe_model=' + TRANSCRIBE_MODEL + ' transcribe_status=' + timeline.transcribe_status + ' alignment=' + timeline.alignment_status + ' upload_http=' + counter.upload + ' transcribe_http=' + counter.transcribe + ' tts_http_request_count_in_sync=0' + (timeline.summary ? ' matched=' + timeline.summary.matched + '/' + timeline.summary.segments : '') + (timeline.error ? ' err=' + timeline.error : ''));
    try { if (deps.store && deps.store.saveLessonAudioMeta) await deps.store.saveLessonAudioMeta(jobId, { audioTimeline: timeline, audioTimelineVersion: AUDIO_TIMELINE_VERSION, transcribeStatus: timeline.transcribe_status, alignmentStatus: timeline.alignment_status }); } catch (e) {}
    if (out.transcribe !== 'ok') step('sync', 'warn', 'Audio đã sẵn sàng; phần căn thời gian từng câu chưa hoàn tất (' + out.error + '). Bạn có thể bấm “Căn lại thời gian” — thao tác này không tạo lại audio.');
    else if (out.alignment === 'ok') step('sync', 'ok', 'Đã đồng bộ timeline.');
    else if (out.alignment === 'partial') step('sync', 'warn', 'Đã đồng bộ ' + timeline.summary.matched + '/' + timeline.summary.segments + ' đoạn. Các đoạn còn lại chưa phát riêng được.');
    else step('sync', 'warn', 'Chưa khớp được đoạn nào với audio. Audio cả bài vẫn nghe được.');
    emit({ phase: 'done', timeline: timeline, transcribe: out.transcribe, alignment: out.alignment, message: out.error });
    return out;
  }

  // Nút "Căn lại thời gian": đọc file audio đã lưu theo jobId, chạy lại Transcribe/alignment, không gọi TTS.
  async function retimeLessonAudio(deps, jobId, lesson, gemini) {
    var rec = deps.store && deps.store.getAudio ? await deps.store.getAudio(jobId) : null;
    if (!rec || !rec.audioBlob) {
      var msg = 'Không tìm thấy file audio của bài này trên máy, nên không thể căn lại thời gian.';
      try { if (deps.ui && deps.ui.lessonAudio) deps.ui.lessonAudio(jobId, { phase: 'error', stage: 'sync', message: msg }); } catch (e) {}
      return { transcribe: 'fail', alignment: 'failed', error: msg };
    }
    var script = buildLessonAudioScript(lesson);
    var dur = rec.audioDurationMs || wavDurationMs(new Uint8Array(await rec.audioBlob.arrayBuffer().catch(function () { return new ArrayBuffer(0); }))) || await measureBlobDuration(rec.audioBlob);
    return syncLessonAudio(deps, jobId, gemini, rec.audioBlob, dur, script, {});
  }

  var api = {
    STEPS: STEPS, redact: redact, uid: uid, LessonError: LessonError, classifyHttp: classifyHttp, explain: explain, KIND_VI: KIND_VI,
    parseLessonJson: parseLessonJson, createGemini: createGemini, splitForTts: splitForTts, decodeAudio: decodeAudio, pcmToWav: pcmToWav,
    joinAudio: joinAudio, extractAudio: extractAudio, lessonAudioText: lessonAudioText, lessonGuidanceVi: lessonGuidanceVi, lessonGuide: lessonGuide,
    imagePromptRequest: imagePromptRequest, createLesson: createLesson, finishLesson: finishLesson, makeImage: makeImage, makeAudio: makeAudio,
    apiErrorVi: apiErrorVi,
    // một file audio + timeline
    AUDIO_SCRIPT_VERSION: AUDIO_SCRIPT_VERSION, AUDIO_TIMELINE_VERSION: AUDIO_TIMELINE_VERSION, TRANSCRIBE_MODEL: TRANSCRIBE_MODEL, SINGLE_AUDIO_DEFAULTS: SINGLE_AUDIO_DEFAULTS,
    lessonDialogueScenes: lessonDialogueScenes, dialogueSegmentId: dialogueSegmentId, contextSegmentId: contextSegmentId,
    buildLessonAudioScript: buildLessonAudioScript, preflightSingleTts: preflightSingleTts, createSingleLessonAudio: createSingleLessonAudio,
    transcribeLessonAudio: transcribeLessonAudio, parseTranscribeWords: parseTranscribeWords, offsetMs: offsetMs, transcribeBody: transcribeBody,
    alignTokens: alignTokens, alignLessonTimeline: alignLessonTimeline, segmentPlayable: segmentPlayable, wavDurationMs: wavDurationMs,
    makeLessonAudio: makeLessonAudio, syncLessonAudio: syncLessonAudio, retimeLessonAudio: retimeLessonAudio,
  };
  root.VipLessonCore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
