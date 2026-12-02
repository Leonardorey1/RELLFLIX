package com.reelflix.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Insets;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.text.TextUtils;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

/**
 * REELFLIX: muestra la web de la app y abre las plataformas (Tubi, Pluto TV,
 * ViX, YouTube…) en un visor DENTRO de la app, con una barra para volver.
 * Todo el contenido vive en internet: actualizar la web actualiza la app.
 */
public class MainActivity extends Activity {

    private static final String APP_URL = BuildConfig.APP_URL;
    private static final int BG = Color.parseColor("#040a17");
    private static final int INK = Color.parseColor("#eef4ff");
    private static final int SKY = Color.parseColor("#4da3ff");

    private FrameLayout root;
    private WebView web;          // la app REELFLIX
    private LinearLayout viewer;  // visor de plataformas
    private WebView browser;
    private TextView viewerTitle;
    private ProgressBar viewerProgress;
    private View fullscreenView;
    private WebChromeClient.CustomViewCallback fullscreenCallback;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        root = new FrameLayout(this);
        root.setBackgroundColor(BG);
        setContentView(root);

        // ---- WebView principal (REELFLIX) ----
        web = new WebView(this);
        web.setBackgroundColor(BG);
        setupWebView(web);
        // Marca para que la web sepa que corre dentro de la app.
        web.getSettings().setUserAgentString(web.getSettings().getUserAgentString() + " ReelflixApp/2");
        root.addView(web, match());

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                if (!req.isForMainFrame()) return false;
                Uri uri = req.getUrl();
                if (isOwnSite(uri)) return false;
                String scheme = uri.getScheme() == null ? "" : uri.getScheme();
                if (scheme.equals("http") || scheme.equals("https")) {
                    openViewer(uri.toString());
                } else {
                    openOutside(uri);
                }
                return true;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
                if (req.isForMainFrame()) {
                    view.loadDataWithBaseURL(null, OFFLINE_PAGE, "text/html", "utf-8", null);
                }
            }
        });

        // ---- Visor de plataformas ----
        buildViewer();

        // Android 15+ dibuja bajo las barras del sistema: dejamos espacio para ellas.
        if (Build.VERSION.SDK_INT >= 30) {
            root.setOnApplyWindowInsetsListener((v, insets) -> {
                if (fullscreenView == null) {
                    Insets i = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                    v.setPadding(i.left, i.top, i.right, i.bottom);
                } else {
                    v.setPadding(0, 0, 0, 0);
                }
                return WindowInsets.CONSUMED;
            });
        }

        if (savedInstanceState != null) {
            web.restoreState(savedInstanceState);
        } else {
            web.loadUrl(APP_URL);
        }
    }

    private static FrameLayout.LayoutParams match() {
        return new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
    }

    private int dp(int v) {
        return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics());
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void setupWebView(WebView w) {
        WebSettings s = w.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setSupportMultipleWindows(false); // los enlaces "nueva pestaña" se quedan aquí
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(w, true);
        w.setWebChromeClient(chrome);
    }

    private void buildViewer() {
        viewer = new LinearLayout(this);
        viewer.setOrientation(LinearLayout.VERTICAL);
        viewer.setBackgroundColor(BG);
        viewer.setVisibility(View.GONE);

        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setBackgroundColor(BG);
        bar.setPadding(dp(4), 0, dp(12), 0);

        TextView back = new TextView(this);
        back.setText("✕");
        back.setTextColor(INK);
        back.setTextSize(TypedValue.COMPLEX_UNIT_SP, 22);
        back.setGravity(Gravity.CENTER);
        back.setContentDescription("Volver a REELFLIX");
        back.setOnClickListener(v -> closeViewer());
        bar.addView(back, new LinearLayout.LayoutParams(dp(52), dp(52)));

        TextView brand = new TextView(this);
        brand.setText("REELFLIX");
        brand.setTextColor(SKY);
        brand.setTypeface(Typeface.DEFAULT_BOLD);
        brand.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
        brand.setOnClickListener(v -> closeViewer());
        bar.addView(brand);

        viewerTitle = new TextView(this);
        viewerTitle.setTextColor(Color.parseColor("#9fb3d9"));
        viewerTitle.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        viewerTitle.setSingleLine(true);
        viewerTitle.setEllipsize(TextUtils.TruncateAt.END);
        viewerTitle.setPadding(dp(10), 0, 0, 0);
        bar.addView(viewerTitle, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

        viewer.addView(bar, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(52)));

        viewerProgress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        viewerProgress.setMax(100);
        viewerProgress.setProgressTintList(android.content.res.ColorStateList.valueOf(SKY));
        viewer.addView(viewerProgress, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(3)));

        browser = new WebView(this);
        browser.setBackgroundColor(Color.BLACK);
        setupWebView(browser);
        // Sin la marca "wv" algunas plataformas funcionan mejor (se ven como Chrome).
        browser.getSettings().setUserAgentString(browser.getSettings().getUserAgentString().replace("; wv", ""));
        browser.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri uri = req.getUrl();
                String scheme = uri.getScheme() == null ? "" : uri.getScheme();
                if (scheme.equals("http") || scheme.equals("https")) {
                    if (req.isForMainFrame() && isOwnSite(uri)) { closeViewer(); return true; }
                    return false;               // todo se queda dentro del visor
                }
                return true;                    // ignora intentos de abrir otras apps
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                Uri u = Uri.parse(url);
                viewerTitle.setText(u.getHost() == null ? "" : u.getHost().replaceFirst("^www\\.", ""));
            }
        });
        viewer.addView(browser, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

        root.addView(viewer, match());
    }

    private void openViewer(String url) {
        viewerTitle.setText(Uri.parse(url).getHost());
        viewer.setVisibility(View.VISIBLE);
        web.onPause();
        browser.onResume();
        browser.loadUrl(url);
    }

    private void closeViewer() {
        if (viewer.getVisibility() != View.VISIBLE) return;
        exitFullscreen();
        browser.stopLoading();
        browser.loadUrl("about:blank");
        browser.clearHistory();
        viewer.setVisibility(View.GONE);
        web.onResume();
    }

    private final WebChromeClient chrome = new WebChromeClient() {
        // Pantalla completa para los videos.
        @Override
        public void onShowCustomView(View view, CustomViewCallback callback) {
            if (fullscreenView != null) { callback.onCustomViewHidden(); return; }
            fullscreenView = view;
            fullscreenCallback = callback;
            root.setPadding(0, 0, 0, 0);
            root.addView(view, match());
            getWindow().getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
        }

        @Override
        public void onHideCustomView() {
            exitFullscreen();
        }

        // Permite el contenido protegido (DRM) que usan algunas plataformas.
        @Override
        public void onPermissionRequest(PermissionRequest request) {
            for (String r : request.getResources()) {
                if (PermissionRequest.RESOURCE_PROTECTED_MEDIA_ID.equals(r)) {
                    request.grant(new String[]{PermissionRequest.RESOURCE_PROTECTED_MEDIA_ID});
                    return;
                }
            }
            request.deny();
        }

        @Override
        public void onProgressChanged(WebView view, int progress) {
            if (view == browser) {
                viewerProgress.setProgress(progress);
                viewerProgress.setVisibility(progress >= 100 ? View.INVISIBLE : View.VISIBLE);
            }
        }
    };

    private boolean isOwnSite(Uri uri) {
        Uri base = Uri.parse(APP_URL);
        String host = uri.getHost();
        String path = uri.getPath() == null ? "/" : uri.getPath();
        String basePath = base.getPath() == null ? "/" : base.getPath();
        return host != null && host.equalsIgnoreCase(base.getHost())
                && path.toLowerCase().startsWith(basePath.toLowerCase());
    }

    private void openOutside(Uri uri) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri));
        } catch (ActivityNotFoundException ignored) {
            // No hay app para abrir este enlace.
        }
    }

    private void exitFullscreen() {
        if (fullscreenView == null) return;
        root.removeView(fullscreenView);
        fullscreenView = null;
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_VISIBLE);
        root.requestApplyInsets();
        if (fullscreenCallback != null) fullscreenCallback.onCustomViewHidden();
        fullscreenCallback = null;
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (fullscreenView != null) {
            exitFullscreen();
        } else if (viewer.getVisibility() == View.VISIBLE) {
            if (browser.canGoBack()) browser.goBack(); else closeViewer();
        } else if (web.canGoBack()) {
            web.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onPause() {
        super.onPause();
        web.onPause();
        browser.onPause();
        CookieManager.getInstance().flush();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (viewer.getVisibility() == View.VISIBLE) browser.onResume(); else web.onResume();
    }

    private static final String OFFLINE_PAGE =
            "<!DOCTYPE html><html><head><meta name='viewport' content='width=device-width,initial-scale=1'>"
            + "<style>body{margin:0;height:100vh;display:grid;place-items:center;background:#040a17;color:#eef4ff;"
            + "font:16px system-ui,sans-serif;text-align:center;padding:24px;box-sizing:border-box}"
            + "a{display:inline-block;margin-top:16px;background:#1f6bff;color:#fff;padding:12px 20px;"
            + "border-radius:12px;text-decoration:none}</style></head><body><div>"
            + "<h2>Sin conexión</h2><p>REELFLIX necesita internet para mostrar las series.</p>"
            + "<a href='" + APP_URL + "'>Reintentar</a></div></body></html>";
}
