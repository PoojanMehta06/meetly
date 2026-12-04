package app.meetly.client;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.PixelFormat;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.Image;
import android.media.ImageReader;
import android.media.projection.MediaProjection;
import android.media.projection.MediaProjectionManager;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.util.Base64;
import android.util.DisplayMetrics;

import java.io.ByteArrayOutputStream;
import java.nio.ByteBuffer;

public class ScreenShareService extends Service {
    private static final String CH = "meetly_share";
    private MediaProjection projection;
    private VirtualDisplay display;
    private ImageReader reader;
    private HandlerThread thread;
    private long last = 0;
    private volatile boolean running = false;

    @Override public IBinder onBind(Intent i) { return null; }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) { stopSelf(); return START_NOT_STICKY; }
        startForegroundCompat();
        int code = intent.getIntExtra("code", 0);
        Intent data = intent.getParcelableExtra("data");
        MediaProjectionManager mpm = (MediaProjectionManager) getSystemService(Context.MEDIA_PROJECTION_SERVICE);
        try {
            projection = mpm.getMediaProjection(code, data);
        } catch (Exception e) { projection = null; }
        if (projection == null) { stopSelf(); return START_NOT_STICKY; }

        DisplayMetrics m = getResources().getDisplayMetrics();
        float scale = Math.min(1f, 1280f / Math.max(m.widthPixels, m.heightPixels));
        final int w = Math.max(2, Math.round(m.widthPixels * scale));
        final int h = Math.max(2, Math.round(m.heightPixels * scale));
        thread = new HandlerThread("meetly-capture");
        thread.start();
        final Handler handler = new Handler(thread.getLooper());
        reader = ImageReader.newInstance(w, h, PixelFormat.RGBA_8888, 2);
        running = true;
        projection.registerCallback(new MediaProjection.Callback() {
            @Override public void onStop() { ScreenSharePlugin.emitEnded(); stopSelf(); }
        }, handler);
        display = projection.createVirtualDisplay("meetly-share", w, h, m.densityDpi,
                DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR, reader.getSurface(), null, handler);
        reader.setOnImageAvailableListener(r -> {
            Image img = null;
            try {
                img = r.acquireLatestImage();
                if (img == null || !running) return;
                long now = System.currentTimeMillis();
                if (now - last < 140) return; // about 7 frames per second
                last = now;
                Image.Plane p = img.getPlanes()[0];
                ByteBuffer buf = p.getBuffer();
                int pixelStride = p.getPixelStride(), rowStride = p.getRowStride();
                int rowPad = rowStride - pixelStride * w;
                Bitmap bmp = Bitmap.createBitmap(w + rowPad / pixelStride, h, Bitmap.Config.ARGB_8888);
                bmp.copyPixelsFromBuffer(buf);
                Bitmap crop = Bitmap.createBitmap(bmp, 0, 0, w, h);
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                crop.compress(Bitmap.CompressFormat.JPEG, 62, out);
                ScreenSharePlugin.emitFrame(Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP), w, h);
                if (crop != bmp) crop.recycle();
                bmp.recycle();
            } catch (Exception ignored) {
            } finally { if (img != null) img.close(); }
        }, handler);
        return START_NOT_STICKY;
    }

    private void startForegroundCompat() {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26) {
            nm.createNotificationChannel(new NotificationChannel(CH, "Screen sharing", NotificationManager.IMPORTANCE_LOW));
        }
        Intent open = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CH) : new Notification.Builder(this);
        Notification n = b.setContentTitle("Meetly is sharing your screen")
                .setContentText("Tap to return to the meeting")
                .setSmallIcon(android.R.drawable.ic_menu_share)
                .setOngoing(true).setContentIntent(pi).build();
        if (Build.VERSION.SDK_INT >= 29) startForeground(42, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION);
        else startForeground(42, n);
    }

    @Override
    public void onDestroy() {
        running = false;
        try { if (display != null) display.release(); } catch (Exception ignored) {}
        try { if (reader != null) reader.close(); } catch (Exception ignored) {}
        try { if (projection != null) projection.stop(); } catch (Exception ignored) {}
        if (thread != null) thread.quitSafely();
        super.onDestroy();
    }
}
