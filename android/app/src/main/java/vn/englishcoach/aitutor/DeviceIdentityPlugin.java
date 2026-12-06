package vn.englishcoach.aitutor;

import android.provider.Settings;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Gói PRO (06/12/2026): trả ANDROID_ID cho src/premium.js để máy chủ đếm lượt miễn phí theo máy.
 * ANDROID_ID (Android 8+) gắn với chữ ký app + người dùng + thiết bị: giữ nguyên khi gỡ/cài lại app hoặc
 * "Xóa dữ liệu", chỉ đổi khi khôi phục cài đặt gốc. JS chỉ gửi SHA-256 của mã này (kèm muối), không gửi mã gốc.
 * Dùng cho chống gian lận – không dùng cho quảng cáo, không ghép với mã quảng cáo.
 */
@CapacitorPlugin(name = "DeviceIdentity")
public class DeviceIdentityPlugin extends Plugin {

    @PluginMethod
    public void getId(PluginCall call) {
        String id = null;
        try {
            id = Settings.Secure.getString(getContext().getContentResolver(), Settings.Secure.ANDROID_ID);
        } catch (Exception ignored) {
            // để trống → JS dùng mã ngẫu nhiên tạm (yếu hơn)
        }
        JSObject ret = new JSObject();
        ret.put("id", id == null ? "" : id);
        call.resolve(ret);
    }
}
