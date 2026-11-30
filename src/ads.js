/* English AI Tutor – advertising (Google AdMob via @capacitor-community/admob).
 *
 * Placements (designed to respect AdMob/Google Play "better ad experiences"):
 *  • Banner      : adaptive banner under the chat; hidden while typing, recording, inside WebApps
 *                  (Live teacher, interpreter, Mindmap…) and during ad-free time.
 *  • Interstitial: only at natural breaks. A finished activity (listening done, writing graded,
 *                  speaking feedback, review session done, daily 6000-word goal, every N quiz
 *                  answers, leaving a WebApp after a real session) marks a break; the ad is shown
 *                  when the learner taps to move on (never on app open/exit, never mid-lesson,
 *                  never twice in a row), with time gap + daily caps.
 *  • Rewarded    : opt-in only. "Xem 1 video → không quảng cáo N giờ".
 *  • Consent     : Google UMP form (EEA/UK…) before any ad request; privacy options in the menu.
 *  • Premium hook: Ads.setPremium(true) disables everything (for a future VIP plan).
 */
'use strict';
(function () {
  const TEST_IDS = {
    banner: 'ca-app-pub-3940256099942544/9214589741',
    interstitial: 'ca-app-pub-3940256099942544/1033173712',
    rewarded: 'ca-app-pub-3940256099942544/5224354917',
  };
  const DEFAULTS = {
    enabled: true, testing: true, ...TEST_IDS,
    interstitialMinGapSec: 240, firstInterstitialAfterSec: 120, maxInterstitialsPerDay: 8,
    quizEvery: 10, webappMinSec: 180, rewardAdFreeHours: 2, bannerDelaySec: 20,
    maxAdContentRating: 'ParentalGuidance', childDirected: false, underAgeOfConsent: false,
    breakMarkers: [
      ['listening', 'HOÀN THÀNH BÀI NGHE'], ['writing', 'KẾT QUẢ BÀI VIẾT'], ['speaking', 'SPEAKING FEEDBACK'],
      ['review', 'Xong phiên ôn tập'], ['v6_goal', 'Hoàn thành mục tiêu hôm nay'], ['v6_done', 'Bạn đã học đủ từ mới hôm nay'],
      ['weekly', 'BÁO CÁO TUẦN'],
    ],
  };
  const LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (_) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} },
  };
  const now = () => Date.now();
  const today = () => new Date().toISOString().slice(0, 10);

  // Browser test double (window.__ADS_MOCK__ = true): shows a grey box instead of real ads.
  function mockPlugin() {
    const L = {}; const emit = (n, d) => (L[n] || []).forEach((f) => f(d));
    const box = (t, full) => { const d = document.createElement('div'); d.className = 'mock-ad' + (full ? ' full' : ''); d.dataset.kind = t; d.textContent = 'Quảng cáo thử nghiệm · ' + t + (full ? ' (chạm để đóng)' : ''); document.body.appendChild(d); return d; };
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
      prepareRewardVideoAd: async () => { log('reward:prepare'); setTimeout(() => emit('onRewardedVideoAdLoaded', {}), 50); return {}; },
      showRewardVideoAd: async () => {
        log('reward:show'); const b = box('rewarded', true);
        return new Promise((res) => { b.onclick = () => { b.remove(); const r = { type: 'adfree', amount: 1 }; emit('onRewardedVideoAdReward', r); emit('onRewardedVideoAdDismissed', {}); res(r); }; });
      },
    };
  }

  const Ads = {
    cfg: { ...DEFAULTS }, P: null, ready: false, canRequest: false, premium: false,
    privacyRequired: false, bannerOn: false, bannerWanted: true, bannerBlock: new Set(),
    interReady: false, interShowing: false, rewardReady: false, sessionStart: now(),
    pendingBreak: null, quizSeen: 0, webappOpenedAt: 0,

    async start(host) {
      this.host = host;
      try {
        const r = await fetch('ads.config.json', { cache: 'no-cache' });
        if (r.ok) this.cfg = { ...DEFAULTS, ...(await r.json()) };
      } catch (_) {}
      if (window.__ADS_CFG__) this.cfg = { ...this.cfg, ...window.__ADS_CFG__ };
      if (!this.cfg.testing) {
        // Real ad units configured; never fall back to test units silently.
        for (const k of ['banner', 'interstitial', 'rewarded']) if (!this.cfg[k]) this.cfg[k] = '';
      }
      this.premium = !!LS.get('ads_premium', false);
      if (!this.cfg.enabled || this.premium) return;
      const Cap = window.Capacitor;
      const native = !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform());
      if (window.__ADS_MOCK__) this.P = mockPlugin();
      else if (native) this.P = (Cap.Plugins && Cap.Plugins.AdMob) || (Cap.registerPlugin ? Cap.registerPlugin('AdMob') : null);
      if (!this.P) return;
      this.listen();
      try {
        // 1) consent first (Google UMP). No ad request before canRequestAds.
        let info = await this.P.requestConsentInfo({});
        if (info.isConsentFormAvailable && info.status === 'REQUIRED') info = await this.P.showConsentForm();
        this.privacyRequired = info.privacyOptionsRequirementStatus === 'REQUIRED';
        this.canRequest = !!info.canRequestAds;
      } catch (e) { console.warn('[ads] consent', e); this.canRequest = false; }
      if (!this.canRequest) return;
      try {
        await this.P.initialize({
          initializeForTesting: !!this.cfg.testing, testingDevices: this.cfg.testDevices || [],
          tagForChildDirectedTreatment: !!this.cfg.childDirected, tagForUnderAgeOfConsent: !!this.cfg.underAgeOfConsent,
          maxAdContentRating: this.cfg.maxAdContentRating,
        });
      } catch (e) { console.warn('[ads] init', e); return; }
      this.ready = true;
      this.prepareInterstitial();
      this.prepareReward();
      // Banner appears a little after the learner has started using the app (not on launch).
      setTimeout(() => this.syncBanner(), Math.max(0, this.cfg.bannerDelaySec) * 1000);
    },

    listen() {
      const P = this.P;
      P.addListener('bannerAdSizeChanged', (s) => { document.documentElement.style.setProperty('--ad-bottom', ((s && s.height) || 0) + 'px'); });
      P.addListener('bannerAdFailedToLoad', () => { document.documentElement.style.setProperty('--ad-bottom', '0px'); this.bannerOn = false; setTimeout(() => this.syncBanner(), 60000); });
      P.addListener('interstitialAdLoaded', () => { this.interReady = true; });
      P.addListener('interstitialAdFailedToLoad', () => { this.interReady = false; setTimeout(() => this.prepareInterstitial(), 90000); });
      P.addListener('interstitialAdDismissed', () => { this.interShowing = false; this.afterFullscreen(); this.prepareInterstitial(); });
      P.addListener('interstitialAdFailedToShow', () => { this.interShowing = false; this.afterFullscreen(); this.prepareInterstitial(); });
      P.addListener('onRewardedVideoAdLoaded', () => { this.rewardReady = true; });
      P.addListener('onRewardedVideoAdFailedToLoad', () => { this.rewardReady = false; setTimeout(() => this.prepareReward(), 120000); });
      P.addListener('onRewardedVideoAdDismissed', () => { this.afterFullscreen(); this.prepareReward(); });
    },

    // ------------------------------------------------------------ state
    adFree() { return this.premium || now() < LS.get('ads_free_until', 0); },
    setPremium(on) {
      this.premium = !!on; LS.set('ads_premium', this.premium);
      if (on && this.P) { this.P.removeBanner().catch(() => {}); this.bannerOn = false; document.documentElement.style.setProperty('--ad-bottom', '0px'); }
    },
    block(reason, on) { if (on) this.bannerBlock.add(reason); else this.bannerBlock.delete(reason); this.syncBanner(); },
    async syncBanner() {
      if (!this.ready || !this.cfg.banner) return;
      const want = !this.adFree() && this.bannerBlock.size === 0 && !this.interShowing;
      try {
        if (want && !this.bannerOn) {
          if (this.bannerShown) await this.P.resumeBanner();
          else { await this.P.showBanner({ adId: this.cfg.banner, adSize: 'ADAPTIVE_BANNER', position: 'BOTTOM_CENTER', margin: 0, isTesting: !!this.cfg.testing, npa: !!this.cfg.npa }); this.bannerShown = true; }
          this.bannerOn = true;
        } else if (!want && this.bannerOn) {
          await this.P.hideBanner(); this.bannerOn = false;
          document.documentElement.style.setProperty('--ad-bottom', '0px');
        }
      } catch (e) { console.warn('[ads] banner', e); }
    },
    prepareInterstitial() {
      if (!this.ready || !this.cfg.interstitial || this.interReady) return;
      this.P.prepareInterstitial({ adId: this.cfg.interstitial, isTesting: !!this.cfg.testing, npa: !!this.cfg.npa }).then(() => { this.interReady = true; }).catch(() => {});
    },
    prepareReward() {
      if (!this.ready || !this.cfg.rewarded || this.rewardReady) return;
      this.P.prepareRewardVideoAd({ adId: this.cfg.rewarded, isTesting: !!this.cfg.testing, npa: !!this.cfg.npa }).then(() => { this.rewardReady = true; }).catch(() => {});
    },
    afterFullscreen() { this.syncBanner(); },

    // ----------------------------------------------- natural breaks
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
      if (!this.ready || !this.interReady || this.interShowing || this.adFree()) return false;
      if (now() - this.sessionStart < this.cfg.firstInterstitialAfterSec * 1000) return false;
      if (now() - LS.get('ads_last_inter', 0) < this.cfg.interstitialMinGapSec * 1000) return false;
      const d = LS.get('ads_day', { day: '', n: 0 });
      if (d.day === today() && d.n >= this.cfg.maxInterstitialsPerDay) return false;
      if (document.querySelector('.mic.rec')) return false;
      const audio = Array.from(document.querySelectorAll('audio')).some((a) => !a.paused);
      return !audio;
    },
    /** Called before a learner-initiated navigation (button, command, new message). */
    async beforeAction(kind) {
      const br = this.pendingBreak;
      if (!br || kind === 'answer') return false;
      if (now() - br.at > 30 * 60 * 1000) { this.pendingBreak = null; return false; }
      if (!this.capsOk()) return false;
      this.pendingBreak = null;
      this.interShowing = true; this.interReady = false;
      if (this.bannerOn) { try { await this.P.hideBanner(); } catch (_) {} this.bannerOn = false; }
      const d = LS.get('ads_day', { day: '', n: 0 });
      LS.set('ads_day', { day: today(), n: (d.day === today() ? d.n : 0) + 1 });
      LS.set('ads_last_inter', now());
      try {
        if (this.host && this.host.toast) this.host.toast('Quảng cáo ngắn · cảm ơn bạn ủng hộ ứng dụng miễn phí ❤️', 1400);
        await new Promise((r) => setTimeout(r, 700));
        let finish; const done = new Promise((r) => { finish = r; });
        const h1 = this.P.addListener('interstitialAdDismissed', () => finish());
        const h2 = this.P.addListener('interstitialAdFailedToShow', () => finish());
        await this.P.showInterstitial();
        await Promise.race([done, new Promise((r) => setTimeout(r, 120000))]);
        try { (await h1).remove(); (await h2).remove(); } catch (_) {}
      } catch (e) { console.warn('[ads] interstitial', e); this.interShowing = false; this.prepareInterstitial(); }
      this.interShowing = false;
      this.syncBanner();
      return true;
    },

    // ----------------------------------------------------- rewarded
    async watchForAdFree() {
      if (!this.ready) { this.host && this.host.toast('Quảng cáo chưa sẵn sàng trên thiết bị này.'); return false; }
      if (!this.rewardReady) { this.prepareReward(); this.host && this.host.toast('Đang tải video, thử lại sau vài giây…'); return false; }
      this.rewardReady = false;
      let rewarded = false;
      const h = this.P.addListener('onRewardedVideoAdReward', () => { rewarded = true; });
      try {
        if (this.bannerOn) { await this.P.hideBanner(); this.bannerOn = false; }
        const item = await this.P.showRewardVideoAd();
        if (item) rewarded = true;
      } catch (e) { console.warn('[ads] reward', e); }
      try { (await h).remove(); } catch (_) {}
      if (rewarded) {
        const until = Math.max(now(), LS.get('ads_free_until', 0)) + this.cfg.rewardAdFreeHours * 3600 * 1000;
        LS.set('ads_free_until', until);
        this.pendingBreak = null;
        this.host && this.host.toast(`🎁 Cảm ơn bạn! Không quảng cáo đến ${new Date(until).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}.`, 3500);
      }
      this.syncBanner(); this.prepareReward();
      return rewarded;
    },
    adFreeLabel() {
      const u = LS.get('ads_free_until', 0);
      return now() < u ? 'Đang tắt quảng cáo đến ' + new Date(u).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : '';
    },
    async privacyOptions() { try { await this.P.showPrivacyOptionsForm(); } catch (e) { this.host && this.host.toast('Không mở được tùy chọn quyền riêng tư.'); } },
  };
  window.Ads = Ads;
})();
