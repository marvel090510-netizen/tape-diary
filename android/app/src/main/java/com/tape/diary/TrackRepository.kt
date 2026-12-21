package com.tape.diary

import android.content.ContentUris
import android.content.ContentValues
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import android.util.LruCache
import android.util.Size
import androidx.core.content.FileProvider
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File

/**
 * MediaStore + 앱 내부에 가져온(.tapediary) 음원 목록을 읽어 JS가 쓰는 JSON 문자열로 돌려준다.
 * (음원 파일 하나 = 카세트 한 개)
 *
 * - 앨범아트: MediaMetadataRetriever의 원본 embeddedPicture → ContentResolver.loadThumbnail(1024px)
 *   순서로 고해상도 추출(JPEG 88%). 처음 JSON에는 예산까지만 싣고 나머지는 JS가 getArt(id)로 지연 요청.
 * - 한글 태그: MediaStore가 라틴1로 잘못 푼 경우 Id3Tags(CP949/EUC-KR·UTF-8·UTF-16)로 보정.
 */
object TrackRepository {

    private const val MAX_TRACKS = 400
    private const val ART_MAX_PX = 1024
    private const val ART_QUALITY = 88
    private const val ART_EMBED_BUDGET = 6_000_000
    private const val IMPORTED_BASE_ID = 8_000_000_000L

    data class TrackMeta(
        val id: Long,
        val title: String,
        val artist: String,
        val album: String,
        val duration: Long,
        val albumId: Long,
        val imported: Boolean,
        val audioFile: String? = null,
        val coverFile: String? = null,
        val lyrics: String? = null,
        val fileName: String? = null,
        val mime: String? = null
    )

    private data class ImportedEntry(
        var id: Long,
        var title: String,
        var artist: String,
        var album: String,
        var duration: Long,
        var lyrics: String,
        var audioFile: String,
        var coverFile: String,
        var fileName: String,
        var mime: String
    )

    private val lock = Any()

    @Volatile
    private var cachedJson: String? = null

    @Volatile
    private var cachedMeta: Map<Long, TrackMeta>? = null

    private var importedCache: MutableList<ImportedEntry>? = null

    // key -> data URL (실패는 ""로 기억해 재시도를 막는다). base64 문자열 길이 기준 약 12MB.
    private val artCache = object : LruCache<String, String>(12 * 1024 * 1024) {
        override fun sizeOf(key: String, value: String): Int = value.length * 2
    }

    private val lyricsCache = object : LruCache<String, String>(64) {
        override fun sizeOf(key: String, value: String): Int = 1
    }

    fun invalidateCache() {
        cachedJson = null
        cachedMeta = null
    }

    private fun tapeDir(context: Context): File = File(context.filesDir, "tape_library").apply { mkdirs() }

    @Synchronized
    private fun loadImported(context: Context): MutableList<ImportedEntry> {
        importedCache?.let { return it }
        val list = ArrayList<ImportedEntry>()
        try {
            val f = File(tapeDir(context), "index.json")
            if (f.exists()) {
                val arr = JSONArray(f.readText(Charsets.UTF_8))
                for (i in 0 until arr.length()) {
                    val o = arr.optJSONObject(i) ?: continue
                    val id = o.optString("id").toLongOrNull() ?: continue
                    list.add(
                        ImportedEntry(
                            id = id,
                            title = o.optString("title"),
                            artist = o.optString("artist"),
                            album = o.optString("album"),
                            duration = o.optLong("duration"),
                            lyrics = o.optString("lyrics"),
                            audioFile = o.optString("audioFile"),
                            coverFile = o.optString("coverFile"),
                            fileName = o.optString("fileName"),
                            mime = o.optString("mime")
                        )
                    )
                }
            }
        } catch (_: Exception) {
        }
        importedCache = list
        return list
    }

    private fun saveImported(context: Context, list: List<ImportedEntry>) {
        try {
            val arr = JSONArray()
            for (e in list) {
                val o = JSONObject()
                o.put("id", e.id.toString())
                o.put("title", e.title)
                o.put("artist", e.artist)
                o.put("album", e.album)
                o.put("duration", e.duration)
                o.put("lyrics", e.lyrics)
                o.put("audioFile", e.audioFile)
                o.put("coverFile", e.coverFile)
                o.put("fileName", e.fileName)
                o.put("mime", e.mime)
                arr.put(o)
            }
            File(tapeDir(context), "index.json").writeText(arr.toString(), Charsets.UTF_8)
        } catch (_: Exception) {
        }
        importedCache = null
        invalidateCache()
    }

