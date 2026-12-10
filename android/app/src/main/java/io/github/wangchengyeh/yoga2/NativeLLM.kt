package io.github.wangchengyeh.yoga2

import android.app.ActivityManager
import android.app.AlertDialog
import android.content.Context
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.StatFs
import android.util.Log
import android.webkit.JavascriptInterface
import android.webkit.WebView
import com.google.ai.edge.litertlm.Backend
import com.google.ai.edge.litertlm.Contents
import com.google.ai.edge.litertlm.ConversationConfig
import com.google.ai.edge.litertlm.Engine
import com.google.ai.edge.litertlm.EngineConfig
import com.google.ai.edge.litertlm.InputData
import com.google.ai.edge.litertlm.LogSeverity
import com.google.ai.edge.litertlm.Message
import com.google.ai.edge.litertlm.ResponseCallback
import com.google.ai.edge.litertlm.SamplerConfig
import com.google.ai.edge.litertlm.Session
import com.google.ai.edge.litertlm.SessionConfig
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

/**
 * The local AI in native code (LiteRT-LM), for the page's window.__yoga2NativeLLM (llm-shim.js).
 * The page decides the order to try (src/llm-choice.js: Gemma 4, the NPU file made for this chip, then the CPU);
 * this class carries it out: the model folder, downloads (only with the person's OK),
 * loading with a crash guard, and answering.
 *
 * Model folder: Android/data/<package>/files/models/. A .litertlm put there by hand
 * (adb push) is used without downloading.
 */
class NativeLLM(private val activity: MainActivity, private val webView: WebView) {
  private val main = Handler(Looper.getMainLooper())
  private val worker = Executors.newSingleThreadExecutor { Thread(it, "yoga2-llm") }
  private val prefs = activity.getSharedPreferences("llm", Context.MODE_PRIVATE)
  private val version = activity.packageManager.getPackageInfo(activity.packageName, 0).longVersionCode
  val folder: File = File(activity.getExternalFilesDir(null), "models").apply { mkdirs() }

  private var engine: Engine? = null
  private var running: JSONObject? = null // the candidate that loaded
  private var cachedPrefix: String? = null
  private var cachedBase: Session? = null
  @Volatile private var activeId = -1
  @Volatile private var activeSession: Session? = null
  private val cancelled = HashSet<Int>()

  init {
    Engine.setNativeMinLogSeverity(LogSeverity.ERROR)
    // A load that killed the app last time: the marker is still there, so never try that again.
    prefs.getString("trying", null)?.let { markFailed(it); prefs.edit().remove("trying").apply() }
  }

  @JavascriptInterface
  fun post(json: String) {
    val msg = try { JSONObject(json) } catch (e: Exception) { return }
    val id = msg.optInt("id")
    when (msg.optString("cmd")) {
      "probe" -> reply(id, probe())
      "load" -> worker.execute { load(id, msg) }
      "generate" -> worker.execute { generate(id, msg) }
      "cancel" -> cancel(msg.optInt("target"))
    }
  }

  // ---- device facts for llm-choice.js ----
  private fun probe(): JSONObject {
    val mem = ActivityManager.MemoryInfo().also { (activity.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager).getMemoryInfo(it) }
    val present = JSONArray().apply { folder.listFiles()?.filter { it.isFile && it.name.endsWith(".litertlm") }?.sortedBy { it.name }?.forEach { put(it.name) } }
    val failed = JSONArray().apply { failedSet().forEach { put(it) } }
    val remembered = prefs.getString("remembered", null)?.split('|')?.takeIf { it.size == 3 && it[2] == version.toString() }
      ?.let { JSONObject().put("file", it[0]).put("backend", it[1]) }
    return JSONObject().put("soc", if (Build.VERSION.SDK_INT >= 31) Build.SOC_MODEL else "")
      .put("ramMB", mem.totalMem / (1024 * 1024)).put("freeBytes", StatFs(folder.path).availableBytes)
      .put("present", present).put("failed", failed).put("remembered", remembered ?: JSONObject.NULL)
  }

  private fun failedSet(): Set<String> = (prefs.getStringSet("failed", emptySet()) ?: emptySet())
    .filter { it.endsWith("|$version") }.map { it.substringBeforeLast('|') }.toSet()

  private fun markFailed(key: String) {
    // key is file|backend|version; failures are forgotten when the app is updated.
    prefs.edit().putStringSet("failed", (prefs.getStringSet("failed", emptySet()) ?: emptySet()) + key).apply()
  }

