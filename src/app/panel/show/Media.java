package app.panel.show;

import android.content.ComponentName;
import android.content.Context;
import android.graphics.Bitmap;
import android.media.MediaMetadata;
import android.media.session.MediaController;
import android.media.session.MediaSessionManager;
import android.media.session.PlaybackState;
import org.json.JSONException;
import org.json.JSONObject;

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
        try {
            return new JSONObject().put("title", title).put("artist", artist == null ? "" : artist)
                .put("playing", playing(m)).put("pkg", m.getPackageName()).put("app", Listener.label(c, m.getPackageName()))
                .put("art", bitmap(d) != null);
        } catch (JSONException e) { return null; }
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
