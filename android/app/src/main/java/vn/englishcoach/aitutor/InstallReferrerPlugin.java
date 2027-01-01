package vn.englishcoach.aitutor;

import com.android.installreferrer.api.InstallReferrerClient;
import com.android.installreferrer.api.InstallReferrerStateListener;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.concurrent.atomic.AtomicBoolean;

@CapacitorPlugin(name = "InstallReferrer")
public class InstallReferrerPlugin extends Plugin {

    @PluginMethod
    public void get(PluginCall call) {
        AtomicBoolean answered = new AtomicBoolean(false);
        try {
            InstallReferrerClient client = InstallReferrerClient.newBuilder(getContext()).build();
            client.startConnection(new InstallReferrerStateListener() {
                @Override
                public void onInstallReferrerSetupFinished(int code) {
                    String referrer = null;
                    try {
                        if (code == InstallReferrerClient.InstallReferrerResponse.OK) {
                            referrer = client.getInstallReferrer().getInstallReferrer();
                        }
                    } catch (Exception ignored) {
                    }
                    answer(call, answered, referrer);
                    try {
                        client.endConnection();
                    } catch (Exception ignored) {
                    }
                }

                @Override
                public void onInstallReferrerServiceDisconnected() {
                    answer(call, answered, null);
                }
            });
        } catch (Exception e) {
            answer(call, answered, null);
        }
    }

    private void answer(PluginCall call, AtomicBoolean answered, String referrer) {
        if (!answered.compareAndSet(false, true)) {
            return;
        }
        JSObject ret = new JSObject();
        ret.put("available", referrer != null);
        ret.put("referrer", referrer == null ? "" : referrer);
        call.resolve(ret);
    }
}
