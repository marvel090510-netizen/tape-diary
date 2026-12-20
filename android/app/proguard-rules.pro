# 테이프 다이어리 — ProGuard 규칙 (release 난독화는 사용하지 않음)
-keepclassmembers class com.tape.diary.NativeBridge {
    @android.webkit.JavascriptInterface <methods>;
}