    private fun albumKey(albumId: Long, albumName: String): String =
        if (albumId > 0) "a$albumId" else "n$albumName"

    private fun appendArt(o: JSONObject, context: Context, albumId: Long, trackUri: Uri, key: String, budget: IntArray) {
        if (budget[0] <= 0) return
        val art = albumArt(context, albumId, trackUri, key) ?: return
        if (art.length > budget[0] && budget[0] < ART_EMBED_BUDGET) return
        o.put("art", art)
        budget[0] -= art.length
    }

    fun query(context: Context, includeArt: Boolean = true): String {
        if (includeArt) {
            synchronized(lock) {
                cachedJson?.let { return it }
            }
        } else {
            val m = synchronized(lock) { cachedMeta }
            if (m != null && m.isNotEmpty()) return metaJsonStub()
        }
        val arr = JSONArray()
        val metaMap = LinkedHashMap<Long, TrackMeta>()
        val budget = intArrayOf(ART_EMBED_BUDGET)

        // 1) 앱으로 가져온 .tapediary 수록곡
        val imported = loadImported(context)
        for (e in imported) {
            if (arr.length() >= MAX_TRACKS) break
            val o = JSONObject()
            o.put("id", e.id.toString())
            o.put("title", e.title.ifBlank { "제목 없음" })
            o.put("artist", e.artist)
            o.put("album", e.album)
            o.put("albumId", "imp:${e.id}")
            o.put("duration", e.duration)
            o.put("imported", true)
            o.put("fileName", e.fileName)
            if (e.lyrics.isNotBlank()) o.put("lyrics", e.lyrics)
            if (includeArt && e.coverFile.isNotBlank()) {
                val dataUrl = fileArtDataUrl(File(e.coverFile))
                if (dataUrl != null && dataUrl.length <= budget[0]) {
                    o.put("art", dataUrl)
                    budget[0] -= dataUrl.length
                }
            }
            arr.put(o)
            metaMap[e.id] = TrackMeta(e.id, e.title, e.artist, e.album, e.duration, 0L, true, e.audioFile, e.coverFile, e.lyrics, e.fileName, e.mime)
        }

        // 2) MediaStore 음원
        val resolver = context.contentResolver
        val uri = MediaStore.Audio.Media.EXTERNAL_CONTENT_URI
        val hasAlbumIdCol = Build.VERSION.SDK_INT >= 29
        val projectionList = ArrayList<String>()
        projectionList.add(MediaStore.Audio.Media._ID)
        projectionList.add(MediaStore.Audio.Media.TITLE)
        projectionList.add(MediaStore.Audio.Media.ARTIST)
        projectionList.add(MediaStore.Audio.Media.ALBUM)
        projectionList.add(MediaStore.Audio.Media.DURATION)
        projectionList.add(MediaStore.Audio.Media.DISPLAY_NAME)
        if (hasAlbumIdCol) projectionList.add(MediaStore.Audio.Media.ALBUM_ID)
        val projection = projectionList.toTypedArray()
        val selection =
            "${MediaStore.Audio.Media.IS_MUSIC} != 0 AND ${MediaStore.Audio.Media.DURATION} >= 1000"
        val sort = "${MediaStore.Audio.Media.DATE_ADDED} DESC"
        val sentArtAlbums = HashSet<String>()

        try {
            resolver.query(uri, projection, selection, null, sort)?.use { cursor ->
                val idCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media._ID)
                val titleCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.TITLE)
                val artistCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.ARTIST)
                val albumCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.ALBUM)
                val durCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.DURATION)
                val nameCol = cursor.getColumnIndex(MediaStore.Audio.Media.DISPLAY_NAME)
                val albumIdCol = if (hasAlbumIdCol) cursor.getColumnIndex(MediaStore.Audio.Media.ALBUM_ID) else -1

                while (cursor.moveToNext() && arr.length() < MAX_TRACKS) {
                    val id = cursor.getLong(idCol)
                    val albumId = if (albumIdCol >= 0) cursor.getLong(albumIdCol) else -1L
                    val fileName = if (nameCol >= 0) (cursor.getString(nameCol) ?: "") else ""
                    var title = Id3Tags.fixMojibake(cursor.getString(titleCol))
                    var artist = Id3Tags.fixMojibake(cursor.getString(artistCol))
                    var album = Id3Tags.fixMojibake(cursor.getString(albumCol))
                    val dur = cursor.getLong(durCol)
                    val trackUri = ContentUris.withAppendedId(uri, id)

                    // 라틴1로 깨졌거나 비어 있으면 원본 ID3를 직접 읽어 보정 (CP949/EUC-KR/UTF-8/UTF-16)
                    if (Id3Tags.isSuspicious(title) || Id3Tags.isSuspicious(artist) || Id3Tags.isSuspicious(album)) {
                        try {
                            val tags = Id3Tags.read(context, trackUri, 512 * 1024)
                            if (!tags.title.isNullOrBlank()) title = Id3Tags.fixMojibake(tags.title)
                            if (!tags.artist.isNullOrBlank()) artist = Id3Tags.fixMojibake(tags.artist)
                            if (!tags.album.isNullOrBlank()) album = Id3Tags.fixMojibake(tags.album)
                        } catch (_: Exception) {
                        }
                    }
                    if (title.isBlank()) title = fileName.substringBeforeLast('.')
                    if (artist.isBlank() || artist == "<unknown>") artist = ""

                    val albumName = album
                    val key = albumKey(albumId, albumName)
                    val o = JSONObject()
                    o.put("id", id.toString())
                    o.put("title", title.ifBlank { "제목 없음" })
                    o.put("artist", artist)
                    o.put("album", albumName)
                    o.put("albumId", key)
                    o.put("duration", dur)
                    o.put("fileName", fileName)
                    if (includeArt && sentArtAlbums.add(key)) {
                        appendArt(o, context, albumId, trackUri, key, budget)
                    }
                    arr.put(o)
                    metaMap[id] = TrackMeta(
                        id, title.ifBlank { "제목 없음" }, artist, albumName, dur, albumId, false,
                        audioFile = null, coverFile = null, lyrics = null, fileName = fileName,
                        mime = guessMime(fileName)
                    )
                }
            }
        } catch (_: Exception) {
            // 권한이 아직 없거나 조회에 실패하면 지금까지 모은 목록만 돌려준다
        }
        val json = arr.toString()
        synchronized(lock) {
            if (includeArt) cachedJson = json
            if (includeArt || cachedMeta == null) cachedMeta = metaMap
        }
        return json
    }

    private fun metaJsonStub(): String = cachedJson ?: "[]"

    private fun guessMime(name: String): String = when (name.substringAfterLast('.', "").lowercase()) {
        "mp3" -> "audio/mpeg"
        "m4a", "mp4", "aac" -> "audio/mp4"
        "flac" -> "audio/flac"
        "wav" -> "audio/wav"
        "ogg" -> "audio/ogg"
        else -> "audio/mpeg"
    }

    /** 재생 목록(자동 다음 곡) 구성용 — 가져온 곡 + MediaStore ID 목록을 같은 순서로 돌려준다. */
    fun trackIds(context: Context): List<Long> {
        val ids = ArrayList<Long>()
        for (e in loadImported(context)) {
            if (e.audioFile.isNotBlank()) ids.add(e.id)
        }
        val uri = MediaStore.Audio.Media.EXTERNAL_CONTENT_URI
        val projection = arrayOf(MediaStore.Audio.Media._ID)
        val selection =
            "${MediaStore.Audio.Media.IS_MUSIC} != 0 AND ${MediaStore.Audio.Media.DURATION} >= 1000"
        val sort = "${MediaStore.Audio.Media.DATE_ADDED} DESC"
        try {
            context.contentResolver.query(uri, projection, selection, null, sort)?.use { cursor ->
                val idCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media._ID)
                while (cursor.moveToNext() && ids.size < MAX_TRACKS) {
                    val id = cursor.getLong(idCol)
                    if (!ids.contains(id)) ids.add(id)
                }
            }
        } catch (_: Exception) {
        }
        return ids
    }

    fun metaMap(context: Context): Map<Long, TrackMeta> {
        cachedMeta?.let { if (it.isNotEmpty()) return it }
        query(context, includeArt = false)
        return cachedMeta ?: emptyMap()
    }

    fun metaFor(context: Context, id: Long): TrackMeta? {
        metaMap(context)[id]?.let { return it }
        val e = loadImported(context).firstOrNull { it.id == id }
        if (e != null) return TrackMeta(e.id, e.title, e.artist, e.album, e.duration, 0L, true, e.audioFile, e.coverFile, e.lyrics, e.fileName, e.mime)
        return null
    }

    fun uriFor(context: Context, id: Long): Uri {
        val e = loadImported(context).firstOrNull { it.id == id }
        if (e != null && e.audioFile.isNotBlank()) return Uri.fromFile(File(e.audioFile))
        if (e != null) {
            // 오디오가 없는 항목(데모 등)은 빈 스트림 대신 MediaStore ID처럼 맞추지 않고 null 성격의 URI를 돌려준다
            return Uri.EMPTY
        }
        return ContentUris.withAppendedId(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, id)
    }

    fun artworkUriFor(context: Context, id: Long): Uri? {
        val e = loadImported(context).firstOrNull { it.id == id }
        if (e != null) {
            if (e.coverFile.isBlank()) return null
            return try {
                FileProvider.getUriForFile(context, context.packageName + ".fileprovider", File(e.coverFile))
            } catch (_: Exception) {
                Uri.fromFile(File(e.coverFile))
            }
        }
        val m = metaFor(context, id) ?: return null
        if (m.albumId > 0) {
            return ContentUris.withAppendedId(Uri.parse("content://media/external/audio/albumart"), m.albumId)
        }
        return null
    }

    private fun setMmrSource(mmr: MediaMetadataRetriever, context: Context, uri: Uri) {
        if (uri.scheme == "file") {
            mmr.setDataSource(uri.path)
        } else {
            mmr.setDataSource(context, uri)
        }
    }

    private fun decodeScaled(bytes: ByteArray, maxPx: Int): Bitmap? {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
        val maxDim = maxOf(bounds.outWidth, bounds.outHeight)
        if (maxDim <= 0) return null
        var sample = 1
        while (maxDim / (sample * 2) >= maxPx) sample *= 2
        val opts = BitmapFactory.Options().apply { inSampleSize = sample }
        val bmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.size, opts) ?: return null
        return scaleDown(bmp, maxPx)
    }

    private fun bitmapToDataUrl(bmp: Bitmap): String {
        val scaled = scaleDown(bmp, ART_MAX_PX)
        val bos = ByteArrayOutputStream()
        scaled.compress(Bitmap.CompressFormat.JPEG, ART_QUALITY, bos)
        return "data:image/jpeg;base64," + Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP)
    }

    private fun fileArtDataUrl(file: File): String? {
        if (!file.exists()) return null
        return try {
            val bytes = file.readBytes()
            val bmp = decodeScaled(bytes, ART_MAX_PX) ?: return null
            bitmapToDataUrl(bmp)
        } catch (_: Exception) {
            null
        }
    }

    // 공유 번들에 담긴 믹스테이프 대표 배경 사진을 최대 720px·JPEG 84% data URL로 맞춘다.
    private fun playlistCoverDataUrl(cover: JSONObject?): String? {
        if (cover == null) return null
        val data = cover.optString("data")
        if (data.isBlank()) return null
        val mime = cover.optString("mime").ifBlank { "image/jpeg" }
        return try {
            val bytes = b64ToBytes(data)
            val bmp = decodeScaled(bytes, 720)
            if (bmp != null) {
                val bos = ByteArrayOutputStream()
                bmp.compress(Bitmap.CompressFormat.JPEG, 84, bos)
                "data:image/jpeg;base64," + Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP)
            } else {
                "data:" + mime + ";base64," + data
            }
        } catch (_: Exception) {
            "data:" + mime + ";base64," + data
        }
    }

    /**
     * 앨범아트를 고해상도 JPEG data URL로 만든다.
     * 1) MediaMetadataRetriever의 원본 embeddedPicture(최대 1024px로만 줄임, 확대 안 함)
     * 2) API 29+ ContentResolver.loadThumbnail(1024px)
     * 3) 예전 albumart URI
     */
    private fun albumArt(context: Context, albumId: Long, trackUri: Uri, key: String): String? {
        val cached = artCache.get(key)
        if (cached != null) return if (cached.isEmpty()) null else cached

        var bmp: Bitmap? = null
        // 1) 원본 임베디드 아트
        val mmr = MediaMetadataRetriever()
        try {
            setMmrSource(mmr, context, trackUri)
            val bytes = mmr.embeddedPicture
            if (bytes != null && bytes.isNotEmpty()) {
                bmp = decodeScaled(bytes, ART_MAX_PX)
            }
        } catch (_: Exception) {
        } finally {
            try { mmr.release() } catch (_: Exception) {}
        }
        // 2) MediaStore 썸네일 (1024px 요청)
        if (bmp == null && Build.VERSION.SDK_INT >= 29 && albumId > 0) {
            try {
                val albumUri = ContentUris.withAppendedId(MediaStore.Audio.Albums.EXTERNAL_CONTENT_URI, albumId)
                bmp = context.contentResolver.loadThumbnail(albumUri, Size(ART_MAX_PX, ART_MAX_PX), null)
            } catch (_: Exception) {
            }
        }
        // 3) 레거시 albumart URI
        if (bmp == null && albumId > 0) {
            try {
                val legacy = ContentUris.withAppendedId(Uri.parse("content://media/external/audio/albumart"), albumId)
                context.contentResolver.openInputStream(legacy)?.use { input ->
                    val bytes = input.readBytes()
                    bmp = decodeScaled(bytes, ART_MAX_PX)
                }
            } catch (_: Exception) {
            }
        }
        if (bmp == null) {
            artCache.put(key, "")
            return null
        }
        return try {
            val dataUrl = bitmapToDataUrl(bmp)
            artCache.put(key, dataUrl)
            dataUrl
        } catch (_: Exception) {
            artCache.put(key, "")
            null
        }
    }

    /** JS가 선반에 보이는 테이프에 대해 지연 요청하는 고해상도 앨범아트. */
    fun artForTrack(context: Context, id: Long): String {
        val e = loadImported(context).firstOrNull { it.id == id }
        if (e != null) {
            if (e.coverFile.isBlank()) return ""
            val cacheKey = "imp:${e.id}"
            artCache.get(cacheKey)?.let { return it }
            val url = fileArtDataUrl(File(e.coverFile)) ?: ""
            artCache.put(cacheKey, url)
            return url
        }
        val meta = metaFor(context, id)
        val albumId: Long
        val key: String
        if (meta != null) {
            albumId = meta.albumId
            key = albumKey(albumId, meta.album)
        } else {
            albumId = -1L
            key = "t$id"
        }
        val uri = uriFor(context, id)
        return albumArt(context, albumId, uri, key) ?: ""
    }

    /** 이 곡에 연결된 가사: 가져온 테이프의 가사 → 같은 폴더 .lrc → ID3 USLT. */
    fun lyricsForTrack(context: Context, id: Long): String {
        val e = loadImported(context).firstOrNull { it.id == id }
        if (e != null) return e.lyrics
        lyricsCache.get("l$id")?.let { return it }
        var out = ""
        val uri = uriFor(context, id)
        // 1) 같은 이름의 .lrc 파일 (저장소 접근이 허용되는 기기에서)
        try {
            context.contentResolver.query(uri, arrayOf(MediaStore.Audio.Media.DATA), null, null, null)?.use { c ->
                if (c.moveToFirst()) {
                    val path = c.getString(0)
                    if (!path.isNullOrBlank()) {
                        val base = path.substringBeforeLast('.', path)
                        for (cand in listOf("$base.lrc", "$base.LRC")) {
                            val f = File(cand)
                            if (f.exists() && f.canRead()) {
                                out = Id3Tags.decodeTextFile(f.readBytes())
                                if (out.isNotBlank()) break
                            }
                        }
                    }
                }
            }
        } catch (_: Exception) {
        }
        // 2) 내장 USLT 가사
        if (out.isBlank()) {
            try {
                val tags = Id3Tags.read(context, uri, 1024 * 1024)
                if (!tags.lyrics.isNullOrBlank()) out = tags.lyrics
            } catch (_: Exception) {
            }
        }
        lyricsCache.put("l$id", out)
        return out
    }

    private fun scaleDown(src: Bitmap, maxPx: Int): Bitmap {
        val w = src.width
        val h = src.height
        if (w <= 0 || h <= 0) return src
        val maxDim = maxOf(w, h)
        if (maxDim <= maxPx) return src
        val scale = maxPx.toFloat() / maxDim.toFloat()
        val nw = maxOf(1, (w * scale).toInt())
        val nh = maxOf(1, (h * scale).toInt())
        return Bitmap.createScaledBitmap(src, nw, nh, true)
    }

    // ── .tapediary 가져오기 / 내보내기 ────────────────────────────────────────

    private fun b64ToBytes(b64: String): ByteArray = Base64.decode(b64, Base64.DEFAULT)
    private fun bytesToB64(bytes: ByteArray): String = Base64.encodeToString(bytes, Base64.NO_WRAP)

    private fun extFor(fileName: String?, mime: String?): String {
        val n = fileName ?: ""
        val ext = n.substringAfterLast('.', "").lowercase()
        if (ext.isNotEmpty() && ext.length <= 5) return ext
        return when (mime) {
            "audio/mp4", "audio/m4a" -> "m4a"
            "audio/flac" -> "flac"
            "audio/wav" -> "wav"
            "audio/ogg" -> "ogg"
            else -> "mp3"
        }
    }

    private fun imageExt(mime: String?): String = when (mime) {
        "image/png" -> "png"
        "image/webp" -> "webp"
        else -> "jpg"
    }

    /**
     * JS가 넘긴 .tapediary 번들 JSON을 앱 내부 저장소(tape_library/)에 저장하고
     * JS가 선반에 추가할 플레이리스트 정보({ok, playlist})를 돌려준다.
     */
    fun importTape(context: Context, jsonText: String): String {
        return try {
            val bundle = JSONObject(jsonText)
            if (bundle.optString("format") != "tapediary.mixtape") return "{}"
            val list = loadImported(context)
            var nextId = (list.maxOfOrNull { it.id } ?: (IMPORTED_BASE_ID - 1)) + 1
            if (nextId < IMPORTED_BASE_ID) nextId = IMPORTED_BASE_ID
            val dir = tapeDir(context)
            val trackIds = JSONArray()
            val tracks = bundle.optJSONArray("tracks") ?: JSONArray()
            for (i in 0 until tracks.length()) {
                val tr = tracks.optJSONObject(i) ?: continue
                val audio = tr.optJSONObject("audio")
                if (audio == null) continue // 음원 데이터가 없는 항목(무음 데모)은 건너뛴다
                val data = audio.optString("data")
                if (data.isBlank()) continue
                val id = nextId++
                val ext = extFor(tr.optString("fileName"), audio.optString("mime"))
                val audioFile = File(dir, "audio_$id.$ext")
                audioFile.writeBytes(b64ToBytes(data))
                var coverFile = ""
                val cover = tr.optJSONObject("cover")
                if (cover != null && cover.optString("data").isNotBlank()) {
                    val cf = File(dir, "cover_$id.${imageExt(cover.optString("mime"))}")
                    cf.writeBytes(b64ToBytes(cover.optString("data")))
                    coverFile = cf.absolutePath
                    // 원본이 너무 크면 1024px JPEG로 다시 저장
                    try {
                        val bmp = decodeScaled(cf.readBytes(), ART_MAX_PX)
                        if (bmp != null) {
                            val bos = ByteArrayOutputStream()
                            bmp.compress(Bitmap.CompressFormat.JPEG, ART_QUALITY, bos)
                            File(dir, "cover_$id.jpg").writeBytes(bos.toByteArray())
                            if (cf.absolutePath != File(dir, "cover_$id.jpg").absolutePath) cf.delete()
                            coverFile = File(dir, "cover_$id.jpg").absolutePath
                        }
                    } catch (_: Exception) {
                    }
                }
                val entry = ImportedEntry(
                    id = id,
                    title = Id3Tags.clean(tr.optString("title")).ifBlank { "제목 없음" },
                    artist = Id3Tags.clean(tr.optString("artist")),
                    album = Id3Tags.clean(tr.optString("album")),
                    duration = tr.optLong("durationMs"),
                    lyrics = tr.optString("lyrics"),
                    audioFile = audioFile.absolutePath,
                    coverFile = coverFile,
                    fileName = tr.optString("fileName").ifBlank { audioFile.name },
                    mime = audio.optString("mime").ifBlank { guessMime(audioFile.name) }
                )
                list.add(entry)
                trackIds.put(id.toString())
            }
            saveImported(context, list)
            val pl = JSONObject()
            pl.put("id", "pl-imp-" + System.currentTimeMillis().toString(36))
            pl.put("title", bundle.optString("title").ifBlank { "공유받은 믹스테이프" })
            pl.put("artist", "믹스테이프")
            pl.put("trackIds", trackIds)
            pl.put("color", bundle.optString("color"))
            pl.put("caseStyle", bundle.optString("caseStyle").ifBlank { "clear" })
            pl.put("labelStyle", bundle.optString("labelStyle").ifBlank { "classic" })
            pl.put("memo", bundle.optString("memo"))
            pl.put("date", bundle.optString("date"))
            pl.put("seed", bundle.optDouble("seed", 3.3))
            pl.put("spine", bundle.optString("spine"))
            pl.put("spineInk", bundle.optString("spineInk"))
            playlistCoverDataUrl(bundle.optJSONObject("cover"))?.let { pl.put("coverUrl", it) }
            pl.put("imported", true)
            val res = JSONObject()
            res.put("ok", true)
            res.put("playlist", pl)
            res.toString()
        } catch (_: Exception) {
            "{}"
        }
    }

    private fun readAllBytes(context: Context, uri: Uri): ByteArray? = try {
        context.contentResolver.openInputStream(uri)?.use { it.readBytes() }
    } catch (_: Exception) {
        null
    }

    private fun coverBytesFor(context: Context, id: Long): Pair<String, ByteArray>? {
        val e = loadImported(context).firstOrNull { it.id == id }
        if (e != null) {
            if (e.coverFile.isBlank()) return null
            val f = File(e.coverFile)
            if (!f.exists()) return null
            return "image/jpeg" to f.readBytes()
        }
        val uri = uriFor(context, id)
        val mmr = MediaMetadataRetriever()
        try {
            setMmrSource(mmr, context, uri)
            val bytes = mmr.embeddedPicture
            if (bytes != null && bytes.isNotEmpty()) {
                val bmp = decodeScaled(bytes, 512)
                if (bmp != null) {
                    val bos = ByteArrayOutputStream()
                    bmp.compress(Bitmap.CompressFormat.JPEG, ART_QUALITY, bos)
                    return "image/jpeg" to bos.toByteArray()
                }
            }
        } catch (_: Exception) {
        } finally {
            try { mmr.release() } catch (_: Exception) {}
        }
        try {
            val meta = metaFor(context, id)
            if (meta != null && meta.albumId > 0 && Build.VERSION.SDK_INT >= 29) {
                val albumUri = ContentUris.withAppendedId(MediaStore.Audio.Albums.EXTERNAL_CONTENT_URI, meta.albumId)
                val bmp = context.contentResolver.loadThumbnail(albumUri, Size(512, 512), null)
                if (bmp != null) {
                    val bos = ByteArrayOutputStream()
                    bmp.compress(Bitmap.CompressFormat.JPEG, ART_QUALITY, bos)
                    return "image/jpeg" to bos.toByteArray()
                }
            }
        } catch (_: Exception) {
        }
        return null
    }

    /**
     * JS가 만든 공유 스펙(제목·스타일·트랙 메타데이터, 웹에서 고른 파일은 base64 포함)에
     * 기기 라이브러리 음원·커버·가사를 채워 완전한 .tapediary JSON을 만든다.
     */
    fun buildTapeBundleJson(context: Context, specJson: String): Pair<String, String>? {
        return try {
            val spec = JSONObject(specJson)
            val out = JSONObject()
            out.put("format", "tapediary.mixtape")
            out.put("version", 1)
            out.put("title", spec.optString("title", "믹스테이프"))
            out.put("memo", spec.optString("memo"))
            out.put("date", spec.optString("date"))
            out.put("color", spec.optString("color"))
            out.put("caseStyle", spec.optString("caseStyle"))
            out.put("labelStyle", spec.optString("labelStyle"))
            out.put("seed", spec.optDouble("seed", 3.3))
            out.put("spine", spec.optString("spine"))
            out.put("spineInk", spec.optString("spineInk"))
            val coverSpec = spec.optJSONObject("cover")
            if (coverSpec != null) out.put("cover", coverSpec)
            val inTracks = spec.optJSONArray("tracks") ?: JSONArray()
            val outTracks = JSONArray()
            for (i in 0 until inTracks.length()) {
                val tr = inTracks.optJSONObject(i) ?: continue
                val o = JSONObject()
                o.put("title", tr.optString("title"))
                o.put("artist", tr.optString("artist"))
                o.put("album", tr.optString("album"))
                o.put("durationMs", tr.optLong("durationMs"))
                var lyrics = tr.optString("lyrics")
                var audioOut: JSONObject? = tr.optJSONObject("audio")
                var coverOut: JSONObject? = tr.optJSONObject("cover")
                val fileName = tr.optString("fileName")
                o.put("fileName", fileName)
                val nid = tr.optString("nativeId").toLongOrNull()
                if (nid != null) {
                    if (audioOut == null) {
                        val e = loadImported(context).firstOrNull { it.id == nid }
                        val bytes = if (e != null && e.audioFile.isNotBlank()) File(e.audioFile).readBytes() else readAllBytes(context, uriFor(context, nid))
                        if (bytes != null) {
                            audioOut = JSONObject()
                            audioOut.put("mime", e?.mime ?: guessMime(fileName))
                            audioOut.put("data", bytesToB64(bytes))
                        }
                    }
                    if (coverOut == null) {
                        val cv = coverBytesFor(context, nid)
                        if (cv != null) {
                            coverOut = JSONObject()
                            coverOut.put("mime", cv.first)
                            coverOut.put("data", bytesToB64(cv.second))
                        }
                    }
                    if (lyrics.isBlank()) lyrics = lyricsForTrack(context, nid)
                }
                if (lyrics.isNotBlank()) o.put("lyrics", lyrics)
                if (audioOut != null) o.put("audio", audioOut)
                if (coverOut != null) o.put("cover", coverOut)
                outTracks.put(o)
            }
            out.put("tracks", outTracks)
            val safe = (spec.optString("title", "mixtape").ifBlank { "mixtape" }).replace(Regex("[\\\\/:*?\"<>|]"), "_")
            safe to out.toString()
        } catch (_: Exception) {
            null
        }
    }

    /**
     * .tapediary JSON을 기기의 다운로드(Downloads) 폴더에 저장한다(Android 10 / API 29 이상).
     * 같은 이름의 파일이 있으면 덮어쓰지 않고 "제목 (1).tapediary"처럼 빈 이름을 골라 저장하며,
     * 실제로 저장된 표시 파일명을 돌려준다. 저장하지 못하면 null.
     */
    fun saveTapeToDownloads(context: Context, fileName: String, json: String): String? {
        if (Build.VERSION.SDK_INT < 29) return null
        return try {
            val resolver = context.contentResolver
            val collection = MediaStore.Downloads.EXTERNAL_CONTENT_URI
            val relPath = Environment.DIRECTORY_DOWNLOADS + "/"
            val base = fileName.removeSuffix(".tapediary").ifBlank { "mixtape" }
            val existing = HashSet<String>()
            try {
                resolver.query(
                    collection,
                    arrayOf(MediaStore.Downloads.DISPLAY_NAME),
                    MediaStore.Downloads.RELATIVE_PATH + " = ?",
                    arrayOf(relPath),
                    null
                )?.use { c ->
                    while (c.moveToNext()) {
                        c.getString(0)?.let { existing.add(it.lowercase()) }
                    }
                }
            } catch (_: Exception) {
            }
            var candidate = "$base.tapediary"
            var n = 1
            while (existing.contains(candidate.lowercase())) {
                candidate = "$base ($n).tapediary"
                n++
            }
            val values = ContentValues().apply {
                put(MediaStore.Downloads.DISPLAY_NAME, candidate)
                put(MediaStore.Downloads.MIME_TYPE, "application/octet-stream")
                put(MediaStore.Downloads.RELATIVE_PATH, relPath)
                put(MediaStore.Downloads.IS_PENDING, 1)
            }
            val uri = resolver.insert(collection, values) ?: return null
            try {
                val os = resolver.openOutputStream(uri) ?: throw IllegalStateException("no stream")
                os.use {
                    it.write(json.toByteArray(Charsets.UTF_8))
                    it.flush()
                }
                resolver.update(uri, ContentValues().apply { put(MediaStore.Downloads.IS_PENDING, 0) }, null, null)
                // MediaStore가 이름을 바꿨을 수 있어 실제 표시 이름을 다시 읽는다
                var actual = candidate
                try {
                    resolver.query(uri, arrayOf(MediaStore.Downloads.DISPLAY_NAME), null, null, null)?.use { c ->
                        if (c.moveToFirst()) c.getString(0)?.let { if (it.isNotBlank()) actual = it }
                    }
                } catch (_: Exception) {
                }
                actual
            } catch (_: Exception) {
                try { resolver.delete(uri, null, null) } catch (_: Exception) {}
                null
            }
        } catch (_: Exception) {
            null
        }
    }
}
