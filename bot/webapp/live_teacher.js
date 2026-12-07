(function (global) {
  'use strict';

  var WS_URL = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent';
  var IN_RATE = 16000;
  var OUT_RATE = 24000;
  var PREROLL_SEC = 0.12;
  var OUTPUT_GAIN = 2.4;
  var CAPTURE_FRAMES = 1024;
  var MAX_RECONNECTS = 4;
  var END_TIMEOUT_MS = 30000;
  var SETUP_TIMEOUT_MS = 15000;
  var TOOL_TIMEOUT_MS = 8000;
  var END_REPORT_TIMEOUT_MS = 8000;
  var LEVEL_EVERY_MS = 90;
  var TRANSCRIPT_MAX_CHARS = 60000;
  var TRANSCRIPT_LINE_CHARS = 1200;
  var TRANSCRIPT_MAX_LINES = 400;
  var KEEPALIVE_MAX_BYTES = 60000;
  var ANALYSIS_POLL_MS = 4000;
  var ANALYSIS_POLL_MAX = 40;
  var SUMMARY_TOOLS = { complete_learning_session: 1, save_session_summary: 1 };

  function b64ToBytes(s) {
    var bin = atob(String(s || ''));
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function bytesToB64(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }

  function floatToPcm16(input) {
    var out = new Int16Array(input.length);
    for (var i = 0; i < input.length; i++) {
      var x = Math.max(-1, Math.min(1, input[i]));
      out[i] = x < 0 ? x * 32768 : x * 32767;
    }
    return new Uint8Array(out.buffer);
  }

  function downsample(input, fromRate, toRate) {
    if (fromRate === toRate || toRate > fromRate) return input;
    var ratio = fromRate / toRate;
    var len = Math.round(input.length / ratio);
    var out = new Float32Array(len);
    for (var i = 0; i < len; i++) {
      var start = Math.floor(i * ratio), end = Math.min(Math.floor((i + 1) * ratio), input.length);
      var sum = 0, count = 0;
      for (var j = start; j < end; j++) { sum += input[j]; count++; }
      out[i] = count ? sum / count : 0;
    }
    return out;
  }

  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  var LIVE_CLIENTS = []; // các buổi Live trên trang (để vỏ app kết thúc khi hết thời lượng miễn phí)

  /* 07/12/2026 (đợt 20): GIỮ MÀN HÌNH SÁNG suốt buổi Live đang chạy. Gói PRO không giới hạn thời gian (hai bên tự quyết định lúc kết thúc):
   * người học chỉ nói chứ không chạm màn hình nên máy tự tắt màn hình sẽ làm đứt cuộc gọi giữa chừng. Dùng Screen Wake Lock (cùng cách
   * translator.html); không hỗ trợ thì bỏ qua. Hệ điều hành tự nhả khóa khi trang bị ẩn → quay lại trang thì xin lại. */
  var wakeLock = null, wakePending = false;
  function anyLiveActive() { for (var i = 0; i < LIVE_CLIENTS.length; i++) if (LIVE_CLIENTS[i] && LIVE_CLIENTS[i].active) return true; return false; }
  function syncWakeLock() {
    try {
      var nav = global.navigator;
      if (!nav || !nav.wakeLock) return;
      if (anyLiveActive()) {
        if (wakeLock || wakePending) return;
        wakePending = true;
        nav.wakeLock.request('screen').then(function (lock) {
          wakePending = false;
          wakeLock = lock;
          if (lock.addEventListener) lock.addEventListener('release', function () { if (wakeLock === lock) wakeLock = null; });
          if (!anyLiveActive()) syncWakeLock();   // buổi đã kết thúc trong lúc chờ xin khóa
        }, function () { wakePending = false; });
      } else if (wakeLock) {
        var old = wakeLock;
        wakeLock = null;
        try { var r = old.release(); if (r && r.catch) r.catch(function () {}); } catch (e) {}
      }
    } catch (e) {}
  }
  try {
    if (global.document && global.document.addEventListener) global.document.addEventListener('visibilitychange', function () { if (global.document.visibilityState === 'visible') syncWakeLock(); });
  } catch (e) {}

  function parseDurationMs(value) {
    var m = /^([\d.]+)s$/.exec(String(value || '').trim());
    return m ? Math.round(parseFloat(m[1]) * 1000) : 0;
  }

  function shuffle(list) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function closeReason(ev) {
    var reason = (ev && ev.reason) ? String(ev.reason) : '';
    if (/api key|API_KEY|permission|PERMISSION_DENIED|unauthori/i.test(reason)) return 'API key không hợp lệ hoặc chưa được cấp quyền Live.';
    if (/quota|RESOURCE_EXHAUSTED|rate/i.test(reason)) return 'API key đã hết hạn mức (quota). Hãy thử key khác hoặc chờ một lúc.';
    return 'Kết nối AI Live bị đóng' + (ev && ev.code ? ' (mã ' + ev.code + ')' : '') + (reason ? ': ' + reason.slice(0, 160) : '.');
  }


  function Player(ctx, gainValue, onSpeaking) {
    this.ctx = ctx;
    this.onSpeaking = onSpeaking || function () {};
    this.gain = ctx.createGain();
    this.gain.gain.value = gainValue;
    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -12;
    this.comp.knee.value = 18;
    this.comp.ratio.value = 4;
    this.comp.attack.value = 0.003;
    this.comp.release.value = 0.15;
    this.gain.connect(this.comp);
    this.comp.connect(ctx.destination);
    this.sources = new Set();
    this.pending = [];
    this.pendingDur = 0;
    this.cursor = 0;
    this.playing = false;
  }
  Player.prototype.busy = function () { return this.sources.size > 0 || this.pending.length > 0; };
  Player.prototype.push = function (bytes) {
    var n = Math.floor(bytes.byteLength / 2);
    if (!n) return;
    var view = new Int16Array(bytes.buffer, bytes.byteOffset, n);
    var buf = this.ctx.createBuffer(1, n, OUT_RATE);
    var ch = buf.getChannelData(0);
    for (var i = 0; i < n; i++) ch[i] = view[i] / 32768;
    if (this.playing) { this.schedule(buf); return; }
    this.pending.push(buf);
    this.pendingDur += buf.duration;
    if (this.pendingDur >= PREROLL_SEC) this.flush();
  };
  Player.prototype.flush = function () {
    if (!this.pending.length) return;
    var list = this.pending;
    this.pending = [];
    this.pendingDur = 0;
    for (var i = 0; i < list.length; i++) this.schedule(list[i]);
  };
  Player.prototype.schedule = function (buf) {
    var self = this;
    var src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.connect(this.gain);
    var now = this.ctx.currentTime;
    if (this.cursor < now + 0.03) this.cursor = now + 0.03;
    src.start(this.cursor);
    this.cursor += buf.duration;
    this.sources.add(src);
    if (!this.playing) { this.playing = true; this.onSpeaking(true); }
    src.onended = function () {
      self.sources.delete(src);
      if (!self.sources.size && !self.pending.length && self.playing) { self.playing = false; self.onSpeaking(false); }
    };
  };
  Player.prototype.stop = function () {
    this.sources.forEach(function (s) { try { s.onended = null; s.stop(); } catch (e) {} });
    this.sources.clear();
    this.pending = [];
    this.pendingDur = 0;
    this.cursor = 0;
    if (this.playing) { this.playing = false; this.onSpeaking(false); }
  };
  Player.prototype.close = function () {
    this.stop();
    try { this.gain.disconnect(); this.comp.disconnect(); } catch (e) {}
  };


  function LiveTeacherClient(opts) {
    this.opts = opts || {};
    this.channel = this.opts.channel || 'teacher_live';
    this.on = this.opts.on || {};
    this.state = 'idle';
    this.ws = null;
    this.inbound = Promise.resolve();
    this.stats = { audioChunksSent: 0, toolCalls: 0, reconnects: 0 };
  }

  LiveTeacherClient.prototype.emit = function (name) {
    var fn = this.on[name];
    if (!fn) return;
    try { fn.apply(null, Array.prototype.slice.call(arguments, 1)); } catch (e) { console.error('[LiveTeacher] handler ' + name, e); }
  };

  Object.defineProperty(LiveTeacherClient.prototype, 'active', {
    get: function () { return ['connecting', 'live', 'reconnecting', 'ending'].indexOf(this.state) >= 0; }
  });

  LiveTeacherClient.prototype.setState = function (state, text) {
    this.state = state;
    syncWakeLock();
    this.emit('status', state, text || '');
  };

  LiveTeacherClient.prototype.api = function (path, body, keepalive, timeoutMs) {
    var init = (this.opts.getInitData && this.opts.getInitData()) || 'app-local';
    var ctl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    var timer = (ctl && timeoutMs) ? setTimeout(function () { try { ctl.abort(); } catch (e) {} }, timeoutMs) : null;
    return fetch(path, {
      method: 'POST',
      keepalive: !!keepalive,
      signal: ctl ? ctl.signal : undefined,
      headers: { 'X-App-Session': init, 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(body || {})
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok || !d.ok) throw new Error(d.message || ('HTTP ' + r.status));
        return d;
      });
    }, function (err) {
      if (err && err.name === 'AbortError') throw new Error('Máy chủ phản hồi quá chậm (timeout). Hãy thử lại.');
      throw err;
    }).finally(function () { if (timer) clearTimeout(timer); });
  };

  LiveTeacherClient.prototype.start = async function () {
    if (this.active) return;
    if (LIVE_CLIENTS.indexOf(this) < 0) LIVE_CLIENTS.push(this);
    var keys = ((this.opts.getKeys && this.opts.getKeys()) || []).map(function (k) { return String(k || '').trim(); }).filter(Boolean);
    if (!keys.length) throw new Error('Chưa có API key. Hãy thêm key trong phần quản lý API Key.');
    this.keys = shuffle(keys);
    this.keyIndex = 0;
    this.learnerTurns = 0;
    this.teacherTurns = 0;
    this.userText = '';
    this.teacherText = '';
    this.startedAt = Date.now();
    this.summary = null;
    this.summarySaved = false;
    this.summarySavedAt = 0;
    this.handle = null;
    this.everLive = false;
    this.reconnects = 0;
    this.userStopped = false;
    this.ending = false;
    this.endingAt = 0;
    this.lastTurnCompleteAt = 0;
    this.pendingReconnect = false;
    this.toolsInFlight = 0;
    this.endReported = false;
    this.cancelled = new Set();
    this.paused = false;
    this.lastLevelAt = 0;
    this.saved = { ok: 0, failed: 0, mistakes: 0, vocabulary: 0, events: 0 };
    this.transcript = [];
    this.transcriptChars = 0;
    clearTimeout(this.analysisTimer);
    this.analysisTimer = null;
    this.setState('connecting', 'Đang chuẩn bị giáo viên…');
    try {
      this.createAudioContext();
      var ctxBody = this.opts.clientContext ? this.opts.clientContext() : null;
      // Trình độ người học chọn trong phòng Live (A1…C1; rỗng = Tự động) → live_teacher.level_rule
      var liveLevel = typeof this.opts.liveLevel === 'function' ? this.opts.liveLevel() : (this.opts.liveLevel || '');
      if (liveLevel) ctxBody = Object.assign({}, ctxBody || {}, { live_level: String(liveLevel) });
      // 07/12/2026 (đợt 18): giáo viên (Cô Lily / Thầy Leo) + giọng người học chọn → live_teacher.persona() → speechConfig
      try {
        var TP = global.AppWebView && global.AppWebView.teacher && global.AppWebView.teacher.get();
        if (TP) ctxBody = Object.assign({}, ctxBody || {}, { teacher: TP.id, voice: TP.voice });
      } catch (personaErr) {}
      var focus = typeof this.opts.focus === 'function' ? this.opts.focus() : (this.opts.focus || '');
      // The server performs Gemini Search discovery and verifies exact model IDs
      // against the authenticated Models API before returning candidates.
      var d = await this.api('/api/vip/teacher/live/setup', { channel: this.channel, client_context: ctxBody, focus: focus || '' }, false, SETUP_TIMEOUT_MS);
      this.sessionId = d.session_id;
      this.setupMsg = d.setup;
      this.modelCandidates = Array.isArray(d.model_candidates) && d.model_candidates.length ? d.model_candidates.slice() : [String(d.model || d.setup.model || '').replace(/^models\//, '')];
      this.modelIndex = 0;
      this.activeModel = this.modelCandidates[0] || String(d.model || '').replace(/^models\//, '');
      this.toolPolicy = d.tool_policy || {};
      this.toolAliases = d.tool_aliases || {};
      this.schedulingField = d.scheduling_field || 'response';
      this.openingText = d.opening_text || '';
      this.endingText = d.ending_text || '';
      this.learner = d.learner || {};
      this.focus = d.focus || '';
      this.emit('ready', this.learner, this.focus);
      if (this.userStopped) return;
      await this.openAudio();
      if (this.userStopped) return;
      this.setState('connecting', 'Đang kết nối giáo viên AI…');
      await this.connect(false);
    } catch (e) {
      if (this.userStopped) return;
      this.fail(e);
      throw e;
    }
  };

  LiveTeacherClient.prototype.createAudioContext = function () {
    var Ctx = global.AudioContext || global.webkitAudioContext;
    if (!Ctx) throw new Error('Trình duyệt không hỗ trợ âm thanh realtime.');
    try { this.ctx = new Ctx({ sampleRate: IN_RATE }); } catch (e) { this.ctx = new Ctx(); }
    try { this.ctx.resume(); } catch (e) {}
  };

  LiveTeacherClient.prototype.openAudio = async function () {
    if (!this.ctx) this.createAudioContext();
    try { await this.ctx.resume(); } catch (e) {}
    try {
      this.mic = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch (err) {
      throw new Error('Không mở được microphone: ' + ((err && (err.message || err.name)) || 'Unknown'));
    }
    var self = this;
    this.source = this.ctx.createMediaStreamSource(this.mic);
    this.processor = this.ctx.createScriptProcessor(CAPTURE_FRAMES, 1, 1);
    this.processor.onaudioprocess = function (e) { self.onMic(e); };
    this.source.connect(this.processor);
    this.mute = this.ctx.createGain();
    this.mute.gain.value = 0;
    this.processor.connect(this.mute);
    this.mute.connect(this.ctx.destination);
    this.player = new Player(this.ctx, OUTPUT_GAIN, function (on) { self.emit('speaking', on); });
  };

  LiveTeacherClient.prototype.onMic = function (e) {
    var input = e.inputBuffer.getChannelData(0);
    var now = Date.now();
    if (now - this.lastLevelAt >= LEVEL_EVERY_MS) {
      this.lastLevelAt = now;
      var sum = 0;
      for (var i = 0; i < input.length; i += 4) sum += input[i] * input[i];
      this.emit('level', this.paused ? 0 : Math.min(1, Math.sqrt(sum / Math.max(1, input.length / 4)) * 4));
    }
    var ws = this.ws;
    if (this.paused) return;
    var pcm = floatToPcm16(downsample(input, this.ctx.sampleRate, IN_RATE));
    if (typeof this.audioTap === 'function') { try { this.audioTap(pcm); } catch (tapError) { console.warn('[LiveTeacher] audio tap', tapError); } }
    if (!ws || ws.readyState !== 1 || !this.setupDone) return;
    try {
      ws.send(JSON.stringify({ realtimeInput: { audio: { mimeType: 'audio/pcm;rate=16000', data: bytesToB64(pcm) } } }));
      this.stats.audioChunksSent++;
    } catch (err) {}
  };

  LiveTeacherClient.prototype.pause = function () {
    if (this.state !== 'live' || this.paused) return false;
    this.paused = true;
    var ws = this.ws;
    try { if (ws && ws.readyState === 1) ws.send(JSON.stringify({ realtimeInput: { audioStreamEnd: true } })); } catch (e) {}
    this.emit('paused', true);
    return true;
  };

  LiveTeacherClient.prototype.resumeMic = function () {
    if (!this.paused) return false;
    this.paused = false;
    try { this.ctx && this.ctx.resume(); } catch (e) {}
    this.emit('paused', false);
    return true;
  };

  LiveTeacherClient.prototype.connect = function (resume) {
    var self = this;
    return new Promise(function (resolve, reject) {
      var key = self.keys[self.keyIndex % self.keys.length];
      var ws;
      try { ws = new WebSocket(WS_URL + '?key=' + encodeURIComponent(key)); } catch (e) { reject(e); return; }
      var settled = false;
      self.ws = ws;
      self.setupDone = false;
      ws.binaryType = 'arraybuffer';
      ws.onopen = function () {
        var setup = JSON.parse(JSON.stringify(self.setupMsg));
        setup.sessionResumption = self.handle ? { handle: self.handle } : {};
        ws.send(JSON.stringify({ setup: setup }));
      };
      ws.onmessage = function (ev) {
        self.inbound = self.inbound.then(function () { return self.onMessage(ws, ev.data); })
          .catch(function (err) { console.error('[LiveTeacher] message', err); });
      };
      ws.onerror = function () {};
      ws.onclose = function (ev) {
        if (ws !== self.ws) return;
        if (!settled) {
          settled = true;
          self.ws = null;
          if (!self.userStopped && !resume && self.keyIndex + 1 < self.keys.length) {
            self.keyIndex++;
            self.connect(false).then(resolve, reject);
            return;
          }
          // All available keys failed on this model: try the next model
          // discovered from Google's live model catalog before giving up.
          if (!self.userStopped && !resume && self.modelCandidates && self.modelIndex + 1 < self.modelCandidates.length) {
            self.modelIndex++;
            self.activeModel = self.modelCandidates[self.modelIndex];
            self.setupMsg.model = 'models/' + self.activeModel;
            self.keyIndex = 0;
            self.handle = null;
            console.warn('[LiveTeacher] falling back to model:', self.activeModel);
            self.connect(false).then(resolve, reject);
            return;
          }
          reject(new Error(closeReason(ev) + ' (model: ' + (self.activeModel || 'unknown') + ')'));
          return;
        }
        self.onClose(ev);
      };
      self._resolveSetup = function () {
        if (settled) return;
        settled = true;
        resolve();
      };
      self._abortSetup = function () {
        if (settled) return;
        settled = true;
        reject(new Error('stopped'));
      };
    });
  };

  LiveTeacherClient.prototype.setAudioTap = function (callback) { this.audioTap = (typeof callback === 'function') ? callback : null; };

  LiveTeacherClient.prototype.sendText = function (text) {
    var ws = this.ws;
    if (!text || !ws || ws.readyState !== 1) return false;
    ws.send(JSON.stringify({ clientContent: { turns: [{ role: 'user', parts: [{ text: text }] }], turnComplete: true } }));
    return true;
  };

  LiveTeacherClient.prototype.onMessage = async function (ws, raw) {
    if (ws !== this.ws) return;
    var text;
    if (typeof raw === 'string') text = raw;
    else if (raw instanceof ArrayBuffer) text = new TextDecoder('utf-8').decode(new Uint8Array(raw));
    else if (raw && raw.text) text = await raw.text();
    else return;
    var msg;
    try { msg = JSON.parse(text); } catch (e) { return; }

    if (msg.setupComplete) {
      this.setupDone = true;
      var first = !this.everLive;
      this.everLive = true;
      console.info('[LiveTeacher] connected model:', this.activeModel || 'unknown');
      if (this._resolveSetup) this._resolveSetup();
      if (this.state !== 'ending') this.setState('live', first ? 'Giáo viên đã sẵn sàng. Bạn cứ nói tự nhiên.' : 'Đã nối lại. Tiếp tục nhé.');
      if (first) this.sendText(this.openingText);
      return;
    }
    if (msg.sessionResumptionUpdate) {
      var u = msg.sessionResumptionUpdate;
      if (u.resumable && u.newHandle) this.handle = u.newHandle;
    }
    if (msg.goAway) this.scheduleReconnect(msg.goAway.timeLeft);
    if (msg.toolCall) this.handleToolCall(msg.toolCall);
    if (msg.toolCallCancellation) {
      var ids = msg.toolCallCancellation.ids || [];
      for (var i = 0; i < ids.length; i++) this.cancelled.add(ids[i]);
    }
    if (msg.error) {
      var liveError = String(msg.error.message || JSON.stringify(msg.error)).slice(0, 200);
      this.emit('notice', 'AI Live: ' + liveError);
      // A model can be listed but still reject Live setup for a particular
      // project. Closing during setup lets connect() rotate keys/models.
      if (!this.setupDone && ws && ws.readyState === 1) {
        try { ws.close(1011, liveError.slice(0, 120)); } catch (e) {}
        return;
      }
    }

    var sc = msg.serverContent;
    if (!sc) return;
    if (sc.interrupted) {
      this.player && this.player.stop();
      this.emit('interrupted');
    }
    if (sc.inputTranscription && sc.inputTranscription.text) {
      this.userText += sc.inputTranscription.text;
      this.emit('userText', this.userText.trim());
    }
    if (sc.outputTranscription && sc.outputTranscription.text) {
      this.teacherText += sc.outputTranscription.text;
      this.emit('teacherText', this.teacherText.trim());
    }
    var parts = (sc.modelTurn && sc.modelTurn.parts) || [];
    for (var p = 0; p < parts.length; p++) {
      var inline = parts[p].inlineData;
      if (inline && inline.data && this.player) this.player.push(b64ToBytes(inline.data));
    }
    if (sc.generationComplete && this.player) this.player.flush();
    if (sc.turnComplete) {
      if (this.player) this.player.flush();
      this.finishTurn();
    }
  };

  LiveTeacherClient.prototype.addTranscript = function (role, text) {
    text = String(text || '').replace(/\s+/g, ' ').trim().slice(0, TRANSCRIPT_LINE_CHARS);
    if (!text || !this.transcript) return;
    this.transcript.push({ r: role, t: text });
    this.transcriptChars += text.length;
    while (this.transcript.length > 1 && (this.transcriptChars > TRANSCRIPT_MAX_CHARS || this.transcript.length > TRANSCRIPT_MAX_LINES)) {
      this.transcriptChars -= this.transcript.shift().t.length;
    }
  };

  LiveTeacherClient.prototype.finishTurn = function () {
    var user = this.userText.trim(), teacher = this.teacherText.trim();
    if (user) this.learnerTurns++;
    if (teacher) this.teacherTurns++;
    if (user) this.addTranscript('L', user);
    if (teacher) this.addTranscript('T', teacher);
    this.userText = '';
    this.teacherText = '';
    this.lastTurnCompleteAt = Date.now();
    if (user || teacher) this.emit('turn', { user: user, teacher: teacher });
    if (this.pendingReconnect) this.doReconnect();
  };

  LiveTeacherClient.prototype.handleToolCall = async function (toolCall) {
    var self = this;
    var calls = (toolCall && toolCall.functionCalls) || [];
    var blocking = [];
    await Promise.all(calls.map(async function (fc) {
      var canonical = (self.toolAliases && self.toolAliases[fc.name]) || fc.name;
      var policy = self.toolPolicy[canonical] || { blocking: true, scheduling: null };
      var args = fc.args || {};
      var result;
      self.toolsInFlight++;
      self.stats.toolCalls++;
      try {
        var d = await self.api('/api/vip/teacher/tool', { name: fc.name, args: args, session_id: self.sessionId, call_id: fc.id || '' }, false, TOOL_TIMEOUT_MS);
        result = d.result || {};
      } catch (e) {
        result = { saved: false, error: String((e && e.message) || e).slice(0, 200) };
      } finally {
        self.toolsInFlight--;
      }
      if (policy.kind !== 'read' && !result.duplicate) {
        if (result.saved) {
          self.saved.ok++;
          if (canonical === 'log_mistake') self.saved.mistakes++;
          else if (canonical === 'record_vocab_usage') self.saved.vocabulary += (result.count || 1);
          else if (canonical === 'record_learning_event') self.saved.events++;
        } else {
          self.saved.failed++;
        }
        self.emit('saved', canonical, !!result.saved, self.saved);
      }
      if (SUMMARY_TOOLS[canonical] && result.saved) {
        self.summary = result.summary || null;
        self.summarySaved = true;
        self.summarySavedAt = Date.now();
        self.emit('summary', self.summary);
      }
      self.emit('tool', canonical, args, result);
      if (self.cancelled.has(fc.id)) return;
      var response = { id: fc.id, name: fc.name, response: Object.assign({}, result) };
      if (policy.scheduling) {
        if (self.schedulingField !== 'response') response.scheduling = policy.scheduling;
        if (self.schedulingField !== 'top') response.response.scheduling = policy.scheduling;
      }
      if (policy.blocking) blocking.push(response);
      else self.sendToolResponses([response]);
    }));
    if (blocking.length) this.sendToolResponses(blocking);
  };

  LiveTeacherClient.prototype.sendToolResponses = function (list) {
    var ws = this.ws;
    if (!list.length || !ws || ws.readyState !== 1) return;
    try { ws.send(JSON.stringify({ toolResponse: { functionResponses: list } })); } catch (e) {}
  };

  LiveTeacherClient.prototype.scheduleReconnect = function (timeLeft) {
    if (this.pendingReconnect || !this.active) return;
    this.pendingReconnect = true;
    var self = this;
    var ms = parseDurationMs(timeLeft) || 5000;
    this.reconnectTimer = setTimeout(function () { self.doReconnect(); }, Math.max(0, Math.min(ms - 1500, 8000)));
  };

  LiveTeacherClient.prototype.doReconnect = async function () {
    if (!this.pendingReconnect) return;
    this.pendingReconnect = false;
    clearTimeout(this.reconnectTimer);
    if (!this.handle || !this.active) return;
    var old = this.ws;
    this.ws = null;
    try { old && old.close(1000, 'reconnect'); } catch (e) {}
    await this.resume('Đang chuyển kết nối…');
  };

  LiveTeacherClient.prototype.resume = async function (text) {
    if (this.state !== 'ending') this.setState('reconnecting', text || 'Đang nối lại…');
    this.stats.reconnects++;
    try {
      await this.connect(true);
      this.reconnects = 0;
    } catch (e) {
      if (this.userStopped) return;
      if (this.reconnects < MAX_RECONNECTS && this.handle) {
        this.reconnects++;
        await sleep(500 * this.reconnects);
        return this.resume(text);
      }
      this.fail(e);
    }
  };

  LiveTeacherClient.prototype.onClose = function (ev) {
    this.ws = null;
    if (this.userStopped || this.state === 'ended' || this.state === 'idle') return;
    if (this.ending) { this.stop('ended'); return; }
    if (this.handle && this.reconnects < MAX_RECONNECTS) {
      this.reconnects++;
      var self = this;
      setTimeout(function () { if (!self.userStopped) self.resume('Mất kết nối, đang nối lại…'); }, 300 * this.reconnects);
      return;
    }
    this.fail(new Error(closeReason(ev)));
  };

  LiveTeacherClient.prototype.end = async function () {
    if (!this.active) return;
    if (this.ending || this.state !== 'live' || this.learnerTurns < 2 || this.summarySaved) {
      this.stop(this.ending ? 'skip' : 'user');
      return;
    }
    this.ending = true;
    this.endingAt = Date.now();
    this.setState('ending', 'Giáo viên đang tổng kết buổi học…');
    this.sendText(this.endingText);
    var deadline = Date.now() + END_TIMEOUT_MS;
    while (this.state === 'ending' && Date.now() < deadline) {
      await sleep(250);
      var idle = !(this.player && this.player.busy()) && !this.toolsInFlight;
      if (!idle) continue;
      if (this.summarySaved) {
        if (this.lastTurnCompleteAt > this.summarySavedAt || Date.now() - this.summarySavedAt > 4000) break;
      } else if (this.lastTurnCompleteAt > this.endingAt && Date.now() - this.lastTurnCompleteAt > 2500) {
        break;
      }
    }
    if (this.state === 'ending') this.stop('ended');
  };

  LiveTeacherClient.prototype.stop = function (reason) {
    if (this.state === 'idle' || this.state === 'ended') return;
    this.userStopped = true;
    clearTimeout(this.reconnectTimer);
    if (this._abortSetup) this._abortSetup();
    var ws = this.ws;
    this.ws = null;
    try { ws && ws.close(1000, 'session end'); } catch (e) {}
    this.teardownAudio();
    this.paused = false;
    this.setState('ended', reason === 'error' ? '' : 'Đã kết thúc buổi học.');
    this.reportEnd(reason || 'user');
  };

  LiveTeacherClient.prototype.fail = function (err) {
    if (this.state === 'ended') return;
    this.emit('error', err instanceof Error ? err : new Error(String(err)));
    if (this.state !== 'idle') this.stop('error');
    else this.teardownAudio();
  };

  LiveTeacherClient.prototype.teardownAudio = function () {
    try { if (this.processor) { this.processor.onaudioprocess = null; this.processor.disconnect(); } } catch (e) {}
    try { this.source && this.source.disconnect(); } catch (e) {}
    try { this.mute && this.mute.disconnect(); } catch (e) {}
    try { this.mic && this.mic.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
    try { this.player && this.player.close(); } catch (e) {}
    try { this.ctx && this.ctx.close(); } catch (e) {}
    this.processor = this.source = this.mute = this.mic = this.player = this.ctx = null;
  };

  function jsonBytes(value) {
    var text = JSON.stringify(value);
    try { return new TextEncoder().encode(text).length; } catch (e) { return text.length * 3; }
  }

  LiveTeacherClient.prototype.reportEnd = async function (reason) {
    if (this.endReported || !this.sessionId) { this.emit('ended', { reason: reason, session: null }); return; }
    this.endReported = true;
    if (this.userText.trim()) this.addTranscript('L', this.userText.trim());
    if (this.teacherText.trim()) this.addTranscript('T', this.teacherText.trim());
    this.userText = this.teacherText = '';
    var body = {
      session_id: this.sessionId, reason: reason, learner_turns: this.learnerTurns, teacher_turns: this.teacherTurns,
      duration_sec: Math.round((Date.now() - this.startedAt) / 1000)
    };
    if (this.opts.sendTranscript !== false && this.transcript && this.transcript.length) body.transcript = this.transcript.slice();
    var unloading = reason === 'pagehide';
    while (unloading && body.transcript && body.transcript.length > 1 && jsonBytes(body) > KEEPALIVE_MAX_BYTES) body.transcript.shift();
    var keepalive = jsonBytes(body) <= KEEPALIVE_MAX_BYTES;
    var saved = Object.assign({ summary: !!this.summarySaved }, this.saved || {});
    try {
      var d = await this.api('/api/vip/teacher/live/end', body, keepalive, END_REPORT_TIMEOUT_MS);
      this.emit('ended', { reason: reason, session: d.session || null, summary: this.summary, saved: saved, recorded: true,
                           analysis: d.analysis || 'none' });
      if (d.analysis === 'queued' && !unloading) this.pollAnalysis(this.sessionId, 0);
    } catch (e) {
      this.emit('ended', { reason: reason, session: null, summary: this.summary, saved: saved, recorded: false, error: e.message });
    }
  };

  LiveTeacherClient.prototype.pollAnalysis = function (sessionId, attempt) {
    var self = this;
    clearTimeout(this.analysisTimer);
    if (attempt >= ANALYSIS_POLL_MAX) { this.emit('analysis', { status: 'timeout', session_id: sessionId }); return; }
    this.analysisTimer = setTimeout(function () {
      if (self.sessionId !== sessionId) return;
      self.api('/api/vip/teacher/session/analysis', { session_id: sessionId }, false, END_REPORT_TIMEOUT_MS).then(function (d) {
        if (self.sessionId !== sessionId) return;
        if (d.status === 'done' || d.status === 'failed' || d.status === 'error' || d.status === 'none') {
          self.emit('analysis', { status: d.status, reason: d.reason || '', result: d.result || null, session: d.session || null,
                                  session_id: sessionId });
        } else {
          if (attempt === 0) self.emit('analysis', { status: 'running', session_id: sessionId });
          self.pollAnalysis(sessionId, attempt + 1);
        }
      }, function () { self.pollAnalysis(sessionId, attempt + 1); });
    }, attempt === 0 ? 2500 : ANALYSIS_POLL_MS);
  };

  /* 07/12/2026 (đợt 19): NGHE THỬ GIỌNG BẰNG GEMINI LIVE (Cô Lily / Thầy Leo ở Gặp giáo viên).
   * Một phiên Live ngắn, mở thẳng từ WebView bằng API key của người học: KHÔNG qua máy chủ, KHÔNG tạo buổi học, KHÔNG ghi gì vào hồ sơ.
   * Gửi lần lượt từng câu (tiếng Anh rồi tiếng người học) với systemInstruction "chỉ đọc nguyên văn", gom PCM 24 kHz rồi dựng WAV.
   * Có hàng rào: nếu Live nói khác văn bản (thêm lời, trả lời thay vì đọc) hoặc lỗi/quá hạn thì ném lỗi (nơi gọi báo lý do; KHÔNG dùng TTS thay thế).
   * opts: { keys:[...], models:[...], voice, texts:[...], timeoutMs, WebSocketImpl } → Promise<{ blob, model, transcripts, bytes }> */
  var PREVIEW_SYSTEM = 'You are a voice sampler inside a language-learning app. For every user message, read aloud ONLY the text inside the quotation marks, '
    + 'exactly as written and word for word, in the language it is written in, with a warm, natural, friendly teacher voice. '
    + 'Never answer, translate, explain, greet back, or add or remove any word.';
  var PREVIEW_GAP_SEC = 0.28;
  var PREVIEW_MIN_SEC = 0.35;
  var PREVIEW_ATTEMPT_MS = 11000;

  function previewWords(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd')
      .replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
  }
  // Phiên âm của Live có thể sai vài từ; chỉ loại khi nói lệch hẳn (thiếu nhiều từ hoặc thêm nhiều lời). Không có phiên âm → không kết luận được → cho qua.
  function previewSpokeText(target, heard) {
    var h = previewWords(heard), t = previewWords(target);
    if (!h.length || !t.length) return true;
    var seen = {};
    h.forEach(function (w) { seen[w] = 1; });
    var hit = 0;
    t.forEach(function (w) { if (seen[w]) hit++; });
    return hit / t.length >= 0.6 && h.length <= Math.ceil(t.length * 1.8);
  }

  function pcm16ToWavBlob(chunks, rate) {
    var total = 0;
    chunks.forEach(function (c) { total += c.length; });
    var buf = new ArrayBuffer(44 + total), v = new DataView(buf), u8 = new Uint8Array(buf);
    function wr(o, s) { for (var i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); }
    wr(0, 'RIFF'); v.setUint32(4, 36 + total, true); wr(8, 'WAVE'); wr(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    wr(36, 'data'); v.setUint32(40, total, true);
    var off = 44;
    chunks.forEach(function (c) { u8.set(c, off); off += c.length; });
    return new Blob([buf], { type: 'audio/wav' });
  }

  function previewOnce(key, model, voice, texts, deadline, WS) {
    return new Promise(function (resolve, reject) {
      var ws = null, done = false, step = 0, q = Promise.resolve();
      var turnChunks = [], turnBytes = 0, turnText = '', all = [], transcripts = [], bytes = 0;
      var timer = null;
      function finish(err, res) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        try { if (ws) ws.close(1000, 'preview done'); } catch (e) {}
        if (err) reject(err); else resolve(res);
      }
      timer = setTimeout(function () { finish(new Error('Live phản hồi quá chậm (' + model + ').')); }, Math.max(3000, Math.min(deadline - Date.now(), PREVIEW_ATTEMPT_MS)));   // 1 model treo không được ăn hết hạn của các model/key còn lại
      try { ws = new WS(WS_URL + '?key=' + encodeURIComponent(key)); } catch (e) { finish(e); return; }
      function sendTurn() {
        turnChunks = []; turnBytes = 0; turnText = '';
        ws.send(JSON.stringify({ clientContent: { turns: [{ role: 'user', parts: [{ text: 'Read this aloud exactly as written, and say nothing else: "' + texts[step] + '"' }] }], turnComplete: true } }));
      }
      function turnDone() {
        if (turnBytes < OUT_RATE * 2 * PREVIEW_MIN_SEC) { finish(new Error('Live không trả đủ âm thanh (' + model + ').')); return; }
        if (!previewSpokeText(texts[step], turnText)) { finish(new Error('Live đọc không đúng lời chào (' + model + ').')); return; }
        if (all.length) all.push(new Uint8Array(Math.round(OUT_RATE * PREVIEW_GAP_SEC) * 2));   // khoảng lặng giữa 2 ngôn ngữ
        turnChunks.forEach(function (c) { all.push(c); });
        bytes += turnBytes;
        transcripts.push(turnText.trim());
        step++;
        if (step < texts.length) sendTurn();
        else finish(null, { blob: pcm16ToWavBlob(all, OUT_RATE), model: model, transcripts: transcripts, bytes: bytes });
      }
      function handle(text) {
        if (done) return;
        var msg;
        try { msg = JSON.parse(text); } catch (e) { return; }
        if (msg.error) { finish(new Error(String((msg.error && msg.error.message) || 'Live báo lỗi').slice(0, 160))); return; }
        if (msg.setupComplete) { sendTurn(); return; }
        var sc = msg.serverContent;
        if (!sc) return;
        if (sc.outputTranscription && sc.outputTranscription.text) turnText += sc.outputTranscription.text;
        var parts = (sc.modelTurn && sc.modelTurn.parts) || [];
        for (var p = 0; p < parts.length; p++) {
          var inl = parts[p].inlineData;
          if (inl && inl.data) { var b = b64ToBytes(inl.data); turnChunks.push(b); turnBytes += b.length; }
        }
        if (sc.turnComplete) turnDone();
      }
      ws.binaryType = 'arraybuffer';
      ws.onopen = function () {
        var gen = { responseModalities: ['AUDIO'] };
        if (voice) gen.speechConfig = { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } };
        ws.send(JSON.stringify({ setup: { model: 'models/' + model, generationConfig: gen, systemInstruction: { parts: [{ text: PREVIEW_SYSTEM }] }, outputAudioTranscription: {} } }));
      };
      ws.onmessage = function (ev) {
        var raw = ev.data;
        q = q.then(function () {
          if (typeof raw === 'string') return raw;
          if (raw instanceof ArrayBuffer) return new TextDecoder('utf-8').decode(new Uint8Array(raw));
          return (raw && raw.text) ? raw.text() : '';
        }).then(handle).catch(function () {});
      };
      ws.onerror = function () {};
      ws.onclose = function (ev) { if (!done) finish(new Error(closeReason(ev) + ' (model: ' + model + ')')); };
    });
  }

  LiveTeacherClient.speakPreview = function (opts) {
    opts = opts || {};
    var WS = opts.WebSocketImpl || global.WebSocket;
    var keys = (opts.keys || []).map(function (k) { return String(k || '').trim(); }).filter(Boolean);
    var models = (opts.models || []).map(function (m) { return String(m || '').replace(/^models\//, '').trim(); }).filter(Boolean);
    var texts = (opts.texts || []).map(function (t) { return String(t || '').replace(/"/g, "'").trim(); }).filter(Boolean);
    if (!WS || !keys.length || !models.length || !texts.length) return Promise.reject(new Error('Thiếu API key, model hoặc nội dung để nghe thử bằng Live.'));
    var deadline = Date.now() + (opts.timeoutMs || 25000);
    var queue = [];
    shuffle(keys).slice(0, 3).forEach(function (k) { models.slice(0, 2).forEach(function (m) { queue.push([k, m]); }); });
    var lastErr = null;
    return queue.reduce(function (chain, pair) {
      return chain.then(function (ok) {
        if (ok) return ok;
        if (Date.now() >= deadline - 1500) return null;
        return previewOnce(pair[0], pair[1], opts.voice || '', texts, deadline, WS).catch(function (e) { lastErr = e; return null; });
      });
    }, Promise.resolve(null)).then(function (res) {
      if (res) return res;
      throw lastErr || new Error('Live chưa phản hồi kịp.');
    });
  };
  LiveTeacherClient._previewInternals = { previewSpokeText: previewSpokeText, pcm16ToWavBlob: pcm16ToWavBlob };
  LiveTeacherClient._wakeLockInternals = { sync: syncWakeLock, held: function () { return !!wakeLock; }, clients: LIVE_CLIENTS };

  LiveTeacherClient.Player = Player;
  LiveTeacherClient.version = 'V11_PERSONAL_TEACHER_20261103';
  global.LiveTeacherClient = LiveTeacherClient;

  // Gói PRO (06/12/2026): vỏ app báo hết thời lượng buổi miễn phí (src/premium.js SessionTimer) bằng
  // postMessage {type:'app-pro-timeup'} → kết thúc mọi buổi đang chạy, có tổng kết nếu đã đủ lượt nói.
  global.addEventListener('message', function (ev) {
    var d = ev && ev.data;
    if (!d || d.type !== 'app-pro-timeup') return;
    if (ev.source && global.parent && ev.source !== global.parent) return; // chỉ nhận từ vỏ app
    for (var i = 0; i < LIVE_CLIENTS.length; i++) {
      var c = LIVE_CLIENTS[i];
      if (c && c.active && !c.ending) { c.timeUp = true; try { c.end(); } catch (e) { try { c.stop('user'); } catch (_) {} } }
    }
  });

  /* Trình độ khi nói chuyện với giáo viên Live (A1 → C2) – dùng chung cho "Hội thoại Live" (voice.html)
   * và "Gặp giáo viên" (vip.html?teacher=1).
   * 07/12/2026: bỏ "Tự động". Mặc định LUÔN là trình độ hiện tại của người dùng (hồ sơ trên máy, mục "Trình độ" ở Cá nhân –
   * trang gọi LiveLevel.setUser(profile.level) sau khi đọc /api/vip/access; app shell cũng ghi khóa USER_KEY khi đọc hồ sơ).
   * Người dùng chọn mức KHÁC trình độ của mình → lưu LEVEL_KEY và dùng mức đó; chọn lại đúng trình độ của mình → xóa lựa chọn
   * riêng, lại đi theo trình độ (đổi trình độ trong hồ sơ thì mức nói chuyện đổi theo).
   * Tiếng Việt giảm dần: A1 ≈ 85 % → A2 65 → B1 40 → B2 20 → C1 5 → C2 0 (xem LIVE_VI_SHARE ở máy chủ). */
  var LEVEL_KEY = 'english_coach_live_level';      // lựa chọn riêng của người dùng (rỗng = theo trình độ)
  var USER_KEY = 'english_coach_user_level';       // trình độ hiện tại trong hồ sơ (bản sao trên máy)
  // vi = tỉ lệ (≈ %) lời giáo viên bằng tiếng Việt – phải khớp LIVE_VI_SHARE trong bot/system/live_teacher.py.
  var LEVELS = [
    { code: 'A1', label: 'A1', vi: 85, name: 'Mới bắt đầu', short: 'Giáo viên nói tiếng Việt là chính, dạy từng từ / cụm tiếng Anh ngắn.', hint: 'Giáo viên nói tiếng Việt là chính; chỉ dạy từng từ / cụm tiếng Anh ngắn (1–5 từ), đọc chậm và giải nghĩa ngay. Bạn trả lời bằng tiếng Việt cũng được.' },
    { code: 'A2', label: 'A2', vi: 65, name: 'Căn bản', short: 'Hướng dẫn bằng tiếng Việt, luyện câu tiếng Anh ngắn có dịch.', hint: 'Hướng dẫn và giải thích bằng tiếng Việt; luyện bằng câu tiếng Anh ngắn, câu hỏi tiếng Anh luôn có dịch và câu trả lời mẫu.' },
    { code: 'B1', label: 'B1', vi: 40, name: 'Giao tiếp', short: 'Trò chuyện tiếng Anh, giải thích ngữ pháp và lỗi bằng tiếng Việt.', hint: 'Trò chuyện bằng tiếng Anh đơn giản; ngữ pháp, từ mới và lỗi sai được giải thích ngắn bằng tiếng Việt.' },
    { code: 'B2', label: 'B2', vi: 20, name: 'Khá', short: 'Gần như toàn tiếng Anh, giải nghĩa nhanh từ khó.', hint: 'Gần như toàn bộ bằng tiếng Anh tự nhiên; chỉ giải nghĩa nhanh bằng tiếng Việt từ khó, thành ngữ hoặc khi bạn hỏi.' },
    { code: 'C1', label: 'C1', vi: 5, name: 'Nâng cao', short: 'Tiếng Anh tự nhiên, tiếng Việt chỉ khi bạn yêu cầu.', hint: 'Tiếng Anh tự nhiên, nhiều sắc thái; chỉ dùng tiếng Việt khi bạn yêu cầu.' },
    { code: 'C2', label: 'C2', vi: 0, name: 'Thành thạo', short: 'Hoàn toàn bằng tiếng Anh.', hint: 'Hoàn toàn bằng tiếng Anh như người bản xứ, kể cả phần giải thích và sửa lỗi.' }
  ];
  function norm(v) {
    v = String(v || '').trim().toUpperCase().slice(0, 2);
    return LEVELS.some(function (x) { return x.code === v; }) ? v : '';
  }
  function store(key, v) {
    try { if (v) global.localStorage.setItem(key, v); else global.localStorage.removeItem(key); } catch (e) {}
  }
  function read(key) {
    try { return norm(global.localStorage.getItem(key)); } catch (e) { return ''; }
  }
  // Trình độ hiện tại của người dùng (chưa có hồ sơ → A1)
  function levelUser() { return read(USER_KEY) || 'A1'; }
  function levelSetUser(v) {
    v = norm(v); if (!v) return levelUser();
    store(USER_KEY, v);
    if (read(LEVEL_KEY) === v) store(LEVEL_KEY, '');   // lựa chọn riêng trùng trình độ → đi theo trình độ
    return v;
  }
  // Lựa chọn riêng (khác trình độ) hay rỗng
  function levelChosen() {
    var v = read(LEVEL_KEY);
    return v && v !== levelUser() ? v : '';
  }
  // Mức dùng khi nói chuyện: lựa chọn riêng, không có thì trình độ của người dùng (không bao giờ rỗng)
  function levelGet() { return levelChosen() || levelUser(); }
  function levelSet(v) {
    v = norm(v);
    if (!v) return levelGet();
    store(LEVEL_KEY, v === levelUser() ? '' : v);
    return levelGet();
  }
  function levelInfo(v) {
    v = norm(v) || levelGet();
    for (var i = 0; i < LEVELS.length; i++) if (LEVELS[i].code === v) return LEVELS[i];
    return LEVELS[0];
  }
  function levelHint(v) { return levelInfo(v).hint; }
  // Dòng tỉ lệ ngôn ngữ cho giao diện, vd. "🇻🇳 85% tiếng Việt · 🇬🇧 15% tiếng Anh"
  function levelMix(v) {
    var x = levelInfo(v);
    return '🇻🇳 ' + x.vi + '% tiếng Việt · 🇬🇧 ' + (100 - x.vi) + '% tiếng Anh';
  }
  // Ghi chú dưới hàng nút: đang theo trình độ hay theo lựa chọn riêng
  function levelSource() {
    var u = levelUser(), c = levelChosen();
    return c ? 'Bạn đang chọn ' + c + ' (trình độ của bạn: ' + u + '). Chạm ' + u + ' để quay về trình độ của bạn.'
             : 'Theo trình độ hiện tại của bạn: ' + u + '.';
  }
  global.LiveLevel = { KEY: LEVEL_KEY, USER_KEY: USER_KEY, LEVELS: LEVELS, get: levelGet, set: levelSet, user: levelUser, setUser: levelSetUser,
    chosen: levelChosen, source: levelSource, hint: levelHint, info: levelInfo, mix: levelMix };
})(window);
