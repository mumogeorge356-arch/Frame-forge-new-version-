package com.frameforge.studio;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.graphics.Point;
import android.graphics.PixelFormat;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.IBinder;
import android.provider.Settings;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.LinearLayout;
import android.widget.TextView;

import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;

public class FrameForgeOverlayService extends Service {
    public static final String ACTION_START = "com.frameforge.studio.overlay.START";
    public static final String ACTION_STOP = "com.frameforge.studio.overlay.STOP";
    public static final String ACTION_REFRESH = "com.frameforge.studio.overlay.REFRESH";
    public static final String ACTION_FULLSCREEN = "com.frameforge.studio.overlay.FULLSCREEN";
    public static final String ACTION_SHOW = "com.frameforge.studio.overlay.SHOW";
    public static final String ACTION_HIDE = "com.frameforge.studio.overlay.HIDE";
    public static final String ACTION_MINIMIZE = "com.frameforge.studio.overlay.MINIMIZE";
    public static final String ACTION_EXPAND = "com.frameforge.studio.overlay.EXPAND";
    private static final String PREFS = "frameforge_overlay";
    private static final String CHANNEL_ID = "frameforge_overlay";
    private static final int NOTIFICATION_ID = 7412;

    private WindowManager windowManager;
    private View overlay;
    private WindowManager.LayoutParams params;
    private boolean minimized;
    private int dragStartX, dragStartY;
    private float touchStartX, touchStartY;

    @Override public void onCreate() {
        super.onCreate();
        windowManager = (WindowManager) getSystemService(WINDOW_SERVICE);
        createNotificationChannel();
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? ACTION_START : intent.getAction();
        if (ACTION_STOP.equals(action)) {
            getSharedPreferences(PREFS, MODE_PRIVATE).edit().putBoolean("enabled", false)
                    .putBoolean("launch_on_startup", false).putBoolean("visible", false).apply();
            stopSelf();
            return START_NOT_STICKY;
        }
        if (ACTION_REFRESH.equals(action)) {
            if (overlay != null) { removeOverlay(); showOverlay(); }
            return START_NOT_STICKY;
        }
        if (ACTION_HIDE.equals(action)) {
            removeOverlay();
            getSharedPreferences(PREFS, MODE_PRIVATE).edit().putBoolean("visible", false).apply();
            updateNotification(true);
            return START_NOT_STICKY;
        }
        if (ACTION_SHOW.equals(action)) {
            if (!Settings.canDrawOverlays(this)) { stopSelf(); return START_NOT_STICKY; }
            getSharedPreferences(PREFS, MODE_PRIVATE).edit().putBoolean("visible", true).apply();
            startOverlayForeground();
            showOverlay();
            return START_STICKY;
        }
        if (ACTION_MINIMIZE.equals(action) || ACTION_EXPAND.equals(action)) {
            if (overlay != null) {
                removeOverlay();
                buildToolbar(ACTION_MINIMIZE.equals(action));
                addCurrentOverlay();
            }
            return START_NOT_STICKY;
        }
        if (!Settings.canDrawOverlays(this)) {
            getSharedPreferences(PREFS, MODE_PRIVATE).edit().putBoolean("enabled", false).apply();
            stopSelf();
            return START_NOT_STICKY;
        }
        startOverlayForeground();
        showOverlay();
        return START_STICKY;
    }

    private void showOverlay() {
        if (!Settings.canDrawOverlays(this) || overlay != null) return;
        minimized = false;
        getSharedPreferences(PREFS, MODE_PRIVATE).edit().putBoolean("visible", true).apply();
        buildToolbar(false);
        try { windowManager.addView(overlay, params); }
        catch (RuntimeException ex) { overlay = null; stopSelf(); }
    }

    private void buildToolbar(boolean iconOnly) {
        SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        int width = iconOnly ? dp(58) : dp(prefs.getInt("width_dp", 260));
        float alpha = prefs.getFloat("alpha", 0.96f);
        String position = prefs.getString("position", "top-left");
        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setPadding(dp(7), dp(6), dp(7), dp(6));
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(0xFF151820);
        bg.setCornerRadius(dp(iconOnly ? 32 : 16));
        bg.setStroke(dp(1), 0xFF454B5B);
        bar.setBackground(bg);
        bar.setAlpha(alpha);
        if (iconOnly) {
            addButton(bar, "FF", "Restore toolbar", v -> { removeOverlay(); showOverlay(); });
        } else {
            TextView dragHandle = addButton(bar, "⠿", "Drag toolbar to move it", v -> { });
            dragHandle.setOnTouchListener((view, event) -> handleDrag(event));
            addButton(bar, "AI", "Open AI", v -> openApp("ai"));
            addButton(bar, "Editor", "Open Editor", v -> openApp("editor"));
            addButton(bar, "−", "Minimize", v -> { removeOverlay(); minimized = true; buildToolbar(true); addCurrentOverlay(); });
            addButton(bar, "Hide", "Hide toolbar", v -> {
                prefs.edit().putBoolean("visible", false).apply();
                removeOverlay();
                updateNotification(true);
            });
            addButton(bar, "×", "Close overlay", v -> {
                prefs.edit().putBoolean("enabled", false).putBoolean("launch_on_startup", false).putBoolean("visible", false).apply();
                stopSelf();
            });
        }
        overlay = bar;
        int gravity = Gravity.TOP | Gravity.LEFT;
        int x = dp(12), y = dp(80);
        if (position.contains("right")) gravity |= Gravity.RIGHT;
        if (position.contains("bottom")) { gravity &= ~Gravity.TOP; gravity |= Gravity.BOTTOM; y = dp(100); }
        params = new WindowManager.LayoutParams(width, dp(54), windowType(),
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                PixelFormat.TRANSLUCENT);
        params.gravity = gravity;
        params.x = x; params.y = y;
        SharedPreferences positionPrefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        params.x = positionPrefs.getInt("window_x", x);
        params.y = positionPrefs.getInt("window_y", y);
        clampToDisplay();
    }