  // ---- load: try the candidates in the page's order ----
  private fun load(id: Int, msg: JSONObject) {
    closeEngine()
    val candidates = msg.optJSONArray("candidates") ?: JSONArray()
    val contextWindow = msg.optInt("contextWindow", 2048).coerceIn(1024, 4096)
    val errors = ArrayList<String>()
    for (i in 0 until candidates.length()) {
      val c = candidates.getJSONObject(i)
      val name = c.getString("file"); val backendName = c.getString("backend")
      val file = File(folder, name)
      if (!file.exists()) {
        when (download(id, c, file)) {
          Download.DONE -> {}
          Download.DECLINED -> { fail(id, "DOWNLOAD_DECLINED", "沒有下載 AI 模型；固定的語音指令仍可使用。"); return }
          Download.FAILED -> { errors += "$name: download failed"; continue }
        }
      }
      progress(id, 1.0, "載入 ${c.optString("label")}（${backendName.uppercase()}）…")
      val key = "$name|$backendName|$version"
      prefs.edit().putString("trying", key).commit() // commit: must be on disk if the load kills the app
      try {
        val backend = when (backendName) {
          "npu" -> if (name.contains("Google_Tensor")) Backend.GOOGLE_TENSOR() else Backend.NPU(activity.applicationInfo.nativeLibraryDir)
          "gpu" -> Backend.GPU()
          else -> Backend.CPU()
        }
        val e = Engine(EngineConfig(modelPath = file.path, backend = backend, maxNumTokens = contextWindow, cacheDir = activity.cacheDir.path))
        e.initialize()
        engine = e; running = c
        prefs.edit().remove("trying").putString("remembered", "$name|$backendName|$version").apply()
        Log.i(TAG, "loaded $name on $backendName")
        reply(id, JSONObject().put("file", name).put("backend", backendName).put("contextWindow", contextWindow))
        return
      } catch (t: Throwable) {
        prefs.edit().remove("trying").apply()
        markFailed(key)
        errors += "$name on $backendName: ${t.message ?: t}"
        Log.w(TAG, "load failed: $name on $backendName", t)
      }
    }
    fail(id, "LOAD_FAILED", errors.joinToString("; ").ifEmpty { "no candidates" }.take(400))
  }

  private enum class Download { DONE, DECLINED, FAILED }

  private fun download(id: Int, c: JSONObject, file: File): Download {
    val url = c.optString("url").takeIf { it.startsWith("https://") } ?: return Download.FAILED
    val bytes = c.optLong("bytes"); val sha = c.optString("sha256")
    if (!askDownload(c.optString("label"), bytes)) return Download.DECLINED
    val part = File(folder, file.name + ".part")
    return try {
      var tries = 0
      while (part.length() < bytes && tries++ < 5) {
        val conn = URL(url).openConnection() as HttpURLConnection
        conn.connectTimeout = 20000; conn.readTimeout = 60000; conn.instanceFollowRedirects = true
        if (part.length() > 0) conn.setRequestProperty("Range", "bytes=${part.length()}-")
        val resumed = conn.responseCode == 206
        if (conn.responseCode != 200 && !resumed) throw IllegalStateException("HTTP ${conn.responseCode}")
        conn.inputStream.use { input ->
          FileOutputStream(part, resumed).use { out ->
            val buf = ByteArray(1 shl 20); var last = 0L
            while (true) {
              val n = input.read(buf); if (n < 0) break
              out.write(buf, 0, n)
              val done = part.length()
              if (done - last > 20_000_000) { last = done; progress(id, done.toDouble() / bytes, "下載 ${c.optString("label")}：${done / 1_000_000} / ${bytes / 1_000_000} MB") }
            }
          }
        }
      }
      if (part.length() != bytes) throw IllegalStateException("size ${part.length()} != $bytes")
      progress(id, 1.0, "檢查下載的檔案…")
      if (sha.isNotEmpty() && sha256(part) != sha) { part.delete(); throw IllegalStateException("checksum mismatch") }
      if (!part.renameTo(file)) throw IllegalStateException("rename failed")
      Download.DONE
    } catch (t: Throwable) {
      Log.w(TAG, "download failed", t); Download.FAILED
    }
  }

  private fun askDownload(label: String, bytes: Long): Boolean {
    val answer = AtomicBoolean(false); val done = CountDownLatch(1)
    main.post {
      AlertDialog.Builder(activity)
        .setTitle("下載本機 AI 模型")
        .setMessage("$label，約 ${"%.1f".format(bytes / 1e9)} GB。下載一次後可以離線使用。建議連 Wi-Fi。")
        .setPositiveButton("下載") { _, _ -> answer.set(true); done.countDown() }
        .setNegativeButton("先不要") { _, _ -> done.countDown() }
        .setOnCancelListener { done.countDown() }
        .show()
    }
    done.await()
    return answer.get()
  }

  private fun sha256(file: File): String {
    val md = MessageDigest.getInstance("SHA-256")
    file.inputStream().use { val buf = ByteArray(1 shl 20); while (true) { val n = it.read(buf); if (n < 0) break; md.update(buf, 0, n) } }
    return md.digest().joinToString("") { "%02x".format(it) }
  }

