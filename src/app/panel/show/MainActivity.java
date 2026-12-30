package app.panel.show;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ComponentName;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import org.json.JSONObject;
import java.util.ArrayList;
import java.util.List;

public class MainActivity extends Activity implements SensorEventListener {
    static final String ORIGIN = "https://panel.local/";
    static final int REQ_PHOTOS = 11, REQ_TONE = 20, REQ_AUDIO = 30; // the last two add 1 for the timer sound
    private static volatile MainActivity live;
    private static final Handler MAIN = new Handler(Looper.getMainLooper());

    WebView web;
    Bridge bridge;
    Voice voice;
    private float lastLux = -1;
    private long lastLuxAt;

    /** Sends an event to the page: window.onNative(type, data). Safe from any thread; dropped when the panel is closed. */
    static void emit(String type, Object data) {
        String js = "window.onNative&&onNative(" + JSONObject.quote(type) + "," + data + ")";
        MAIN.post(() -> { MainActivity a = live; if (a != null) a.web.evaluateJavascript(js, null); });
    }

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        live = this;
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        web = new WebView(this);
        web.setBackgroundColor(0xFF12161F);
        web.setOverScrollMode(WebView.OVER_SCROLL_NEVER);
        web.setLongClickable(true);
        web.setOnLongClickListener(v -> web.getHitTestResult().getType() != WebView.HitTestResult.EDIT_TEXT_TYPE);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
        voice = new Voice(this);
        bridge = new Bridge(this);
        // The page is only ever our own bundled files: every other address is refused below,
        // so no outside site can reach this bridge.
        web.addJavascriptInterface(bridge, "Native");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return !r.getUrl().toString().startsWith(ORIGIN);
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                return Files.serve(MainActivity.this, r.getUrl());
            }
        });
        setContentView(web);
        web.loadUrl(ORIGIN + "index.html");
    }

    @Override protected void onResume() {
        super.onResume();
        hideBars();
        SensorManager sm = getSystemService(SensorManager.class);
        Sensor light = sm.getDefaultSensor(Sensor.TYPE_LIGHT);
        if (light != null) sm.registerListener(this, light, 500000);
        emit("resume", "null");
    }

    @Override protected void onPause() {
        getSystemService(SensorManager.class).unregisterListener(this);
        voice.stopListening();
        Sounds.stopPreview();
        super.onPause();
    }

    @Override public void onWindowFocusChanged(boolean f) { super.onWindowFocusChanged(f); if (f) hideBars(); }

    private void hideBars() {
        WindowInsetsController c = getWindow().getInsetsController();
        if (c == null) return;
        c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        c.hide(WindowInsets.Type.systemBars());
    }

    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); if (i.hasCategory(Intent.CATEGORY_HOME)) emit("home", "null"); }

    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() { emit("back", "null"); }

    @Override protected void onDestroy() {
        if (live == this) live = null;
        voice.destroy();
        web.destroy();
        super.onDestroy();
    }

    void setBrightness(float f) {
        WindowManager.LayoutParams p = getWindow().getAttributes();
        p.screenBrightness = f < 0 ? WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE : Math.max(0.01f, Math.min(1f, f));
        getWindow().setAttributes(p);
    }

    boolean has(String perm) { return checkSelfPermission(perm) == PackageManager.PERMISSION_GRANTED; }

    void ask(String... perms) {
        List<String> need = new ArrayList<>();
        for (String p : perms) if (!has(p)) need.add(p);
        if (!need.isEmpty()) requestPermissions(need.toArray(new String[0]), 12);
    }

    @Override public void onRequestPermissionsResult(int code, String[] p, int[] r) {
        // After two refusals Android stops asking, so send the person to the app's settings instead.
        for (int i = 0; i < r.length; i++)
            if (r[i] != PackageManager.PERMISSION_GRANTED && !shouldShowRequestPermissionRationale(p[i])
                    && getPreferences(MODE_PRIVATE).getBoolean("refused:" + p[i], false)) { bridge.appSettings(); break; }
        for (int i = 0; i < r.length; i++)
            if (r[i] != PackageManager.PERMISSION_GRANTED) getPreferences(MODE_PRIVATE).edit().putBoolean("refused:" + p[i], true).apply();
        emit("resume", "null");
    }

    @Override protected void onActivityResult(int req, int res, Intent d) {
        if (res != RESULT_OK || d == null) return;
        if (req == REQ_TONE || req == REQ_TONE + 1) {
            Uri u = d.getParcelableExtra(RingtoneManager.EXTRA_RINGTONE_PICKED_URI);
            setSound(req == REQ_TONE ? "alarm" : "timer", u, false);
            return;
        }
        if (req == REQ_AUDIO || req == REQ_AUDIO + 1) { setSound(req == REQ_AUDIO ? "alarm" : "timer", d.getData(), true); return; }
        if (req != REQ_PHOTOS) return;
        List<Uri> uris = new ArrayList<>();
        if (d.getClipData() != null) for (int i = 0; i < d.getClipData().getItemCount(); i++) uris.add(d.getClipData().getItemAt(i).getUri());
        else if (d.getData() != null) uris.add(d.getData());
        Files.addPhotos(this, uris);
        emit("photos", String.valueOf(Files.photos(this).length()));
    }

    /** Null, or the "default" entry of the picker, means the tablet's own alarm sound. */
    private void setSound(String slot, Uri u, boolean fromFile) {
        new Thread(() -> {
            boolean ok = true;
            if (u == null || RingtoneManager.isDefault(u)) { if (!fromFile) Sounds.reset(this, slot); }
            else {
                String name;
                if (fromFile) name = Sounds.fileName(this, u);
                else {
                    try { name = RingtoneManager.getRingtone(this, u).getTitle(this); } catch (RuntimeException e) { name = ""; }
                }
                ok = Sounds.choose(this, slot, u, name);
            }
            emit("sound", String.valueOf(ok));
        }).start();
    }

    @Override public void onSensorChanged(SensorEvent e) {
        long now = System.currentTimeMillis();
        if (now - lastLuxAt < 2000 && Math.abs(e.values[0] - lastLux) < 5) return;
        lastLux = e.values[0];
        lastLuxAt = now;
        emit("lux", String.valueOf(lastLux));
    }

    @Override public void onAccuracyChanged(Sensor s, int a) { }

    static ComponentName listenerName(Activity a) { return new ComponentName(a, Listener.class); }
}
