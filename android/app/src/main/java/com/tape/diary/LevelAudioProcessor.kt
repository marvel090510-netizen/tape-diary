package com.tape.diary

import androidx.media3.common.C
import androidx.media3.common.audio.AudioProcessor
import androidx.media3.common.audio.BaseAudioProcessor
import androidx.media3.common.util.UnstableApi
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.sqrt

/**
 * ExoPlayer가 디코딩한 PCM을 그대로 통과시키면서 좌/우 RMS 레벨을 재어 VU 미터로 보낸다.
 * (마이크 권한이 필요한 Visualizer 대신 사용)
 */
@UnstableApi
class LevelAudioProcessor : BaseAudioProcessor() {

    @Volatile
    var left: Float = 0f
        private set

    @Volatile
    var right: Float = 0f
        private set

    override fun onConfigure(inputAudioFormat: AudioProcessor.AudioFormat): AudioProcessor.AudioFormat {
        return inputAudioFormat
    }

    override fun onReset() {
        left = 0f
        right = 0f
    }

    override fun onQueueEndOfStream() {
        left = 0f
        right = 0f
    }

    override fun queueInput(inputBuffer: ByteBuffer) {
        val remaining = inputBuffer.remaining()
        if (remaining == 0) return
        val out = replaceOutputBuffer(remaining)
        val bytes = ByteArray(remaining)
        inputBuffer.get(bytes)
        out.put(bytes)
        out.flip()
        computeLevels(bytes)
    }

    private fun computeLevels(bytes: ByteArray) {
        val channels = inputAudioFormat.channelCount
        val encoding = inputAudioFormat.encoding
        if (channels <= 0) return
        try {
            if (encoding == C.ENCODING_PCM_16BIT) {
                val shorts = bytes.size / 2
                val bb = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN)
                var sumL = 0.0
                var sumR = 0.0
                var n = 0
                var i = 0
                while (i + channels <= shorts) {
                    val sL = bb.getShort(i * 2) / 32768f
                    val sR = if (channels >= 2) bb.getShort((i + 1) * 2) / 32768f else sL
                    sumL += (sL * sL).toDouble()
                    sumR += (sR * sR).toDouble()
                    n++
                    i += channels
                }
                if (n > 0) {
                    left = rms(sumL / n)
                    right = rms(sumR / n)
                }
            } else if (encoding == C.ENCODING_PCM_FLOAT) {
                val floats = bytes.size / 4
                val bb = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN)
                var sumL = 0.0
                var sumR = 0.0
                var n = 0
                var i = 0
                while (i + channels <= floats) {
                    val sL = bb.getFloat(i * 4).toDouble()
                    val sR = if (channels >= 2) bb.getFloat((i + 1) * 4).toDouble() else sL
                    sumL += sL * sL
                    sumR += sR * sR
                    n++
                    i += channels
                }
                if (n > 0) {
                    left = rms(sumL / n)
                    right = rms(sumR / n)
                }
            }
        } catch (_: Exception) {
        }
    }

    private fun rms(meanSquare: Double): Float =
        (sqrt(meanSquare) * 3.2).toFloat().coerceIn(0f, 1f)
}
