package app.panel.show;

import android.content.Context;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.provider.OpenableColumns;
import android.database.Cursor;
import android.util.Log;
import org.json.JSONException;
import org.json.JSONObject;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;

/**
 * The sound for alarms (and reminders) and the one for timers. A chosen sound is copied into the app,
 * so an alarm still rings if the original file is moved or deleted.
 */
final class Sounds {
    private static final long MAX = 40L * 1024 * 1024;
    private static MediaPlayer preview;

    private Sounds() {}

    static String slot(String kind) { return "timer".equals(kind) ? "timer" : "alarm"; }

    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("sounds", Context.MODE_PRIVATE); }
    private static File file(Context c, String slot) { return new File(c.getFilesDir(), "sound-" + slot); }

    static JSONObject names(Context c) throws JSONException {
        return new JSONObject().put("alarm", prefs(c).getString("alarm", "")).put("timer", prefs(c).getString("timer", ""));
    }

    static void reset(Context c, String slot) {
        file(c, slot).delete();
        prefs(c).edit().remove(slot).apply();
    }

    /** Copies the sound and checks that it plays before replacing the current one. */
    static boolean choose(Context c, String slot, Uri uri, String name) {
        File tmp = new File(c.getFilesDir(), "sound-new");
        try {
            try (InputStream in = c.getContentResolver().openInputStream(uri); FileOutputStream out = new FileOutputStream(tmp)) {
                if (in == null) throw new IOException("no data");
                byte[] b = new byte[65536];
                long total = 0;
                for (int n; (n = in.read(b)) > 0; ) {
                    total += n;
                    if (total > MAX) throw new IOException("too big");
                    out.write(b, 0, n);
                }
            }
            MediaPlayer p = new MediaPlayer();
            try { p.setDataSource(tmp.getPath()); p.prepare(); } finally { p.release(); }
            if (!tmp.renameTo(file(c, slot))) throw new IOException("rename");
            prefs(c).edit().putString(slot, name == null || name.isEmpty() ? "Sonido elegido" : name).apply();
            return true;
        } catch (IOException | RuntimeException e) {
            Log.w("Panel", "sound", e);
            tmp.delete();
            return false;
        }
    }

    static String fileName(Context c, Uri u) {
        try (Cursor q = c.getContentResolver().query(u, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (q != null && q.moveToFirst() && !q.isNull(0)) return q.getString(0).replaceFirst("\\.[A-Za-z0-9]{2,4}$", "");
        } catch (RuntimeException e) { Log.w("Panel", "name", e); }
        return "";
    }

    /** Starts the sound for this slot; if it can't be played, falls back to the tablet's own sounds. */
    static MediaPlayer play(Context c, String slot) {
        File own = file(c, slot);
        if (own.exists()) {
            MediaPlayer p = start(c, Uri.fromFile(own));
            if (p != null) return p;
        }
        for (int t : new int[]{RingtoneManager.TYPE_ALARM, RingtoneManager.TYPE_RINGTONE, RingtoneManager.TYPE_NOTIFICATION}) {
            for (Uri u : new Uri[]{RingtoneManager.getActualDefaultRingtoneUri(c, t), RingtoneManager.getDefaultUri(t)}) {
                MediaPlayer p = u == null ? null : start(c, u);
                if (p != null) return p;
            }
        }
        return null;
    }

    private static MediaPlayer start(Context c, Uri u) {
        MediaPlayer p = new MediaPlayer();
        try {
            p.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            p.setDataSource(c, u);
            p.setLooping(true);
            p.prepare();
            p.start();
            return p;
        } catch (IOException | RuntimeException e) { p.release(); Log.w("Panel", "play " + u, e); return null; }
    }

    static synchronized void preview(Context c, String slot) { stopPreview(); preview = play(c, slot); }
    static synchronized void stopPreview() { if (preview != null) { preview.release(); preview = null; } }
}
