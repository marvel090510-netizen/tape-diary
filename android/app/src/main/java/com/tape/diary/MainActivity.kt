package com.tape.diary

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat

/**
 * 테이프 다이어리 — WebView 껍데기.
 * web/ UI를 앱 자산(assets)에서 로드하고, NativePlayer 브리지로 MediaStore 음원 목록과
 * Media3 ExoPlayer 재생(PlaybackService)을 연결한다.
 */
class MainActivity : Activity() {

    private lateinit var webView: WebView
    private var pageLoaded = false
    private var pendingTracks = false

    private val audioPermission: String
        get() = if (Build.VERSION.SDK_INT >= 33) Manifest.permission.READ_MEDIA_AUDIO
        else Manifest.permission.READ_EXTERNAL_STORAGE

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = Color.parseColor("#2a180e")
        window.navigationBarColor = Color.parseColor("#22130b")

        webView = WebView(this)
        webView.setBackgroundColor(Color.parseColor("#2a180e"))
        setContentView(webView)

        val ws = webView.settings
        ws.javaScriptEnabled = true
        ws.domStorageEnabled = true
        ws.allowFileAccess = true
        ws.databaseEnabled = true
        ws.mediaPlaybackRequiresUserGesture = false
        ws.cacheMode = WebSettings.LOAD_DEFAULT

        JsBridge.emit = { js ->
            runOnUiThread {
                if (!isFinishing && !isDestroyed) webView.evaluateJavascript(js, null)
            }
        }

        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean = false
            override fun onPageFinished(view: WebView?, url: String?) {
                pageLoaded = true
                if (pendingTracks) {
                    pendingTracks = false
                    sendTracksToWeb()
                }
            }
        }

        webView.addJavascriptInterface(NativeBridge(this), "NativePlayer")
        webView.loadUrl("file:///android_asset/index.html")

        // 재생 서비스 준비 (포그라운드 액티비티에서 startService → Media3가 재생 시작 시 포그라운드로 전환)
        try {
            startService(Intent(this, PlaybackService::class.java))
        } catch (_: Exception) {
        }

        requestAudioPermissionIfNeeded()
    }

    private fun hasAudioPermission(): Boolean =
        ContextCompat.checkSelfPermission(this, audioPermission) == PackageManager.PERMISSION_GRANTED

    fun requestAudioPermissionIfNeeded() {
        val missing = ArrayList<String>()
        if (!hasAudioPermission()) {
            missing.add(audioPermission)
        }
        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            missing.add(Manifest.permission.POST_NOTIFICATIONS)
        }
        if (missing.isNotEmpty()) {
            try {
                ActivityCompat.requestPermissions(this, missing.toTypedArray(), REQ_PERMISSIONS)
            } catch (_: Exception) {
            }
        } else {
            sendTracksToWeb()
        }
    }

    override fun onRequestPermissionsResult(
        requestCode: Int,
        permissions: Array<out String>,
        grantResults: IntArray
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == REQ_PERMISSIONS) {
            sendTracksToWeb()
        }
    }

    fun sendTracksToWeb() {
        if (!pageLoaded) {
            pendingTracks = true
            return
        }
        if (!hasAudioPermission()) {
            JsBridge.sendTracks("[]")
            return
        }
        // 앨범아트 조회(썸네일·임베디드 이미지)가 들어가서 메인 스레드 밖에서 읽는다
        Thread {
            val json = TrackRepository.query(applicationContext)
            JsBridge.sendTracks(json)
        }.start()
    }

    override fun onResume() {
        super.onResume()
        if (pageLoaded && hasAudioPermission()) sendTracksToWeb()
    }

    override fun onDestroy() {
        JsBridge.emit = null
        super.onDestroy()
    }

    companion object {
        private const val REQ_PERMISSIONS = 7001
    }
}
