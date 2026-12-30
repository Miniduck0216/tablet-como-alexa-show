package app.panel.show;

import android.Manifest;
import android.app.NotificationManager;
import android.app.SearchManager;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.ContentUris;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.database.Cursor;
import android.media.AudioManager;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.BatteryManager;
import android.os.Build;
import android.provider.CalendarContract;
import android.provider.MediaStore;
import android.provider.Settings;
import android.text.format.DateFormat;
import android.util.Log;
import android.webkit.JavascriptInterface;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** The page's API (window.Native). Methods run on a WebView thread, not the main one. */
final class Bridge {
    private final MainActivity a;
    private final ExecutorService net = Executors.newFixedThreadPool(2);

    Bridge(MainActivity a) { this.a = a; }

    private boolean start(Intent i) {
        try { a.startActivity(i); return true; }
        catch (ActivityNotFoundException | SecurityException e) { Log.w("Panel", "start", e); return false; }
    }

    @JavascriptInterface public String state() throws JSONException {
        Intent b = a.registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
        AudioManager am = a.getSystemService(AudioManager.class);
        JSONObject o = new JSONObject();
        o.put("notif", a.getSystemService(NotificationManager.class).isNotificationListenerAccessGranted(new ComponentName(a, Listener.class)));
        o.put("mic", a.has(Manifest.permission.RECORD_AUDIO));
        o.put("cal", a.has(Manifest.permission.READ_CALENDAR));
        o.put("post", Build.VERSION.SDK_INT < 33 || a.has(Manifest.permission.POST_NOTIFICATIONS));
        o.put("home", a.getPackageManager().getComponentEnabledSetting(homeAlias()) == PackageManager.COMPONENT_ENABLED_STATE_ENABLED);
        o.put("h24", DateFormat.is24HourFormat(a));
        o.put("photos", Files.photos(a).length());
        if (b != null) {
            o.put("battery", Math.round(100f * b.getIntExtra(BatteryManager.EXTRA_LEVEL, 0) / Math.max(1, b.getIntExtra(BatteryManager.EXTRA_SCALE, 100))));
            o.put("plugged", b.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) != 0);
        }
        o.put("volume", Math.round(100f * am.getStreamVolume(AudioManager.STREAM_MUSIC) / am.getStreamMaxVolume(AudioManager.STREAM_MUSIC)));
        o.put("alarmVolume", Math.round(100f * am.getStreamVolume(AudioManager.STREAM_ALARM) / am.getStreamMaxVolume(AudioManager.STREAM_ALARM)));
        o.put("sounds", Sounds.names(a));
        o.put("ringing", RingService.ringing);
        return o.toString();
    }

    private ComponentName homeAlias() { return new ComponentName(a, "app.panel.show.HomeAlias"); }

    @JavascriptInterface public void request(String what) {
        a.runOnUiThread(() -> {
            switch (what) {
                case "notif": {
                    Intent i = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS)
                        .putExtra(Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME, new ComponentName(a, Listener.class).flattenToString());
                    if (!start(i)) start(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS));
                    break;
                }
                case "mic": a.ask(Manifest.permission.RECORD_AUDIO); break;
                case "cal": a.ask(Manifest.permission.READ_CALENDAR); break;
                case "post": if (Build.VERSION.SDK_INT >= 33) a.ask(Manifest.permission.POST_NOTIFICATIONS); break;
                case "app": appSettings(); break;
                default: break;
            }
        });
    }

    void appSettings() { start(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + a.getPackageName()))); }

    @JavascriptInterface public void useAsHome(boolean on) {
        a.getPackageManager().setComponentEnabledSetting(homeAlias(),
            on ? PackageManager.COMPONENT_ENABLED_STATE_ENABLED : PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP);
        if (on) start(new Intent(Settings.ACTION_HOME_SETTINGS));
    }

    // Notifications
    @JavascriptInterface public String notifications() { Listener l = Listener.live; return l == null ? "[]" : l.list().toString(); }
    @JavascriptInterface public boolean notifOpen(String key) { Listener l = Listener.live; return l != null && l.open(key); }
    @JavascriptInterface public void notifDismiss(String key) { Listener l = Listener.live; if (l != null) l.cancelNotification(key); }
    @JavascriptInterface public void notifClear() { Listener l = Listener.live; if (l != null) l.clearAll(); }
    @JavascriptInterface public boolean notifAct(String key, int i, String reply) { Listener l = Listener.live; return l != null && l.act(key, i, reply); }

    // Music
    @JavascriptInterface public String media() { return String.valueOf(Media.now(a)); }
    @JavascriptInterface public boolean mediaCmd(String c) { return Media.command(a, c); }
    @JavascriptInterface public boolean mediaSeek(double ms) { return Media.seek(a, (long) ms); }
    @JavascriptInterface public boolean mediaAction(String id) { return Media.action(a, id); }
    @JavascriptInterface public boolean mediaQueue(String id) { return Media.queue(a, Long.parseLong(id)); }
    @JavascriptInterface public boolean mediaFind(String q) { return Media.find(a, q); }
    @JavascriptInterface public boolean playSearch(String q) {
        return start(new Intent(MediaStore.INTENT_ACTION_MEDIA_PLAY_FROM_SEARCH)
            .putExtra(MediaStore.EXTRA_MEDIA_FOCUS, "vnd.android.cursor.item/*").putExtra(SearchManager.QUERY, q));
    }

    // Alarms, timers, reminders
    @JavascriptInterface public String alarms() { return Alarms.all(a).toString(); }
    @JavascriptInterface public void alarmSave(String json) throws JSONException { Alarms.save(a, new JSONObject(json)); }
    @JavascriptInterface public void alarmDelete(String id) { Alarms.delete(a, id); }
    @JavascriptInterface public void ringStop() { RingService.stop(a); }
    @JavascriptInterface public void ringSnooze(int min) { RingService.snooze(a, min); }

    // Screen and sound
    @JavascriptInterface public void brightness(float f) { a.runOnUiThread(() -> a.setBrightness(f)); }
    @JavascriptInterface public void volume(int pct) {
        AudioManager am = a.getSystemService(AudioManager.class);
        am.setStreamVolume(AudioManager.STREAM_MUSIC, Math.round(am.getStreamMaxVolume(AudioManager.STREAM_MUSIC) * Math.max(0, Math.min(100, pct)) / 100f), 0);
    }

    // Alarm sounds. Slot is "alarm" or "timer".
    @JavascriptInterface public void alarmVolume(int pct) {
        AudioManager am = a.getSystemService(AudioManager.class);
        int max = am.getStreamMaxVolume(AudioManager.STREAM_ALARM);
        am.setStreamVolume(AudioManager.STREAM_ALARM, Math.max(1, Math.min(max, Math.round(max * pct / 100f))), 0);
    }
    @JavascriptInterface public void soundPick(String slot, boolean fromFile) {
        int extra = "timer".equals(slot) ? 1 : 0;
        Intent i = fromFile
            ? new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("audio/*").addCategory(Intent.CATEGORY_OPENABLE)
            : new Intent(RingtoneManager.ACTION_RINGTONE_PICKER)
                .putExtra(RingtoneManager.EXTRA_RINGTONE_TYPE, RingtoneManager.TYPE_ALARM)
                .putExtra(RingtoneManager.EXTRA_RINGTONE_TITLE, extra == 1 ? "Sonido de los temporizadores" : "Sonido de las alarmas")
                .putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_SILENT, false)
                .putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_DEFAULT, true)
                .putExtra(RingtoneManager.EXTRA_RINGTONE_DEFAULT_URI, RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM));
        a.runOnUiThread(() -> {
            Sounds.stopPreview();
            try { a.startActivityForResult(i, (fromFile ? MainActivity.REQ_AUDIO : MainActivity.REQ_TONE) + extra); }
            catch (ActivityNotFoundException e) { MainActivity.emit("sound", "false"); }
        });
    }
    @JavascriptInterface public void soundTest(String slot, boolean on) { if (on) Sounds.preview(a, Sounds.slot(slot)); else Sounds.stopPreview(); }

    /** Opens the Claude app, or its page in Play Store, or the website. */
    @JavascriptInterface public boolean openClaude() {
        return openApp("com.anthropic.claude")
            || start(new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=com.anthropic.claude")))
            || start(new Intent(Intent.ACTION_VIEW, Uri.parse("https://claude.ai")));
    }

    @JavascriptInterface public boolean openUrl(String url) {
        return url.startsWith("https://") && start(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
    }

    // Voice
    @JavascriptInterface public void listen() { a.runOnUiThread(() -> a.voice.listen()); }
    @JavascriptInterface public void stopListen() { a.runOnUiThread(() -> a.voice.stopListening()); }
    @JavascriptInterface public void speak(String t) { a.runOnUiThread(() -> a.voice.speak(t)); }
    @JavascriptInterface public void hush() { a.runOnUiThread(() -> a.voice.hush()); }

    // Apps
    @JavascriptInterface public String apps() throws JSONException {
        PackageManager pm = a.getPackageManager();
        List<ResolveInfo> l = pm.queryIntentActivities(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0);
        JSONArray out = new JSONArray();
        for (ResolveInfo r : l) if (!r.activityInfo.packageName.equals(a.getPackageName()))
            out.put(new JSONObject().put("pkg", r.activityInfo.packageName).put("label", r.loadLabel(pm).toString()));
        return out.toString();
    }
    @JavascriptInterface public boolean openApp(String pkg) {
        Intent i = a.getPackageManager().getLaunchIntentForPackage(pkg);
        return i != null && start(i);
    }
    @JavascriptInterface public boolean webSearch(String q) { return start(new Intent(Intent.ACTION_WEB_SEARCH).putExtra(SearchManager.QUERY, q)); }

    // Photos
    @JavascriptInterface public void pickPhotos() {
        a.runOnUiThread(() -> {
            Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("image/*").addCategory(Intent.CATEGORY_OPENABLE)
                .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
            try { a.startActivityForResult(i, MainActivity.REQ_PHOTOS); } catch (ActivityNotFoundException e) { Log.w("Panel", "photos", e); }
        });
    }
    @JavascriptInterface public void clearPhotos() { Files.clearPhotos(a); }

    // Calendar: events from now until the end of the given number of days
    @JavascriptInterface public String calendar(int days) throws JSONException {
        JSONArray out = new JSONArray();
        if (!a.has(Manifest.permission.READ_CALENDAR)) return out.toString();
        long now = System.currentTimeMillis();
        Uri.Builder u = CalendarContract.Instances.CONTENT_URI.buildUpon();
        ContentUris.appendId(u, now);
        ContentUris.appendId(u, now + days * 86400000L);
        String[] cols = {CalendarContract.Instances.TITLE, CalendarContract.Instances.BEGIN, CalendarContract.Instances.END,
            CalendarContract.Instances.ALL_DAY, CalendarContract.Instances.EVENT_LOCATION, CalendarContract.Instances.DISPLAY_COLOR};
        try (Cursor c = a.getContentResolver().query(u.build(), cols, CalendarContract.Instances.VISIBLE + "=1", null, CalendarContract.Instances.BEGIN + " ASC")) {
            while (c != null && c.moveToNext() && out.length() < 60)
                out.put(new JSONObject().put("title", c.isNull(0) ? "(Sin título)" : c.getString(0)).put("begin", c.getLong(1)).put("end", c.getLong(2))
                    .put("allDay", c.getInt(3) == 1).put("place", c.isNull(4) ? "" : c.getString(4))
                    .put("color", String.format("#%06X", 0xFFFFFF & c.getInt(5))));
        }
        return out.toString();
    }

    // Weather and headlines. Answers with the "http" event.
    @JavascriptInterface public void http(String id, String url) {
        net.execute(() -> {
            JSONObject o = new JSONObject();
            try {
                o.put("id", id);
                if (!url.startsWith("https://")) throw new IllegalArgumentException("https only");
                HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection();
                h.setConnectTimeout(12000);
                h.setReadTimeout(12000);
                h.setRequestProperty("User-Agent", Files.AGENT);
                try (InputStream in = h.getInputStream()) {
                    ByteArrayOutputStream buf = new ByteArrayOutputStream();
                    byte[] b = new byte[16384];
                    for (int n; (n = in.read(b)) > 0 && buf.size() < 2000000; ) buf.write(b, 0, n);
                    o.put("body", buf.toString("UTF-8"));
                } finally { h.disconnect(); }
            } catch (Exception e) {
                try { o.put("error", String.valueOf(e.getMessage())); } catch (JSONException ignored) { }
            }
            MainActivity.emit("http", o);
        });
    }
}
