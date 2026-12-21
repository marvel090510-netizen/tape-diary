package com.tape.diary

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.media.AudioManager
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.util.Log
import androidx.core.content.ContextCompat
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.DefaultLoadControl
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.session.DefaultMediaNotificationProvider
import androidx.media3.session.MediaSession
import androidx.media3.session.MediaSessionService
import org.json.JSONObject

/**
 * 백그라운드 재생 + 잠금화면·알림 컨트롤(MediaSessionService).
 * ExoPlayer로 MediaStore/가져온 테이프 음원을 재생하고,
 * - 앱이 포그라운드일 때만 60ms마다 레벨(VU) + 약 240ms마다 재생 상태(position·곡)를 JS로 보낸다
 *   (화면이 꺼진 백그라운드에서는 곡 전환·상태 변경 시에만 최소한으로 동기화한다)
 * - 알림/잠금화면에 이전·다음·재생/일시정지·앨범아트를 띄운다(MediaMetadata.artworkUri)
 * - 이어폰/블루투스가 끊기면(ACTION_AUDIO_BECOMING_NOISY) 즉시 일시정지한다
 * - 화면이 꺼져도 CPU가 잠들지 않도록 wake mode + PARTIAL_WAKE_LOCK을 유지한다
 * - 일시적인 오디오 라우팅/디코더 오류는 같은 위치에서 재시도하고, 반복 실패 시 다음 곡으로 넘어간다
 */
@UnstableApi
class PlaybackService : MediaSessionService() {

    private var player: ExoPlayer? = null
    private var mediaSession: MediaSession? = null
    private var levelProcessor: LevelAudioProcessor? = null
    private var currentTrackId: String = ""
    private var tickerRunning = false
    private var tickCount = 0
    private var shuffleMode = false
    private var repeatOne = false
    private var wakeLock: PowerManager.WakeLock? = null

    @Volatile
    private var appForeground = true

    private var errorStreak = 0
    private var retryAttempt = 0
    private var retryPending = false
    private var recoveryRunnable: Runnable? = null
    private var stableRunnable: Runnable? = null

    private val handler = Handler(Looper.getMainLooper())

    private val ticker = object : Runnable {
        override fun run() {
            val p = player
            if (p != null && p.isPlaying && appForeground) {
                val lp = levelProcessor
                JsBridge.sendLevel(lp?.left ?: 0f, lp?.right ?: 0f)
                // 주기적으로 재생 상태(position 포함)를 웹 UI로 보내 VFD 시간이 이어서 흐르게 한다
                tickCount++
                if (tickCount % 4 == 0) sendState()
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
                releaseWakeLock()
                JsBridge.sendLevel(0f, 0f)
            }
            sendState()
        }

        override fun onMediaItemTransition(mediaItem: MediaItem?, reason: Int) {
            // 대기열에서 다음 곡으로 넘어가면 그 곡 id를 JS에 알려 덱·VFD도 따라오게 한다
            retryAttempt = 0
            val id = mediaItem?.mediaId
            if (!id.isNullOrEmpty()) {
                currentTrackId = id
                sendState()
            }
        }

        override fun onIsPlayingChanged(isPlaying: Boolean) {
            if (isPlaying) {
                scheduleStableReset()
                startTicker()
                acquireWakeLock()
            } else {
                cancelStableReset()
                stopTicker()
                releaseWakeLock()
                JsBridge.sendLevel(0f, 0f)
            }
            sendState()
        }

        override fun onPlayerError(error: PlaybackException) {
            Log.w(TAG, "player error ${error.errorCodeName}: ${error.message}", error)
            stopTicker()
            releaseWakeLock()
            JsBridge.sendLevel(0f, 0f)
            scheduleRecovery(error)
            sendState()
        }
    }

    // 이어폰·블루투스 연결 해제 → 즉시 자동 일시정지
    private val noisyReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            if (intent?.action == AudioManager.ACTION_AUDIO_BECOMING_NOISY) {
                try {
                    player?.pause()
                    stopTicker()
                    JsBridge.sendLevel(0f, 0f)
                    sendState()
                } catch (e: Exception) {
                    Log.w("TapeDiary", "becoming noisy pause failed", e)
                }
            }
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

        // 로컬 고용량 음원도 Bluetooth A2DP 버퍼가 마르지 않도록 넉넉히 미리 읽는다
        val loadControl = DefaultLoadControl.Builder()
            .setBufferDurationsMs(15_000, 50_000, 1_500, 3_000)
            .build()

        val exo = ExoPlayer.Builder(this, LevelRenderersFactory(this, processor))
            .setAudioAttributes(attrs, /* handleAudioFocus = */ true)
            .setHandleAudioBecomingNoisy(true)
            .setLoadControl(loadControl)
            .build()
        try {
            // 화면이 꺼져도 재생이 끊기지 않도록
            exo.setWakeMode(C.WAKE_MODE_LOCAL)
        } catch (_: Exception) {
        }
        exo.repeatMode = Player.REPEAT_MODE_ALL
        exo.addListener(playerListener)
        player = exo

