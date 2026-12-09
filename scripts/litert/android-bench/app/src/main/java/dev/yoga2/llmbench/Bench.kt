package dev.yoga2.llmbench

import android.app.Activity
import android.os.Bundle
import android.util.Log
import com.google.ai.edge.litertlm.Backend
import com.google.ai.edge.litertlm.Engine
import com.google.ai.edge.litertlm.EngineConfig
import com.google.ai.edge.litertlm.InputData
import com.google.ai.edge.litertlm.LogSeverity
import com.google.ai.edge.litertlm.SamplerConfig
import com.google.ai.edge.litertlm.SessionConfig
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

// Times the 34 voice commands on the phone.
//   adb push gemma.litertlm phone-gemma.json /sdcard/Android/data/dev.yoga2.llmbench/files/
//   adb shell am start -n dev.yoga2.llmbench/.Bench --es model gemma.litertlm --es prompts phone-gemma.json --es backend cpu
// Writes result-<model>-<backend>.json next to them; logcat tag LLMBENCH shows progress.
// "full": a fresh session reads the whole prompt for every sentence (what the app does today).
// "cached": the fixed part is read once; each sentence clones that session and reads only itself.
class Bench : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    val dir = getExternalFilesDir(null)!!
    val model = intent.getStringExtra("model") ?: "model.litertlm"
    val prompts = intent.getStringExtra("prompts") ?: "phone.json"
    val backendName = intent.getStringExtra("backend") ?: "cpu"
    val threads = intent.getIntExtra("threads", 0)
    Thread {
      val out = File(dir, "result-${model.substringBefore('.')}-$backendName${if (threads > 0) "-t$threads" else ""}.json")
      val result = JSONObject().put("model", model).put("backend", backendName).put("threads", threads)
      try {
        run(dir, model, prompts, backendName, threads, result)
        result.put("ok", true)
      } catch (t: Throwable) {
        Log.e(TAG, "failed", t)
        result.put("ok", false).put("error", t.toString())
      }
      out.writeText(result.toString(1))
      Log.i(TAG, "DONE ${out.name}")
      runOnUiThread { finish() }
    }.start()
  }

  private fun run(dir: File, model: String, prompts: String, backendName: String, threads: Int, result: JSONObject) {
    Engine.setNativeMinLogSeverity(LogSeverity.ERROR)
    val p = JSONObject(File(dir, prompts).readText())
    val backend = when (backendName) {
      "gpu" -> Backend.GPU()
      "npu" -> Backend.NPU(applicationInfo.nativeLibraryDir)
      else -> if (threads > 0) Backend.CPU(threadCount = threads) else Backend.CPU()
    }
    var t = System.nanoTime()
    val engine = Engine(EngineConfig(modelPath = File(dir, model).path, backend = backend, maxNumTokens = 2048, cacheDir = cacheDir.path))
    engine.initialize()
    result.put("loadSeconds", secs(t))
    Log.i(TAG, "loaded in ${result.getDouble("loadSeconds")} s")
    val config = SessionConfig(samplerConfig = SamplerConfig(topK = 1, topP = 1.0, temperature = 0.0))  // 0.20.1 has no maxOutputTokens; the answer ends at the end-of-turn token
    val prefix = p.getString("prefix"); val before = p.getString("before"); val after = p.getString("after")
    val cases = p.getJSONArray("cases")

    for (mode in listOf("full", "cached")) {
      val rows = JSONArray()
      t = System.nanoTime()
      val base = if (mode == "cached") engine.createSession(config).also { it.runPrefill(listOf(InputData.Text(prefix))) } else null
      if (base != null) result.put("prefixOnceSeconds", secs(t))
      for (i in 0 until cases.length()) {
        val c = cases.getJSONObject(i)
        val sentence = before + c.getString("text") + after
        t = System.nanoTime()
        val s = base?.clone() ?: engine.createSession(config)
        s.runPrefill(listOf(InputData.Text(if (base == null) prefix + sentence else sentence)))
        val reply = s.runDecode().trim()
        val seconds = secs(t)
        s.close()
        rows.put(JSONObject().put("text", c.getString("text")).put("expect", c.opt("expect")).put("reply", reply).put("seconds", seconds))
        Log.i(TAG, "$mode ${"%.2f".format(seconds)}s ${c.getString("text")} -> $reply")
      }
      base?.close()
      result.put(mode, rows)
    }
    engine.close()
  }

  private fun secs(start: Long) = (System.nanoTime() - start) / 1e9

  companion object { const val TAG = "LLMBENCH" }
}
