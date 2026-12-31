# What R8 must not remove or rename: names that something R8 cannot see looks for while the app runs.
# Google Play asks for R8 from 2027-02-15 (docs/STORE_ANDROID.md 「程式碼最佳化」). A new library that is reached by name
# from a .so, from the page or from the manifest needs its rule here, and a test on both phones (the dev version is made
# with the same rules, android/app/build.gradle). Keep the rules narrow: everything kept counts against the 25 %.

# The page calls these by name (window.Yoga2SpeechNative.microphonePeak()…): the microphone, the voice, the local AI,
# saving files, settings, the wake lock, heat, 「讓 AI 操作」. Without the annotation at run time WebView offers none of them.
-keepattributes RuntimeVisibleAnnotations
-keepclassmembers class * { @android.webkit.JavascriptInterface <methods>; }

# Speech recognition (libs/sherpa-onnx.aar, its proguard.txt is empty): libsherpa-onnx-jni.so reads the fields of the
# settings classes and makes its result classes by name.
-keep class com.k2fsa.sherpa.onnx.** { *; }

# The local AI (LiteRT-LM): liblitertlm_jni.so looks up classes, getters and the callbacks onNext/onDone/onError by name; without
# this the app aborts with 「mid == null」 (google-ai-edge/LiteRT-LM issue 3739). Written here because not every version
# of the library brings its own rule.
-keep class com.google.ai.edge.litertlm.** { *; }

# WorkManager comes with LiteRT and starts with the app: androidx.startup makes its Room database by reflection. The
# library's own rule keeps the class but not the constructor, and the app ends at once when it opens.
-keep class * extends androidx.room.RoomDatabase { <init>(); }

# The phone's own AI (Gemini Nano, ML Kit): ML Kit finds its parts by the class names in the manifest and makes them by
# reflection. The library's own rule keeps the class but not the constructor, and asking for Gemini Nano then ends in a
# NullPointerException (seen on the Pixel 7, 2027-01-01).
-keep class * implements com.google.firebase.components.ComponentRegistrar { <init>(); }

# Optional parts of ML Kit GenAI and Room that are not in the app (they were not there before R8 either).
-dontwarn androidx.appfunctions.**
-dontwarn androidx.paging.**

# Line numbers in a crash report; Google Play turns the names back with the map inside the AAB.
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
