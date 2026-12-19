package com.ultimatebingo.app;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageInstaller;
import android.net.Uri;
import android.os.Build;
import android.widget.Toast;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import org.json.JSONArray;
import org.json.JSONObject;

public final class Updater {
    static final String ACTION_INSTALL_STATUS = "com.ultimatebingo.app.INSTALL_STATUS";
    static final String FALLBACK = "https://raw.githubusercontent.com/" + Version.REPO + "/main/release/update.json";
    static final String LATEST = "https://api.github.com/repos/" + Version.REPO + "/releases/latest";
    public static final String REPO = Version.REPO;

    public interface Listener {
        void done(boolean z, String str);

        void progress(int i);

        void status(String str);
    }

    public static final class Release {
        public String apkUrl;
        public String notes = "";
        public String page;
        public String sha256;
        public long size;
        public String version;
    }

    private Updater() {
    }

    /** Latest GitHub release with an .apk asset; falls back to release/update.json on main. */
    public static Release fetchLatest() throws Exception {
        Release r = null;
        try {
            JSONObject j = new JSONObject(get(LATEST));
            r = new Release();
            r.version = clean(j.optString("tag_name", j.optString("name")));
            r.notes = j.optString("body", "");
            r.page = j.optString("html_url");
            JSONArray assets = j.optJSONArray("assets");
            if (assets != null) {
                for (int i = 0; i < assets.length(); i++) {
                    JSONObject a = assets.getJSONObject(i);
                    if (a.optString("name").toLowerCase().endsWith(".apk")) {
                        r.apkUrl = a.optString("browser_download_url");
                        r.size = a.optLong("size");
                        String d = a.optString("digest", "");
                        if (d.startsWith("sha256:")) r.sha256 = d.substring(7);
                        break;
                    }
                }
            }
            if (r.apkUrl == null || r.apkUrl.isEmpty()) r = null;
        } catch (Exception e) {
            r = null;
        }
        if (r == null) {
            JSONObject j = new JSONObject(get(FALLBACK));
            r = new Release();
            r.version = clean(j.getString("version"));
            r.apkUrl = j.getString("apk");
            r.sha256 = j.optString("sha256", null);
            r.notes = j.optString("notes", "");
            r.size = j.optLong("size");
            r.page = j.optString("page", "https://github.com/" + REPO + "/releases");
        }
        return r;
    }

    static String clean(String str) {
        String trim = str == null ? "" : str.trim();
        return (trim.startsWith("v") || trim.startsWith("V")) ? trim.substring(1) : trim;
    }

    public static boolean newer(String str, String str2) {
        String[] split = str.split("[.\\-]");
        String[] split2 = str2.split("[.\\-]");
        int i = 0;
        while (i < Math.max(split.length, split2.length)) {
            int num = i < split.length ? num(split[i]) : 0;
            int num2 = i < split2.length ? num(split2[i]) : 0;
            if (num != num2) {
                return num > num2;
            }
            i++;
        }
        return false;
    }

    private static int num(String str) {
        try {
            return Integer.parseInt(str.replaceAll("[^0-9]", ""));
        } catch (Exception e) {
            return 0;
        }
    }

    static String get(String str) throws Exception {
        HttpURLConnection open = open(str);
        try {
            int responseCode = open.getResponseCode();
            if (responseCode != 200) {
                throw new Exception("GitHub answered " + responseCode);
            }
            InputStream inputStream = open.getInputStream();
            ByteArrayOutputStream byteArrayOutputStream = new ByteArrayOutputStream();
            byte[] bArr = new byte[8192];
            while (true) {
                int read = inputStream.read(bArr);
                if (read <= 0) {
                    return byteArrayOutputStream.toString("UTF-8");
                }
                byteArrayOutputStream.write(bArr, 0, read);
            }
        } finally {
            open.disconnect();
        }
    }

    static HttpURLConnection open(String str) throws Exception {
        HttpURLConnection httpURLConnection = (HttpURLConnection) new URL(str).openConnection();
        httpURLConnection.setConnectTimeout(15000);
        httpURLConnection.setReadTimeout(30000);
        httpURLConnection.setInstanceFollowRedirects(true);
        httpURLConnection.setRequestProperty("User-Agent", "UltimateBingo-Android/" + Version.NAME);
        httpURLConnection.setRequestProperty("Accept", "application/vnd.github+json, application/json, */*");
        return httpURLConnection;
    }

