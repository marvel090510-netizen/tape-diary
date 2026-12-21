package com.tape.diary

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.webkit.JavascriptInterface
import androidx.core.content.FileProvider
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/**
 * WebView의 window.NativePlayer 브리지.
 * JS ↔ Kotlin 사이의 재생 명령·상태 조회·테이프 공유/가져오기·앱 종료를 담당한다.
 */
class NativeBridge(private val activity: MainActivity) {

    private val main = Handler(Looper.getMainLooper())

    private fun onUi(block: () -> Unit) {
        if (Looper.myLooper() == Looper.getMainLooper()) block() else main.post(block)
    }

    private fun withService(promoteToForeground: Boolean = false, block: (PlaybackService) -> Unit) {
        onUi {
            val svc = PlaybackService.instance
            if (svc != null) {
                block(svc)
                return@onUi
            }
            if (promoteToForeground) activity.startPlaybackServiceForeground() else activity.startPlaybackService()
            // 서비스 onCreate가 끝날 때까지 짧게 재시도한다.
            val waiter = object : Runnable {
                private var tries = 0
                override fun run() {
                    val ready = PlaybackService.instance
                    if (ready != null) {
                        block(ready)
                    } else if (tries++ < 20) {
                        main.postDelayed(this, 60)
                    }
                }
            }
            main.postDelayed(waiter, 60)
        }
    }

    @JavascriptInterface
    fun requestPermission() {
        onUi { activity.requestAudioPermissionIfNeeded() }
    }

    /** SILVER/METAL 테마에 맞춰 상태바·내비게이션바 색과 아이콘 명암을 맞춘다 */
    @JavascriptInterface
    fun setTheme(theme: String) {
        onUi { activity.applySystemBars(theme) }
    }

    @JavascriptInterface
    fun listTracks(): String = try { TrackRepository.query(activity) } catch (_: Exception) { "[]" }

    @JavascriptInterface
    fun playTrack(id: String) {
        val trackId = id.toLongOrNull() ?: return
        withService(promoteToForeground = true) { it.playTrack(trackId) }
    }

    @JavascriptInterface
    fun playQueue(idsJson: String, startIndex: Int) {
        val ids = ArrayList<Long>()
        try {
            val arr = JSONArray(idsJson)
            for (i in 0 until arr.length()) {
                arr.optString(i).toLongOrNull()?.let { ids.add(it) }
            }
        } catch (_: Exception) {
            return
        }
        if (ids.isEmpty()) return
        withService(promoteToForeground = true) { it.playQueue(ids, startIndex) }
    }

    @JavascriptInterface
    fun pause() {
        withService { it.pausePlayback() }
    }

    @JavascriptInterface
    fun resume() {
        withService(promoteToForeground = true) { it.resumePlayback() }
    }

    @JavascriptInterface
    fun stop() {
        withService { it.stopPlayback() }
    }

    @JavascriptInterface
    fun seekTo(ms: Long) {
        withService { it.seekTo(ms) }
    }

    @JavascriptInterface
    fun getPosition(): Long = PlaybackService.instance?.position() ?: 0L

    @JavascriptInterface
    fun getDuration(): Long = PlaybackService.instance?.duration() ?: 0L

    @JavascriptInterface
    fun isPlaying(): Boolean = PlaybackService.instance?.isPlaying() == true

    /** 현재 재생 상태(곡 id·위치·길이·상태) — 포그라운드 복귀 시 동기화용 */
    @JavascriptInterface
    fun getState(): String = try { PlaybackService.instance?.stateJsonPublic() ?: "{}" } catch (_: Exception) { "{}" }

    /** 재생 중인 곡의 고해상도 앨범아트(data URL) 지연 조회 */
    @JavascriptInterface
    fun getArt(trackId: String): String = try {
        trackId.toLongOrNull()?.let { TrackRepository.artForTrack(activity, it) } ?: ""
    } catch (_: Exception) {
        ""
    }

    /** 내장 가사·같은 폴더 .lrc 조회 */
    @JavascriptInterface
    fun getLyrics(trackId: String): String = try {
        trackId.toLongOrNull()?.let { TrackRepository.lyricsForTrack(activity, it) } ?: ""
    } catch (_: Exception) {
        ""
    }

    @JavascriptInterface
    fun setVolume(v: Double) {
        val f = v.toFloat()
        withService { it.setVolume(f) }
    }

