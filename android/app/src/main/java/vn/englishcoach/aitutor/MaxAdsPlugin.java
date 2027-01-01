package vn.englishcoach.aitutor;

import android.content.pm.ApplicationInfo;
import android.graphics.Color;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.coordinatorlayout.widget.CoordinatorLayout;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

import com.applovin.mediation.MaxAd;
import com.applovin.mediation.MaxAdFormat;
import com.applovin.mediation.MaxAdListener;
import com.applovin.mediation.MaxAdViewAdListener;
import com.applovin.mediation.MaxAdViewConfiguration;
import com.applovin.mediation.MaxError;
import com.applovin.mediation.MaxReward;
import com.applovin.mediation.MaxRewardedAdListener;
import com.applovin.mediation.ads.MaxAdView;
import com.applovin.mediation.ads.MaxAppOpenAd;
import com.applovin.mediation.ads.MaxInterstitialAd;
import com.applovin.mediation.ads.MaxRewardedAd;
import com.applovin.sdk.AppLovinMediationProvider;
import com.applovin.sdk.AppLovinPrivacySettings;
import com.applovin.sdk.AppLovinSdk;
import com.applovin.sdk.AppLovinSdkInitializationConfiguration;
import com.applovin.sdk.AppLovinSdkUtils;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.ads.identifier.AdvertisingIdClient;

import java.util.Collections;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "MaxAds")
public class MaxAdsPlugin extends Plugin {

    private final ExecutorService worker = Executors.newSingleThreadExecutor();

    private boolean ready;
    private boolean bannerLoaded;
    private MaxAdView banner;
    private FrameLayout bannerBox;
    private MaxInterstitialAd interstitial;
    private MaxRewardedAd rewarded;
    private MaxAppOpenAd appOpen;
    private PluginCall interstitialLoad;
    private PluginCall rewardedLoad;
    private PluginCall appOpenLoad;
    private MaxNativeSlot nativeSlot;

    @PluginMethod
    public void initialize(PluginCall call) {
        String key = call.getString("sdkKey", "");
        if (key == null || key.trim().isEmpty()) {
            call.reject("missing_sdk_key");
            return;
        }
        boolean testing = isDebug() || Boolean.TRUE.equals(call.getBoolean("testing", false));
        Boolean consent = call.getBoolean("consent");
        worker.execute(() -> {
            try {
                AppLovinSdkInitializationConfiguration.Builder config =
                    AppLovinSdkInitializationConfiguration.builder(key.trim())
                        .setMediationProvider(AppLovinMediationProvider.MAX);
                if (testing) {
                    String id = AdvertisingIdClient.getAdvertisingIdInfo(getContext()).getId();
                    if (id == null || id.isEmpty() || id.startsWith("00000000")) {
                        call.reject("no_test_device_id");
                        return;
                    }
                    config.setTestDeviceAdvertisingIds(Collections.singletonList(id));
                }
                if (consent != null) AppLovinPrivacySettings.setHasUserConsent(consent);
                AppLovinSdk.getInstance(getContext()).initialize(config.build(), done -> {
                    ready = true;
                    call.resolve();
                });
            } catch (Exception e) {
                call.reject("init_failed", e);
            }
        });
    }

