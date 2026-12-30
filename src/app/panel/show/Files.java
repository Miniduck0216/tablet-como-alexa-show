package app.panel.show;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.ImageDecoder;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.Icon;
import android.net.Uri;
import android.service.notification.StatusBarNotification;
import android.util.Log;
import android.webkit.WebResourceResponse;
import org.json.JSONArray;
import org.json.JSONException;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Everything the page can load: bundled assets, app icons, chosen photos, sender pictures and album art. */
final class Files {
    private Files() {}

    static WebResourceResponse serve(Context c, Uri u) {
        if (!u.toString().startsWith(MainActivity.ORIGIN)) return empty();
        List<String> p = u.getPathSegments();
        try {
            if (p.size() == 2) {
                switch (p.get(0)) {
                    case "icon": return png(draw(c.getPackageManager().getApplicationIcon(p.get(1)), 144));
                    case "photo": return photo(c, Integer.parseInt(p.get(1)));
                    case "large": return large(c, p.get(1));
                    case "art": { Bitmap b = Media.art(c); return b == null ? empty() : jpeg(b); }
                    default: return empty();
                }
            }
            String name = p.isEmpty() ? "index.html" : p.get(0);
            return ok(type(name), c.getAssets().open(name));
        } catch (Exception e) { Log.w("Panel", "serve " + u.getPath() + " " + e); return empty(); }
    }

    private static String type(String n) {
        if (n.endsWith(".html")) return "text/html";
        if (n.endsWith(".js")) return "text/javascript";
        if (n.endsWith(".css")) return "text/css";
        if (n.endsWith(".woff2")) return "font/woff2";
        return "application/octet-stream";
    }

    private static WebResourceResponse ok(String type, InputStream in) {
        Map<String, String> h = new HashMap<>();
        h.put("Cache-Control", "no-store");
        return new WebResourceResponse(type, type.startsWith("text/") ? "utf-8" : null, 200, "OK", h, in);
    }

    private static WebResourceResponse empty() {
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", new HashMap<>(), new ByteArrayInputStream(new byte[0]));
    }

    private static Bitmap draw(Drawable d, int size) {
        Bitmap b = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        d.setBounds(0, 0, size, size);
        d.draw(new Canvas(b));
        return b;
    }

    private static WebResourceResponse png(Bitmap b) { return image(b, Bitmap.CompressFormat.PNG, "image/png"); }
    private static WebResourceResponse jpeg(Bitmap b) { return image(b, Bitmap.CompressFormat.JPEG, "image/jpeg"); }

    private static WebResourceResponse image(Bitmap b, Bitmap.CompressFormat f, String type) {
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        b.compress(f, 88, o);
        return ok(type, new ByteArrayInputStream(o.toByteArray()));
    }

    private static WebResourceResponse large(Context c, String key) {
        Listener l = Listener.live;
        StatusBarNotification s = l == null ? null : l.find(key);
        Icon i = s == null ? null : s.getNotification().getLargeIcon();
        Drawable d = i == null ? null : i.loadDrawable(c);
        return d == null ? empty() : png(draw(d, 144));
    }

    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("photos", Context.MODE_PRIVATE); }

    static synchronized JSONArray photos(Context c) {
        try { return new JSONArray(prefs(c).getString("uris", "[]")); } catch (JSONException e) { return new JSONArray(); }
    }

    static synchronized void addPhotos(Context c, List<Uri> uris) {
        JSONArray a = photos(c);
        for (Uri u : uris) {
            if (a.length() >= 400) break; // Android limits how many lasting file grants an app can hold
            try {
                c.getContentResolver().takePersistableUriPermission(u, Intent.FLAG_GRANT_READ_URI_PERMISSION);
                a.put(u.toString());
            } catch (SecurityException e) { Log.w("Panel", "photo", e); }
        }
        prefs(c).edit().putString("uris", a.toString()).apply();
    }

    static synchronized void clearPhotos(Context c) {
        JSONArray a = photos(c);
        for (int i = 0; i < a.length(); i++) {
            try { c.getContentResolver().releasePersistableUriPermission(Uri.parse(a.optString(i)), Intent.FLAG_GRANT_READ_URI_PERMISSION); }
            catch (SecurityException ignored) { }
        }
        prefs(c).edit().remove("uris").apply();
    }

    private static WebResourceResponse photo(Context c, int i) throws IOException {
        Uri u = Uri.parse(photos(c).optString(i));
        Bitmap b = ImageDecoder.decodeBitmap(ImageDecoder.createSource(c.getContentResolver(), u), (d, info, src) -> {
            d.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
            float k = Math.min(1f, 2560f / Math.max(info.getSize().getWidth(), info.getSize().getHeight()));
            d.setTargetSize(Math.max(1, Math.round(info.getSize().getWidth() * k)), Math.max(1, Math.round(info.getSize().getHeight() * k)));
        });
        return jpeg(b);
    }
}