    @JavascriptInterface
    fun setPlaybackOptions(shuffle: Boolean, repeatOne: Boolean) {
        withService { it.setPlaybackOptions(shuffle, repeatOne) }
    }

    /** .tapediary 번들을 앱 내부 저장소에 저장하고 플레이리스트 정보를 돌려준다 */
    @JavascriptInterface
    fun importTape(json: String): String = try {
        TrackRepository.importTape(activity, json)
    } catch (_: Exception) {
        "{}"
    }

    /** 공유 스펙으로 .tapediary 파일을 만들고 FileProvider + ACTION_SEND 공유 시트를 띄운다 */
    @JavascriptInterface
    fun shareTape(specJson: String) {
        Thread {
            val built = try { TrackRepository.buildTapeBundleJson(activity.applicationContext, specJson) } catch (_: Exception) { null }
            if (built == null) {
                JsBridge.sendError("SHARE_FAILED")
                return@Thread
            }
            val (name, json) = built
            val dir = File(activity.filesDir, "exports").apply { mkdirs() }
            val fname = if (name.endsWith(".tapediary")) name else "$name.tapediary"
            val file = File(dir, fname)
            try {
                file.writeText(json, Charsets.UTF_8)
            } catch (_: Exception) {
                JsBridge.sendError("SHARE_FAILED")
                return@Thread
            }
            onUi {
                try {
                    val uri: Uri = FileProvider.getUriForFile(activity, activity.packageName + ".fileprovider", file)
                    val send = Intent(Intent.ACTION_SEND).apply {
                        type = "application/octet-stream"
                        putExtra(Intent.EXTRA_STREAM, uri)
                        putExtra(Intent.EXTRA_SUBJECT, name)
                        putExtra(Intent.EXTRA_TITLE, fname)
                        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    }
                    activity.startActivity(Intent.createChooser(send, "테이프 파일 공유"))
                } catch (_: Exception) {
                    JsBridge.sendError("SHARE_FAILED")
                }
            }
        }.start()
    }

    /**
     * .tapediary 번들을 기기의 다운로드(Downloads) 폴더에 파일로 바로 저장한다.
     * - Android 10(API 29) 이상: MediaStore.Downloads에 저장(같은 이름이 있으면 "제목 (1)"처럼 새 이름)
     * - Android 9 이하이거나 MediaStore 저장 실패: ACTION_CREATE_DOCUMENT 시스템 파일 저장 창으로 폴백
     * 결과는 window.TapeNative.onTapeSaved(json)으로 알린다.
     */
    @JavascriptInterface
    fun saveTape(specJson: String) {
        Thread {
            val built = try { TrackRepository.buildTapeBundleJson(activity.applicationContext, specJson) } catch (_: Exception) { null }
            if (built == null) {
                JsBridge.sendTapeSaved(tapeSavedResult(ok = false, error = "BUILD_FAILED"))
                return@Thread
            }
            val (name, json) = built
            val fname = if (name.endsWith(".tapediary")) name else "$name.tapediary"
            val savedName = if (Build.VERSION.SDK_INT >= 29) {
                try { TrackRepository.saveTapeToDownloads(activity.applicationContext, fname, json) } catch (_: Exception) { null }
            } else null
            if (savedName != null) {
                JsBridge.sendTapeSaved(tapeSavedResult(ok = true, fileName = savedName, location = "downloads"))
                return@Thread
            }
            // Android 9 이하이거나 MediaStore.Downloads 저장 실패 → 사용자가 폴더를 고르는 시스템 저장 창
            onUi { activity.startSaveTapeDocument(fname, json) }
        }.start()
    }

    private fun tapeSavedResult(
        ok: Boolean,
        fileName: String? = null,
        location: String? = null,
        cancelled: Boolean = false,
        error: String? = null
    ): String = try {
        JSONObject().apply {
            put("ok", ok)
            if (fileName != null) put("fileName", fileName)
            if (location != null) put("location", location)
            if (cancelled) put("cancelled", true)
            if (error != null) put("error", error)
        }.toString()
    } catch (_: Exception) { "{\"ok\":false}" }

    /** POWER OFF → 재생·서비스 정리 후 앱 종료 */
    @JavascriptInterface
    fun exitApp() {
        onUi { activity.exitApp() }
    }
}
