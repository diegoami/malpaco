package io.github.diegoami.malpaco

import android.content.Context
import android.os.Bundle
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.activity.OnBackPressedCallback
import androidx.activity.enableEdgeToEdge
import org.json.JSONObject

class MainActivity : TauriActivity() {
  @Volatile private var active = true
  private var gameView: WebView? = null
  private var backPending = false
  private val lifecyclePreferences by lazy { getSharedPreferences("malpaco_lifecycle", MODE_PRIVATE) }
  // One fixed snapshot store; no path, file name or arbitrary command crosses the bridge.
  private val snapshots by lazy { NativeSnapshotStore(applicationContext) }

  /** A tiny app-private lifecycle bridge; game data is handled separately. */
  inner class GameLifecycle {
    @JavascriptInterface fun isActive(): Boolean = active
    @JavascriptInterface fun requiresResume(): Boolean = lifecyclePreferences.getBoolean("resume_required", false)
    @JavascriptInterface fun acknowledgeResume(): Boolean =
      active && lifecyclePreferences.edit().putBoolean("resume_required", false).commit()
  }

  /** T198: one opaque namespace snapshot for the game's localStorage-shaped records. */
  inner class GameStorage {
    @JavascriptInterface fun read(): String {
      val result = snapshots.read()
      return JSONObject().apply {
        when (result) {
          is NativeSnapshotStore.Read.Snapshot -> {
            put("status", "ok")
            put("recovered", result.recovered)
            put("snapshot", result.json)
          }
          NativeSnapshotStore.Read.Missing -> put("status", "missing")
          is NativeSnapshotStore.Read.Failed -> {
            put("status", "failed")
            put("error", result.error.name)
          }
        }
      }.toString()
    }

    @JavascriptInterface fun write(snapshot: String): String {
      return JSONObject().apply {
        when (val result = snapshots.write(snapshot)) {
          NativeSnapshotStore.Write.Saved -> put("ok", true)
          is NativeSnapshotStore.Write.Failed -> {
            put("ok", false)
            put("error", result.error.name)
          }
        }
      }.toString()
    }
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)

  }

  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    gameView = webView
    webView.addJavascriptInterface(GameLifecycle(), "MalpacoHost")
    webView.addJavascriptInterface(GameStorage(), "MalpacoStorage")
    // Core plugins install their default Back callback during startup. Register
    // the game policy with the created WebView so it owns the top of the stack.
    onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
      override fun handleOnBackPressed() {
        if (backPending) return
        val view = gameView
        if (view == null) { moveTaskToBack(true); return }
        backPending = true
        view.evaluateJavascript(
          "!window.dispatchEvent(new Event('malpaco:native-back', {cancelable:true}))"
        ) { handled ->
          backPending = false
          if (handled != "true") moveTaskToBack(true)
        }
      }
    })
  }

  override fun onPause() {
    active = false
    // Keep the resume requirement even if the renderer is later recreated.
    lifecyclePreferences.edit().putBoolean("resume_required", true).commit()
    gameView?.evaluateJavascript("window.dispatchEvent(new Event('malpaco:native-background'))", null)
    super.onPause()
  }

  override fun onResume() {
    active = true
    super.onResume()
    gameView?.evaluateJavascript("window.dispatchEvent(new Event('malpaco:native-foreground'))", null)
  }

  override fun onDestroy() {
    active = false
    gameView?.removeJavascriptInterface("MalpacoHost")
    gameView?.removeJavascriptInterface("MalpacoStorage")
    gameView = null
    super.onDestroy()
  }
}
