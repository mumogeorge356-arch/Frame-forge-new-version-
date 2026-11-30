package com.frameforge.studio;

import android.content.Intent;
import android.os.Build;
import android.provider.Settings;
import android.webkit.WebView;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(android.os.Bundle savedInstanceState) {
        registerPlugin(FrameForgeOverlayPlugin.class);
        super.onCreate(savedInstanceState);
        maybeStartOptedInOverlay();
        dispatchOverlayAction(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        dispatchOverlayAction(intent);
    }

    private void dispatchOverlayAction(Intent intent) {
        String action = intent == null ? null : intent.getStringExtra("frameforge_action");
        if (action == null || getBridge() == null) return;
        WebView webView = getBridge().getWebView();
        String safeAction = "editor".equals(action) ? "editor" : "assistant";
        webView.post(() -> dispatchWhenReady(webView, safeAction, 0));
    }

    private void dispatchWhenReady(WebView webView, String action, int attempt) {
        if (isFinishing() || isDestroyed() || attempt > 20) return;
        webView.evaluateJavascript("Boolean(window.FrameforgeDisplaySettings)", ready -> {
            if ("true".equals(ready)) {
                webView.evaluateJavascript("window.dispatchEvent(new CustomEvent('frameforge-overlay-action',{detail:{action:'" + action + "'}}))", null);
            } else webView.postDelayed(() -> dispatchWhenReady(webView, action, attempt + 1), 250);
        });
    }

    private void maybeStartOptedInOverlay() {
        boolean optedIn = getSharedPreferences("frameforge_overlay", MODE_PRIVATE).getBoolean("launch_on_startup", false);
        boolean enabled = getSharedPreferences("frameforge_overlay", MODE_PRIVATE).getBoolean("enabled", false);
        if (!optedIn || !enabled || !Settings.canDrawOverlays(this)) return;
        Intent service = new Intent(this, FrameForgeOverlayService.class).setAction(FrameForgeOverlayService.ACTION_START);
        if (Build.VERSION.SDK_INT >= 26) startForegroundService(service); else startService(service);
    }
}
