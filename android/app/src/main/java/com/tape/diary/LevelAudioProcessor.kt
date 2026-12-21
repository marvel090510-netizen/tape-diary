package com.tape.diary

import androidx.media3.common.C
import androidx.media3.common.audio.AudioProcessor
import androidx.media3.common.audio.BaseAudioProcessor
import androidx.media3.common.util.UnstableApi
import java.nio.ByteBuffer
import kotlin.math.sqrt

/**
 * ExoPlayer가 디코딩한 PCM을 그대로 통과시키면서 좌/우 RMS 레벨을 재어 VU 미터로 보낸다.
 * (마이크 권한이 필요한 Visualizer 대신 사용)
 *
 * 오디오 콜백마다 ByteArray/ByteBuffer를 새로 만들지 않는다.
 * 원본 버퍼는 절대 인덱스로만 샘플링하고, 출력 버퍼로 그대로 복사한다.
 * → 오디오 스레드 힙 할당 0건으로 GC 지터·언더런 끊김을 막는다.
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
        if (remaining <= 0) return

        val start = inputBuffer.position()
        computeLevels(inputBuffer, start, remaining)

        val out = replaceOutputBuffer(remaining)
        out.put(inputBuffer)
        out.flip()
    }

    private fun computeLevels(buf: ByteBuffer, offset: Int, byteLength: Int) {
        val channels = inputAudioFormat.channelCount
        if (channels <= 0) return
        when (inputAudioFormat.encoding) {
            C.ENCODING_PCM_16BIT -> levels16(buf, offset, byteLength, channels)
            C.ENCODING_PCM_FLOAT -> levelsFloat(buf, offset, byteLength, channels)
            C.ENCODING_PCM_24BIT -> levels24(buf, offset, byteLength, channels)
            C.ENCODING_PCM_32BIT -> levels32(buf, offset, byteLength, channels)
            C.ENCODING_PCM_8BIT -> levels8(buf, offset, byteLength, channels)
        }
    }

    private fun levels16(buf: ByteBuffer, offset: Int, byteLength: Int, channels: Int) {
        val bytesPerSample = 2
        val frameBytes = bytesPerSample * channels
        val end = offset + byteLength - frameBytes + 1
        var p = offset
        var sumL = 0.0
        var sumR = 0.0
        var n = 0
        while (p < end) {
            val sL = readShortLe(buf, p) / 32768f
            val sR = if (channels >= 2) readShortLe(buf, p + bytesPerSample) / 32768f else sL
            sumL += (sL * sL).toDouble()
            sumR += (sR * sR).toDouble()
            n++
            p += frameBytes
        }
        publishIfSamples(sumL, sumR, n)
    }

    private fun levelsFloat(buf: ByteBuffer, offset: Int, byteLength: Int, channels: Int) {
        val bytesPerSample = 4
        val frameBytes = bytesPerSample * channels
        val end = offset + byteLength - frameBytes + 1
        var p = offset
        var sumL = 0.0
        var sumR = 0.0
        var n = 0
        while (p < end) {
            val sL = Float.fromBits(readIntLe(buf, p)).toDouble()
            val sR = if (channels >= 2) Float.fromBits(readIntLe(buf, p + bytesPerSample)).toDouble() else sL
            sumL += sL * sL
            sumR += sR * sR
            n++
            p += frameBytes
        }
        publishIfSamples(sumL, sumR, n)
    }

    private fun levels24(buf: ByteBuffer, offset: Int, byteLength: Int, channels: Int) {
        val bytesPerSample = 3
        val frameBytes = bytesPerSample * channels
        val end = offset + byteLength - frameBytes + 1
        var p = offset
        var sumL = 0.0
        var sumR = 0.0
        var n = 0
        while (p < end) {
            val sL = readInt24Le(buf, p) / 8388608f
            val sR = if (channels >= 2) readInt24Le(buf, p + bytesPerSample) / 8388608f else sL
            sumL += (sL * sL).toDouble()
            sumR += (sR * sR).toDouble()
            n++
            p += frameBytes
        }
        publishIfSamples(sumL, sumR, n)
    }

    private fun levels32(buf: ByteBuffer, offset: Int, byteLength: Int, channels: Int) {
        val bytesPerSample = 4
        val frameBytes = bytesPerSample * channels
        val end = offset + byteLength - frameBytes + 1
        var p = offset
        var sumL = 0.0
        var sumR = 0.0
        var n = 0
        while (p < end) {
            val sL = readIntLe(buf, p) / 2147483648f
            val sR = if (channels >= 2) readIntLe(buf, p + bytesPerSample) / 2147483648f else sL
            sumL += (sL * sL).toDouble()
            sumR += (sR * sR).toDouble()
            n++
            p += frameBytes
        }
        publishIfSamples(sumL, sumR, n)
    }

    private fun levels8(buf: ByteBuffer, offset: Int, byteLength: Int, channels: Int) {
        val end = offset + byteLength - channels + 1
        var p = offset
        var sumL = 0.0
        var sumR = 0.0
        var n = 0
        while (p < end) {
            val sL = ((buf.get(p).toInt() and 0xFF) - 128) / 128f
            val sR = if (channels >= 2) ((buf.get(p + 1).toInt() and 0xFF) - 128) / 128f else sL
            sumL += (sL * sL).toDouble()
            sumR += (sR * sR).toDouble()
            n++
            p += channels
        }
        publishIfSamples(sumL, sumR, n)
    }

    private fun publishIfSamples(sumL: Double, sumR: Double, count: Int) {
        if (count > 0) {
            left = rms(sumL / count)
            right = rms(sumR / count)
        }
    }

    // 리틀엔디언 PCM을 절대 인덱스로만 읽는다(버퍼 복사·뷰 생성 없음).
    private fun readShortLe(buf: ByteBuffer, index: Int): Int {
        val lo = buf.get(index).toInt() and 0xFF
        val hi = buf.get(index + 1).toInt() and 0xFF
        return ((hi shl 8) or lo).toShort().toInt()
    }

    private fun readInt24Le(buf: ByteBuffer, index: Int): Int {
        val lo = buf.get(index).toInt() and 0xFF
        val mid = buf.get(index + 1).toInt() and 0xFF
        val hi = buf.get(index + 2).toInt() and 0xFF
        val v = lo or (mid shl 8) or (hi shl 16)
        return if ((v and 0x800000) != 0) v or -0x1000000 else v
    }

    private fun readIntLe(buf: ByteBuffer, index: Int): Int {
        val b0 = buf.get(index).toInt() and 0xFF
        val b1 = buf.get(index + 1).toInt() and 0xFF
        val b2 = buf.get(index + 2).toInt() and 0xFF
        val b3 = buf.get(index + 3).toInt() and 0xFF
        return b0 or (b1 shl 8) or (b2 shl 16) or (b3 shl 24)
    }

    private fun rms(meanSquare: Double): Float =
        (sqrt(meanSquare) * 3.2).toFloat().coerceIn(0f, 1f)
}
