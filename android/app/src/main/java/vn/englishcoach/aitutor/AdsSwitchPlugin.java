package vn.englishcoach.aitutor;

import android.content.pm.ApplicationInfo;
import android.util.Log;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.tasks.Task;
import com.google.firebase.FirebaseApp;
import com.google.firebase.remoteconfig.ConfigUpdate;
import com.google.firebase.remoteconfig.ConfigUpdateListener;
import com.google.firebase.remoteconfig.ConfigUpdateListenerRegistration;
import com.google.firebase.remoteconfig.FirebaseRemoteConfig;
import com.google.firebase.remoteconfig.FirebaseRemoteConfigException;
import com.google.firebase.remoteconfig.FirebaseRemoteConfigSettings;

import java.util.Arrays;
import java.util.Collections;
import java.util.List;

@CapacitorPlugin(name = "AdsSwitch")
public class AdsSwitchPlugin extends Plugin {

    private static final String TAG = "AdsSwitch";
    private static final String KEY = "ads_enabled";
    private static final String KEY_ADMOB = "ads_admob";
    private static final String KEY_APPLOVIN = "ads_applovin";
    private static final String KEY_APPLOVIN_CONFIG = "ads_applovin_config";
    private static final List<String> KEYS = Arrays.asList(KEY, KEY_ADMOB, KEY_APPLOVIN, KEY_APPLOVIN_CONFIG);
    private static final long FETCH_TIMEOUT_SEC = 10;
    private static final long RELEASE_FETCH_INTERVAL_SEC = 3600;

    private FirebaseRemoteConfig config;
    private Task<Boolean> firstFetch;
    private ConfigUpdateListenerRegistration registration;

    @Override
    public void load() {
        super.load();
        try {
            if (FirebaseApp.getApps(getContext()).isEmpty()) {
                Log.w(TAG, "Firebase not configured, ads stay off");
                return;
            }
            FirebaseRemoteConfig rc = FirebaseRemoteConfig.getInstance();
            FirebaseRemoteConfigSettings settings = new FirebaseRemoteConfigSettings.Builder()
                .setFetchTimeoutInSeconds(FETCH_TIMEOUT_SEC)
                .setMinimumFetchIntervalInSeconds(isDebug() ? 0 : RELEASE_FETCH_INTERVAL_SEC)
                .build();
            firstFetch = rc.setConfigSettingsAsync(settings)
                .continueWithTask(t -> rc.setDefaultsAsync(R.xml.remote_config_defaults))
                .continueWithTask(t -> rc.fetchAndActivate());
            config = rc;
            registration = rc.addOnConfigUpdateListener(new ConfigUpdateListener() {
                @Override
                public void onUpdate(ConfigUpdate update) {
                    if (Collections.disjoint(update.getUpdatedKeys(), KEYS)) return;
                    rc.activate().addOnCompleteListener(t -> notifyListeners("change", state()));
                }

                @Override
                public void onError(FirebaseRemoteConfigException error) {
                    Log.w(TAG, "Realtime update unavailable", error);
                }
            });
        } catch (RuntimeException e) {
            Log.w(TAG, "Remote Config unavailable", e);
        }
    }

    @PluginMethod
    public void getState(PluginCall call) {
        if (config == null || firstFetch == null) {
            call.resolve(state());
            return;
        }
        firstFetch.addOnCompleteListener(t -> call.resolve(state()));
    }

    @Override
    protected void handleOnDestroy() {
        if (registration != null) registration.remove();
        registration = null;
        super.handleOnDestroy();
    }

    private JSObject state() {
        JSObject ret = new JSObject();
        ret.put("enabled", config != null && config.getBoolean(KEY));
        ret.put("debug", isDebug());
        ret.put("admob", config != null && config.getBoolean(KEY_ADMOB));
        ret.put("applovin", config != null && config.getBoolean(KEY_APPLOVIN));
        ret.put("applovinConfig", config == null ? "" : config.getString(KEY_APPLOVIN_CONFIG));
        return ret;
    }

    private boolean isDebug() {
        return (getContext().getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
    }
}