    @PluginMethod
    public void showBanner(PluginCall call) {
        ui(call, unit -> {
            dropBanner();
            ViewGroup parent = (ViewGroup) getBridge().getWebView().getParent();
            int height = AppLovinSdkUtils.dpToPx(getActivity(), MaxAdFormat.BANNER.getAdaptiveSize(getActivity()).getHeight());
            MaxAdViewConfiguration config = MaxAdViewConfiguration.builder()
                .setAdaptiveType(MaxAdViewConfiguration.AdaptiveType.ANCHORED)
                .build();
            banner = new MaxAdView(unit, config);
            banner.setLayoutParams(new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, height));
            banner.setBackgroundColor(Color.TRANSPARENT);
            banner.setListener(new BannerEvents());
            bannerBox = new FrameLayout(getActivity());
            bannerBox.setVisibility(View.INVISIBLE);
            bannerBox.addView(banner);
            CoordinatorLayout.LayoutParams place = new CoordinatorLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, height);
            place.gravity = Gravity.BOTTOM;
            ViewCompat.setOnApplyWindowInsetsListener(bannerBox, (v, insets) -> {
                Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
                place.setMargins(bars.left, 0, bars.right, insets.isVisible(WindowInsetsCompat.Type.ime()) ? 0 : bars.bottom);
                v.setLayoutParams(place);
                return insets;
            });
            parent.addView(bannerBox, place);
            ViewCompat.requestApplyInsets(bannerBox);
            banner.loadAd();
            call.resolve();
        });
    }

    @PluginMethod
    public void hideBanner(PluginCall call) {
        onUi(call, () -> {
            if (bannerBox != null) {
                bannerBox.setVisibility(View.GONE);
                banner.setExtraParameter("allow_pause_auto_refresh_immediately", "true");
                banner.stopAutoRefresh();
            }
            sizeChanged(0);
            call.resolve();
        });
    }

    @PluginMethod
    public void resumeBanner(PluginCall call) {
        onUi(call, () -> {
            if (bannerBox == null) {
                call.reject("no_banner");
                return;
            }
            bannerBox.setVisibility(bannerLoaded ? View.VISIBLE : View.INVISIBLE);
            banner.startAutoRefresh();
            if (bannerLoaded) sizeChanged(bannerHeight());
            call.resolve();
        });
    }

    @PluginMethod
    public void removeBanner(PluginCall call) {
        onUi(call, () -> {
            dropBanner();
            sizeChanged(0);
            call.resolve();
        });
    }

    @PluginMethod
    public void prepareInterstitial(PluginCall call) {
        ui(call, unit -> {
            if (interstitial == null) {
                interstitial = new MaxInterstitialAd(unit, getContext());
                interstitial.setListener(new InterstitialEvents());
            }
            if (interstitial.isReady()) {
                call.resolve();
                return;
            }
            boolean loading = interstitialLoad != null;
            if (loading) interstitialLoad.reject("superseded");
            interstitialLoad = call;
            if (!loading) interstitial.loadAd();
        });
    }

    @PluginMethod
    public void showInterstitial(PluginCall call) {
        onUi(call, () -> {
            if (interstitial == null || !interstitial.isReady()) {
                send("interstitialAdFailedToShow");
                call.reject("not_ready");
                return;
            }
            interstitial.showAd(getActivity());
            call.resolve();
        });
    }

    @PluginMethod
    public void prepareRewardVideoAd(PluginCall call) {
        ui(call, unit -> {
            if (rewarded == null) {
                rewarded = MaxRewardedAd.getInstance(unit, getContext());
                rewarded.setListener(new RewardedEvents());
            }
            if (rewarded.isReady()) {
                call.resolve();
                return;
            }
            boolean loading = rewardedLoad != null;
            if (loading) rewardedLoad.reject("superseded");
            rewardedLoad = call;
            if (!loading) rewarded.loadAd();
        });
    }

    @PluginMethod
    public void showRewardVideoAd(PluginCall call) {
        onUi(call, () -> {
            if (rewarded == null || !rewarded.isReady()) {
                send("onRewardedVideoAdFailedToShow");
                call.reject("not_ready");
                return;
            }
            rewarded.showAd(getActivity());
            call.resolve();
        });
    }

    @PluginMethod
    public void loadAppOpen(PluginCall call) {
        ui(call, unit -> {
            if (appOpen == null) {
                appOpen = new MaxAppOpenAd(unit, getContext());
                appOpen.setListener(new AppOpenEvents());
            }
            if (appOpen.isReady()) {
                call.resolve();
                return;
            }
            boolean loading = appOpenLoad != null;
            if (loading) appOpenLoad.reject("superseded");
            appOpenLoad = call;
            if (!loading) appOpen.loadAd();
        });
    }

    @PluginMethod
    public void isAppOpenLoaded(PluginCall call) {
        onUi(call, () -> {
            JSObject ret = new JSObject();
            ret.put("value", appOpen != null && appOpen.isReady());
            call.resolve(ret);
        });
    }

    @PluginMethod
    public void showAppOpen(PluginCall call) {
        onUi(call, () -> {
            if (appOpen == null || !appOpen.isReady()) {
                send("appOpenAdFailedToShow");
                call.reject("not_ready");
                return;
            }
            appOpen.showAd(getActivity());
            call.resolve();
        });
    }

    @PluginMethod
    public void loadNative(PluginCall call) {
        ui(call, unit -> {
            if (nativeSlot != null) nativeSlot.destroy();
            nativeSlot = new MaxNativeSlot(
                getActivity(),
                getBridge().getWebView(),
                unit,
                Boolean.TRUE.equals(call.getBoolean("dark", false)),
                this::send
            );
            nativeSlot.load();
            call.resolve();
        });
    }

    @PluginMethod
    public void placeNative(PluginCall call) {
        onUi(call, () -> {
            if (nativeSlot != null) {
                nativeSlot.place(
                    call.getFloat("x", 0f), call.getFloat("y", 0f), call.getFloat("width", 0f), call.getFloat("height", 0f),
                    call.getFloat("clipTop", 0f), call.getFloat("clipBottom", 0f)
                );
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void showNative(PluginCall call) {
        onUi(call, () -> {
            if (nativeSlot != null) nativeSlot.setShown(Boolean.TRUE.equals(call.getBoolean("visible", false)));
            call.resolve();
        });
    }

    @PluginMethod
    public void destroyNative(PluginCall call) {
        onUi(call, () -> {
            if (nativeSlot != null) nativeSlot.destroy();
            nativeSlot = null;
            call.resolve();
        });
    }

    @Override
    protected void handleOnDestroy() {
        worker.shutdown();
        dropBanner();
        if (nativeSlot != null) nativeSlot.destroy();
        nativeSlot = null;
        if (interstitial != null) interstitial.destroy();
        if (appOpen != null) appOpen.destroy();
        if (rewarded != null) rewarded.setListener(null);
        interstitial = null;
        appOpen = null;
        rewarded = null;
        super.handleOnDestroy();
    }

    private interface UnitTask {
        void run(String unit);
    }

    private void ui(PluginCall call, UnitTask task) {
        String unit = call.getString("adId", "");
        if (!ready || unit == null || unit.isEmpty()) {
            call.reject(ready ? "missing_ad_unit" : "not_initialized");
            return;
        }
        onUi(call, () -> task.run(unit));
    }

    private void onUi(PluginCall call, Runnable task) {
        getBridge().executeOnMainThread(() -> {
            try {
                task.run();
            } catch (RuntimeException e) {
                call.reject("max_error", e);
            }
        });
    }

    private void dropBanner() {
        if (bannerBox != null && bannerBox.getParent() != null) ((ViewGroup) bannerBox.getParent()).removeView(bannerBox);
        if (banner != null) banner.destroy();
        banner = null;
        bannerBox = null;
        bannerLoaded = false;
    }

    private int bannerHeight() {
        return MaxAdFormat.BANNER.getAdaptiveSize(getActivity()).getHeight();
    }

    private void sizeChanged(int height) {
        JSObject size = new JSObject();
        size.put("width", 0);
        size.put("height", height);
        notifyListeners("bannerAdSizeChanged", size);
    }

    private void send(String event) {
        notifyListeners(event, new JSObject());
    }

    private void fail(String event, MaxError error) {
        JSObject data = new JSObject();
        data.put("code", error.getCode());
        data.put("message", error.getMessage());
        notifyListeners(event, data);
    }

    private boolean isDebug() {
        return (getContext().getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
    }

    private final class BannerEvents implements MaxAdViewAdListener {
        @Override
        public void onAdLoaded(@NonNull MaxAd ad) {
            bannerLoaded = true;
            if (bannerBox == null || bannerBox.getVisibility() != View.INVISIBLE) return;
            bannerBox.setVisibility(View.VISIBLE);
            sizeChanged(bannerHeight());
        }

        @Override
        public void onAdLoadFailed(@NonNull String unit, @NonNull MaxError error) {
            if (bannerBox == null || bannerLoaded) return;
            dropBanner();
            fail("bannerAdFailedToLoad", error);
        }

        @Override
        public void onAdDisplayFailed(@NonNull MaxAd ad, @NonNull MaxError error) {}

        @Override
        public void onAdDisplayed(@NonNull MaxAd ad) {}

        @Override
        public void onAdHidden(@NonNull MaxAd ad) {}

        @Override
        public void onAdClicked(@NonNull MaxAd ad) {}

        @Override
        public void onAdExpanded(@NonNull MaxAd ad) {}

        @Override
        public void onAdCollapsed(@NonNull MaxAd ad) {}
    }

    private class InterstitialEvents implements MaxAdListener {
        @Override
        public void onAdLoaded(@NonNull MaxAd ad) {
            send("interstitialAdLoaded");
            if (interstitialLoad != null) interstitialLoad.resolve();
            interstitialLoad = null;
        }

        @Override
        public void onAdLoadFailed(@NonNull String unit, @NonNull MaxError error) {
            fail("interstitialAdFailedToLoad", error);
            if (interstitialLoad != null) interstitialLoad.reject(error.getMessage());
            interstitialLoad = null;
        }

        @Override
        public void onAdDisplayed(@NonNull MaxAd ad) {
            send("interstitialAdShowed");
        }

        @Override
        public void onAdHidden(@NonNull MaxAd ad) {
            send("interstitialAdDismissed");
        }

        @Override
        public void onAdDisplayFailed(@NonNull MaxAd ad, @NonNull MaxError error) {
            fail("interstitialAdFailedToShow", error);
        }

        @Override
        public void onAdClicked(@NonNull MaxAd ad) {}
    }

    private class AppOpenEvents implements MaxAdListener {
        @Override
        public void onAdLoaded(@NonNull MaxAd ad) {
            send("appOpenAdLoaded");
            if (appOpenLoad != null) appOpenLoad.resolve();
            appOpenLoad = null;
        }

        @Override
        public void onAdLoadFailed(@NonNull String unit, @NonNull MaxError error) {
            fail("appOpenAdFailedToLoad", error);
            if (appOpenLoad != null) appOpenLoad.reject(error.getMessage());
            appOpenLoad = null;
        }

        @Override
        public void onAdDisplayed(@NonNull MaxAd ad) {
            send("appOpenAdOpened");
        }

        @Override
        public void onAdHidden(@NonNull MaxAd ad) {
            send("appOpenAdClosed");
        }

        @Override
        public void onAdDisplayFailed(@NonNull MaxAd ad, @NonNull MaxError error) {
            fail("appOpenAdFailedToShow", error);
        }

        @Override
        public void onAdClicked(@NonNull MaxAd ad) {}
    }

    private class RewardedEvents implements MaxRewardedAdListener {
        @Override
        public void onAdLoaded(@NonNull MaxAd ad) {
            send("onRewardedVideoAdLoaded");
            if (rewardedLoad != null) rewardedLoad.resolve();
            rewardedLoad = null;
        }

        @Override
        public void onAdLoadFailed(@NonNull String unit, @NonNull MaxError error) {
            fail("onRewardedVideoAdFailedToLoad", error);
            if (rewardedLoad != null) rewardedLoad.reject(error.getMessage());
            rewardedLoad = null;
        }

        @Override
        public void onUserRewarded(@NonNull MaxAd ad, @Nullable MaxReward reward) {
            JSObject data = new JSObject();
            data.put("type", "session");
            data.put("amount", 1);
            notifyListeners("onRewardedVideoAdReward", data);
        }

        @Override
        public void onAdDisplayed(@NonNull MaxAd ad) {
            send("onRewardedVideoAdShowed");
        }

        @Override
        public void onAdHidden(@NonNull MaxAd ad) {
            send("onRewardedVideoAdDismissed");
        }

        @Override
        public void onAdDisplayFailed(@NonNull MaxAd ad, @NonNull MaxError error) {
            fail("onRewardedVideoAdFailedToShow", error);
        }

        @Override
        public void onAdClicked(@NonNull MaxAd ad) {}
    }
}
