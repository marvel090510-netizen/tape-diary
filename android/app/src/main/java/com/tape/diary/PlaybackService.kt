package com.tape.diary

import android.app.PendingIntent
import android.content.ContentUris
import android.content.Intent
import android.os.Handler
import android.os.Looper
import android.provider.MediaStore
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.session.DefaultMediaNotificationProvider
import androidx.media3.session.MediaSession
import androidx.media3.session.MediaSessionService

/**
 * 백그라운드 재생 + 알림 컨트롤(MediaSessionService).
 * ExoPlayer로 MediaStore 음원을 재생하고, 레벨 분석 프로세서(LevelAudioProcessor)의 값을
 * JS VU 미터로 보낸다. 오디오 포커스와 이어폰 분리(becoming noisy)는 ExoPlayer가 처리한다.
 */
@UnstableApi
class PlaybackService : MediaSessionService() {

    private var player: ExoPlayer? = null
    private var mediaSession: MediaSession? = null
    private var levelProcessor: LevelAudioProcessor? = null
    private var currentTrackId: String = ""
    private var tickerRunning = false

    private val handler = Handler(Looper.getMainLooper())

    private val ticker = object : Runnable {
        override fun run() {
            val p = player
            if (p != null && p.isPlaying) {
                val lp = levelProcessor
                JsBridge.sendLevel(lp?.left ?: 0f, lp?.right ?: 0f)
                handler.postDelayed(this, 60)
            } else {
                tickerRunning = false
            }
        }
    }

    private val playerListener = object : Player.Listener {
        override fun onPlaybackStateChanged(playbackState: Int) {
            if (playbackState == Player.STATE_ENDED) {
                stopTicker()
                JsBridge.sendLevel(0f, 0f)
            }
            sendState()
        }

        override fun onMediaItemTransition(mediaItem: MediaItem?, reason: Int) {
            // 대기열에서 다음 곡으로 넘어가면 그 곡 id를 JS에 알려 덱·VFD도 따라오게 한다
            val id = mediaItem?.localConfiguration?.uri?.lastPathSegment
            if (!id.isNullOrEmpty()) {
                currentTrackId = id
                sendState()
            }
        }

        override fun onIsPlayingChanged(isPlaying: Boolean) {
            if (isPlaying) {
                startTicker()
            } else {
                stopTicker()
                JsBridge.sendLevel(0f, 0f)
            }
            sendState()
        }

        override fun onPlayerError(error: PlaybackException) {
            JsBridge.sendError(error.errorCodeName)
            sendState()
        }
    }

    override fun onCreate() {
        super.onCreate()
        instance = this

        val provider = DefaultMediaNotificationProvider.Builder(this).build()
        provider.setSmallIcon(R.drawable.ic_notification)
        setMediaNotificationProvider(provider)

        val processor = LevelAudioProcessor()
        levelProcessor = processor

        val attrs = AudioAttributes.Builder()
            .setUsage(C.USAGE_MEDIA)
            .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC)
            .build()

        val exo = ExoPlayer.Builder(this, LevelRenderersFactory(this, processor))
            .setAudioAttributes(attrs, /* handleAudioFocus = */ true)
            .setHandleAudioBecomingNoisy(true)
            .build()
        exo.addListener(playerListener)
        player = exo

        val activityIntent = Intent(this, MainActivity::class.java)
        val sessionActivity = PendingIntent.getActivity(
            this,
            0,
            activityIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        mediaSession = MediaSession.Builder(this, exo)
            .setId("tape_diary")
            .setSessionActivity(sessionActivity)
            .build()
    }

    override fun onGetSession(controllerInfo: MediaSession.ControllerInfo): MediaSession? = mediaSession

    override fun onTaskRemoved(rootIntent: Intent?) {
        val p = player
        if (p == null || !p.playWhenReady) {
            stopSelf()
        }
    }

    override fun onDestroy() {
        stopTicker()
        instance = null
        mediaSession?.release()
        mediaSession = null
        player?.release()
        player = null
        levelProcessor = null
        super.onDestroy()
    }

    private fun startTicker() {
        if (!tickerRunning) {
            tickerRunning = true
            handler.post(ticker)
        }
    }

    private fun stopTicker() {
        tickerRunning = false
        handler.removeCallbacks(ticker)
    }

    private fun statusOf(): String {
        val p = player ?: return "stopped"
        return when {
            p.isPlaying -> "playing"
            p.playbackState == Player.STATE_ENDED -> "ended"
            p.playbackState == Player.STATE_IDLE -> "stopped"
            p.playWhenReady -> "buffering"
            else -> "paused"
        }
    }

    private fun sendState() {
        JsBridge.sendState(statusOf(), position(), duration(), currentTrackId)
    }

    fun playTrack(id: Long) {
        val p = player ?: return
        currentTrackId = id.toString()
        val ids = TrackRepository.trackIds(this)
        val startIndex = ids.indexOf(id)
        if (startIndex >= 0 && ids.size > 1) {
            // 폰에 있는 음악 목록을 그대로 대기열로 쥼서 곡이 끝나면 다음 곡이 이어서 재생된다
            val items = ids.map { tid ->
                MediaItem.fromUri(ContentUris.withAppendedId(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, tid))
            }
            p.setMediaItems(items, startIndex, 0L)
        } else {
            val uri = ContentUris.withAppendedId(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, id)
            p.setMediaItem(MediaItem.fromUri(uri))
        }
        p.prepare()
        p.play()
        sendState()
    }

    fun pausePlayback() {
        player?.pause()
        sendState()
    }

    fun resumePlayback() {
        player?.play()
        sendState()
    }

    fun stopPlayback() {
        val p = player
        p?.stop()
        p?.clearMediaItems()
        currentTrackId = ""
        sendState()
    }

    fun seekTo(ms: Long) {
        val p = player ?: return
        p.seekTo(maxOf(0L, ms))
    }

    fun position(): Long = player?.currentPosition?.coerceAtLeast(0L) ?: 0L

    fun duration(): Long {
        val d = player?.duration ?: 0L
        return if (d == C.TIME_UNSET || d < 0) 0L else d
    }

    fun isPlaying(): Boolean = player?.isPlaying == true

    companion object {
        @Volatile
        var instance: PlaybackService? = null
            private set
    }
}
