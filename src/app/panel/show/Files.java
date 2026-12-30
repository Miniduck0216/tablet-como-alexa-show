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
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Everything the page can load: bundled assets, app icons, chosen photos, sender pictures and album art. */
final class Files {
    static final String AGENT = "PanelTablet/1.2";
    private Files() {}

    static WebResourceResponse serve(Context c, Uri u) {
        if (!u.toString().startsWith(MainActivity.ORIGIN)) return empty();
        List<String> p = u.getPathSegments();
        try {
            if (p.size() == 2) {
                switch (p.get(0)) {
                    case "icon": return png(draw(c.getPackageManager().getApplicationIcon(p.get(1)), 144));
                    case "photo": return photo(c, Integer.parseInt(p.get(1)));
                    case "web": return web(p.get(1));
                    case "act": { Drawable d = Media.actionIcon(c, Integer.parseInt(p.get(1))); return d == null ? empty() : png(draw(d, 96)); }
                    case "large": return large(c, p.get(1));
                    case "art": { Bitmap b = Media.art(c); return b == null ? empty() : jpeg(b); }
                    default: return empty();
                }
            }
            String name = p.isEmpty() ? "index.html" : p.get(0);
            return ok(type(name), c.getAssets().open(name));
        } catch (Exception e) { Log.w("Panel", "serve " + u.getPath() + " " + e); return empty(); }
    }

    /** Pictures for headlines and the photo of the day: only from these sites. */
    private static WebResourceResponse web(String url) throws IOException {
        if (!url.startsWith("https://ichef.bbci.co.uk/") && !url.startsWith("https://upload.wikimedia.org/") && !url.startsWith("https://thumb.wikimedia.org/")) return empty();
        HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection();
        h.setConnectTimeout(12000);
        h.setReadTimeout(20000);
        h.setRequestProperty("User-Agent", AGENT);
        try (InputStream in = h.getInputStream()) {
            String type = h.getContentType();
            if (type == null || !type.startsWith("image/")) return empty();
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            byte[] b = new byte[32768];
            for (int n; (n = in.read(b)) > 0; ) {
                if (o.size() + n > 12000000) return empty();
                o.write(b, 0, n);
            }
            return ok(type, new ByteArrayInputStream(o.toByteArray()));
        } finally { h.disconnect(); }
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
