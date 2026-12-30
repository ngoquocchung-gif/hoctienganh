package vn.englishcoach.aitutor;

import android.app.Activity;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.play.core.review.ReviewManager;
import com.google.android.play.core.review.ReviewManagerFactory;

@CapacitorPlugin(name = "StoreReview")
public class StoreReviewPlugin extends Plugin {

    @PluginMethod
    public void ask(PluginCall call) {
        try {
            ReviewManager manager = ReviewManagerFactory.create(getContext());
            manager.requestReviewFlow().addOnCompleteListener(request -> {
                Activity activity = getActivity();
                if (!request.isSuccessful() || activity == null || activity.isFinishing()) {
                    finish(call, false);
                    return;
                }
                try {
                    manager.launchReviewFlow(activity, request.getResult()).addOnCompleteListener(flow -> finish(call, flow.isSuccessful()));
                } catch (Exception e) {
                    finish(call, false);
                }
            });
        } catch (Exception e) {
            finish(call, false);
        }
    }

    private void finish(PluginCall call, boolean launched) {
        JSObject ret = new JSObject();
        ret.put("launched", launched);
        call.resolve(ret);
    }
}