    private boolean handleDrag(MotionEvent event) {
        if (event.getAction() == MotionEvent.ACTION_DOWN) {
            dragStartX = params.x; dragStartY = params.y;
            touchStartX = event.getRawX(); touchStartY = event.getRawY();
            return true;
        }
        if (event.getAction() == MotionEvent.ACTION_MOVE) {
            boolean anchoredRight = (params.gravity & Gravity.RIGHT) == Gravity.RIGHT;
            boolean anchoredBottom = (params.gravity & Gravity.BOTTOM) == Gravity.BOTTOM;
            params.x = dragStartX + (int) (anchoredRight ? touchStartX - event.getRawX() : event.getRawX() - touchStartX);
            params.y = dragStartY + (int) (anchoredBottom ? touchStartY - event.getRawY() : event.getRawY() - touchStartY);
            clampToDisplay();
            try { windowManager.updateViewLayout(overlay, params); } catch (RuntimeException ignored) { }
            return true;
        }
        if (event.getAction() == MotionEvent.ACTION_UP) {
            getSharedPreferences(PREFS, MODE_PRIVATE).edit().putInt("window_x", params.x).putInt("window_y", params.y).apply();
            return true;
        }
        return true;
    }

    private void clampToDisplay() {
        Point size = new Point();
        windowManager.getDefaultDisplay().getRealSize(size);
        params.x = Math.max(0, Math.min(params.x, Math.max(0, size.x - params.width)));
        params.y = Math.max(0, Math.min(params.y, Math.max(0, size.y - params.height)));
    }

    private TextView addButton(LinearLayout row, String text, String description, View.OnClickListener click) {
        TextView button = new TextView(this);
        button.setText(text);
        button.setTextColor(0xFFFFFFFF);
        button.setTextSize(text.length() > 3 ? 12 : 14);
        button.setGravity(Gravity.CENTER);
        button.setContentDescription(description);
        button.setPadding(dp(8), 0, dp(8), 0);
        row.addView(button, new LinearLayout.LayoutParams(-2, -1));
        button.setOnClickListener(click);
        return button;
    }

    private void addCurrentOverlay() {
        try { windowManager.addView(overlay, params); } catch (RuntimeException ex) { overlay = null; stopSelf(); }
    }
    private void removeOverlay() {
        if (overlay != null) { try { windowManager.removeView(overlay); } catch (RuntimeException ignored) { } overlay = null; }
    }
    private int windowType() {
        return Build.VERSION.SDK_INT >= 26 ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                : WindowManager.LayoutParams.TYPE_PHONE;
    }
    private int dp(float value) { return (int) (value * getResources().getDisplayMetrics().density + 0.5f); }

    private void startOverlayForeground() {
        if (Build.VERSION.SDK_INT >= 34) {
            ServiceCompat.startForeground(this, NOTIFICATION_ID, buildNotification(), ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        } else startForeground(NOTIFICATION_ID, buildNotification());
    }

    private void openApp(String route) {
        Intent launch = new Intent(this, MainActivity.class);
        launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        launch.putExtra("frameforge_action", route);
        launch.putExtra("frameforge_route", "editor".equals(route) ? "editor.html" : "home");
        startActivity(launch);
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel channel = new NotificationChannel(CHANNEL_ID, "FrameForge floating toolbar", NotificationManager.IMPORTANCE_LOW);
            channel.setDescription("Keeps the FrameForge floating toolbar available");
            getSystemService(NotificationManager.class).createNotificationChannel(channel);
        }
    }
    private Notification buildNotification() {
        Intent stop = new Intent(this, FrameForgeOverlayService.class).setAction(ACTION_STOP);
        PendingIntent stopPending = PendingIntent.getService(this, 1, stop,
                PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0));
        Intent restore = new Intent(this, FrameForgeOverlayService.class).setAction(ACTION_START);
        PendingIntent restorePending = PendingIntent.getService(this, 2, restore,
                PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0));
        return new NotificationCompat.Builder(this, CHANNEL_ID)
                .setSmallIcon(android.R.drawable.ic_dialog_info).setContentTitle("FrameForge toolbar")
                .setContentText("Floating controls are active").setOngoing(true)
                .addAction(android.R.drawable.ic_menu_view, "Restore", restorePending)
                .addAction(android.R.drawable.ic_menu_close_clear_cancel, "Stop", stopPending).build();
    }
    private void updateNotification(boolean hidden) {
        Notification notification = new NotificationCompat.Builder(this, CHANNEL_ID)
                .setSmallIcon(android.R.drawable.ic_dialog_info).setContentTitle("FrameForge toolbar")
                .setContentText(hidden ? "Toolbar hidden — restore from this notification" : "Floating controls are active")
                .setOngoing(true).addAction(android.R.drawable.ic_menu_view, "Restore",
                        PendingIntent.getService(this, 2, new Intent(this, FrameForgeOverlayService.class).setAction(ACTION_START),
                                PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0)))
                .addAction(android.R.drawable.ic_menu_close_clear_cancel, "Stop",
                        PendingIntent.getService(this, 1, new Intent(this, FrameForgeOverlayService.class).setAction(ACTION_STOP),
                                PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0))).build();
        getSystemService(NotificationManager.class).notify(NOTIFICATION_ID, notification);
    }
    @Override public void onDestroy() { removeOverlay(); stopForeground(true); super.onDestroy(); }
    @Override public IBinder onBind(Intent intent) { return null; }
}
