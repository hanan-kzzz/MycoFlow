package com.nutrikapz.businessmanager;

import android.app.Activity;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Color;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.Scope;
import java.util.Arrays;
import java.util.List;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    private ActivityResultLauncher<IntentSenderRequest> googleAuthLauncher;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(InvoiceSharePlugin.class);
        googleAuthLauncher = registerForActivityResult(
            new ActivityResultContracts.StartIntentSenderForResult(),
            activityResult -> {
                if (activityResult.getResultCode() == Activity.RESULT_OK && activityResult.getData() != null) {
                    try {
                        AuthorizationResult result = Identity.getAuthorizationClient(this)
                            .getAuthorizationResultFromIntent(activityResult.getData());
                        String token = result.getAccessToken();
                        if (token != null && !token.isEmpty()) {
                            deliverGoogleAuthResult(token, null);
                        } else {
                            deliverGoogleAuthResult(null, "No access token returned by Google.");
                        }
                    } catch (ApiException e) {
                        deliverGoogleAuthResult(null, "Google authorization failed (" + e.getStatusCode() + ").");
                    } catch (Exception e) {
                        deliverGoogleAuthResult(null, e.getMessage() != null ? e.getMessage() : "Google authorization failed.");
                    }
                } else {
                    deliverGoogleAuthResult(null, "Google authorization was cancelled.");
                }
            }
        );

        super.onCreate(savedInstanceState);
        int nightFlags = getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        applySystemBars(nightFlags == Configuration.UI_MODE_NIGHT_YES);

        if (getBridge() != null && getBridge().getWebView() != null) {
            WebView webView = getBridge().getWebView();
            webView.addJavascriptInterface(new Object() {
                @JavascriptInterface
                public void setDark(final boolean isDark) {
                    runOnUiThread(() -> applySystemBars(isDark));
                }
            }, "NKAndroidTheme");

            webView.addJavascriptInterface(new Object() {
                @JavascriptInterface
                public void authorize(final boolean interactive) {
                    runOnUiThread(() -> startNativeGoogleAuth(interactive));
                }
            }, "NKAndroidGoogleAuth");
        }
    }

    private void startNativeGoogleAuth(boolean interactive) {
        try {
            List<Scope> scopes = Arrays.asList(
                new Scope("https://www.googleapis.com/auth/drive.appdata"),
                new Scope("https://www.googleapis.com/auth/userinfo.email"),
                new Scope("https://www.googleapis.com/auth/userinfo.profile")
            );
            AuthorizationRequest request = AuthorizationRequest.builder()
                .setRequestedScopes(scopes)
                .build();

            Identity.getAuthorizationClient(this)
                .authorize(request)
                .addOnSuccessListener(result -> {
                    if (result.hasResolution()) {
                        if (!interactive) {
                            deliverGoogleAuthResult(null, "Interactive authorization required.");
                            return;
                        }
                        try {
                            IntentSenderRequest intentSenderRequest = new IntentSenderRequest.Builder(
                                result.getPendingIntent().getIntentSender()
                            ).build();
                            googleAuthLauncher.launch(intentSenderRequest);
                        } catch (Exception e) {
                            deliverGoogleAuthResult(null, e.getMessage() != null ? e.getMessage() : "Could not open Google sign-in.");
                        }
                    } else {
                        String token = result.getAccessToken();
                        if (token != null && !token.isEmpty()) {
                            deliverGoogleAuthResult(token, null);
                        } else {
                            deliverGoogleAuthResult(null, "No access token returned by Google.");
                        }
                    }
                })
                .addOnFailureListener(e -> {
                    String msg = e.getMessage() != null ? e.getMessage() : "Google sign-in failed.";
                    deliverGoogleAuthResult(null, msg);
                });
        } catch (Exception e) {
            deliverGoogleAuthResult(null, e.getMessage() != null ? e.getMessage() : "Google sign-in error.");
        }
    }

    private void deliverGoogleAuthResult(String token, String error) {
        if (getBridge() == null || getBridge().getWebView() == null) return;
        final String js = "window.__nkOnAndroidGoogleAuth && window.__nkOnAndroidGoogleAuth("
            + (token != null ? JSONObject.quote(token) : "null") + ", "
            + (error != null ? JSONObject.quote(error) : "null") + ");";
        runOnUiThread(() -> getBridge().getWebView().evaluateJavascript(js, null));
    }

    private void applySystemBars(boolean isDark) {
        int bgColor = Color.parseColor(isDark ? "#141414" : "#FAF9F7");
        getWindow().setStatusBarColor(bgColor);
        getWindow().setNavigationBarColor(bgColor);
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        if (controller != null) {
            controller.setAppearanceLightStatusBars(!isDark);
            controller.setAppearanceLightNavigationBars(!isDark);
        }
    }
}