  // ---- generate ----
  private fun generate(id: Int, msg: JSONObject) {
    val e = engine ?: return fail(id, "NOT_LOADED", "AI is not loaded")
    synchronized(cancelled) { if (cancelled.remove(id)) return reply(id, JSONObject().put("text", "")) }
    val maxTokens = msg.optInt("maxTokens", 160)
    val temperature = msg.optDouble("temperature", 0.3)
    val sampler = if (temperature <= 0.0) SamplerConfig(topK = 1, topP = 1.0, temperature = 0.0) else SamplerConfig(topK = 40, topP = 0.95, temperature = temperature)
    activeId = id
    try {
      val text = if (msg.isNull("prompt")) conversation(e, msg, sampler, maxTokens) else session(e, msg, sampler, maxTokens)
      reply(id, JSONObject().put("text", text))
    } catch (t: Throwable) {
      if (synchronized(cancelled) { cancelled.remove(id) }) reply(id, JSONObject().put("text", ""))
      else fail(id, "GENERATE_FAILED", t.message ?: t.toString())
    } finally { activeId = -1; activeSession = null }
  }

  // The page rendered the messages in the model's own format. On the CPU the fixed part (system text
  // and examples, the same for every voice command) is read once and kept; each request clones it.
  // On the GPU cloning made the Pixel 4 slower (3.8 s vs 2.1 s), so the GPU reads everything each time.
  private fun session(e: Engine, msg: JSONObject, sampler: SamplerConfig, maxTokens: Int): String {
    val prefix = msg.optString("prefix"); val prompt = msg.getString("prompt")
    val config = SessionConfig(sampler)
    val keep = running?.optString("backend") == "cpu" && prefix.isNotEmpty()
    if (keep && cachedPrefix != prefix) {
      cachedBase?.close(); cachedBase = null; cachedPrefix = null
      cachedBase = e.createSession(config).also { it.runPrefill(listOf(InputData.Text(prefix))) }
      cachedPrefix = prefix
    }
    val s: Session = if (keep) cachedBase!!.clone() else e.createSession(config)
    activeSession = s
    try { return stream(s, if (keep) prompt else prefix + prompt, maxTokens) } finally { s.close() }
  }

  // Collects the answer and stops it at maxTokens (each streamed piece is about one token).
  private fun stream(s: Session, input: String, maxTokens: Int): String {
    val out = StringBuilder(); val done = CountDownLatch(1); var error: Throwable? = null; var pieces = 0
    s.generateContentStream(listOf(InputData.Text(input)), object : ResponseCallback {
      override fun onNext(response: String) { out.append(response); if (++pieces >= maxTokens) try { s.cancelProcess() } catch (_: Throwable) {} }
      override fun onDone() { done.countDown() }
      override fun onError(throwable: Throwable) { if (pieces < maxTokens) error = throwable; done.countDown() }
    })
    if (!done.await(120, TimeUnit.SECONDS)) { try { s.cancelProcess() } catch (_: Throwable) {}; throw IllegalStateException("no answer within 120 s") }
    error?.let { throw it }
    return out.toString().trim()
  }

  // A model file put in by hand that is not in the list: let LiteRT-LM apply the file's own chat template.
  private fun conversation(e: Engine, msg: JSONObject, sampler: SamplerConfig, maxTokens: Int): String {
    val messages = msg.getJSONArray("messages")
    var system: Contents? = null; val history = ArrayList<Message>(); var last = ""
    for (i in 0 until messages.length()) {
      val m = messages.getJSONObject(i); val text = m.optString("content")
      when {
        i == messages.length() - 1 -> last = text
        m.optString("role") == "system" -> system = Contents.of(text)
        m.optString("role") == "assistant" -> history += Message.model(text)
        else -> history += Message.user(text)
      }
    }
    e.createConversation(ConversationConfig(systemInstruction = system, initialMessages = history, samplerConfig = sampler)).use { conv ->
      val reply = conv.sendMessage(last)
      return reply.toString().trim().take(maxTokens * 4)
    }
  }

  private fun cancel(target: Int) {
    synchronized(cancelled) { cancelled += target }
    if (activeId == target) try { activeSession?.cancelProcess() } catch (_: Throwable) {}
  }

  // ---- messages to the page ----
  private fun reply(id: Int, data: JSONObject) = send(JSONObject().put("id", id).put("type", "result").put("data", data))
  private fun fail(id: Int, code: String, message: String) = send(JSONObject().put("id", id).put("type", "error").put("code", code).put("message", message))
  private fun progress(id: Int, fraction: Double, text: String) = send(JSONObject().put("id", id).put("type", "progress").put("progress", fraction).put("text", text))
  private fun send(message: JSONObject) {
    val js = "window.__yoga2LLM&&window.__yoga2LLM.receive(${JSONObject.quote(message.toString())})"
    main.post { webView.evaluateJavascript(js, null) }
  }

  private fun closeEngine() {
    cachedBase?.close(); cachedBase = null; cachedPrefix = null
    engine?.close(); engine = null; running = null
  }

  fun release() { worker.execute { closeEngine() }; worker.shutdown() }

  companion object { const val TAG = "Yoga2LLM" }
}
