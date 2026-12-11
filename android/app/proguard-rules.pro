# Luật R8/ProGuard cho bản release (minifyEnabled true trong build.gradle).
# Capacitor và các plugin đã tự kèm luật riêng (consumerProguardFiles): giữ lớp @CapacitorPlugin,
# phương thức @PluginMethod, lớp con của com.getcapacitor.Plugin và org.apache.cordova.*.
# Các dòng dưới là lớp bảo hiểm thêm, vì WebView gọi plugin theo tên chuỗi (reflection).

# Giữ thông tin cần thiết cho reflection và để Play Console giải mã stack trace.
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile

# Cầu nối JavaScript <-> Java của WebView.
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# Mã native của app (MainActivity, DeviceIdentityPlugin) được Capacitor nạp theo tên lớp.
-keep class vn.englishcoach.aitutor.** { *; }

# Lõi Capacitor: nạp plugin bằng Class.forName từ capacitor.plugins.json.
-keep class com.getcapacitor.** { *; }

# Plugin kiểu Cordova (nếu có) được tạo bằng reflection.
-keep public class * extends org.apache.cordova.* {
    public <methods>;
    public <fields>;
}
