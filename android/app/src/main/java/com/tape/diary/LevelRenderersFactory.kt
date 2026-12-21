package com.tape.diary

import android.content.Context
import androidx.media3.common.audio.AudioProcessor
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.DefaultRenderersFactory
import androidx.media3.exoplayer.audio.AudioSink
import androidx.media3.exoplayer.audio.DefaultAudioSink

/**
 * 기본 ExoPlayer 오디오 출력에 LevelAudioProcessor를 끼워 넣기 위한 RenderersFactory.
 *
 * - 지원 기기에서는 float PCM 경로를 써서 디코더 원음에 가까운 출력을 유지한다.
 * - 출력 playback parameters를 허용해 일시정지·재생 전환과 라우팅 변경이 자연스럽게 처리되게 한다.
 * - 확장 디코더가 있으면 우선 사용하고, 기본 디코더 실패 시 fallback을 허용한다.
 */
@UnstableApi
class LevelRenderersFactory(
    context: Context,
    private val levelProcessor: AudioProcessor
) : DefaultRenderersFactory(context) {

    init {
        setExtensionRendererMode(EXTENSION_RENDERER_MODE_PREFER)
        setEnableDecoderFallback(true)
        setEnableAudioFloatOutput(true)
        setEnableAudioOutputPlaybackParameters(true)
    }

    override fun buildAudioSink(
        context: Context,
        enableFloatOutput: Boolean,
        enableAudioOutputPlaybackParams: Boolean
    ): AudioSink {
        return DefaultAudioSink.Builder(context)
            .setEnableFloatOutput(true)
            .setEnableAudioOutputPlaybackParameters(true)
            .setAudioProcessors(arrayOf(levelProcessor))
            .build()
    }
}
