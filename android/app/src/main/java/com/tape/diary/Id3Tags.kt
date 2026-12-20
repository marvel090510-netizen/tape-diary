package com.tape.diary

import android.content.Context
import android.net.Uri
import java.io.InputStream
import java.nio.ByteBuffer
import java.nio.charset.Charset
import java.nio.charset.CodingErrorAction
import java.text.Normalizer

/**
 * ID3v2(ID3v2.2/2.3/2.4) · ID3v1 태그를 직접 읽어
 * CP949/EUC-KR · UTF-8 · UTF-16 인코딩을 정확히 풀어낸다.
 * (MediaStore/MediaMetadataRetriever가 EUC-KR 태그를 라틴1로 잘못 풀어 글자가 깨지는 문제 보정)
 * 내장 가사(USLT/ULT)도 여기서 꺼낸다.
 */
object Id3Tags {

    data class Tags(
        val title: String? = null,
        val artist: String? = null,
        val album: String? = null,
        val lyrics: String? = null
    )

    fun clean(s: String?): String {
        if (s == null) return ""
        var out = s.replace("\u0000", "")
            .replace(Regex("[\\u0001-\\u001F\\u007F]"), " ")
            .replace("\uFFFD", "")
            .trim()
        return try {
            Normalizer.normalize(out, Normalizer.Form.NFC)
        } catch (_: Exception) {
            out
        }
    }

    private fun tryDecode(bytes: ByteArray, cs: String): String? = try {
        val dec = Charset.forName(cs).newDecoder()
            .onMalformedInput(CodingErrorAction.REPORT)
            .onUnmappableCharacter(CodingErrorAction.REPORT)
        dec.decode(ByteBuffer.wrap(bytes)).toString()
    } catch (_: Exception) {
        null
    }

    private fun hasHangul(s: String): Boolean = s.any { it in '\uAC00'..'\uD7A3' || it in '\u3131'..'\u318E' }

    /** 라틴1로 잘못 풀려 깨진 문자열(예: ÇÑ¼ö)을 원래 한글(CP949/EUC-KR)로 되돌린다. */
    fun fixMojibake(s: String?): String {
        val c = clean(s)
        if (c.isEmpty()) return c
        if (hasHangul(c)) return c
        if (c.none { it.code in 0x80..0xFF }) return c
        val bytes = ByteArray(c.length)
        for (i in c.indices) {
            val code = c[i].code
            if (code > 0xFF) return c
            bytes[i] = code.toByte()
        }
        val kr = tryDecode(bytes, "EUC-KR") ?: return c
        return if (hasHangul(kr)) clean(kr) else c
    }

    fun isSuspicious(s: String?): Boolean {
        if (s.isNullOrBlank()) return true
        if (s == "<unknown>") return true
        if (s.contains('\uFFFD')) return true
        return s.any { it.code in 0x80..0xFF && it.code < 0xAC00 }
    }

    private fun decode(bytes: ByteArray, enc: Int): String {
        if (bytes.isEmpty()) return ""
        return try {
            when (enc) {
                1, 2 -> {
                    var be = enc == 2
                    var off = 0
                    if (bytes.size >= 2) {
                        val b0 = bytes[0].toInt() and 0xFF
                        val b1 = bytes[1].toInt() and 0xFF
                        if (b0 == 0xFF && b1 == 0xFE) { be = false; off = 2 }
                        else if (b0 == 0xFE && b1 == 0xFF) { be = true; off = 2 }
                    }
                    val cs = Charset.forName(if (be) "UTF-16BE" else "UTF-16LE")
                    clean(String(bytes, off, bytes.size - off, cs))
                }
                3 -> clean(String(bytes, Charsets.UTF_8))
                else -> {
                    var hasHi = false
                    for (b in bytes) if ((b.toInt() and 0xFF) >= 0x80) { hasHi = true; break }
                    if (hasHi) {
                        val kr = tryDecode(bytes, "EUC-KR")
                        if (kr != null && hasHangul(kr)) clean(kr)
                        else clean(tryDecode(bytes, "windows-1252") ?: String(bytes, Charsets.ISO_8859_1))
                    } else {
                        clean(String(bytes, Charsets.ISO_8859_1))
                    }
                }
            }
        } catch (_: Exception) {
            ""
        }
    }

    private fun syncsafe(b: ByteArray, o: Int): Int =
        ((b[o].toInt() and 0x7F) shl 21) or ((b[o + 1].toInt() and 0x7F) shl 14) or
            ((b[o + 2].toInt() and 0x7F) shl 7) or (b[o + 3].toInt() and 0x7F)

    private fun ascii(b: ByteArray, o: Int, n: Int): String {
        val sb = StringBuilder()
        for (i in o until minOf(b.size, o + n)) sb.append((b[i].toInt() and 0xFF).toChar())
        return sb.toString()
    }

