package com.tape.diary

import android.content.Context
import android.provider.MediaStore
import org.json.JSONArray
import org.json.JSONObject

/**
 * MediaStore에서 폰에 저장된 음원 목록을 읽어 JS가 쓰는 JSON 문자열로 돌려준다.
 * (음원 파일 하나 = 카세트 한 개)
 */
object TrackRepository {

    fun query(context: Context): String {
        val arr = JSONArray()
        val resolver = context.contentResolver
        val uri = MediaStore.Audio.Media.EXTERNAL_CONTENT_URI
        val projection = arrayOf(
            MediaStore.Audio.Media._ID,
            MediaStore.Audio.Media.TITLE,
            MediaStore.Audio.Media.ARTIST,
            MediaStore.Audio.Media.ALBUM,
            MediaStore.Audio.Media.DURATION
        )
        val selection =
            "${MediaStore.Audio.Media.IS_MUSIC} != 0 AND ${MediaStore.Audio.Media.DURATION} >= 1000"
        val sort = "${MediaStore.Audio.Media.DATE_ADDED} DESC"

        try {
            resolver.query(uri, projection, selection, null, sort)?.use { cursor ->
                val idCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media._ID)
                val titleCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.TITLE)
                val artistCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.ARTIST)
                val albumCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.ALBUM)
                val durCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.DURATION)

                while (cursor.moveToNext() && arr.length() < 300) {
                    val o = JSONObject()
                    o.put("id", cursor.getLong(idCol).toString())
                    o.put("title", cursor.getString(titleCol) ?: "제목 없음")
                    o.put("artist", cursor.getString(artistCol) ?: "")
                    o.put("album", cursor.getString(albumCol) ?: "")
                    o.put("duration", cursor.getLong(durCol))
                    arr.put(o)
                }
            }
        } catch (_: Exception) {
            // 권한이 아직 없거나 조회에 실패하면 빈 목록을 돌려준다
        }
        return arr.toString()
    }
}
