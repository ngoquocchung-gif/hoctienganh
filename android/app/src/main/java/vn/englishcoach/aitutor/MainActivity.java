package vn.englishcoach.aitutor;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(DeviceIdentityPlugin.class);
        registerPlugin(PersistStorePlugin.class);
        registerPlugin(DeviceTtsPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
