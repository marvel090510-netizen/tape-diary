package com.tape.diary

import org.json.JSONObject
import java.util.Locale

/**
 * Kotlin → WebView JS(window.TapeNative.*) 이벤트 전달.
 * MainActivity가 webView.evaluateJavascript를 emit에 연결한다.
 */
object JsBridge {

    @Volatile
    var emit: ((String) -> Unit)? = null

    private fun send(js: String) {
        emit?.invoke(js)
    }

    private fun quote(s: String): String = JSONObject.quote(s)

    fun sendTracks(json: String) {
        send("window.TapeNative && window.TapeNative.onTracks(${quote(json)})")
    }

    fun sendState(status: String, position: Long, duration: Long, trackId: String) {
        val o = JSONObject()
        o.put("status", status)
        o.put("position", position)
        o.put("duration", duration)
        o.put("trackId", trackId)
        send("window.TapeNative && window.TapeNative.onState(${quote(o.toString())})")
    }

    fun sendLevel(l: Float, r: Float) {
        val ls = String.format(Locale.US, "%.3f", l)
        val rs = String.format(Locale.US, "%.3f", r)
        send("window.TapeNative && window.TapeNative.onLevel($ls, $rs)")
    }

    fun sendError(msg: String) {
        send("window.TapeNative && window.TapeNative.onError(${quote(msg)})")
    }

    /** 외부(카톡·파일 앱 공유/열기)에서 받은 .tapediary 가져오기 결과({ok, playlist}) */
    fun sendExternalTape(resultJson: String) {
        send("window.TapeNative && window.TapeNative.onExternalTape(${quote(resultJson)})")
    }

    /** .tapediary 파일 저장 결과({ok, fileName, location} 또는 {ok:false, cancelled/error}) */
    fun sendTapeSaved(resultJson: String) {
        send("window.TapeNative && window.TapeNative.onTapeSaved(${quote(resultJson)})")
    }
}
