package vn.englishcoach.aitutor;

import android.app.Activity;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.util.Log;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebView;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.TextView;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;

import com.applovin.mediation.MaxAd;
import com.applovin.mediation.MaxError;
import com.applovin.mediation.nativeAds.MaxNativeAdListener;
import com.applovin.mediation.nativeAds.MaxNativeAdLoader;
import com.applovin.mediation.nativeAds.MaxNativeAdView;
import com.applovin.mediation.nativeAds.MaxNativeAdViewBinder;

final class MaxNativeSlot {

    interface Events {
        void send(String name);
    }

    private final WebView webView;
    private final FrameLayout clip;
    private final FrameLayout card;
    private final MaxNativeAdLoader loader;
    private final MaxNativeAdView view;
    private final Events events;
    private final float density;

    private MaxAd current;
    private boolean shown;
    private boolean placed;
    private boolean destroyed;

    MaxNativeSlot(Activity activity, WebView webView, String unit, boolean dark, Events events) {
        this.webView = webView;
        this.events = events;
        density = activity.getResources().getDisplayMetrics().density;
        clip = new FrameLayout(activity);
        clip.setClipChildren(true);
        clip.setVisibility(View.GONE);
        card = new FrameLayout(activity);
        clip.addView(card, new FrameLayout.LayoutParams(0, 0));
        ((ViewGroup) webView.getParent()).addView(clip, new ViewGroup.LayoutParams(0, 0));
        view = new MaxNativeAdView(
            new MaxNativeAdViewBinder.Builder(R.layout.max_native_ad)
                .setTitleTextViewId(R.id.max_title)
                .setBodyTextViewId(R.id.max_body)
                .setAdvertiserTextViewId(R.id.max_advertiser)
                .setIconImageViewId(R.id.max_icon)
                .setMediaContentViewGroupId(R.id.max_media)
                .setOptionsContentViewGroupId(R.id.max_options)
                .setCallToActionButtonId(R.id.max_cta)
                .build(),
            activity
        );
        paint(dark);
        loader = new MaxNativeAdLoader(unit, activity);
        loader.setNativeAdListener(new Listener());
    }

    void load() {
        loader.loadAd(view);
    }

    void place(float x, float y, float width, float height, float clipTop, float clipBottom) {
        int clipHeight = Math.max(0, px(clipBottom - clipTop));
        size(clip, webView.getWidth(), clipHeight);
        clip.setTranslationX(webView.getLeft());
        clip.setTranslationY(webView.getTop() + px(clipTop));
        size(card, px(width), px(height));
        card.setTranslationX(px(x));
        card.setTranslationY(px(y - clipTop));
        placed = width > 0 && height > 0 && clipHeight > 0 && y < clipBottom && y + height > clipTop;
        refresh();
    }

    void setShown(boolean on) {
        shown = on;
        refresh();
    }

    void destroy() {
        if (destroyed) return;
        destroyed = true;
        card.removeAllViews();
        if (clip.getParent() != null) ((ViewGroup) clip.getParent()).removeView(clip);
        if (current != null) loader.destroy(current);
        loader.destroy();
    }

    private void refresh() {
        clip.setVisibility(shown && placed && current != null ? View.VISIBLE : View.GONE);
    }

    private int px(float dp) {
        return Math.round(dp * density);
    }

    private void size(View target, int width, int height) {
        ViewGroup.LayoutParams p = target.getLayoutParams();
        if (p.width == width && p.height == height) return;
        p.width = width;
        p.height = height;
        target.setLayoutParams(p);
    }

    private void paint(boolean dark) {
        GradientDrawable back = new GradientDrawable();
        back.setColor(Color.parseColor(dark ? "#171B2E" : "#FFFFFF"));
        back.setStroke(px(1), Color.parseColor(dark ? "#2B3150" : "#E3E6F0"));
        back.setCornerRadius(px(18));
        card.setBackground(back);
        card.setClipToOutline(true);
        int strong = Color.parseColor(dark ? "#ECEEFA" : "#161A2B");
        int soft = Color.parseColor(dark ? "#A6ADC6" : "#5B6378");
        ((TextView) view.findViewById(R.id.max_title)).setTextColor(strong);
        ((TextView) view.findViewById(R.id.max_body)).setTextColor(soft);
        ((TextView) view.findViewById(R.id.max_advertiser)).setTextColor(soft);
        Button cta = view.findViewById(R.id.max_cta);
        cta.setTextColor(Color.WHITE);
        cta.setBackgroundTintList(ColorStateList.valueOf(Color.parseColor(dark ? "#6366F1" : "#4F46E5")));
    }

    private final class Listener extends MaxNativeAdListener {
        @Override
        public void onNativeAdLoaded(@Nullable MaxNativeAdView loaded, @NonNull MaxAd ad) {
            if (destroyed) {
                loader.destroy(ad);
                return;
            }
            if (current != null && current != ad) loader.destroy(current);
            current = ad;
            card.removeAllViews();
            card.addView(
                loaded != null ? loaded : view,
                new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
            );
            refresh();
            events.send("nativeAdLoaded");
        }

        @Override
        public void onNativeAdLoadFailed(@NonNull String unit, @NonNull MaxError error) {
            Log.w("MaxAds", "Native ad not loaded: " + error.getCode() + " " + error.getMessage());
            if (!destroyed && current == null) events.send("nativeAdFailedToLoad");
        }
    }
}
