package app.meetly.client;

import android.content.Intent;
import android.os.Bundle;
import android.util.Rational;
import android.app.PictureInPictureParams;

import androidx.activity.OnBackPressedCallback;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(ScreenSharePlugin.class);
        registerPlugin(CallServicePlugin.class);
        super.onCreate(savedInstanceState);
        handleIntent(getIntent());
        // Back button: let the page handle it (close a panel, ask to leave a call). If it does not, send the app to the background.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (bridge == null || bridge.getWebView() == null) { moveTaskToBack(true); return; }
                bridge.getWebView().evaluateJavascript("(function(){try{return window.meetlyBack?window.meetlyBack():false}catch(e){return false}})()", v -> {
                    if (!"true".equals(v)) moveTaskToBack(true);
                });
            }
        });
    }
    // Notification "Leave" action lands here (singleTask): ask the page to leave the call.
    private void handleIntent(Intent i) {
        if (i != null && CallService.ACTION_LEAVE.equals(i.getAction()) && bridge != null && bridge.getWebView() != null) {
            bridge.getWebView().post(() -> bridge.getWebView().evaluateJavascript(
                "(function(){try{window.meetlyLeave&&window.meetlyLeave()}catch(e){}})()", null));
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        handleIntent(intent);
    }

    // Native Picture-in-Picture when the user backgrounds the app during a call.
    @Override
    public void onUserLeaveHint() {
        super.onUserLeaveHint();
        if (CallServicePlugin.inCall && android.os.Build.VERSION.SDK_INT >= 26) {
            try {
                enterPictureInPictureMode(new PictureInPictureParams.Builder()
                        .setAspectRatio(new Rational(16, 10)).build());
            } catch (Exception ignored) {}
        }
    }
}
