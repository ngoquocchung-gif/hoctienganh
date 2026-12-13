'use strict';
(function () {
  const Lx = (k, v) => window.AppI18n.t(k, v);
  Lx.map = (o) => window.AppI18n.lazy(o);
  const TEST_IDS = {
    banner: 'ca-app-pub-3940256099942544/9214589741',
    interstitial: 'ca-app-pub-3940256099942544/1033173712',
    rewarded: 'ca-app-pub-3940256099942544/5224354917',
    appOpen: 'ca-app-pub-3940256099942544/9257395921',
    native: 'test',
  };
  const DEFAULTS = Lx.map({
    enabled: true, testing: true, ...TEST_IDS,
    interstitialMinGapSec: 480, firstInterstitialAfterSec: 300, maxInterstitialsPerDay: 4,
    quizEvery: 15, webappMinSec: 180, rewardAdFreeHours: 2, bannerDelaySec: 20,
    appOpenAwaySec: 600, appOpenMaxPerDay: 1, appOpenMinGapSec: 600, appOpenMinSessions: 2, externalGraceSec: 900,
    paywallQuietSec: 120,
    nativeHome: true,
    maxAdContentRating: 'ParentalGuidance', childDirected: false, underAgeOfConsent: false,
    breakMarkers: [
      ['listening', '@@ads.defaults.hoan_thanh_bai_nghe'], ['writing', '@@ads.defaults.ket_qua_bai_viet'], ['speaking', 'SPEAKING FEEDBACK'],
      ['review', '@@ads.defaults.xong_phien_on_tap'], ['v6_goal', '@@ads.defaults.hoan_thanh_muc_tieu_hom_nay'], ['v6_done', '@@ads.defaults.ban_da_hoc_du_tu_moi'],
      ['weekly', '@@ads.defaults.bao_cao_tuan'],
    ],
  });
  const LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (_) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} },
  };
  const now = () => Date.now();
  const today = () => new Date().toISOString().slice(0, 10);

  function mockPlugin() {
    const L = {}; const emit = (n, d) => (L[n] || []).forEach((f) => f(d));
    const box = (t, full) => { const d = document.createElement('div'); d.className = 'mock-ad' + (full ? ' full' : ''); d.dataset.kind = t; d.textContent = Lx('ads.mock_plugin.quang_cao_thu_nghiem', { t: t, cham_de_dong: full ? ' ' + Lx('ads.mock_plugin.cham_de_dong') : '' }); document.body.appendChild(d); return d; };
    let banner = null;
    window.__adsLog = [];
    const log = (x) => window.__adsLog.push(x);
    return {
      addListener: (n, f) => { (L[n] = L[n] || []).push(f); return { remove() {} }; },
      requestConsentInfo: async () => ({ status: 'NOT_REQUIRED', isConsentFormAvailable: false, canRequestAds: true, privacyOptionsRequirementStatus: 'NOT_REQUIRED' }),
      showConsentForm: async () => ({ status: 'OBTAINED', canRequestAds: true }),
      showPrivacyOptionsForm: async () => {},
      initialize: async (o) => { log('init:' + JSON.stringify(o)); },
      showBanner: async () => { log('banner:show'); banner = banner || box('banner'); banner.hidden = false; emit('bannerAdSizeChanged', { width: 360, height: 56 }); },
      hideBanner: async () => { log('banner:hide'); if (banner) banner.hidden = true; emit('bannerAdSizeChanged', { width: 0, height: 0 }); },
      resumeBanner: async () => { log('banner:resume'); if (banner) banner.hidden = false; emit('bannerAdSizeChanged', { width: 360, height: 56 }); },
      removeBanner: async () => { if (banner) banner.remove(); banner = null; },
      prepareInterstitial: async () => { log('interstitial:prepare'); setTimeout(() => emit('interstitialAdLoaded', {}), 50); return {}; },
      showInterstitial: async () => { log('interstitial:show'); const b = box('interstitial', true); emit('interstitialAdShowed', {}); b.onclick = () => { b.remove(); emit('interstitialAdDismissed', {}); }; },
      loadAppOpen: async () => { log('appopen:load'); setTimeout(() => emit('appOpenAdLoaded', {}), 30); return { adUnitId: 'mock' }; },
      isAppOpenLoaded: async () => ({ value: true }),
      showAppOpen: async () => { log('appopen:show'); const b = box('appopen', true); emit('appOpenAdOpened', {}); b.onclick = () => { b.remove(); emit('appOpenAdClosed', {}); }; },
      prepareRewardVideoAd: async () => { log('reward:prepare'); setTimeout(() => emit('onRewardedVideoAdLoaded', {}), 50); return {}; },
      showRewardVideoAd: async () => {
        log('reward:show'); const b = box('rewarded', true);
        return new Promise((res) => { b.onclick = () => { b.remove(); const r = { type: 'adfree', amount: 1 }; emit('onRewardedVideoAdReward', r); emit('onRewardedVideoAdDismissed', {}); res(r); }; });
      },
    };
  }

  const MAX_TIMER = 2147483000;
  const Ads = {
    cfg: { ...DEFAULTS }, P: null, ready: false, canRequest: false, premium: false, started: false, native: false,
    privacyRequired: false, bannerOn: false, bannerShown: false, bannerBlock: new Set(), bannerQ: Promise.resolve(),
    interReady: false, interShowing: false, rewardReady: false, sessionStart: now(), quietUntil: 0,
    pendingBreak: null, quizSeen: 0, webappOpenedAt: 0, nativeFilled: false, nativeFailed: false,

    async start(host) {
      if (this.started) return;
      this.started = true;
      this.host = host;
      try {
        const r = await fetch('ads.config.json', { cache: 'no-cache' });
        if (r.ok) this.cfg = { ...DEFAULTS, ...(await r.json()) };
      } catch (_) {}
      if (window.__ADS_CFG__) this.cfg = { ...this.cfg, ...window.__ADS_CFG__ };
      if (!this.cfg.testing) {
        for (const k of ['banner', 'interstitial', 'rewarded', 'appOpen', 'native']) if (!this.cfg[k]) this.cfg[k] = '';
      }
      const Cap = window.Capacitor;
      this.native = !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform());
      const Pro = window.AppPro;
      this.premium = Pro && Pro.ready ? !!Pro.isPro() : !!LS.get('ads_premium', false);
      LS.set('ads_premium', this.premium);
      if (!this.cfg.enabled || this.premium) return;
      await this.boot();
    },

    boot() {
      if (this.ready) return Promise.resolve(true);
      if (!this.booting) this.booting = this.bootOnce().finally(() => { this.booting = null; });
      return this.booting;
    },

    async bootOnce() {
      const Cap = window.Capacitor;
      if (!this.P) {
        if (window.__ADS_MOCK__) this.P = mockPlugin();
        else if (this.native) this.P = (Cap.Plugins && Cap.Plugins.AdMob) || (Cap.registerPlugin ? Cap.registerPlugin('AdMob') : null);
      }
      if (!this.P) return false;
      if (!this.listening) { this.listen(); this.listening = true; }
      try {
        let info = await this.P.requestConsentInfo({});
        if (info.isConsentFormAvailable && info.status === 'REQUIRED') info = await this.P.showConsentForm();
        this.privacyRequired = info.privacyOptionsRequirementStatus === 'REQUIRED';
        this.canRequest = !!info.canRequestAds;
      } catch (e) { console.warn('[ads] consent', e); this.canRequest = false; }
      if (!this.canRequest) return false;
      try {
        await this.P.initialize({
          initializeForTesting: !!this.cfg.testing, testingDevices: this.cfg.testDevices || [],
          tagForChildDirectedTreatment: !!this.cfg.childDirected, tagForUnderAgeOfConsent: !!this.cfg.underAgeOfConsent,
          maxAdContentRating: this.cfg.maxAdContentRating,
        });
      } catch (e) { console.warn('[ads] init', e); return false; }
      this.ready = true;
      LS.set('ads_sessions', LS.get('ads_sessions', 0) + 1);
      this.watchAppState(this.native);
      this.activate();
      return true;
    },

    activate() {
      if (!this.ready || this.premium) return;
      this.prepareInterstitial();
      this.prepareReward();
      clearTimeout(this.appOpenTimer);
      this.appOpenTimer = setTimeout(() => this.prepareAppOpen(), 15000);
      this.startNative(this.native);
      clearTimeout(this.bannerTimer);
      this.bannerTimer = setTimeout(() => this.syncBanner(), Math.max(0, Number(this.cfg.bannerDelaySec) || 0) * 1000);
      this.armAdFreeEnd();
    },

    teardown() {
      clearTimeout(this.bannerTimer); clearTimeout(this.appOpenTimer);
      this.pendingBreak = null;
      const feed = this.nativeFeed;
      this.nativeFeed = null; this.nativeOn = false; this.nativeFilled = false; this.nativeFailed = false;
      if (feed) Promise.resolve().then(() => feed.destroy()).catch(() => {});
      const sl = document.getElementById('nativeSlot'); if (sl) { sl.hidden = true; sl.classList.remove('filled'); }
      if (this.P) {
        this.bannerOp(async () => {
          if (this.bannerShown || this.bannerOn) { try { await this.P.removeBanner(); } catch (_) {} }
          this.bannerOn = false; this.bannerShown = false;
          document.documentElement.style.setProperty('--ad-bottom', '0px');
        });
      } else { this.bannerOn = false; this.bannerShown = false; }
    },

    listen() {
      const P = this.P;
      P.addListener('bannerAdSizeChanged', (s) => { document.documentElement.style.setProperty('--ad-bottom', ((s && s.height) || 0) + 'px'); });
      P.addListener('bannerAdFailedToLoad', () => { document.documentElement.style.setProperty('--ad-bottom', '0px'); this.bannerOn = false; setTimeout(() => this.syncBanner(), 60000); });
      P.addListener('interstitialAdLoaded', () => { this.interReady = true; });
      P.addListener('interstitialAdFailedToLoad', () => { this.interReady = false; setTimeout(() => this.prepareInterstitial(), 90000); });
      P.addListener('interstitialAdDismissed', () => { this.interShowing = false; this.noteFsEnd(); this.afterFullscreen(); this.prepareInterstitial(); });
      P.addListener('interstitialAdFailedToShow', () => { this.interShowing = false; this.afterFullscreen(); this.prepareInterstitial(); });
      P.addListener('onRewardedVideoAdLoaded', () => { this.rewardReady = true; });
      P.addListener('onRewardedVideoAdFailedToLoad', () => { this.rewardReady = false; setTimeout(() => this.prepareReward(), 120000); });
      P.addListener('onRewardedVideoAdDismissed', () => { this.noteFsEnd(); this.afterFullscreen(); this.prepareReward(); });
      P.addListener('appOpenAdLoaded', () => { this.appOpenReady = true; this.appOpenLoadedAt = now(); });
      P.addListener('appOpenAdFailedToLoad', () => { this.appOpenReady = false; this.appOpenLoading = false; });
    },

    adFree() { return this.premium || now() < LS.get('ads_free_until', 0); },
    setPremium(on) {
      on = !!on;
      const was = this.premium;
      this.premium = on; LS.set('ads_premium', on);
      if (on) { this.teardown(); return; }
      if (!was || !this.started || !this.cfg.enabled) return;
      if (this.ready) this.activate(); else this.boot();
    },
    armAdFreeEnd() {
      clearTimeout(this.adFreeTimer);
      const left = LS.get('ads_free_until', 0) - now();
      if (left > 0) this.adFreeTimer = setTimeout(() => { if (now() < LS.get('ads_free_until', 0)) this.armAdFreeEnd(); else this.activate(); }, Math.min(MAX_TIMER, left + 500));
    },
    fsBusy() { return !!(this.interShowing || this.fullscreen); },
    noteFsEnd() { this.lastFullscreenEnd = now(); LS.set('ads_last_fs_end', this.lastFullscreenEnd); },
    lastFsAt() { return Math.max(LS.get('ads_last_inter', 0), LS.get('ads_last_appopen', 0), LS.get('ads_last_fs_end', 0), this.lastFullscreenEnd || 0); },
    quiet() { return this.bannerBlock.has('paywall') || now() < this.quietUntil; },
    block(reason, on) {
      if (on) this.bannerBlock.add(reason); else this.bannerBlock.delete(reason);
      if (reason === 'paywall' && !on) this.quietUntil = now() + Math.max(0, Number(this.cfg.paywallQuietSec) || 0) * 1000;
      this.syncBanner(); this.syncNative();
    },
    nativeOwnsHome() { return this.view === 'home' && !!this.nativeFeed && this.nativeFilled && !this.nativeFailed; },
    bannerOp(fn) {
      const run = this.bannerQ.then(fn).catch((e) => console.warn('[ads] banner', e));
      this.bannerQ = run;
      return run;
    },
    syncBanner() { return this.bannerOp(() => this.applyBanner()); },
    async applyBanner() {
      if (!this.ready || !this.cfg.banner || !this.P) return;
      const want = !this.adFree() && this.bannerBlock.size === 0 && !this.fsBusy() && !this.nativeOwnsHome();
      if (want && !this.bannerOn) {
        if (this.bannerShown) { try { await this.P.resumeBanner(); } catch (_) { this.bannerShown = false; } }
        if (!this.bannerShown) {
          await this.P.showBanner({ adId: this.cfg.banner, adSize: 'ADAPTIVE_BANNER', position: 'BOTTOM_CENTER', margin: 0, isTesting: !!this.cfg.testing, npa: !!this.cfg.npa });
          this.bannerShown = true;
        }
        this.bannerOn = true;
        if (this.adFree() || this.fsBusy()) { await this.P.hideBanner(); this.bannerOn = false; document.documentElement.style.setProperty('--ad-bottom', '0px'); }
      } else if (!want && this.bannerOn) {
        await this.P.hideBanner(); this.bannerOn = false;
        document.documentElement.style.setProperty('--ad-bottom', '0px');
      }
    },
    async hideBannerNow() { await this.bannerOp(async () => { if (this.bannerOn) { try { await this.P.hideBanner(); } catch (_) {} this.bannerOn = false; document.documentElement.style.setProperty('--ad-bottom', '0px'); } }); },
    prepareInterstitial() {
      if (!this.ready || !this.cfg.interstitial || this.interReady || this.premium) return;
      this.P.prepareInterstitial({ adId: this.cfg.interstitial, isTesting: !!this.cfg.testing, npa: !!this.cfg.npa }).then(() => { this.interReady = true; }).catch(() => {});
    },
    prepareReward() {
      if (!this.ready || !this.cfg.rewarded || this.rewardReady) return;
      this.P.prepareRewardVideoAd({ adId: this.cfg.rewarded, isTesting: !!this.cfg.testing, npa: !!this.cfg.npa }).then(() => { this.rewardReady = true; }).catch(() => {});
    },
    afterFullscreen() { this.syncBanner(); this.syncNative(); },

    prepareAppOpen() {
      if (!this.ready || !this.cfg.appOpen || this.premium || this.appOpenLoading || (this.appOpenReady && now() - this.appOpenLoadedAt < 3.5 * 3600 * 1000)) return;
      this.appOpenLoading = true; this.appOpenReady = false;
      this.P.loadAppOpen({ adId: this.cfg.appOpen }).then(() => { this.appOpenReady = true; this.appOpenLoadedAt = now(); })
        .catch(() => { this.appOpenReady = false; }).finally(() => { this.appOpenLoading = false; });
    },
    noteExternal() { this.externalAt = now(); },
    watchAppState(native) {
      if (this.watching) return;
      this.watching = true;
      const Cap = window.Capacitor; const App = native && Cap && Cap.Plugins && Cap.Plugins.App;
      const onState = (active) => {
        if (!active) { this.awayAt = now(); this.pauseNative(); return; }
        const away = this.awayAt ? now() - this.awayAt : 0; this.awayAt = 0;
        try { if (window.AppPro && window.AppPro.recheck) window.AppPro.recheck(); } catch (_) {}
        this.syncNative();
        this.maybeAppOpen(away).catch(() => {});
      };
      this._onAppState = onState;
      if (App && App.addListener) App.addListener('appStateChange', (s) => onState(!!(s && s.isActive)));
      else document.addEventListener('visibilitychange', () => onState(document.visibilityState === 'visible'));
    },
    appOpenOk(awayMs) {
      if (!this.ready || !this.cfg.appOpen || !this.appOpenReady || this.adFree() || this.fsBusy() || this.quiet()) return false;
      if (awayMs < this.cfg.appOpenAwaySec * 1000) return false;
      if (LS.get('ads_sessions', 0) < this.cfg.appOpenMinSessions) return false;
      if (this.externalAt && now() - this.externalAt < this.cfg.externalGraceSec * 1000) return false;
      if (now() - this.lastFsAt() < this.cfg.appOpenMinGapSec * 1000) return false;
      const d = LS.get('ads_appopen_day', { day: '', n: 0 });
      if (d.day === today() && d.n >= this.cfg.appOpenMaxPerDay) return false;
      if (this.view === 'lesson' || this.bannerBlock.has('webapp') || this.bannerBlock.has('recording') || document.querySelector('.mic.rec')) return false;
      return !Array.from(document.querySelectorAll('audio')).some((a) => !a.paused);
    },
    async maybeAppOpen(awayMs) {
      if (!this.appOpenOk(awayMs)) { if (awayMs > 0) this.prepareAppOpen(); return false; }
      try { const r = await this.P.isAppOpenLoaded({ adId: this.cfg.appOpen }); if (!r || !r.value) { this.appOpenReady = false; this.prepareAppOpen(); return false; } } catch (_) {}
      if (this.fsBusy() || this.adFree()) return false;
      this.fullscreen = true; this.appOpenReady = false;
      const d = LS.get('ads_appopen_day', { day: '', n: 0 });
      LS.set('ads_appopen_day', { day: today(), n: (d.day === today() ? d.n : 0) + 1 });
      LS.set('ads_last_appopen', now());
      await this.hideBannerNow();
      await this.pauseNative();
      try {
        let finish; const done = new Promise((r) => { finish = r; });
        const h1 = this.P.addListener('appOpenAdClosed', () => finish());
        const h2 = this.P.addListener('appOpenAdFailedToShow', () => finish());
        await this.P.showAppOpen({ adId: this.cfg.appOpen });
        await Promise.race([done, new Promise((r) => setTimeout(r, 90000))]);
        try { (await h1).remove(); (await h2).remove(); } catch (_) {}
      } catch (e) { console.warn('[ads] app open', e); }
      this.fullscreen = false; this.noteFsEnd();
      this.afterFullscreen(); this.prepareAppOpen();
      return true;
    },

    view: 'home',
    onView(view) { this.view = view; this.syncNative(); this.syncBanner(); },
    async loadNativeLib() {
      if (window.capacitorStripe && window.capacitorStripe.NativeAdFeed) return window.capacitorStripe.NativeAdFeed;
      const Cap = window.Capacitor;
      if (!window.capacitorExports) window.capacitorExports = { Capacitor: Cap, registerPlugin: (n, i) => Cap.registerPlugin(n, i), WebPlugin: class {} };
      await new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = 'vendor/admob-plugin.js'; sc.onload = res; sc.onerror = rej; document.head.appendChild(sc); });
      return window.capacitorStripe && window.capacitorStripe.NativeAdFeed;
    },
    async startNative(native) {
      const slot = document.getElementById('nativeSlot');
      if (!slot || !native || !this.cfg.nativeHome || !this.cfg.native || this.adFree() || this.nativeFeed || this.nativeStarting) return;
      this.nativeStarting = true;
      try {
        const NAF = await this.loadNativeLib(); if (!NAF) return;
        const dark = window.AppTheme ? window.AppTheme.resolved() === 'dark' : (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
        const testing = !!this.cfg.testing;
        const feed = await NAF.create({
          feedId: 'home', template: 'small', npa: !!this.cfg.npa, androidScrollSnapshot: true,
          ...(testing ? { isTesting: true } : { adId: this.cfg.native }),
          style: dark ? { backgroundColor: '#171B2E', borderColor: '#2B3150', borderWidth: 1, cornerRadius: 18, headlineColor: '#ECEEFA', bodyColor: '#A6ADC6', callToActionBackgroundColor: '#6366F1', callToActionTextColor: '#FFFFFF' }
            : { backgroundColor: '#FFFFFF', borderColor: '#E3E6F0', borderWidth: 1, cornerRadius: 18, headlineColor: '#161A2B', bodyColor: '#5B6378', callToActionBackgroundColor: '#4F46E5', callToActionTextColor: '#FFFFFF' },
        });
        if (this.adFree() || this.nativeFeed) { try { await feed.destroy(); } catch (_) {} return; }
        this.nativeFeed = feed; this.nativeFilled = false; this.nativeFailed = false;
        feed.addListener('nativeAdLoaded', () => { if (this.nativeFeed !== feed) return; this.nativeFilled = true; this.nativeFailed = false; slot.classList.add('filled'); this.syncBanner(); });
        feed.addListener('nativeAdFailedToLoad', () => {
          if (this.nativeFeed !== feed) return;
          this.nativeFilled = false; this.nativeFailed = true; slot.hidden = true; slot.classList.remove('filled');
          try { feed.detach(slot.querySelector('.native-box')); } catch (_) {}
          this.syncBanner();
        });
        slot.hidden = false;
        feed.attach('home-main', slot.querySelector('.native-box'));
        this.nativeOn = true;
        this.syncNative();
      } catch (e) { console.warn('[ads] native', e); slot.hidden = true; this.nativeFeed = null; }
      finally { this.nativeStarting = false; }
    },
    async pauseNative() { if (this.nativeFeed && this.nativeOn) { this.nativeOn = false; try { await this.nativeFeed.pause(); } catch (_) {} } },
    syncNative() {
      const slot = document.getElementById('nativeSlot');
      if (!this.nativeFeed || !slot) return;
      if (this.adFree()) { slot.hidden = true; this.pauseNative(); return; }
      if (!this.nativeFailed) slot.hidden = false;
      const want = this.view === 'home' && this.bannerBlock.size === 0 && !this.fsBusy() && !this.awayAt;
      if (want && !this.nativeOn) { this.nativeOn = true; try { this.nativeFeed.resume(); } catch (_) {} }
      else if (!want) this.pauseNative();
    },

    observe(msg) {
      if (!msg || msg.from === 'me') return;
      const text = String((msg.kind === 'text' ? msg.text : msg.caption) || '');
      for (const [reason, marker] of this.cfg.breakMarkers) if (text.includes(marker)) { this.markBreak(reason); return; }
      const q = /Điểm hiện tại:\s*(?:<b>|\*\*)?\s*(\d+)\s*\/\s*(\d+)/.exec(text);
      if (q) {
        const answered = Number(q[2]);
        if (answered > this.quizSeen && answered > 0 && answered % this.cfg.quizEvery === 0) this.markBreak('quiz');
        this.quizSeen = answered;
      }
    },
    markBreak(reason) { this.pendingBreak = { reason, at: now() }; },
    onWebApp(open) {
      this.block('webapp', open);
      if (open) this.webappOpenedAt = now();
      else if (this.webappOpenedAt && now() - this.webappOpenedAt >= this.cfg.webappMinSec * 1000) this.markBreak('webapp');
    },
    capsOk() {
      if (!this.ready || !this.interReady || this.fsBusy() || this.adFree() || this.quiet()) return false;
      if (now() - this.sessionStart < this.cfg.firstInterstitialAfterSec * 1000) return false;
      if (now() - this.lastFsAt() < this.cfg.interstitialMinGapSec * 1000) return false;
      const d = LS.get('ads_day', { day: '', n: 0 });
      if (d.day === today() && d.n >= this.cfg.maxInterstitialsPerDay) return false;
      if (this.bannerBlock.has('webapp') || this.bannerBlock.has('recording') || document.querySelector('.mic.rec')) return false;
      const audio = Array.from(document.querySelectorAll('audio')).some((a) => !a.paused);
      return !audio;
    },
    async beforeAction(kind) {
      const br = this.pendingBreak;
      if (!br || kind === 'answer') return false;
      if (now() - br.at > 30 * 60 * 1000) { this.pendingBreak = null; return false; }
      if (!this.capsOk()) return false;
      this.pendingBreak = null;
      this.interShowing = true; this.interReady = false;
      await this.pauseNative();
      await this.hideBannerNow();
      const d = LS.get('ads_day', { day: '', n: 0 });
      LS.set('ads_day', { day: today(), n: (d.day === today() ? d.n : 0) + 1 });
      LS.set('ads_last_inter', now());
      try {
        if (this.host && this.host.toast) this.host.toast(Lx('ads.ads.quang_cao_ngan_cam_on_ban'), 1400);
        await new Promise((r) => setTimeout(r, 700));
        let finish; const done = new Promise((r) => { finish = r; });
        const h1 = this.P.addListener('interstitialAdDismissed', () => finish());
        const h2 = this.P.addListener('interstitialAdFailedToShow', () => finish());
        await this.P.showInterstitial();
        await Promise.race([done, new Promise((r) => setTimeout(r, 120000))]);
        try { (await h1).remove(); (await h2).remove(); } catch (_) {}
      } catch (e) { console.warn('[ads] interstitial', e); this.interShowing = false; this.prepareInterstitial(); }
      this.interShowing = false; this.noteFsEnd();
      this.afterFullscreen();
      return true;
    },

    async watchForAdFree() {
      if (!this.ready) { this.host && this.host.toast(Lx('ads.ads.quang_cao_chua_san_sang_tren')); return false; }
      if (this.fsBusy()) return false;
      if (!this.rewardReady) { this.prepareReward(); this.host && this.host.toast(Lx('ads.ads.dang_tai_video_thu_lai_sau')); return false; }
      this.rewardReady = false;
      let rewarded = false;
      const h = this.P.addListener('onRewardedVideoAdReward', () => { rewarded = true; });
      try {
        this.fullscreen = true;
        await this.hideBannerNow();
        await this.pauseNative();
        const item = await this.P.showRewardVideoAd();
        if (item) rewarded = true;
      } catch (e) { console.warn('[ads] reward', e); }
      try { (await h).remove(); } catch (_) {}
      this.fullscreen = false; this.noteFsEnd();
      if (rewarded) {
        const until = Math.max(now(), LS.get('ads_free_until', 0)) + this.cfg.rewardAdFreeHours * 3600 * 1000;
        LS.set('ads_free_until', until);
        this.pendingBreak = null;
        const slot = document.getElementById('nativeSlot'); if (slot) slot.hidden = true;
        this.armAdFreeEnd();
        this.host && this.host.toast(Lx('ads.ads.cam_on_ban_khong_quang_cao', { digit: window.AppI18n.fmt.time(until) }), 3500);
      }
      this.afterFullscreen(); this.prepareReward();
      return rewarded;
    },
    adFreeLabel() {
      const u = LS.get('ads_free_until', 0);
      return now() < u ? Lx('ads.ads.dang_tat_quang_cao_den', { digit: window.AppI18n.fmt.time(u) }) : '';
    },
    async privacyOptions() { try { await this.P.showPrivacyOptionsForm(); } catch (e) { this.host && this.host.toast(Lx('ads.ads.khong_mo_duoc_tuy_chon_quyen')); } },
  };
  window.Ads = Ads;
})();
