package com.vivek.voiceledger;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getBridge().getWebView().addJavascriptInterface(new AppSettingsBridge(this), "BvlNative");
    }

    private static class AppSettingsBridge {
        private final Activity activity;

        AppSettingsBridge(Activity activity) {
            this.activity = activity;
        }

        @JavascriptInterface
        public void openAppSettings() {
            activity.runOnUiThread(() -> {
                Intent intent = new Intent(
                    Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    Uri.parse("package:" + activity.getPackageName())
                );
                activity.startActivity(intent);
            });
        }
    }
}