        val activityIntent = Intent(this, MainActivity::class.java).apply {
            addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        }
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

        try {
            ContextCompat.registerReceiver(
                this,
                noisyReceiver,
                IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY),
                ContextCompat.RECEIVER_NOT_EXPORTED
            )
        } catch (_: Exception) {
        }
    }

    override fun onGetSession(controllerInfo: MediaSession.ControllerInfo): MediaSession? = mediaSession

    override fun onTaskRemoved(rootIntent: Intent?) {
        val p = player
        if (p == null || !p.playWhenReady) {
            stopSelf()
        }
    }

    override fun onDestroy() {
        cancelRecovery()
        stopTicker()
        releaseWakeLock()
        instance = null
        try { unregisterReceiver(noisyReceiver) } catch (_: Exception) {}
        mediaSession?.release()
        mediaSession = null
        player?.release()
        player = null
        levelProcessor = null
        super.onDestroy()
    }

    /** MainActivity의 onStart/onStop에 맞춰 VU/틱 전송을 포그라운드에서만 돌린다 */
    fun setAppForeground(foreground: Boolean) {
        if (appForeground == foreground) return
        appForeground = foreground
        if (foreground) {
            if (player?.isPlaying == true) {
                startTicker()
                acquireWakeLock()
            }
            sendState()
        } else {
            stopTicker()
        }
    }

    private fun startTicker() {
        if (!appForeground) return
        if (!tickerRunning) {
            tickerRunning = true
            tickCount = 0
            handler.post(ticker)
        }
    }

    private fun stopTicker() {
        tickerRunning = false
        handler.removeCallbacks(ticker)
    }

    private fun acquireWakeLock() {
        try {
            if (wakeLock == null) {
                val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
                wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "TapeDiary:Playback").apply {
                    setReferenceCounted(false)
                }
            }
            if (wakeLock?.isHeld != true) wakeLock?.acquire()
        } catch (e: Exception) {
            Log.w(TAG, "wake lock acquire failed", e)
        }
    }

    private fun releaseWakeLock() {
        try {
            if (wakeLock?.isHeld == true) wakeLock?.release()
        } catch (e: Exception) {
            Log.w(TAG, "wake lock release failed", e)
        }
    }

    private fun cancelRecovery() {
        recoveryRunnable?.let { handler.removeCallbacks(it) }
        recoveryRunnable = null
        retryPending = false
        retryAttempt = 0
        cancelStableReset()
    }

    private fun cancelStableReset() {
        stableRunnable?.let { handler.removeCallbacks(it) }
        stableRunnable = null
    }

    // 실제로 4초 이상 끊김 없이 재생된 뒤에만 오류 누적을 초기화한다
    private fun scheduleStableReset() {
        cancelStableReset()
        val r = Runnable {
            stableRunnable = null
            if (player?.isPlaying == true) {
                errorStreak = 0
                retryAttempt = 0
            }
        }
        stableRunnable = r
        handler.postDelayed(r, 4_000L)
    }

    /**
     * 일시적인 오디오 디바이스 전환/라우팅 오류면 같은 위치에서 2번까지 재시도하고,
     * 계속 실패하면 다음 곡으로 넘어간다. 모든 곡이 실패할 때만 오류를 JS에 알린다.
     */
    private fun scheduleRecovery(error: PlaybackException) {
        val p = player ?: return
        if (retryPending) return
        retryPending = true
        retryAttempt++
        errorStreak++
        val attempt = retryAttempt
        val index = p.currentMediaItemIndex
        val positionMs = p.currentPosition.coerceAtLeast(0L)
        val mediaCount = p.mediaItemCount
        val delayMs = if (attempt <= MAX_SAME_TRACK_RETRIES) 450L * attempt else 350L

        val runnable = Runnable {
            recoveryRunnable = null
            retryPending = false
            val pl = player
            if (pl == null || pl !== p) return@Runnable
            try {
                if (attempt <= MAX_SAME_TRACK_RETRIES) {
                    Log.i(TAG, "retrying playback (attempt $attempt)")
                    if (pl.mediaItemCount > 0) {
                        pl.seekTo(index.coerceIn(0, pl.mediaItemCount - 1), positionMs)
                    }
                } else if (mediaCount > 1 && errorStreak < MAX_TOTAL_ERRORS) {
                    retryAttempt = 0
                    if (pl.hasNextMediaItem()) pl.seekToNextMediaItem() else pl.seekTo(0, 0L)
                    Log.w(TAG, "repeated playback error; moving to next track")
                } else {
                    Log.e(TAG, "playback failed permanently: ${error.errorCodeName}")
                    JsBridge.sendError(error.errorCodeName)
                    stopTicker()
                    releaseWakeLock()
                    JsBridge.sendLevel(0f, 0f)
                    errorStreak = 0
                    retryAttempt = 0
                    return@Runnable
                }
                pl.prepare()
                pl.play()
            } catch (e: Exception) {
                Log.e(TAG, "playback recovery failed", e)
                JsBridge.sendError(error.errorCodeName)
            }
        }
        recoveryRunnable = runnable
        handler.postDelayed(runnable, delayMs)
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

    private fun stateJson(): String {
        val o = JSONObject()
        o.put("status", statusOf())
        o.put("position", position())
        o.put("duration", duration())
        o.put("trackId", currentTrackId)
        return o.toString()
    }

    fun stateJsonPublic(): String = stateJson()

    private fun sendState() {
        JsBridge.sendState(statusOf(), position(), duration(), currentTrackId)
    }

    fun sendStateNow() {
        sendState()
    }

    private fun buildMediaItem(meta: TrackRepository.TrackMeta?, id: Long): MediaItem {
        val uri = TrackRepository.uriFor(this, id)
        val md = MediaMetadata.Builder()
            .setTitle(meta?.title?.ifBlank { "제목 없음" } ?: "제목 없음")
            .setArtist(meta?.artist ?: "")
            .setAlbumTitle(meta?.album ?: "")
        val art = TrackRepository.artworkUriFor(this, id)
        if (art != null) md.setArtworkUri(art)
        return MediaItem.Builder()
            .setUri(uri)
            .setMediaId(id.toString())
            .setMediaMetadata(md.build())
            .build()
    }

    private fun applyModes(p: Player) {
        try {
            p.shuffleModeEnabled = shuffleMode
            p.repeatMode = if (repeatOne) Player.REPEAT_MODE_ONE else Player.REPEAT_MODE_ALL
        } catch (_: Exception) {
        }
    }

    fun playTrack(id: Long) {
        val p = player ?: return
        cancelRecovery()
        errorStreak = 0
        val metas = TrackRepository.metaMap(this)
        val ids = TrackRepository.trackIds(this)
        currentTrackId = id.toString()
        val startIndex = ids.indexOf(id)
        if (startIndex >= 0 && ids.size > 1) {
            // 폰에 있는 음악 목록을 그대로 대기열로 쥐서 곡이 끝나면 다음 곡이 이어서 재생된다
            val items = ids.map { tid -> buildMediaItem(metas[tid], tid) }
            p.setMediaItems(items, startIndex, 0L)
        } else {
            val media = if (startIndex >= 0) buildMediaItem(metas[id], id) else buildMediaItem(null, id)
            p.setMediaItem(media)
        }
        applyModes(p)
        p.prepare()
        p.play()
        sendState()
    }

    /** 믹스테이프(플레이리스트) 수록곡 대기열로 바로 재생 */
    fun playQueue(ids: List<Long>, startIndex: Int) {
        val p = player ?: return
        if (ids.isEmpty()) return
        cancelRecovery()
        errorStreak = 0
        val metas = TrackRepository.metaMap(this)
        val items = ids.map { tid -> buildMediaItem(metas[tid], tid) }
        val idx = startIndex.coerceIn(0, ids.size - 1)
        currentTrackId = ids[idx].toString()
        p.setMediaItems(items, idx, 0L)
        applyModes(p)
        p.prepare()
        p.play()
        sendState()
    }

    fun pausePlayback() {
        cancelRecovery()
        player?.pause()
        sendState()
    }

    fun resumePlayback() {
        player?.play()
        sendState()
    }

    fun stopPlayback() {
        cancelRecovery()
        errorStreak = 0
        val p = player
        p?.stop()
        p?.clearMediaItems()
        currentTrackId = ""
        releaseWakeLock()
        sendState()
    }

    fun seekTo(ms: Long) {
        val p = player ?: return
        p.seekTo(maxOf(0L, ms))
        sendState()
    }

    fun setVolume(v: Float) {
        player?.volume = v.coerceIn(0f, 1f)
    }

    fun setPlaybackOptions(shuffle: Boolean, repeatOne: Boolean) {
        this.shuffleMode = shuffle
        this.repeatOne = repeatOne
        player?.let { applyModes(it) }
    }

    fun position(): Long = player?.currentPosition?.coerceAtLeast(0L) ?: 0L

    fun duration(): Long {
        val d = player?.duration ?: 0L
        return if (d == C.TIME_UNSET || d < 0) 0L else d
    }

    fun isPlaying(): Boolean = player?.isPlaying == true

    companion object {
        private const val TAG = "TapeDiary"
        private const val MAX_SAME_TRACK_RETRIES = 2
        private const val MAX_TOTAL_ERRORS = 6

        @Volatile
        var instance: PlaybackService? = null
            private set
    }
}