    fun parseV2(bytes: ByteArray): Tags {
        if (bytes.size < 10 || bytes[0] != 0x49.toByte() || bytes[1] != 0x44.toByte() || bytes[2] != 0x33.toByte()) return Tags()
        var title: String? = null
        var artist: String? = null
        var album: String? = null
        var lyrics: String? = null
        val ver = bytes[3].toInt() and 0xFF
        val flags = bytes[5].toInt() and 0xFF
        val size = syncsafe(bytes, 6)
        var pos = 10
        if (flags and 0x40 != 0) {
            pos += if (ver == 4) syncsafe(bytes, pos)
            else 4 + (((bytes[pos].toInt() and 0xFF) shl 24) or ((bytes[pos + 1].toInt() and 0xFF) shl 16) or
                ((bytes[pos + 2].toInt() and 0xFF) shl 8) or (bytes[pos + 3].toInt() and 0xFF))
        }
        val end = minOf(bytes.size, 10 + size)
        var guard = 0
        while (pos < end - 6 && guard++ < 2000) {
            val id: String
            val fsz: Int
            if (ver == 2) {
                id = ascii(bytes, pos, 3)
                fsz = ((bytes[pos + 3].toInt() and 0xFF) shl 16) or ((bytes[pos + 4].toInt() and 0xFF) shl 8) or (bytes[pos + 5].toInt() and 0xFF)
                pos += 6
            } else {
                id = ascii(bytes, pos, 4)
                fsz = if (ver == 4) syncsafe(bytes, pos + 4)
                else ((bytes[pos + 4].toInt() and 0xFF) shl 24) or ((bytes[pos + 5].toInt() and 0xFF) shl 16) or
                    ((bytes[pos + 6].toInt() and 0xFF) shl 8) or (bytes[pos + 7].toInt() and 0xFF)
                pos += 10
            }
            if (!Regex("^[A-Z0-9]{3,4}$").matches(id) || fsz <= 0 || pos + fsz > bytes.size) break
            val data = bytes.copyOfRange(pos, pos + fsz)
            pos += fsz
            try {
                when (id) {
                    "TIT2", "TT2" -> if (title.isNullOrEmpty() && data.isNotEmpty()) title = readText(data)
                    "TPE1", "TP1" -> if (artist.isNullOrEmpty() && data.isNotEmpty()) artist = readText(data)
                    "TALB", "TAL" -> if (album.isNullOrEmpty() && data.isNotEmpty()) album = readText(data)
                    "USLT", "ULT" -> if (lyrics.isNullOrEmpty() && data.size > 4) {
                        val enc = data[0].toInt() and 0xFF
                        var p = 4 // enc(1) + lang(3)
                        if (enc == 1 || enc == 2) {
                            while (p + 1 < data.size && !(data[p].toInt() == 0 && data[p + 1].toInt() == 0)) p += 2
                            p += 2
                        } else {
                            while (p < data.size && data[p].toInt() != 0) p++
                            p += 1
                        }
                        if (p < data.size) {
                            val ly = decode(data.copyOfRange(p, data.size), enc)
                            if (ly.isNotEmpty()) lyrics = ly
                        }
                    }
                }
            } catch (_: Exception) {
            }
        }
        return Tags(title?.takeIf { it.isNotEmpty() }, artist?.takeIf { it.isNotEmpty() }, album?.takeIf { it.isNotEmpty() }, lyrics)
    }

    private fun readText(data: ByteArray): String {
        val enc = data[0].toInt() and 0xFF
        val s = decode(data.copyOfRange(1, data.size), enc)
        return s.replace(Regex("\u0000+"), " / ").replace(Regex("\\s+/\\s+$"), "").trim()
    }

    fun parseV1(b: ByteArray): Tags {
        if (b.size < 128 || b[0] != 0x54.toByte() || b[1] != 0x41.toByte() || b[2] != 0x47.toByte()) return Tags()
        fun field(start: Int, len: Int): String? {
            val s = decode(b.copyOfRange(start, start + len), 0).replace(Regex("\u0000+"), "").trim()
            return s.takeIf { it.isNotEmpty() }
        }
        return Tags(field(3, 30), field(33, 30), field(63, 30), null)
    }

    private fun readUpTo(input: InputStream, max: Int): ByteArray {
        val out = java.io.ByteArrayOutputStream()
        val buf = ByteArray(16 * 1024)
        var total = 0
        while (total < max) {
            val n = input.read(buf, 0, minOf(buf.size, max - total))
            if (n <= 0) break
            out.write(buf, 0, n)
            total += n
        }
        return out.toByteArray()
    }

    /** 파일 앞 1MB(ID3v2)와 끝 128바이트(ID3v1)만 읽어 태그를 돌려준다. */
    fun read(context: Context, uri: Uri, headBytes: Int = 1024 * 1024): Tags {
        val resolver = context.contentResolver
        var out = Tags()
        try {
            resolver.openInputStream(uri)?.use { input ->
                val head = readUpTo(input, headBytes)
                out = parseV2(head)
            }
        } catch (_: Exception) {
        }
        try {
            val total = resolver.openFileDescriptor(uri, "r")?.use { it.statSize } ?: -1L
            resolver.openInputStream(uri)?.use { input ->
                if (total > 128) {
                    var skip = total - 128
                    while (skip > 0) {
                        val s = input.skip(skip)
                        if (s <= 0) break
                        skip -= s
                    }
                }
                val tail = readUpTo(input, 128)
                if (tail.size == 128) {
                    val v1 = parseV1(tail)
                    out = Tags(
                        out.title ?: v1.title,
                        out.artist ?: v1.artist,
                        out.album ?: v1.album,
                        out.lyrics
                    )
                }
            }
        } catch (_: Exception) {
        }
        return out
    }

    /** UTF-8 우선, 깨지면 CP949/EUC-KR로 읽는다 (외부 .lrc 파일용). */
    fun decodeTextFile(bytes: ByteArray): String {
        if (bytes.size >= 3 && bytes[0] == 0xEF.toByte() && bytes[1] == 0xBB.toByte() && bytes[2] == 0xBF.toByte()) {
            return String(bytes, 3, bytes.size - 3, Charsets.UTF_8)
        }
        val utf8 = tryDecode(bytes, "UTF-8")
        if (utf8 != null && !utf8.contains('\uFFFD')) return utf8
        val kr = tryDecode(bytes, "EUC-KR")
        if (kr != null) return kr
        return String(bytes, Charsets.UTF_8)
    }
}
