package app.panel.show;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.util.Log;
import org.json.JSONArray;
import org.json.JSONObject;

/** Rings until stopped, or for ten minutes. Works when the panel is closed: it raises a full-screen notification. */
public class RingService extends Service {
    static final JSONArray EMPTY = new JSONArray();
    static volatile JSONArray ringing = EMPTY;
    private MediaPlayer player;
    private PowerManager.WakeLock wake;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable timeout = this::stopSelf;

    static void stop(Context c) { c.stopService(new Intent(c, RingService.class)); }

    static void snooze(Context c, int minutes) {
        JSONArray r = ringing;
        for (int i = 0; i < r.length(); i++) {
            try {
                JSONObject o = new JSONObject();
                o.put("kind", "reminder");
                String label = r.getJSONObject(i).optString("label");
                o.put("label", label.isEmpty() ? "Alarma pospuesta" : label);
                o.put("at", System.currentTimeMillis() + minutes * 60000L);
                Alarms.save(c, o);
            } catch (Exception e) { Log.e("Panel", "snooze", e); }
        }
        stop(c);
    }

    @Override public int onStartCommand(Intent in, int flags, int startId) {
        if (in == null || "stop".equals(in.getAction())) { stopSelf(); return START_NOT_STICKY; }
        JSONObject item;
        try { item = new JSONObject(in.getStringExtra("item")); } catch (Exception e) { item = new JSONObject(); }
        JSONArray next = new JSONArray();
        for (int i = 0; i < ringing.length(); i++) next.put(ringing.opt(i));
        next.put(item);
        ringing = next;

        NotificationManager nm = getSystemService(NotificationManager.class);
        NotificationChannel ch = new NotificationChannel("ring", "Alarmas y temporizadores", NotificationManager.IMPORTANCE_HIGH);
        ch.setSound(null, null);
        nm.createNotificationChannel(ch);
        PendingIntent open = PendingIntent.getActivity(this, 1,
            new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE);
        PendingIntent stop = PendingIntent.getService(this, 2,
            new Intent(this, RingService.class).setAction("stop"), PendingIntent.FLAG_IMMUTABLE);
        String kind = item.optString("kind");
        String name = "timer".equals(kind) ? "Temporizador terminado" : "reminder".equals(kind) ? "Recordatorio" : "Alarma";
        Notification n = new Notification.Builder(this, "ring")
            .setSmallIcon(R.drawable.ic_bell).setContentTitle(name).setContentText(item.optString("label"))
            .setCategory(Notification.CATEGORY_ALARM).setOngoing(true)
            .setContentIntent(open).setFullScreenIntent(open, true)
            .addAction(new Notification.Action.Builder(null, "Detener", stop).build()).build();
        startForeground(7, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        play();
        main.removeCallbacks(timeout);
        main.postDelayed(timeout, 10 * 60000L);
        MainActivity.emit("ring", ringing);
        return START_NOT_STICKY;
    }

    private void play() {
        if (player != null) return;
        wake = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "panel:ring");
        wake.acquire(11 * 60000L);
        int[] types = {RingtoneManager.TYPE_ALARM, RingtoneManager.TYPE_RINGTONE, RingtoneManager.TYPE_NOTIFICATION};
        for (int t : types) {
            Uri u = RingtoneManager.getActualDefaultRingtoneUri(this, t);
            if (u == null) u = RingtoneManager.getDefaultUri(t);
            if (u == null) continue;
            MediaPlayer p = new MediaPlayer();
            try {
                p.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
                p.setDataSource(this, u);
                p.setLooping(true);
                p.prepare();
                p.start();
                player = p;
                return;
            } catch (Exception e) { p.release(); Log.w("Panel", "ringtone " + u, e); }
        }
    }

    @Override public void onDestroy() {
        main.removeCallbacks(timeout);
        if (player != null) { player.release(); player = null; }
        if (wake != null && wake.isHeld()) wake.release();
        ringing = EMPTY;
        MainActivity.emit("ring", ringing);
    }

    @Override public IBinder onBind(Intent i) { return null; }
}
