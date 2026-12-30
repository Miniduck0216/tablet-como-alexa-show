package app.panel.show;

import android.content.ComponentName;
import android.content.Context;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.drawable.Drawable;
import android.graphics.Color;
import android.media.MediaMetadata;
import android.media.session.MediaController;
import android.media.session.MediaSession;
import android.media.session.MediaSessionManager;
import android.media.session.PlaybackState;
import android.os.SystemClock;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import java.util.List;

/** What is playing in any app on the tablet. Needs notification access. */
final class Media {
    private Media() {}

    private static MediaController current(Context c) {
        try {
            MediaController first = null;
            for (MediaController m : c.getSystemService(MediaSessionManager.class).getActiveSessions(new ComponentName(c, Listener.class))) {
                if (m.getMetadata() == null) continue;
                if (playing(m)) return m;
                if (first == null) first = m;
            }
            return first;
        } catch (SecurityException e) { return null; }
    }

    private static boolean playing(MediaController m) {
        return m.getPlaybackState() != null && m.getPlaybackState().getState() == PlaybackState.STATE_PLAYING;
    }

    static JSONObject now(Context c) {
        MediaController m = current(c);
        MediaMetadata d = m == null ? null : m.getMetadata();
        if (d == null) return null;
        String title = d.getString(MediaMetadata.METADATA_KEY_TITLE);
        if (title == null) title = d.getString(MediaMetadata.METADATA_KEY_DISPLAY_TITLE);
        if (title == null || title.isEmpty()) return null;
        String artist = d.getString(MediaMetadata.METADATA_KEY_ARTIST);
        if (artist == null) artist = d.getString(MediaMetadata.METADATA_KEY_DISPLAY_SUBTITLE);
        String album = d.getString(MediaMetadata.METADATA_KEY_ALBUM);
        PlaybackState p = m.getPlaybackState();
        long can = p == null ? 0 : p.getActions();
        try {
            JSONArray actions = new JSONArray(), queue = new JSONArray();
            if (p != null) for (PlaybackState.CustomAction x : p.getCustomActions())
                if (actions.length() < 4) actions.put(new JSONObject().put("id", x.getAction()).put("name", String.valueOf(x.getName())).put("icon", x.getIcon()));
            List<MediaSession.QueueItem> q = m.getQueue();
            if (q != null) {
                boolean after = p == null || p.getActiveQueueItemId() == MediaSession.QueueItem.UNKNOWN_ID || !holds(q, p.getActiveQueueItemId());
                for (MediaSession.QueueItem i : q) {
                    if (after && queue.length() < 30 && i.getDescription().getTitle() != null)
                        queue.put(new JSONObject().put("id", String.valueOf(i.getQueueId())).put("title", i.getDescription().getTitle().toString())
                            .put("artist", i.getDescription().getSubtitle() == null ? "" : i.getDescription().getSubtitle().toString()));
                    if (p != null && i.getQueueId() == p.getActiveQueueItemId()) after = true;
                }
            }
            return new JSONObject().put("title", title).put("artist", artist == null ? "" : artist).put("album", album == null ? "" : album)
                .put("playing", playing(m)).put("pkg", m.getPackageName()).put("app", Listener.label(c, m.getPackageName()))
                .put("art", bitmap(d) != null).put("dur", Math.max(0, d.getLong(MediaMetadata.METADATA_KEY_DURATION))).put("pos", position(p))
                .put("speed", p == null ? 1 : p.getPlaybackSpeed()).put("seek", (can & PlaybackState.ACTION_SEEK_TO) != 0)
                .put("find", (can & PlaybackState.ACTION_PLAY_FROM_SEARCH) != 0).put("actions", actions).put("queue", queue);
        } catch (JSONException e) { return null; }
    }

    private static boolean holds(List<MediaSession.QueueItem> q, long id) {
        for (MediaSession.QueueItem i : q) if (i.getQueueId() == id) return true;
        return false;
    }

    /** The app only reports where it was at its last change, so add the time played since. */
    private static long position(PlaybackState p) {
        if (p == null || p.getPosition() < 0) return 0;
        if (p.getState() != PlaybackState.STATE_PLAYING || p.getLastPositionUpdateTime() == 0) return p.getPosition();
        return p.getPosition() + (long) ((SystemClock.elapsedRealtime() - p.getLastPositionUpdateTime()) * p.getPlaybackSpeed());
    }

    static boolean seek(Context c, long ms) {
        MediaController m = current(c);
        if (m == null) return false;
        m.getTransportControls().seekTo(ms);
        return true;
    }

    /** A button of the music app itself, such as shuffle or like in Spotify. */
    static boolean action(Context c, String id) {
        MediaController m = current(c);
        PlaybackState p = m == null ? null : m.getPlaybackState();
        if (p == null) return false;
        for (PlaybackState.CustomAction x : p.getCustomActions())
            if (x.getAction().equals(id)) { m.getTransportControls().sendCustomAction(x, x.getExtras()); return true; }
        return false;
    }

    static Drawable actionIcon(Context c, int res) throws PackageManager.NameNotFoundException {
        MediaController m = current(c);
        if (m == null || res == 0) return null;
        Drawable d = c.getPackageManager().getResourcesForApplication(m.getPackageName()).getDrawable(res, null);
        if (d != null) d.mutate().setTint(Color.WHITE);
        return d;
    }

    static boolean queue(Context c, long id) {
        MediaController m = current(c);
        if (m == null) return false;
        m.getTransportControls().skipToQueueItem(id);
        return true;
    }

    /** Searches in the app that is already playing, so Panel stays on screen. */
    static boolean find(Context c, String q) {
        MediaController m = current(c);
        PlaybackState p = m == null ? null : m.getPlaybackState();
        if (p == null || (p.getActions() & PlaybackState.ACTION_PLAY_FROM_SEARCH) == 0) return false;
        m.getTransportControls().playFromSearch(q, null);
        return true;
    }

    private static Bitmap bitmap(MediaMetadata d) {
        Bitmap b = d.getBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART);
        if (b == null) b = d.getBitmap(MediaMetadata.METADATA_KEY_ART);
        return b == null ? d.getBitmap(MediaMetadata.METADATA_KEY_DISPLAY_ICON) : b;
    }

    static Bitmap art(Context c) {
        MediaController m = current(c);
        MediaMetadata d = m == null ? null : m.getMetadata();
        return d == null ? null : bitmap(d);
    }

    static boolean command(Context c, String cmd) {
        MediaController m = current(c);
        if (m == null) return false;
        MediaController.TransportControls t = m.getTransportControls();
        switch (cmd) {
            case "play": t.play(); break;
            case "pause": t.pause(); break;
            case "toggle": if (playing(m)) t.pause(); else t.play(); break;
            case "next": t.skipToNext(); break;
            case "prev": t.skipToPrevious(); break;
            default: return false;
        }
        return true;
    }
}
