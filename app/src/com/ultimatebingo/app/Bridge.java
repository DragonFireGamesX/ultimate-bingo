package com.ultimatebingo.app;

import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.webkit.JavascriptInterface;
import com.ultimatebingo.app.Updater;
import java.io.File;
import org.json.JSONObject;

public final class Bridge {
    final MainActivity a;
    File downloaded;
    Updater.Release found;

    Bridge(MainActivity mainActivity) {
        this.a = mainActivity;
    }

    @JavascriptInterface
    public String version() {
        return Version.NAME;
    }

    @JavascriptInterface
    public String device() {
        return Build.MANUFACTURER + " " + Build.MODEL;
    }

    @JavascriptInterface
    public void vibrate(String str) {
        try {
            Vibrator vibrator = (Vibrator) this.a.getSystemService("vibrator");
            if (vibrator != null && vibrator.hasVibrator()) {
                String[] split = str.split(",");
                long[] jArr = new long[split.length + 1];
                jArr[0] = 0;
                for (int i = 0; i < split.length; i++) {
                    jArr[i + 1] = Math.min(2000L, Math.max(0L, Long.parseLong(split[i].trim())));
                }
                if (jArr.length != 2) {
                    vibrator.vibrate(VibrationEffect.createWaveform(jArr, -1));
                } else {
                    vibrator.vibrate(VibrationEffect.createOneShot(Math.max(1L, jArr[1]), -1));
                }
            }
        } catch (Exception e) {
        }
    }

    @JavascriptInterface
    public void keepAwake(boolean z) {
        this.a.keepAwake(z);
    }

    @JavascriptInterface
    public void openUrl(String str) {
        try {
            Intent intent = new Intent("android.intent.action.VIEW", Uri.parse(str));
            intent.addFlags(268435456);
            this.a.startActivity(intent);
        } catch (Exception e) {
        }
    }

    @JavascriptInterface
    public void checkUpdate() {
        new Thread(new Runnable() {
            @Override
            public void run() {
                JSONObject jSONObject = new JSONObject();
                try {
                    Updater.Release fetchLatest = Updater.fetchLatest();
                    Bridge.this.found = fetchLatest;
                    jSONObject.put("ok", true);
                    jSONObject.put("current", Version.NAME);
                    jSONObject.put("latest", fetchLatest.version);
                    jSONObject.put("newer", Updater.newer(fetchLatest.version, Version.NAME));
                    jSONObject.put("notes", fetchLatest.notes);
                    jSONObject.put("size", fetchLatest.size);
                } catch (Exception e) {
                    try {
                        jSONObject.put("ok", false);
                        jSONObject.put("error", String.valueOf(e.getMessage()));
                    } catch (Exception e2) {
                    }
                }
                Bridge.this.a.js("window.onUpdateInfo && window.onUpdateInfo(" + jSONObject.toString() + ")");
            }
        }).start();
    }

    @JavascriptInterface
    public void installUpdate() {
        if (this.found != null) {
            if (!Updater.canInstall(this.a)) {
                this.a.runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        Updater.askInstallPermission(Bridge.this.a);
                    }
                });
                this.a.js("window.onUpdateProgress && window.onUpdateProgress({state:'permission'})");
            } else {
                new Thread(new Runnable() {
                    @Override
                    public void run() {
                        Updater.Listener listener = new Updater.Listener() {
                            @Override
                            public void status(String str) {
                                Bridge.this.a.js("window.onUpdateProgress && window.onUpdateProgress({state:'status',text:" + JSONObject.quote(str) + "})");
                            }

                            @Override
                            public void progress(int i) {
                                Bridge.this.a.js("window.onUpdateProgress && window.onUpdateProgress({state:'progress',pct:" + i + "})");
                            }

                            @Override
                            public void done(boolean z, String str) {
                                Bridge.this.a.js("window.onUpdateProgress && window.onUpdateProgress({state:'" + (z ? "done" : "error") + "',text:" + JSONObject.quote(str) + "})");
                            }
                        };
                        try {
                            Bridge.this.downloaded = Updater.download(Bridge.this.a, Bridge.this.found, listener);
                            listener.status("Installing...");
                            Updater.install(Bridge.this.a, Bridge.this.downloaded, listener);
                        } catch (Exception e) {
                            listener.done(false, String.valueOf(e.getMessage()));
                        }
                    }
                }).start();
            }
        }
    }
}
