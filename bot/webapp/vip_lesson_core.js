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

    return { generateJson: generateJson, synthesize: synthesize, state: state, limits: limits, usableKeys: usableKeys, keys: keys };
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
  function lessonGuidanceVi(lesson) {
    lesson = lesson || {};
    var title = String(lesson.title || 'bài học hôm nay').trim() || 'bài học hôm nay';
    var sp = lesson.speaking_prompt || {}, isObj = sp && typeof sp === 'object';
    var instruction = isObj ? String(sp.instruction_vi || '').trim() : String(sp || '').trim();
    var p1 = isObj ? String(sp.prompt_1 || '').trim() : '';
    var gp = lesson.grammar_point || {}, g = gp && typeof gp === 'object' ? String(gp.title || '').trim() : '';
    var level = String(lesson.level || 'A2').toUpperCase();
    if (level === 'C1' || level === 'C2') return 'Đây là phần luyện nói của bài ' + title + '. Bạn hãy cố gắng nói trực tiếp bằng tiếng Anh, không cần dịch từng câu trong đầu. ' + (g ? 'Điểm ngữ pháp cần chú ý là ' + g + '. ' : '') + 'Hãy nói một lần, nghe lại câu mẫu nếu có, rồi thử nói lại tự nhiên hơn.';
    if (level === 'B1' || level === 'B2') return 'Bây giờ chúng ta luyện nói với chủ đề ' + title + '. ' + (g ? 'Điểm cần chú ý là ' + g + '. ' : '') + (instruction ? instruction + ' ' : '') + (p1 ? 'Bạn có thể bắt đầu bằng ý: ' + p1 + '. ' : '') + 'Hãy ưu tiên nói bằng tiếng Anh; nếu bí, hãy nói những gì bạn biết trước.';
    return 'Bây giờ chúng ta luyện nói với chủ đề ' + title + '. ' + (g ? 'Điểm ngữ pháp cần nhớ là ' + g + '. ' : '') + (instruction ? instruction + ' ' : '') + (p1 ? 'Bạn có thể bắt đầu với gợi ý: ' + p1 + '. ' : '') + 'Hãy nói chậm và rõ ở lần đầu. Sau đó tôi sẽ giúp bạn sửa lỗi và nói lại tự nhiên hơn.';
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
    { id: 'audio', label: 'Đang tạo audio' },
    { id: 'done', label: 'Hoàn tất' },
  ];

  function apiErrorVi(e, what) {
    if (!e) return what + ' thất bại.';
    if (e.kind === 'network' || e.kind === 'timeout') return 'Không kết nối được máy chủ WebApp. Hãy kiểm tra mạng rồi bấm Thử lại.';
    if (e.httpStatus === 401) return 'Phiên Telegram đã hết hạn. Hãy đóng và mở lại WebApp từ Telegram.';
    return redact(e.message || (what + ' thất bại.'));
  }

  async function createLesson(deps, request) {
    request = request || {};
    var ui = deps.ui, api = deps.api, result = { ok: false, jobId: '', lesson: null, image: 'none', saved: false, audio: { vi: 'none', en: 'none' } };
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
    result = result || { ok: false, jobId: jobId, lesson: lesson, image: 'none', saved: false, audio: { vi: 'none', en: 'none' } };

    ui.step('image', 'run');
    try { imageBlob = await makeImage(deps, jobId, lesson, gemini, known); result.image = 'ok'; ui.image(jobId, imageBlob); ui.step('image', 'ok'); }
    catch (e) { result.image = 'fail'; result.imageError = apiErrorVi(e, 'Tạo ảnh'); ui.step('image', 'warn', result.imageError.replace(/[.\s]*$/, '.') + ' Bài học vẫn được giữ; bạn có thể tạo lại ảnh.'); }

    ui.step('save', 'run');
    try { await deps.store.saveLesson(jobId, lesson, imageBlob); result.saved = true; ui.step('save', 'ok', 'Đã lưu trên thiết bị và trên máy chủ.'); }
    catch (e) { result.saved = false; ui.step('save', 'warn', 'Trình duyệt không lưu được bài (bộ nhớ đầy hoặc bị chặn). Bài vẫn được lưu trên máy chủ và sẽ tự khôi phục khi bạn mở lại.'); }

    ui.step('audio', 'run', 'Đang tạo hướng dẫn tiếng Việt...');
    result.audio.vi = await makeAudio(deps, jobId, lesson, gemini, 'vi') ? 'ok' : 'fail';
    ui.step('audio', 'run', 'Đang tạo hội thoại tiếng Anh...');
    result.audio.en = await makeAudio(deps, jobId, lesson, gemini, 'en') ? 'ok' : 'fail';
    var bad = ['vi', 'en'].filter(function (k) { return result.audio[k] !== 'ok'; });
    if (!bad.length) ui.step('audio', 'ok');
    else ui.step('audio', 'warn', 'Chưa tạo được audio ' + bad.map(function (k) { return k === 'vi' ? 'tiếng Việt' : 'tiếng Anh'; }).join(' và ') + '. Bài học không bị ảnh hưởng; bạn có thể tạo lại audio.');

    result.ok = true;
    ui.step('done', (result.image === 'ok' && !bad.length && result.saved) ? 'ok' : 'warn',
      (result.image === 'ok' && !bad.length && result.saved) ? 'Bài học, ảnh và audio đã sẵn sàng.' : 'Bài học đã sẵn sàng. Một số phần phụ chưa xong, xem các bước phía trên để thử lại riêng phần đó.');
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

  var api = {
    STEPS: STEPS, redact: redact, uid: uid, LessonError: LessonError, classifyHttp: classifyHttp, explain: explain, KIND_VI: KIND_VI,
    parseLessonJson: parseLessonJson, createGemini: createGemini, splitForTts: splitForTts, decodeAudio: decodeAudio, pcmToWav: pcmToWav,
    joinAudio: joinAudio, extractAudio: extractAudio, lessonAudioText: lessonAudioText, lessonGuidanceVi: lessonGuidanceVi,
    imagePromptRequest: imagePromptRequest, createLesson: createLesson, finishLesson: finishLesson, makeImage: makeImage, makeAudio: makeAudio,
    apiErrorVi: apiErrorVi,
  };
  root.VipLessonCore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
