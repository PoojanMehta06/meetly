package app.meetly.client;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.media.projection.MediaProjectionManager;
import android.os.Build;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Native screen sharing. Asks the user for permission (system dialog), starts a foreground service that
 * captures the screen and sends downscaled JPEG frames to the page as "frame" events. The page draws them
 * to a canvas and sends canvas.captureStream() through the normal WebRTC share path.
 */
@CapacitorPlugin(name = "ScreenShare")
public class ScreenSharePlugin extends Plugin {
    static ScreenSharePlugin instance;

    @Override
    public void load() { instance = this; }

    @PluginMethod
    public void start(PluginCall call) {
        MediaProjectionManager mpm = (MediaProjectionManager) getContext().getSystemService(Context.MEDIA_PROJECTION_SERVICE);
        startActivityForResult(call, mpm.createScreenCaptureIntent(), "onPermission");
    }

    @ActivityCallback
    private void onPermission(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            call.reject("denied");
            return;
        }
        Intent i = new Intent(getContext(), ScreenShareService.class);
        i.putExtra("code", result.getResultCode());
        i.putExtra("data", result.getData());
        try {
            if (Build.VERSION.SDK_INT >= 26) getContext().startForegroundService(i); else getContext().startService(i);
            call.resolve();
        } catch (Exception e) {
            call.reject("service: " + e.getMessage());
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        getContext().stopService(new Intent(getContext(), ScreenShareService.class));
        call.resolve();
    }

    static void emitFrame(String b64, int w, int h) {
        if (instance == null) return;
        JSObject o = new JSObject();
        o.put("data", b64); o.put("w", w); o.put("h", h);
        instance.notifyListeners("frame", o);
    }

    static void emitEnded() {
        if (instance != null) instance.notifyListeners("ended", new JSObject());
    }
}
