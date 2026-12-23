package vn.englishcoach.aitutor;

import android.os.Bundle;
import android.util.Log;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.firebase.FirebaseApp;
import com.google.firebase.analytics.FirebaseAnalytics;

import java.util.Iterator;

@CapacitorPlugin(name = "UsageAnalytics")
public class UsageAnalyticsPlugin extends Plugin {

    private static final String TAG = "UsageAnalytics";

    private FirebaseAnalytics analytics;

    @Override
    public void load() {
        super.load();
        try {
            if (FirebaseApp.getApps(getContext()).isEmpty()) {
                Log.w(TAG, "Firebase not configured, analytics stays off");
                return;
            }
            analytics = FirebaseAnalytics.getInstance(getContext());
        } catch (RuntimeException e) {
            Log.w(TAG, "Analytics unavailable", e);
        }
    }

    @PluginMethod
    public void getState(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("available", analytics != null);
        call.resolve(ret);
    }

    @PluginMethod
    public void setEnabled(PluginCall call) {
        if (analytics != null) {
            analytics.setAnalyticsCollectionEnabled(Boolean.TRUE.equals(call.getBoolean("enabled", false)));
            if (Boolean.TRUE.equals(call.getBoolean("reset", false))) analytics.resetAnalyticsData();
        }
        call.resolve();
    }

    @PluginMethod
    public void logEvent(PluginCall call) {
        String name = call.getString("name");
        if (analytics != null && name != null) analytics.logEvent(name, toBundle(call.getObject("params")));
        call.resolve();
    }

    @PluginMethod
    public void setUserProperty(PluginCall call) {
        String name = call.getString("name");
        if (analytics != null && name != null) analytics.setUserProperty(name, call.getString("value"));
        call.resolve();
    }

    private static Bundle toBundle(JSObject params) {
        Bundle bundle = new Bundle();
        if (params == null) return bundle;
        for (Iterator<String> it = params.keys(); it.hasNext(); ) {
            String key = it.next();
            Object value = params.opt(key);
            if (value instanceof String) bundle.putString(key, (String) value);
            else if (value instanceof Integer || value instanceof Long) bundle.putLong(key, ((Number) value).longValue());
            else if (value instanceof Number) bundle.putDouble(key, ((Number) value).doubleValue());
        }
        return bundle;
    }
}
