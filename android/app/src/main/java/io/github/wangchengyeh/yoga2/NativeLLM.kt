package io.github.wangchengyeh.yoga2

import android.app.ActivityManager
import android.app.DownloadManager
import android.net.Uri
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
import com.google.mlkit.genai.common.DownloadStatus
import com.google.mlkit.genai.common.FeatureStatus
import com.google.mlkit.genai.common.GenAiException
import com.google.mlkit.genai.prompt.Content
import com.google.mlkit.genai.prompt.Generation
import com.google.mlkit.genai.prompt.GenerativeModel
import com.google.mlkit.genai.prompt.SystemInstruction
import com.google.mlkit.genai.prompt.TextPart
import com.google.mlkit.genai.prompt.content
import com.google.mlkit.genai.prompt.GenerateContentRequest
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import kotlinx.coroutines.withTimeoutOrNull
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.security.MessageDigest
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger

/**
 * The local AI in native code (LiteRT-LM), for the page's window.__yoga2NativeLLM (llm-shim.js).
 * The page decides the order to try (src/devices/ai/choice.js: Gemma 4, the NPU file made for this chip, then the CPU);
 * this class carries it out: the model folder, downloads (only with the person's OK),
 * loading with a crash guard, and answering.
 *
 * Model folder: Android/data/<package>/files/models/. A .litertlm put there by hand
 * (adb push) is used without downloading.
 *
 * The phone's own AI: Gemini Nano through ML Kit GenAI (AICore), on the phones that have it
 * (Pixel 9 and later, Galaxy S25 and later, …). It is the candidate {file: system, backend: system},
 * which the page puts before Gemma 4 when the probe says the phone has it. The system keeps and
 * updates its model; when it still has to fetch it, the app asks the person first.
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
  private var english = false // the page is in English: the download's own notification too
  @Volatile private var activeSession: Session? = null
  private val cancelled = HashSet<Int>()
  // Counts the page's loads and lettings-go. A load whose number is no longer the last one was left by its page (「回小鎮」
  // while 2.6 GB came down): it ends at its next step instead of holding the worker, and loads no model for a page that is gone.
  private val loads = AtomicInteger()
  // The app is not in front: a load that ends with it did not crash the app.
  @Volatile private var away = false

  // Gemini Nano: its status is read once in the background at start (checkStatus can take a moment).
  private var nano: GenerativeModel? = null
  @Volatile private var nanoJob: Job? = null
  private val nanoChecked = CountDownLatch(1)
  @Volatile private var nanoStatus: JSONObject = JSONObject().put("available", false).put("name", NANO_NAME).put("status", "checking")

  init {
    Engine.setNativeMinLogSeverity(LogSeverity.ERROR)
    // The marker is still there: the app ended in the middle of a load. If the load killed it, never try that again; a force stop
    // is no crash (two of them, on the GPU and then on the CPU, and there was no AI until the next version: issue 1986).
    prefs.getString("trying", null)?.let {
      val reason = lastEnd(prefs.getLong("tryingAt", 0L)); val counts = ModelMemory.countsAgainstModel(reason)
      Log.w(TAG, "the app ended while loading $it: reason $reason, counts $counts")
      if (counts) markFailed(it)
      prefs.edit().remove("trying").remove("tryingAt").apply()
    }
    Thread({ nanoStatus = checkNano(); nanoChecked.countDown() }, "yoga2-nano-check").start()
  }

  /** Why the app itself (not a page's process) ended last, if that was after `since`; null: the phone kept no record. */
  private fun lastEnd(since: Long): Int? = try {
    (activity.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager).getHistoricalProcessExitReasons(activity.packageName, 0, 0)
      .filter { it.processName == activity.packageName && it.timestamp >= since }.maxByOrNull { it.timestamp }?.reason
  } catch (t: Throwable) { Log.w(TAG, "no exit record", t); null }

  @Synchronized private fun nanoModel(): GenerativeModel = nano ?: Generation.getClient().also { nano = it }

  private fun checkNano(): JSONObject {
    val facts = JSONObject().put("available", false).put("name", NANO_NAME)
    return try {
      when (runBlocking { withTimeout(10_000) { nanoModel().checkStatus() } }) {
        FeatureStatus.AVAILABLE -> facts.put("available", true).put("status", "available")
        FeatureStatus.DOWNLOADABLE -> facts.put("available", true).put("status", "downloadable")
        FeatureStatus.DOWNLOADING -> facts.put("available", true).put("status", "downloading")
        else -> facts.put("status", "unavailable").put("reason", "this phone has no Gemini Nano")
      }
    } catch (t: Throwable) {
      facts.put("status", "unavailable").put("reason", (t.message ?: t.toString()).take(200))
    }
  }

  @JavascriptInterface
  fun post(json: String) {
    val msg = try { JSONObject(json) } catch (e: Exception) { return }
    val id = msg.optInt("id")
    when (msg.optString("cmd")) {
      "probe" -> reply(id, probe())
      "load" -> { val mine = loads.incrementAndGet(); worker.execute { load(id, msg, mine) } }
      "pick" -> worker.execute { pick(id, msg) }
      "generate" -> worker.execute { generate(id, msg) }
      "cancel" -> cancel(msg.optInt("target"))
      "unload" -> { loads.incrementAndGet(); worker.execute { closeEngine() } } // issue 1189: only during yoga; a load under way ends first, at its next step
      // 「重試 AI 教練」: what failed before is tried again, and the choice that worked last is forgotten too: after a GPU that
      // failed once, the CPU was remembered and went first, and the GPU was never tried again (issue 1911).
      "forget" -> prefs.edit().remove("failed").remove(REMEMBERED).apply()
    }
  }

  /** The person closed or left the app: if a model is loading just now, that is no crash, so the marker goes (twice, and there was
   *  no AI until the next version). A load begun while away leaves no marker either. */
  fun leaving() { away = true; prefs.edit().remove("trying").commit() }
  fun back() { away = false }

  // "remembered2": the choice made before the GPU was offered (always the CPU) is not reused.
  private val REMEMBERED = "remembered2"

  // ---- device facts for llm-choice.js ----
  private fun probe(): JSONObject {
    val mem = ActivityManager.MemoryInfo().also { (activity.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager).getMemoryInfo(it) }
    // A model still coming down (or down but not yet checked) counts as here: its space is already
    // taken, so the free-space rule would otherwise rule it out when the app is opened again (issue 213).
    val present = JSONArray().apply {
      ModelMemory.present(folder.listFiles()?.filter { it.isFile }?.map { it.name }.orEmpty(), prefs.all.keys).forEach { put(it) }
    }
    val failed = JSONArray().apply { failedSet().forEach { put(it) } }
    val remembered = ModelMemory.remembered(prefs.getString(REMEMBERED, null), version)
      ?.let { JSONObject().put("file", it[0]).put("backend", it[1]) }
    return JSONObject().put("soc", if (Build.VERSION.SDK_INT >= 31) Build.SOC_MODEL else "")
      .put("ramMB", mem.totalMem / (1024 * 1024)).put("freeBytes", StatFs(folder.path).availableBytes)
      .put("present", present).put("failed", failed).put("remembered", remembered ?: JSONObject.NULL)
      // The GPU first, then the CPU (and the NPU file made for the chip before both). On a Snapdragon 8 Elite
      // the GPU answered in 1.8 s what the CPU took 11.3 s for. A GPU that fails is remembered as failed.
      .put("backends", JSONArray().put("npu").put("gpu").put("cpu"))
      .put("system", if (skipSystem) JSONObject.NULL else { nanoChecked.await(3, TimeUnit.SECONDS); nanoStatus })
  }

  private fun failedSet(): Set<String> = ModelMemory.failedFor(prefs.getStringSet("failed", emptySet()), version)

  private fun markFailed(key: String) {
    // key is file|backend|version; failures are forgotten when the app is updated.
    prefs.edit().putStringSet("failed", (prefs.getStringSet("failed", emptySet()) ?: emptySet()) + key).apply()
  }

  // ---- load: try the candidates in the page's order ----
  private fun load(id: Int, msg: JSONObject, mine: Int) {
    closeEngine()
    val candidates = msg.optJSONArray("candidates") ?: JSONArray()
    val contextWindow = msg.optInt("contextWindow", 2048).coerceIn(1024, 4096)
    // #1661: the page asks before any download (its 「允許下載 AI 模型」 button, the same on every platform); the app shows no
    // question of its own. Without the OK only what is here is tried; a model that must be downloaded ends the load as
    // MODEL_NEEDS_OK with its size, the button's code.
    val allowDownload = msg.optBoolean("allowDownload", false); english = msg.optBoolean("english", false)
    var needsOK = -1L
    val errors = ArrayList<String>()
    for (i in 0 until candidates.length()) {
      if (loads.get() != mine) return fail(id, "LEFT", "the page let go of the AI")
      val c = candidates.getJSONObject(i)
      val name = c.getString("file"); val backendName = c.getString("backend")
      if (backendName == "system") {
        when (loadNano(id, allowDownload, mine)) {
          Download.DONE -> {
            running = c
            prefs.edit().putString(REMEMBERED, "system|system|$version").apply()
            Log.i(TAG, "using Gemini Nano")
            reply(id, JSONObject().put("file", "system").put("backend", "system").put("contextWindow", contextWindow)); return
          }
          Download.NEEDS_OK -> { needsOK = maxOf(needsOK, 0L); continue }
          // Not remembered as failed: the phone may get Gemini Nano with a system update.
          Download.FAILED, Download.CANCELLED -> { errors += "Gemini Nano: ${nanoStatus.optString("status")} ${nanoStatus.optString("reason")}".trim(); continue }
        }
      }
      // #2083: the page names the file, so it gets no further than the models folder; one not on the app's list is used only if it is here.
      if (!ModelMemory.safeName(name)) { errors += "${name.take(60)}: not a model file"; continue }
      val file = File(folder, name)
      if (!file.exists()) {
        val own = listed(name, c.optString("url"))
        if (own == null) { errors += "$name: not on the app's list of models"; continue }
        when (download(id, own, file, allowDownload, mine)) {
          Download.DONE -> {}
          Download.NEEDS_OK -> { needsOK = maxOf(needsOK, own.optLong("bytes")); continue }
          Download.FAILED, Download.CANCELLED -> { errors += "$name: download failed"; continue }
        }
      }
      if (loads.get() != mine) return fail(id, "LEFT", "the page let go of the AI")
      progress(id, 1.0, "載入 ${c.optString("label")}（${backendName.uppercase()}）…")
      val key = ModelMemory.failedKey(name, backendName, version)
      if (!away) prefs.edit().putString("trying", key).putLong("tryingAt", System.currentTimeMillis()).commit() // commit: must be on disk if the load kills the app
      try {
        val backend = when (backendName) {
          "npu" -> if (name.contains("Google_Tensor")) Backend.GOOGLE_TENSOR() else Backend.NPU(activity.applicationInfo.nativeLibraryDir)
          "gpu" -> Backend.GPU()
          else -> Backend.CPU()
        }
        val e = Engine(EngineConfig(modelPath = file.path, backend = backend, maxNumTokens = contextWindow, cacheDir = activity.cacheDir.path))
        e.initialize()
        engine = e; running = c
        // A pass that skips the system AI (self-test) must not make Gemma the app's choice.
        prefs.edit().remove("trying").apply { if (!skipSystem) putString(REMEMBERED, "$name|$backendName|$version") }.apply()
        Log.i(TAG, "loaded $name on $backendName")
        // bytes: the file's own size, so the page's graphics-card ledger knows it for any file (issue 1189).
        reply(id, JSONObject().put("file", name).put("backend", backendName).put("contextWindow", contextWindow).put("bytes", file.length()))
        return
      } catch (t: Throwable) {
        prefs.edit().remove("trying").apply()
        markFailed(key)
        errors += "$name on $backendName: ${t.message ?: t}"
        Log.w(TAG, "load failed: $name on $backendName", t)
      }
    }
    if (needsOK >= 0) return send(JSONObject().put("id", id).put("type", "error").put("code", "MODEL_NEEDS_OK")
      .put("message", "the model download needs the person's OK").put("bytes", needsOK))
    fail(id, "LOAD_FAILED", errors.joinToString("; ").ifEmpty { "no candidates" }.take(400))
  }

  // 「從本機檔案載入」 (#1661: asked in the page, no longer in the app's dialog): the person picks the model file on the phone
  // (e.g. in 下載, the person 2026-12-12: 「Download Gemma into Android and then local file」); it is copied and checked
  // like a download. Loading then goes on as usual (the file is here).
  private fun pick(id: Int, msg: JSONObject) {
    val c = msg.optJSONObject("candidate") ?: return fail(id, "PICK_FAILED", "no model given")
    val name = c.optString("file").takeIf { ModelMemory.safeName(it) } ?: return fail(id, "PICK_FAILED", "not a model file")
    val own = listed(name, c.optString("url")) ?: return fail(id, "PICK_FAILED", "not on the app's list of models")
    when (fromPhone(id, own, File(folder, name))) {
      Download.DONE -> reply(id, JSONObject().put("file", name))
      Download.CANCELLED -> fail(id, "PICK_CANCELLED", "no file chosen")
      else -> fail(id, "PICK_FAILED", "not this model (size or checksum)")
    }
  }

  // #2083: the models this app may bring in, from the list inside the app and not from the page: address, size and checksum are
  // the list's own. An unreadable list allows none.
  private val list: Map<String, JSONObject> by lazy {
    try {
      val models = JSONObject(activity.assets.open("web/devices/ai/llm-models.json").use { it.readBytes().toString(Charsets.UTF_8) }).getJSONArray("native")
      buildMap { for (m in 0 until models.length()) { val model = models.getJSONObject(m); val files = model.getJSONArray("files")
        for (f in 0 until files.length()) files.getJSONObject(f).let { put(it.getString("file"), it.put("label", model.optString("label"))) } } }
    } catch (t: Throwable) { Log.w(TAG, "no list of models", t); emptyMap() }
  }
  private fun listed(name: String, url: String): JSONObject? = list[name]?.takeIf { ModelMemory.listed(list.mapValues { e -> e.value.optString("url") }, name, url) }

  private enum class Download { DONE, NEEDS_OK, CANCELLED, FAILED }

  // Gemini Nano ready to answer: the system fetches it first when it has to (after the person's OK).
  private fun loadNano(id: Int, allowDownload: Boolean, mine: Int): Download {
    if (skipSystem) return Download.FAILED
    return try {
      val model = nanoModel()
      var status = runBlocking { withTimeout(10_000) { model.checkStatus() } }
      if (status == FeatureStatus.DOWNLOADABLE && !allowDownload) return Download.NEEDS_OK
      if (status == FeatureStatus.DOWNLOADABLE || status == FeatureStatus.DOWNLOADING) {
        progress(id, 0.0, "系統正在下載 $NANO_NAME…")
        // Left by its page (loads): it stops waiting and lets go of the worker. The next load finds the download and waits for it again.
        val left = runBlocking {
          val coming = launch {
            model.download().collect { s ->
              when (s) {
                is DownloadStatus.DownloadProgress -> progress(id, 0.5, "系統正在下載 $NANO_NAME：${s.totalBytesDownloaded / 1_000_000} MB")
                is DownloadStatus.DownloadFailed -> throw s.e
                else -> {}
              }
            }
          }
          while (coming.isActive && loads.get() == mine) withTimeoutOrNull(500) { coming.join() }
          val gone = coming.isActive; coming.cancel(); gone
        }
        if (left) return Download.CANCELLED
        status = runBlocking { model.checkStatus() }
      }
      if (status != FeatureStatus.AVAILABLE) return Download.FAILED
      progress(id, 1.0, "載入 $NANO_NAME…")
      runBlocking { model.warmup() }
      nanoStatus = JSONObject(nanoStatus.toString()).put("status", "available")
      Download.DONE
    } catch (t: Throwable) {
      Log.w(TAG, "Gemini Nano not usable", t)
      nanoStatus = JSONObject(nanoStatus.toString()).put("reason", (t.message ?: t.toString()).take(200))
      Download.FAILED
    }
  }

  // The model comes down through the phone's own download service (DownloadManager), so it goes on
  // while the app is in the background or closed (issue 213: 「即使app/web 被丟到背景，download 2G
  // LLM 不應該被中斷？至少app 要可以」); the phone shows its progress in the notifications. Asked
  // once: a download already started (the app was closed meanwhile) is waited for, not asked again.
  private fun download(id: Int, c: JSONObject, file: File, allowDownload: Boolean, mine: Int): Download {
    val url = c.optString("url").takeIf { it.startsWith("https://") } ?: return Download.FAILED
    val bytes = c.optLong("bytes"); val sha = c.optString("sha256"); val label = c.optString("label")
    val part = File(folder, file.name + ".part")
    val dm = activity.getSystemService(DownloadManager::class.java) ?: return Download.FAILED
    val key = "download.${file.name}"
    var job = prefs.getLong(key, -1L)
    if (job >= 0 && state(dm, job)?.first?.let { it == DownloadManager.STATUS_FAILED } != false) { dm.remove(job); job = -1L; prefs.edit().remove(key).apply() }
    if (job < 0 && part.length() != bytes) {
      if (!allowDownload) return Download.NEEDS_OK
      part.delete()
      val request = DownloadManager.Request(Uri.parse(url))
        .setTitle(if (english) "Yoga 3D City: downloading the AI model" else "Yoga 3D City：下載 AI 模型")
        .setDescription(label)
        .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
        .setDestinationInExternalFilesDir(activity, null, "models/${part.name}")
        .setAllowedOverMetered(true)
        .setAllowedOverRoaming(false)
      job = dm.enqueue(request); prefs.edit().putLong(key, job).apply()
    }
    return try {
      var last = -1L
      while (job >= 0) {
        val (status, done) = state(dm, job) ?: throw IllegalStateException("download $job is gone")
        if (status == DownloadManager.STATUS_SUCCESSFUL) break
        if (status == DownloadManager.STATUS_FAILED) { dm.remove(job); prefs.edit().remove(key).apply(); throw IllegalStateException("download failed") }
        if (loads.get() != mine) return Download.CANCELLED // the phone goes on with the download by itself; the next load finds it
        // Every second that brought bytes: a slow line is not taken for a dead one (the page gives up after 3 minutes of silence).
        if (done != last) { last = done; progress(id, if (bytes > 0) done.toDouble() / bytes else 0.0, "下載 $label：${done / 1_000_000} / ${bytes / 1_000_000} MB（放到背景也會繼續）") }
        Thread.sleep(1000)
      }
      prefs.edit().remove(key).apply()
      if (part.length() != bytes) { part.delete(); throw IllegalStateException("size ${part.length()} != $bytes") }
      progress(id, 1.0, "檢查下載的檔案…")
      if (sha.isNotEmpty() && sha256(part) != sha) { part.delete(); throw IllegalStateException("checksum mismatch") }
      if (!part.renameTo(file)) throw IllegalStateException("rename failed")
      Download.DONE
    } catch (t: Throwable) {
      Log.w(TAG, "download failed", t); Download.FAILED
    }
  }

  // A download's status and the bytes it has so far, or null when the phone no longer knows it.
  private fun state(dm: DownloadManager, job: Long): Pair<Int, Long>? =
    dm.query(DownloadManager.Query().setFilterById(job))?.use { row ->
      if (!row.moveToFirst()) null
      else row.getInt(row.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS)) to row.getLong(row.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR))
    }

  // The file the person picks is copied into the app's models folder, then checked like a download
  // (same size and checksum as the manifest), so a wrong file is never loaded.
  private fun fromPhone(id: Int, c: JSONObject, file: File): Download {
    val bytes = c.optLong("bytes"); val sha = c.optString("sha256")
    val chosen = java.util.concurrent.atomic.AtomicReference<android.net.Uri?>(null); val done = CountDownLatch(1)
    main.post { activity.pickFile { uri -> chosen.set(uri); done.countDown() } }
    done.await()
    val uri = chosen.get() ?: return Download.CANCELLED
    val part = File(folder, file.name + ".part")
    return try {
      progress(id, 0.0, "複製 ${c.optString("label")}…")
      activity.contentResolver.openInputStream(uri).use { input ->
        requireNotNull(input) { "cannot open the file" }
        FileOutputStream(part, false).use { out ->
          val buf = ByteArray(1 shl 20); var copied = 0L; var last = 0L
          while (true) {
            val n = input.read(buf); if (n < 0) break
            out.write(buf, 0, n); copied += n
            if (copied - last > 50_000_000) { last = copied; progress(id, copied.toDouble() / bytes, "複製 ${c.optString("label")}：${copied / 1_000_000} / ${bytes / 1_000_000} MB") }
          }
        }
      }
      if (part.length() != bytes) { part.delete(); throw IllegalStateException("not this model: ${part.length()} bytes, want $bytes") }
      progress(id, 1.0, "檢查檔案…")
      if (sha.isNotEmpty() && sha256(part) != sha) { part.delete(); throw IllegalStateException("not this model: checksum differs") }
      if (!part.renameTo(file)) throw IllegalStateException("rename failed")
      Download.DONE
    } catch (t: Throwable) {
      Log.w(TAG, "copy from the phone failed", t); Download.FAILED
    }
  }

  private fun sha256(file: File): String {
    val md = MessageDigest.getInstance("SHA-256")
    file.inputStream().use { val buf = ByteArray(1 shl 20); while (true) { val n = it.read(buf); if (n < 0) break; md.update(buf, 0, n) } }
    return md.digest().joinToString("") { "%02x".format(it) }
  }

  // ---- generate ----
  private fun generate(id: Int, msg: JSONObject) {
    if (running?.optString("backend") == "system") return generateNano(id, msg)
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

  // Gemini Nano: the page's system text as the system instruction, earlier turns as the conversation.
  private fun generateNano(id: Int, msg: JSONObject) {
    synchronized(cancelled) { if (cancelled.remove(id)) return reply(id, JSONObject().put("text", "")) }
    val messages = msg.getJSONArray("messages")
    var system: String? = null; val turns = ArrayList<Content>()
    for (i in 0 until messages.length()) {
      val m = messages.getJSONObject(i); val text = m.optString("content")
      when (m.optString("role")) {
        "system" -> system = text
        "assistant" -> turns += content(Content.Role.MODEL) { addPart(TextPart(text)) }
        else -> turns += content(Content.Role.USER) { addPart(TextPart(text)) }
      }
    }
    val temperature = msg.optDouble("temperature", 0.3).coerceIn(0.0, 1.0).toFloat()
    val maxTokens = msg.optInt("maxTokens", 160)
    val request = GenerateContentRequest.Builder(turns).apply {
      this.temperature = temperature
      topK = if (temperature <= 0f) 1 else 40
      maxOutputTokens = maxTokens
      if (!system.isNullOrEmpty()) systemInstruction = SystemInstruction(system!!)
    }.build()
    activeId = id
    try {
      val text = runBlocking {
        val answer = async {
          try { nanoModel().generateContent(request) }
          catch (e: GenAiException) {
            // Busy: wait as long as the system says (at most 2 s) and try once more.
            if (e.errorCode != GenAiException.ErrorCode.BUSY) throw e
            delay(e.retryDelay.toMillis().coerceIn(300, 2000)); nanoModel().generateContent(request)
          }
        }
        nanoJob = answer
        answer.await().candidates.firstOrNull()?.text.orEmpty().trim()
      }
      if (synchronized(cancelled) { cancelled.remove(id) }) reply(id, JSONObject().put("text", ""))
      else reply(id, JSONObject().put("text", text))
    } catch (t: Throwable) {
      if (synchronized(cancelled) { cancelled.remove(id) }) reply(id, JSONObject().put("text", ""))
      else fail(id, "GENERATE_FAILED", t.message ?: t.toString())
    } finally { activeId = -1; nanoJob = null }
  }

  private fun cancel(target: Int) {
    synchronized(cancelled) { cancelled += target }
    if (activeId == target) nanoJob?.cancel()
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

  fun release() { loads.incrementAndGet(); worker.execute { closeEngine(); nano?.close(); nano = null }; worker.shutdown() }

  companion object {
    const val TAG = "Yoga2LLM"
    const val NANO_NAME = "Gemini Nano（手機內建 AI）"
    /** A self-test pass that must run Gemma 4 even on a phone with Gemini Nano. */
    @Volatile var skipSystem = false
  }
}
