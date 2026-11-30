package com.frameforge.studio;

import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.view.Window;

import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "FrameForgeOverlay")
public class FrameForgeOverlayPlugin extends Plugin {
    private static final String PREFS = "frameforge_overlay";
    private static final String KEY_ENABLED = "enabled";
    private static final String KEY_STARTUP = "launch_on_startup";

    @PluginMethod
    public void getStatus(PluginCall call) {
        JSObject result = new JSObject();
        android.content.SharedPreferences preferences = getContext().getSharedPreferences(PREFS, 0);
        boolean permissionGranted = Settings.canDrawOverlays(getContext());
        if (!permissionGranted && preferences.getBoolean(KEY_ENABLED, false)) {
            preferences.edit().putBoolean(KEY_ENABLED, false).putBoolean(KEY_STARTUP, false).putBoolean("visible", false).apply();
            stopOverlayService();
        }
        result.put("supported", Build.VERSION.SDK_INT >= Build.VERSION_CODES.M);
        result.put("permissionGranted", permissionGranted);
        result.put("enabled", preferences.getBoolean(KEY_ENABLED, false));
        result.put("visible", preferences.getBoolean("visible", preferences.getBoolean(KEY_ENABLED, false)));
        result.put("launchOnStartup", preferences.getBoolean(KEY_STARTUP, false));
        call.resolve(result);
    }

    @PluginMethod
    public void openPermissionSettings(PluginCall call) {
        Intent intent = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                Uri.parse("package:" + getContext().getPackageName()));
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception error) {
            call.reject("Android overlay permission settings could not be opened", error);
        }
    }

    @PluginMethod
    public void setEnabled(PluginCall call) {
        Boolean enabled = call.getBoolean("enabled");
        if (enabled == null) {
            call.reject("enabled must be a boolean");
            return;
        }
        if (enabled && !Settings.canDrawOverlays(getContext())) {
            call.reject("Overlay permission is not granted. Open system overlay settings first.");
            return;
        }
        android.content.SharedPreferences.Editor preferences = getContext().getSharedPreferences(PREFS, 0).edit()
                .putBoolean(KEY_ENABLED, enabled).putBoolean("visible", enabled);
        if (!enabled) preferences.putBoolean(KEY_STARTUP, false);
        preferences.apply();
        if (enabled) startOverlayService(); else stopOverlayService();
        call.resolve();
    }

    @PluginMethod
    public void updateOptions(PluginCall call) {
        Integer widthDp = call.getInt("widthDp");
        Double alpha = call.getDouble("alpha");
        String position = call.getString("position");
        android.content.SharedPreferences.Editor edit = getContext().getSharedPreferences(PREFS, 0).edit();
        if (widthDp != null) edit.putInt("width_dp", Math.max(180, Math.min(420, widthDp)));
        if (alpha != null) edit.putFloat("alpha", (float) Math.max(0.35, Math.min(1.0, alpha)));
        if (position != null && isPosition(position)) {
            String oldPosition = getContext().getSharedPreferences(PREFS, 0).getString("position", "top-left");
            if (!position.equals(oldPosition)) edit.remove("window_x").remove("window_y");
            edit.putString("position", position);
        }
        edit.apply();
        boolean enabled = getContext().getSharedPreferences(PREFS, 0).getBoolean(KEY_ENABLED, false);
        if (enabled) {
            Intent intent = new Intent(getContext(), FrameForgeOverlayService.class)
                    .setAction(FrameForgeOverlayService.ACTION_REFRESH);
            getContext().startService(intent);
        }
        call.resolve();
    }

    @PluginMethod
    public void setLaunchOnStartup(PluginCall call) {
        Boolean enabled = call.getBoolean("enabled");
        if (enabled == null) {
            call.reject("enabled must be a boolean");
            return;
        }
        if (enabled && !Settings.canDrawOverlays(getContext())) {
            call.reject("Overlay permission must be granted before enabling launch on startup");
            return;
        }
        if (enabled && !getContext().getSharedPreferences(PREFS, 0).getBoolean(KEY_ENABLED, false)) {
            call.reject("Enable the floating toolbar before choosing launch on app startup");
            return;
        }
        getContext().getSharedPreferences(PREFS, 0).edit().putBoolean(KEY_STARTUP, enabled).apply();
        call.resolve();
    }

    @PluginMethod
    public void setFullscreen(PluginCall call) {
        Boolean enabled = call.getBoolean("enabled");
        if (enabled == null) {
            call.reject("enabled must be a boolean");
            return;
        }
        if (getActivity() == null) {
            call.reject("The FrameForge window is not available");
            return;
        }
        getActivity().runOnUiThread(() -> {
            Window window = getActivity().getWindow();
            WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, window.getDecorView());
            if (enabled) {
                controller.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                controller.hide(WindowInsetsCompat.Type.systemBars());
            } else controller.show(WindowInsetsCompat.Type.systemBars());
            call.resolve();
        });
    }

    @PluginMethod
    public void setVisible(PluginCall call) {
        Boolean visible = call.getBoolean("visible");
        if (visible == null) {
            call.reject("visible must be a boolean");
            return;
        }
        if (visible && (!Settings.canDrawOverlays(getContext())
                || !getContext().getSharedPreferences(PREFS, 0).getBoolean(KEY_ENABLED, false))) {
            call.reject("Enable the permitted floating toolbar before restoring it");
            return;
        }
        getContext().getSharedPreferences(PREFS, 0).edit().putBoolean("visible", visible).apply();
        Intent intent = new Intent(getContext(), FrameForgeOverlayService.class)
                .setAction(visible ? FrameForgeOverlayService.ACTION_SHOW : FrameForgeOverlayService.ACTION_HIDE);
        getContext().startService(intent);
        call.resolve();
    }

    @PluginMethod
    public void setMinimized(PluginCall call) {
        Boolean minimized = call.getBoolean("minimized");
        if (minimized == null) {
            call.reject("minimized must be a boolean");
            return;
        }
        if (!Settings.canDrawOverlays(getContext())
                || !getContext().getSharedPreferences(PREFS, 0).getBoolean(KEY_ENABLED, false)) {
            call.reject("Enable the permitted floating toolbar before changing its minimized state");
            return;
        }
        Intent intent = new Intent(getContext(), FrameForgeOverlayService.class)
                .setAction(minimized ? FrameForgeOverlayService.ACTION_MINIMIZE : FrameForgeOverlayService.ACTION_EXPAND);
        getContext().startService(intent);
        call.resolve();
    }

    private void startOverlayService() {
        Intent intent = new Intent(getContext(), FrameForgeOverlayService.class)
                .setAction(FrameForgeOverlayService.ACTION_START);
        if (Build.VERSION.SDK_INT >= 26) getContext().startForegroundService(intent);
        else getContext().startService(intent);
    }

    private void stopOverlayService() {
        Intent intent = new Intent(getContext(), FrameForgeOverlayService.class)
                .setAction(FrameForgeOverlayService.ACTION_STOP);
        getContext().startService(intent);
    }

    private boolean isPosition(String value) {
        return "top-left".equals(value) || "top-right".equals(value)
                || "bottom-left".equals(value) || "bottom-right".equals(value);
    }
}
