package com.tape.diary

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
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
 *
 * - onPause/onStop에서 재생·서비스를 멈추지 않는다(화면 꺼짐·백그라운드 재생 유지)
 * - onResume에서 현재 곡·재생 시간을 웹 UI와 다시 동기화한다
 * - POWER OFF의 exitApp(): 재생·Foreground Service를 정리하고 finishAndRemoveTask()
 * - 다른 앱에서 .tapediary 파일을 공유/열기(ACTION_SEND/ACTION_VIEW)하면 앱 내부 저장소로 가져와 선반에 꽂는다
 * - <input type=file>(음악·.lrc 추가)용 파일 선택기(WebChromeClient) 지원
 */
class MainActivity : Activity() {

    private lateinit var webView: WebView
    private var pageLoaded = false
    private var pendingTracks = false
    private var pendingTapeResult: String? = null
    private var pendingFileCallback: ValueCallback<Array<Uri>>? = null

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

        webView.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                try {
                    pendingFileCallback?.onReceiveValue(null)
                } catch (_: Exception) {
                }
                pendingFileCallback = filePathCallback
                return try {
                    val intent = Intent(Intent.ACTION_GET_CONTENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = "*/*"
                        putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                    }
                    @Suppress("DEPRECATION")
                    startActivityForResult(Intent.createChooser(intent, "파일 선택"), REQ_FILE_CHOOSER)
                    true
                } catch (_: Exception) {
                    pendingFileCallback = null
                    false
                }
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
                pendingTapeResult?.let { res ->
                    pendingTapeResult = null
                    JsBridge.sendExternalTape(res)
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
        handleTapeIntent(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleTapeIntent(intent)
    }

    /** 카톡·파일 앱에서 .tapediary를 공유(ACTION_SEND)하거나 열기(ACTION_VIEW)한 경우 */
    private fun handleTapeIntent(intent: Intent?) {
        if (intent == null) return
        val action = intent.action ?: return
        var uri: Uri? = null
        if (action == Intent.ACTION_VIEW) {
            uri = intent.data
        } else if (action == Intent.ACTION_SEND) {
            uri = if (Build.VERSION.SDK_INT >= 33) {
                intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
            } else {
                @Suppress("DEPRECATION")
                intent.getParcelableExtra(Intent.EXTRA_STREAM)
            }
        }
        if (uri == null) return
        Thread {
            try {
                val text = contentResolver.openInputStream(uri)?.use { it.readBytes().toString(Charsets.UTF_8) } ?: return@Thread
                if (!text.contains("tapediary.mixtape")) return@Thread
                val res = TrackRepository.importTape(applicationContext, text)
                if (res != "{}" && res.isNotEmpty()) {
                    if (pageLoaded) {
                        JsBridge.sendExternalTape(res)
                    } else {
                        pendingTapeResult = res
                    }
                }
            } catch (_: Exception) {
            }
        }.start()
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
            TrackRepository.invalidateCache()
            sendTracksToWeb()
        }
    }

    fun sendTracksToWeb() {
        if (!pageLoaded) {
            pendingTracks = true
            return
        }
        if (!hasAudioPermission()) {
            // 권한이 없어도 앱으로 가져온 테이프 곡은 보여 줄 수 있다
            JsBridge.sendTracks("[]")
            return
        }
        // 앨범아트 조회(썸네일·임베디드 이미지)가 들어가서 메인 스레드 밖에서 읽는다
        Thread {
            val json = try { TrackRepository.query(applicationContext) } catch (_: Exception) { "[]" }
            JsBridge.sendTracks(json)
        }.start()
    }

    @Deprecated("Activity 결과 처리")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == REQ_FILE_CHOOSER) {
            val cb = pendingFileCallback
            pendingFileCallback = null
            var uris: Array<Uri>? = null
            if (resultCode == RESULT_OK && data != null) {
                try {
                    val clip = data.clipData
                    uris = if (clip != null) {
                        Array(clip.itemCount) { i -> clip.getItemAt(i).uri }
                    } else {
                        data.data?.let { arrayOf(it) }
                    }
                } catch (_: Exception) {
                    uris = null
                }
            }
            try {
                cb?.onReceiveValue(uris)
            } catch (_: Exception) {
            }
        }
    }

    override fun onResume() {
        super.onResume()
        if (pageLoaded && hasAudioPermission()) sendTracksToWeb()
        if (pageLoaded) {
            // 백그라운드에 다녀온 뒤 현재 곡·재생 시간·상태를 웹 UI와 동기화
            webView.evaluateJavascript(
                "window.TapeNative && window.TapeNative.onAppResume && window.TapeNative.onAppResume()",
                null
            )
            PlaybackService.instance?.sendStateNow()
        }
    }

    override fun onPause() {
        // 화면이 꺼지거나 앱이 백그라운드로 가도 재생과 서비스는 그대로 계속한다
        super.onPause()
    }

    override fun onStop() {
        super.onStop()
    }

    /** POWER OFF → 재생·Foreground Service 정리 후 앱 종료 */
    fun exitApp() {
        try { PlaybackService.instance?.stopPlayback() } catch (_: Exception) {
        }
        try { stopService(Intent(this, PlaybackService::class.java)) } catch (_: Exception) {
        }
        try {
            if (Build.VERSION.SDK_INT >= 21) finishAndRemoveTask() else finish()
        } catch (_: Exception) {
            finish()
        }
    }

    override fun onDestroy() {
        try { pendingFileCallback?.onReceiveValue(null) } catch (_: Exception) {}
        pendingFileCallback = null
        JsBridge.emit = null
        super.onDestroy()
    }

    companion object {
        private const val REQ_PERMISSIONS = 7001
        private const val REQ_FILE_CHOOSER = 7002
    }
}
