package app.meetly.client;

import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

// JS bridge: start/stop the call foreground service. Also asks once for the battery-optimization
// exemption so Android does not freeze the process mid-call.
@CapacitorPlugin(name = "CallService")
public class CallServicePlugin extends Plugin {
    public static volatile boolean inCall = false;

    @PluginMethod
    public void start(PluginCall call) {
        inCall = true;
        Intent i = new Intent(getContext(), CallService.class);
        if (Build.VERSION.SDK_INT >= 26) getContext().startForegroundService(i);
        else getContext().startService(i);
        try {
            PowerManager pm = (PowerManager) getContext().getSystemService(PowerManager.class);
            String pkg = getContext().getPackageName();
            if (!pm.isIgnoringBatteryOptimizations(pkg)) {
                Intent b = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + pkg));
                b.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(b);
            }
        } catch (Exception ignored) {}
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        inCall = false;
        getContext().stopService(new Intent(getContext(), CallService.class));
        call.resolve();
    }
}
