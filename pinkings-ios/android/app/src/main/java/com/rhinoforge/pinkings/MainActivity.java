package com.rhinoforge.pinkings;

import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.view.WindowManager;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

/**
 * The Android shell around the web game. It does four things the game cannot do
 * for itself: fills the whole screen, hands the Back button to the game, quiets
 * the sound when the app is not on screen, and nothing else.
 *
 * The game's side of this is android-web/android.js.
 */
public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        // Draw under the camera cutout. The game keeps its buttons clear of it
        // with CSS safe-area insets.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }
        hideSystemBars();

        // Back closes whatever is open in the game. Only the title screen leaves
        // the app, and it leaves it running in the background like Home does.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView web = getBridge() != null ? getBridge().getWebView() : null;
                if (web == null) { moveTaskToBack(true); return; }
                web.evaluateJavascript(
                    "(function(){try{return window.PinKingsAndroid?window.PinKingsAndroid.back():'exit'}catch(e){return 'exit'}})()",
                    (result) -> {
                        Log.d("PinKings", "back -> " + result);
                        if (result != null && result.contains("exit")) moveTaskToBack(true);
                    }
                );
            }
        });
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemBars();
    }

    @Override
    public void onPause() {
        super.onPause();
        tellGame("pause");
    }

    @Override
    public void onResume() {
        super.onResume();
        tellGame("resume");
    }

    private void tellGame(String what) {
        WebView web = getBridge() != null ? getBridge().getWebView() : null;
        if (web != null) web.evaluateJavascript("window.PinKingsAndroid&&window.PinKingsAndroid." + what + "()", null);
    }

    // Full screen, as on iPhone. A swipe from the edge shows the bars for a moment.
    private void hideSystemBars() {
        WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        bars.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        bars.hide(WindowInsetsCompat.Type.systemBars());
    }
}