    public static File download(Context context, Release release, Listener listener) throws Exception {
        File file = new File(context.getCacheDir(), "update.apk");
        HttpURLConnection c = open(release.apkUrl);
        for (int hops = 0; hops < 5 && c.getResponseCode() / 100 == 3; hops++) {
            String next = c.getHeaderField("Location");
            c.disconnect();
            c = open(next);
        }
        try {
            if (c.getResponseCode() != 200) {
                throw new Exception("Download failed (" + c.getResponseCode() + ")");
            }
            long total = c.getContentLengthLong();
            if (total <= 0) total = release.size;
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            try (InputStream in = c.getInputStream(); FileOutputStream out = new FileOutputStream(file)) {
                byte[] buf = new byte[65536];
                long done = 0;
                int lastPct = -1;
                int n;
                while ((n = in.read(buf)) > 0) {
                    out.write(buf, 0, n);
                    md.update(buf, 0, n);
                    done += n;
                    if (total > 0) {
                        int pct = (int) ((100 * done) / total);
                        if (pct != lastPct) {
                            listener.progress(pct);
                            lastPct = pct;
                        }
                    }
                }
            }
            if (release.sha256 != null && release.sha256.length() == 64
                    && !hex(md.digest()).equalsIgnoreCase(release.sha256)) {
                file.delete();
                throw new Exception("The download was damaged (checksum didn't match). Try again.");
            }
            return file;
        } finally {
            c.disconnect();
        }
    }

    public static boolean canInstall(Context context) {
        return context.getPackageManager().canRequestPackageInstalls();
    }

    public static void askInstallPermission(Activity activity) {
        try {
            activity.startActivity(new Intent("android.settings.MANAGE_UNKNOWN_APP_SOURCES", Uri.parse("package:" + activity.getPackageName())));
        } catch (Exception e) {
        }
        Toast.makeText(activity, "Allow Ultimate Bingo to install updates, then tap Update again.", 1).show();
    }

    public static void install(Activity activity, File file, final Listener listener) throws Exception {
        PackageInstaller packageInstaller = activity.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams sessionParams = new PackageInstaller.SessionParams(1);
        sessionParams.setAppPackageName(activity.getPackageName());
        if (Build.VERSION.SDK_INT >= 31) {
            sessionParams.setRequireUserAction(2);
        }
        int createSession = packageInstaller.createSession(sessionParams);
        PackageInstaller.Session openSession = packageInstaller.openSession(createSession);
        try (FileInputStream in = new FileInputStream(file);
             OutputStream out = openSession.openWrite("base.apk", 0L, file.length())) {
            byte[] buf = new byte[65536];
            int n;
            while ((n = in.read(buf)) > 0) {
                out.write(buf, 0, n);
            }
            openSession.fsync(out);
        }
        BroadcastReceiver receiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                int status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
                if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                    Intent confirm = (Intent) intent.getParcelableExtra(Intent.EXTRA_INTENT);
                    if (confirm != null) {
                        confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        context.startActivity(confirm);
                    }
                    return;
                }
                try {
                    context.unregisterReceiver(this);
                } catch (Exception e) {
                }
                if (status != PackageInstaller.STATUS_SUCCESS) {
                    listener.done(false, "Install didn't finish: " + intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE));
                } else {
                    listener.done(true, "Updated.");
                }
            }
        };
        IntentFilter filter = new IntentFilter(ACTION_INSTALL_STATUS);
        if (Build.VERSION.SDK_INT >= 33) {
            activity.getApplicationContext().registerReceiver(receiver, filter, Context.RECEIVER_NOT_EXPORTED);
        } else {
            activity.getApplicationContext().registerReceiver(receiver, filter);
        }
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
        openSession.commit(PendingIntent.getBroadcast(activity, createSession,
                new Intent(ACTION_INSTALL_STATUS).setPackage(activity.getPackageName()), flags).getIntentSender());
        openSession.close();
    }

    static String hex(byte[] bArr) {
        StringBuilder sb = new StringBuilder();
        for (byte b : bArr) {
            sb.append(String.format("%02x", Byte.valueOf(b)));
        }
        return sb.toString();
    }
}
