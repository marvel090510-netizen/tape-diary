package com.tape.diary

import android.content.ContentUris
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import android.util.Base64
import android.util.LruCache
import android.util.Size
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream

/**
 * MediaStore에서 폰에 저장된 음원 목록을 읽어 JS가 쓰는 JSON 문자열로 돌려준다.
 * (음원 파일 하나 = 카세트 한 개)
 *
 * - Android 13(API 33)+ : READ_MEDIA_AUDIO / 이하 : READ_EXTERNAL_STORAGE (매니페스트·MainActivity에서 요청)
 * - 앨범아트는 앨범 단위로 한 번만 조회해 data:image/jpeg;base64 URL로 싣고, 같은 앨범 트랙에는
 *   첫 트랙에만 `art`를 넣고 모든 트랙에 `albumId`를 넣는다(JSON 크기 절약 · JS가 albumId로 공유).
 */
object TrackRepository {

    private const val MAX_TRACKS = 300
    private const val ART_MAX_PX = 192

    // key -> data URL (실패는 ""로 기억해 재시도를 막는다)
    private val artCache = object : LruCache<String, String>(96) {
        override fun sizeOf(key: String, value: String): Int = 1
    }

    fun query(context: Context, includeArt: Boolean = true): String {
        val arr = JSONArray()
        val resolver = context.contentResolver
        val uri = MediaStore.Audio.Media.EXTERNAL_CONTENT_URI
        val hasAlbumIdCol = Build.VERSION.SDK_INT >= 29
        val projectionList = ArrayList<String>()
        projectionList.add(MediaStore.Audio.Media._ID)
        projectionList.add(MediaStore.Audio.Media.TITLE)
        projectionList.add(MediaStore.Audio.Media.ARTIST)
        projectionList.add(MediaStore.Audio.Media.ALBUM)
        projectionList.add(MediaStore.Audio.Media.DURATION)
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
                val albumIdCol = if (hasAlbumIdCol) cursor.getColumnIndex(MediaStore.Audio.Media.ALBUM_ID) else -1

                while (cursor.moveToNext() && arr.length() < MAX_TRACKS) {
                    val id = cursor.getLong(idCol)
                    val albumName = cursor.getString(albumCol) ?: ""
                    val albumId = if (albumIdCol >= 0) cursor.getLong(albumIdCol) else -1L
                    val albumKey = if (albumId > 0) "a$albumId" else "n$albumName"
                    val o = JSONObject()
                    o.put("id", id.toString())
                    o.put("title", cursor.getString(titleCol) ?: "제목 없음")
                    o.put("artist", cursor.getString(artistCol) ?: "")
                    o.put("album", albumName)
                    o.put("albumId", albumKey)
                    o.put("duration", cursor.getLong(durCol))
                    if (includeArt && sentArtAlbums.add(albumKey)) {
                        val trackUri = ContentUris.withAppendedId(uri, id)
                        val art = albumArt(context, albumId, trackUri, albumKey)
                        if (art != null) o.put("art", art)
                    }
                    arr.put(o)
                }
            }
        } catch (_: Exception) {
            // 권한이 아직 없거나 조회에 실패하면 빈 목록을 돌려준다
        }
        return arr.toString()
    }

    /** 재생 목록(자동 다음 곡) 구성용 — 가벼운 ID 목록만 같은 정렬로 돌려준다. */
    fun trackIds(context: Context): List<Long> {
        val ids = ArrayList<Long>()
        val uri = MediaStore.Audio.Media.EXTERNAL_CONTENT_URI
        val projection = arrayOf(MediaStore.Audio.Media._ID)
        val selection =
            "${MediaStore.Audio.Media.IS_MUSIC} != 0 AND ${MediaStore.Audio.Media.DURATION} >= 1000"
        val sort = "${MediaStore.Audio.Media.DATE_ADDED} DESC"
        try {
            context.contentResolver.query(uri, projection, selection, null, sort)?.use { cursor ->
                val idCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media._ID)
                while (cursor.moveToNext() && ids.size < MAX_TRACKS) {
                    ids.add(cursor.getLong(idCol))
                }
            }
        } catch (_: Exception) {
        }
        return ids
    }

    /**
     * 앨범아트를 JPEG data URL로 만든다.
     * API 29+는 ContentResolver.loadThumbnail(앨범 URI), 실패하면 MediaMetadataRetriever의 embeddedPicture.
     */
    private fun albumArt(context: Context, albumId: Long, trackUri: Uri, key: String): String? {
        val cached = artCache.get(key)
        if (cached != null) return if (cached.isEmpty()) null else cached

        var bmp: Bitmap? = null
        if (Build.VERSION.SDK_INT >= 29 && albumId > 0) {
            try {
                val albumUri = ContentUris.withAppendedId(MediaStore.Audio.Albums.EXTERNAL_CONTENT_URI, albumId)
                bmp = context.contentResolver.loadThumbnail(albumUri, Size(ART_MAX_PX, ART_MAX_PX), null)
            } catch (_: Exception) {
            }
        }
        if (bmp == null) {
            val mmr = MediaMetadataRetriever()
            try {
                mmr.setDataSource(context, trackUri)
                val bytes = mmr.embeddedPicture
                if (bytes != null && bytes.isNotEmpty()) {
                    bmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
                }
            } catch (_: Exception) {
            } finally {
                try { mmr.release() } catch (_: Exception) {}
            }
        }
        if (bmp == null) {
            artCache.put(key, "")
            return null
        }
        return try {
            val scaled = scaleDown(bmp, ART_MAX_PX)
            val bos = ByteArrayOutputStream()
            scaled.compress(Bitmap.CompressFormat.JPEG, 62, bos)
            val dataUrl = "data:image/jpeg;base64," + Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP)
            artCache.put(key, dataUrl)
            dataUrl
        } catch (_: Exception) {
            artCache.put(key, "")
            null
        }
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
}
