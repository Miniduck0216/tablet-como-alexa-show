package app.panel.show;

import android.app.ActivityOptions;
import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.RemoteInput;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import android.util.Log;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/** Reads the notifications that reach this tablet. Nothing is stored or sent anywhere. */
public class Listener extends NotificationListenerService {
    static volatile Listener live;
    private final Map<String, String> seen = new ConcurrentHashMap<>();

    @Override public void onListenerConnected() {
        live = this;
        for (StatusBarNotification s : active()) seen.put(s.getKey(), content(s));
        MainActivity.emit("notifs", list());
    }

    @Override public void onListenerDisconnected() { live = null; MainActivity.emit("notifs", new JSONArray()); }

    @Override public void onNotificationPosted(StatusBarNotification s) {
        if (!wanted(s)) return;
        String now = content(s), before = seen.put(s.getKey(), now);
        boolean once = before != null && (s.getNotification().flags & Notification.FLAG_ONLY_ALERT_ONCE) != 0;
        Ranking r = new Ranking();
        RankingMap map = getCurrentRanking();
        boolean quiet = map != null && map.getRanking(s.getKey(), r) && r.getImportance() < NotificationManager.IMPORTANCE_DEFAULT;
        try {
            JSONObject o = json(s);
            o.put("alert", !quiet && !once && !now.equals(before));
            MainActivity.emit("notif", o);
        } catch (JSONException e) { Log.e("Panel", "notif", e); }
    }

    @Override public void onNotificationRemoved(StatusBarNotification s) {
        seen.remove(s.getKey());
        JSONObject o = new JSONObject();
        try { o.put("key", s.getKey()); } catch (JSONException ignored) { }
        MainActivity.emit("notifGone", o);
    }

    private StatusBarNotification[] active() {
        try {
            StatusBarNotification[] a = getActiveNotifications();
            return a == null ? new StatusBarNotification[0] : a;
        } catch (RuntimeException e) { return new StatusBarNotification[0]; }
    }

    private boolean wanted(StatusBarNotification s) {
        Notification n = s.getNotification();
        if (s.getPackageName().equals(getPackageName())) return false;
        if ((n.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return false;
        if (!s.isClearable() && !Notification.CATEGORY_CALL.equals(n.category)) return false;
        return !content(s).trim().isEmpty();
    }

    private static String str(Bundle b, String k) { CharSequence v = b.getCharSequence(k); return v == null ? "" : v.toString(); }

    private static String title(StatusBarNotification s) {
        Bundle x = s.getNotification().extras;
        String t = str(x, Notification.EXTRA_TITLE);
        return t.isEmpty() ? str(x, Notification.EXTRA_TITLE_BIG) : t;
    }

    private static String text(StatusBarNotification s) {
        Bundle x = s.getNotification().extras;
        String big = str(x, Notification.EXTRA_BIG_TEXT), t = str(x, Notification.EXTRA_TEXT);
        return big.length() > t.length() ? big : t;
    }

    private static String content(StatusBarNotification s) { return title(s) + "\n" + text(s); }

    private JSONObject json(StatusBarNotification s) throws JSONException {
        Notification n = s.getNotification();
        JSONObject o = new JSONObject();
        o.put("key", s.getKey());
        o.put("pkg", s.getPackageName());
        o.put("app", label(this, s.getPackageName()));
        o.put("title", title(s));
        o.put("text", text(s));
        o.put("time", s.getPostTime());
        o.put("call", Notification.CATEGORY_CALL.equals(n.category));
        o.put("large", n.getLargeIcon() != null);
        JSONArray acts = new JSONArray();
        if (n.actions != null) for (Notification.Action a : n.actions) {
            JSONObject j = new JSONObject();
            j.put("title", String.valueOf(a.title));
            j.put("reply", replyInput(a) != null);
            acts.put(j);
        }
        o.put("actions", acts);
        return o;
    }

    private static RemoteInput replyInput(Notification.Action a) {
        if (a.getRemoteInputs() != null) for (RemoteInput r : a.getRemoteInputs()) if (r.getAllowFreeFormInput()) return r;
        return null;
    }

    static String label(Context c, String pkg) {
        PackageManager pm = c.getPackageManager();
        try { return pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString(); }
        catch (PackageManager.NameNotFoundException e) { return pkg; }
    }

    JSONArray list() {
        JSONArray out = new JSONArray();
        for (StatusBarNotification s : active()) {
            if (!wanted(s)) continue;
            try { out.put(json(s)); } catch (JSONException ignored) { }
        }
        return out;
    }

    StatusBarNotification find(String key) {
        for (StatusBarNotification s : active()) if (s.getKey().equals(key)) return s;
        return null;
    }

    private void send(PendingIntent pi, Intent fill) throws PendingIntent.CanceledException {
        ActivityOptions o = ActivityOptions.makeBasic();
        if (Build.VERSION.SDK_INT >= 34)
            o.setPendingIntentBackgroundActivityStartMode(ActivityOptions.MODE_BACKGROUND_ACTIVITY_START_ALLOWED);
        pi.send(this, 0, fill, null, null, null, o.toBundle());
    }

    boolean open(String key) {
        StatusBarNotification s = find(key);
        if (s == null || s.getNotification().contentIntent == null) return false;
        try {
            send(s.getNotification().contentIntent, null);
            if ((s.getNotification().flags & Notification.FLAG_AUTO_CANCEL) != 0) cancelNotification(key);
            return true;
        } catch (PendingIntent.CanceledException e) { return false; }
    }

    boolean act(String key, int index, String reply) {
        StatusBarNotification s = find(key);
        if (s == null || s.getNotification().actions == null || index < 0 || index >= s.getNotification().actions.length) return false;
        Notification.Action a = s.getNotification().actions[index];
        if (a.actionIntent == null) return false;
        Intent fill = null;
        RemoteInput in = replyInput(a);
        if (in != null && !reply.isEmpty()) {
            Bundle b = new Bundle();
            b.putCharSequence(in.getResultKey(), reply);
            fill = new Intent();
            RemoteInput.addResultsToIntent(a.getRemoteInputs(), fill, b);
        }
        try { send(a.actionIntent, fill); return true; } catch (PendingIntent.CanceledException e) { return false; }
    }

    void clearAll() { for (StatusBarNotification s : active()) if (wanted(s) && s.isClearable()) cancelNotification(s.getKey()); }
}
