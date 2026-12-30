package app.panel.show;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import java.util.Calendar;

/**
 * Alarms, timers and reminders. Each item: id, kind (alarm|timer|reminder), label, at (next fire, ms),
 * enabled; alarms also carry hour, min and days (0 = Sunday ... 6 = Saturday; empty = once).
 */
final class Alarms {
    private Alarms() {}

    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("alarms", Context.MODE_PRIVATE); }

    static synchronized JSONArray all(Context c) {
        try { return new JSONArray(prefs(c).getString("items", "[]")); } catch (JSONException e) { return new JSONArray(); }
    }

    private static void store(Context c, JSONArray a) {
        prefs(c).edit().putString("items", a.toString()).commit();
        MainActivity.emit("alarms", a);
    }

    /** Next time hour:min happens strictly after now, on one of the given weekdays (any day when empty). */
    static long nextAt(int hour, int min, JSONArray days, long now) {
        for (int i = 0; i <= 7; i++) {
            Calendar k = Calendar.getInstance();
            k.setTimeInMillis(now);
            k.add(Calendar.DAY_OF_YEAR, i);
            k.set(Calendar.HOUR_OF_DAY, hour);
            k.set(Calendar.MINUTE, min);
            k.set(Calendar.SECOND, 0);
            k.set(Calendar.MILLISECOND, 0);
            if (k.getTimeInMillis() <= now) continue;
            if (days == null || days.length() == 0) return k.getTimeInMillis();
            int dow = k.get(Calendar.DAY_OF_WEEK) - 1;
            for (int d = 0; d < days.length(); d++) if (days.optInt(d, -1) == dow) return k.getTimeInMillis();
        }
        return 0;
    }

    static synchronized void save(Context c, JSONObject item) throws JSONException {
        String id = item.optString("id");
        if (id.isEmpty()) { id = Long.toString(System.nanoTime(), 36); item.put("id", id); }
        if (!item.has("enabled")) item.put("enabled", true);
        if ("alarm".equals(item.optString("kind")) && item.has("hour"))
            item.put("at", nextAt(item.getInt("hour"), item.getInt("min"), item.optJSONArray("days"), System.currentTimeMillis()));
        JSONArray out = without(all(c), id);
        out.put(item);
        store(c, out);
        schedule(c, item);
    }

    static synchronized void delete(Context c, String id) {
        manager(c).cancel(fire(c, id));
        store(c, without(all(c), id));
    }

    private static JSONArray without(JSONArray a, String id) {
        JSONArray out = new JSONArray();
        for (int i = 0; i < a.length(); i++) {
            JSONObject o = a.optJSONObject(i);
            if (o != null && !id.equals(o.optString("id"))) out.put(o);
        }
        return out;
    }

    /** Removes or re-arms an item that has just gone off, and returns it (null if it no longer exists). */
    static synchronized JSONObject fired(Context c, String id) throws JSONException {
        JSONArray a = all(c);
        for (int i = 0; i < a.length(); i++) {
            JSONObject o = a.getJSONObject(i);
            if (!id.equals(o.optString("id"))) continue;
            if (!o.optBoolean("enabled", true)) return null;
            JSONObject rang = new JSONObject(o.toString());
            JSONArray days = o.optJSONArray("days");
            if (!o.has("hour")) store(c, without(a, id));
            else if (days == null || days.length() == 0) { o.put("enabled", false); store(c, a); }
            else save(c, o);
            return rang;
        }
        return null;
    }

    /** After a reboot or clock change: recompute wall-clock alarms, re-arm everything, ring what was missed. */
    static synchronized void rearm(Context c) {
        JSONArray a = all(c);
        long now = System.currentTimeMillis();
        for (int i = 0; i < a.length(); i++) {
            JSONObject o = a.optJSONObject(i);
            if (o == null || !o.optBoolean("enabled", true)) continue;
            try {
                if (o.has("hour")) o.put("at", nextAt(o.getInt("hour"), o.getInt("min"), o.optJSONArray("days"), now));
            } catch (JSONException ignored) { }
            schedule(c, o);
        }
        store(c, a);
    }

    private static void schedule(Context c, JSONObject o) {
        PendingIntent pi = fire(c, o.optString("id"));
        manager(c).cancel(pi);
        if (!o.optBoolean("enabled", true) || o.optLong("at") <= 0) return;
        PendingIntent show = PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        manager(c).setAlarmClock(new AlarmManager.AlarmClockInfo(o.optLong("at"), show), pi);
    }

    private static AlarmManager manager(Context c) { return c.getSystemService(AlarmManager.class); }

    private static PendingIntent fire(Context c, String id) {
        Intent i = new Intent(c, AlarmReceiver.class).setData(Uri.parse("panel:" + id));
        return PendingIntent.getBroadcast(c, 0, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }
}
