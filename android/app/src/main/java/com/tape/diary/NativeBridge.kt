package com.tape.diary

import android.content.Intent
import android.os.Handler
import android.os.Looper
import android.webkit.JavascriptInterface

/**
 * WebView의 window.NativePlayer 브리지.
 * JS ↔ Kotlin 사이의 재생 명령·상태 조회를 담당한다. (자세한 계약은 README 참고)
 */
class NativeBridge(private val activity: MainActivity) {

    private val main = Handler(Looper.getMainLooper())

    private fun onUi(block: () -> Unit) {
        if (Looper.myLooper() == Looper.getMainLooper()) block() else main.post(block)
    }

    private fun withService(block: (PlaybackService) -> Unit) {
        onUi {
            val svc = PlaybackService.instance
            if (svc != null) {
                block(svc)
            } else {
                try {
                    activity.startService(Intent(activity, PlaybackService::class.java))
                } catch (_: Exception) {
                }
                main.postDelayed({ PlaybackService.instance?.let(block) }, 180)
            }
        }
    }

    @JavascriptInterface
    fun requestPermission() {
        onUi { activity.requestAudioPermissionIfNeeded() }
    }

    @JavascriptInterface
    fun listTracks(): String = TrackRepository.query(activity)

    @JavascriptInterface
    fun playTrack(id: String) {
        val trackId = id.toLongOrNull() ?: return
        withService { it.playTrack(trackId) }
    }

    @JavascriptInterface
    fun pause() {
        withService { it.pausePlayback() }
    }

    @JavascriptInterface
    fun resume() {
        withService { it.resumePlayback() }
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
}
