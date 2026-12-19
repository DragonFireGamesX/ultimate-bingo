package com.ultimatebingo.app;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

public class MainActivity extends Activity {
    static final String HOST = "appassets.androidplatform.net";
    static final int PICK_IMAGE = 41;
    ValueCallback<Uri[]> pendingPick;
    WebView web;

    @Override
    protected void onCreate(Bundle bundle) {
        super.onCreate(bundle);
        Window window = getWindow();
        window.setStatusBarColor(Color.parseColor("#2a0a4a"));
        window.setNavigationBarColor(Color.parseColor("#2a0a4a"));
        this.web = new WebView(this);
        this.web.setBackgroundColor(Color.parseColor("#2a0a4a"));
        WebSettings settings = this.web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setTextZoom(100);
        settings.setCacheMode(2);
        this.web.setOverScrollMode(2);
        this.web.setVerticalScrollBarEnabled(false);
        this.web.setHorizontalScrollBarEnabled(false);
        this.web.addJavascriptInterface(new Bridge(this), "Native");
        this.web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView webView, WebResourceRequest webResourceRequest) {
                Uri url = webResourceRequest.getUrl();
                if (!MainActivity.HOST.equals(url.getHost())) {
                    return null;
                }
                String path = url.getPath();
                String str = (path == null || path.equals("/") || path.isEmpty()) ? "/index.html" : path;
                try {
                    return new WebResourceResponse(MainActivity.mime(str), (MainActivity.mime(str).startsWith("text") || str.endsWith(".js")) ? "utf-8" : null, MainActivity.this.getAssets().open("www" + str));
                } catch (Exception e) {
                    return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", null, null);
                }
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView webView, WebResourceRequest webResourceRequest) {
                Uri url = webResourceRequest.getUrl();
                if (MainActivity.HOST.equals(url.getHost())) {
                    return false;
                }
                try {
                    MainActivity.this.startActivity(new Intent("android.intent.action.VIEW", url));
                } catch (Exception e) {
                }
                return true;
            }
        });
        this.web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView webView, ValueCallback<Uri[]> valueCallback, WebChromeClient.FileChooserParams fileChooserParams) {
                if (MainActivity.this.pendingPick != null) {
                    MainActivity.this.pendingPick.onReceiveValue(null);
                }
                MainActivity.this.pendingPick = valueCallback;
                Intent intent = new Intent("android.intent.action.GET_CONTENT");
                intent.addCategory("android.intent.category.OPENABLE");
                intent.setType("image/*");
                try {
                    MainActivity.this.startActivityForResult(Intent.createChooser(intent, "Choose a profile picture"), MainActivity.PICK_IMAGE);
                    return true;
                } catch (Exception e) {
                    MainActivity.this.pendingPick = null;
                    return false;
                }
            }
        });
        setContentView(this.web);
        hideBars();
        this.web.loadUrl("https://appassets.androidplatform.net/index.html");
    }

    static String mime(String str) {
        String lowerCase = str.toLowerCase();
        return lowerCase.endsWith(".html") ? "text/html" : lowerCase.endsWith(".js") ? "application/javascript" : lowerCase.endsWith(".css") ? "text/css" : lowerCase.endsWith(".png") ? "image/png" : (lowerCase.endsWith(".jpg") || lowerCase.endsWith(".jpeg")) ? "image/jpeg" : lowerCase.endsWith(".svg") ? "image/svg+xml" : lowerCase.endsWith(".ogg") ? "audio/ogg" : lowerCase.endsWith(".mp3") ? "audio/mpeg" : lowerCase.endsWith(".json") ? "application/json" : lowerCase.endsWith(".woff2") ? "font/woff2" : "application/octet-stream";
    }

    void hideBars() {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController insetsController = getWindow().getInsetsController();
            if (insetsController != null) {
                insetsController.hide(WindowInsets.Type.navigationBars());
                insetsController.setSystemBarsBehavior(2);
                return;
            }
            return;
        }
        getWindow().getDecorView().setSystemUiVisibility(4098);
    }

    @Override
    protected void onActivityResult(int i, int i2, Intent intent) {
        super.onActivityResult(i, i2, intent);
        if (i == PICK_IMAGE && this.pendingPick != null) {
            this.pendingPick.onReceiveValue((i2 != -1 || intent == null || intent.getData() == null) ? null : new Uri[]{intent.getData()});
            this.pendingPick = null;
        }
    }

    @Override
    public void onBackPressed() {
        this.web.evaluateJavascript("(window.onBack && window.onBack()) ? 'y' : 'n'", new ValueCallback<String>() {
            @Override
            public void onReceiveValue(String str) {
                if (str == null || !str.contains("y")) {
                    MainActivity.super.onBackPressed();
                }
            }
        });
    }

    void js(final String str) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (MainActivity.this.web != null) {
                    MainActivity.this.web.evaluateJavascript(str, null);
                }
            }
        });
    }

    void keepAwake(final boolean z) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (!z) {
                    MainActivity.this.getWindow().clearFlags(128);
                } else {
                    MainActivity.this.getWindow().addFlags(128);
                }
            }
        });
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (this.web != null) {
            this.web.evaluateJavascript("window.onAppPause && window.onAppPause()", null);
            this.web.onPause();
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        hideBars();
        if (this.web != null) {
            this.web.onResume();
            this.web.evaluateJavascript("window.onAppResume && window.onAppResume()", null);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean z) {
        super.onWindowFocusChanged(z);
        if (z) {
            hideBars();
        }
    }
}
