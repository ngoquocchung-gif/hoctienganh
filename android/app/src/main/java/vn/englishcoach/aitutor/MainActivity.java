package vn.englishcoach.aitutor;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(DeviceIdentityPlugin.class);
        registerPlugin(DeviceTtsPlugin.class);
        registerPlugin(PersistStorePlugin.class);
        registerPlugin(AdsSwitchPlugin.class);
        registerPlugin(MaxAdsPlugin.class);
        registerPlugin(UsageAnalyticsPlugin.class);
        registerPlugin(KeyClipboardPlugin.class);
        registerPlugin(StoreReviewPlugin.class);
        registerPlugin(InstallReferrerPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
