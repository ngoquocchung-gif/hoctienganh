package vn.englishcoach.aitutor;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Plugin nội bộ phải đăng ký TRƯỚC super.onCreate (Capacitor).
        registerPlugin(DeviceIdentityPlugin.class); // mã máy cho bộ đếm lượt PRO (src/premium.js)
        super.onCreate(savedInstanceState);
    }
}
