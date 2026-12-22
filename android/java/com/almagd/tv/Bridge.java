package com.almagd.tv;

import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.webkit.JavascriptInterface;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

public class Bridge {
    private final Context ctx;
    private static final String UA = "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36 MJDTV/1.0";

    Bridge(Context c) { ctx = c; }

    @JavascriptInterface
    public void playing(String name) {
        try {
            Intent i = new Intent(ctx, PlayerService.class);
            i.setAction(PlayerService.ACTION_START);
            i.putExtra(PlayerService.EXTRA_NAME, name == null ? "" : name);
            if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i);
            else ctx.startService(i);
        } catch (Exception e) { }
    }

    @JavascriptInterface
    public void paused() {
        try {
            Intent i = new Intent(ctx, PlayerService.class);
            i.setAction(PlayerService.ACTION_STOP);
            ctx.startService(i);
        } catch (Exception e) { }
    }

    // بيسحب نص من أي سيرفر من غير قيود CORS (دليل البرامج مثلاً)
    @JavascriptInterface
    public String fetchText(String url) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(url).openConnection();
            c.setRequestMethod("GET");
            c.setConnectTimeout(15000);
            c.setReadTimeout(30000);
            c.setRequestProperty("User-Agent", UA);
            c.setRequestProperty("Accept", "*/*");
            int code = c.getResponseCode();
            if (code < 200 || code >= 300) return null;
            InputStream in = new BufferedInputStream(c.getInputStream());
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[65536];
            int n;
            long total = 0;
            while ((n = in.read(buf)) > 0) {
                out.write(buf, 0, n);
                total += n;
                if (total > 80L * 1024 * 1024) break;
            }
            in.close();
            return out.toString("UTF-8");
        } catch (Exception e) {
            return null;
        } finally {
            if (c != null) c.disconnect();
        }
    }

    @JavascriptInterface
    public String platform() { return "android"; }
}
