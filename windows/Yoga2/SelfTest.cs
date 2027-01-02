using System;
using System.Collections.Generic;
using System.IO;
using System.Text.Json;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;

namespace Yoga2;

/// The same checks as the Mac self-test, inside the app's own WebView2:
/// page and scene load, flags, speech bridge, WebGPU, local AI, one sentence.
/// Writes a JSON report and exits 0 (all pass) or 1.
sealed class SelfTest
{
    readonly CoreWebView2 core; readonly string output; readonly Form form;
    readonly List<Dictionary<string, object?>> checks = new();
    readonly DateTime started = DateTime.UtcNow;

    public SelfTest(CoreWebView2 core, string output, Form form) { this.core = core; this.output = output; this.form = form; }

    async Task<JsonElement> Js(string body)
    {
        // ExecuteScriptAsync does not await promises; keep the result on window and poll it.
        string key = "__selftest" + Guid.NewGuid().ToString("N");
        await core.ExecuteScriptAsync($"(async()=>{{try{{window.{key}=JSON.stringify(await (async()=>{{{body}}})());}}catch(e){{window.{key}=JSON.stringify('ERROR '+e);}}}})()");
        for (int i = 0; i < 600; i++)
        {
            string raw = await core.ExecuteScriptAsync($"window.{key}");
            if (raw != "null" && raw != "undefined") { var text = JsonSerializer.Deserialize<string>(raw)!; return JsonDocument.Parse(text).RootElement; }
            await Task.Delay(100);
        }
        return JsonDocument.Parse("null").RootElement;
    }

    async Task<JsonElement> Wait(string body, int seconds)
    {
        for (int i = 0; i < seconds; i++) { var v = await Js(body); if (v.ValueKind != JsonValueKind.Null) return v; await Task.Delay(1000); }
        return JsonDocument.Parse("null").RootElement;
    }

    void Record(string name, bool? ok, object? detail)
    {
        checks.Add(new() { ["name"] = name, ["status"] = ok == null ? "skipped" : ok.Value ? "pass" : "fail", ["detail"] = detail?.ToString(), ["seconds"] = (int)(DateTime.UtcNow - started).TotalSeconds });
        Console.WriteLine($"{(ok == null ? "SKIP" : ok.Value ? "PASS" : "FAIL")} {name}: {detail}");
    }

    public async Task RunAsync()
    {
        await Task.Delay(1000);
        var page = await Wait("return document.readyState==='complete'&&document.getElementById('play')?location.href:null", 60);
        Record("page loads", page.ValueKind == JsonValueKind.String, page);
        var flags = await Js("return window.__yoga2AIControl===true&&window.__yoga2App==='windows'");
        Record("AI control flags", flags.ValueKind == JsonValueKind.True, flags);
        var shim = await Js("return window.webkitSpeechRecognition&&window.webkitSpeechRecognition.name");
        Record("speech recognition comes from Windows", shim.ToString() == "AppSpeechRecognition", shim);
        var scene = await Wait("return document.getElementById('loading').hidden?document.getElementById('lesson-title').textContent:null", 120);
        Record("3D scene ready", scene.ValueKind == JsonValueKind.String, scene);
        var bridge = await Js("return typeof window.__yoga2NativeLLM");
        Record("AI runs natively in the app (LiteRT-LM)", bridge.ToString() == "object", bridge);
        var gpu = await Js("if(!navigator.gpu)return 'no navigator.gpu';const a=await navigator.gpu.requestAdapter();return a?(a.features.has('shader-f16')?'adapter f16':'adapter'):'no adapter'");
        Record("WebGPU (not needed by the AI)", gpu.ToString().StartsWith("adapter") ? true : null, gpu);
        // The self-test never downloads: the AI runs when a model was put in the models folder
        // (GitHub Actions puts gemma-4-E2B-it.litertlm there and runs it on the CPU).
        if (Directory.GetFiles(MainForm.ModelFolder, "*.litertlm").Length > 0)
        {
            var ready = await Wait("const t=document.getElementById('local-ai-status').textContent;return t.startsWith('AI 對話已開啟')?t:(/失敗|無法|錯誤/.test(t)?'ERROR '+t:null)", 1800);
            Record("local AI loads", ready.ValueKind == JsonValueKind.String && !ready.ToString().StartsWith("ERROR"), ready);
            if (ready.ValueKind == JsonValueKind.String && !ready.ToString().StartsWith("ERROR"))
            {
                await Js("document.getElementById('voice-reply').textContent='';document.getElementById('voice-input').value='太快了我跟不上';document.getElementById('voice-form').requestSubmit();return true");
                var reply = await Wait("return document.getElementById('voice-reply').textContent||null", 180);
                await Task.Delay(800);
                var speed = await Js("return Number(document.querySelector('[data-speed][aria-pressed=\"true\"]').dataset.speed)");
                Record("the fixed rules run 「太快了我跟不上」 with the AI on", speed.ValueKind == JsonValueKind.Number && speed.GetDouble() == 0.5, $"{speed} {reply}");
                // Only the AI can answer these (issue 2433, src/coach/talk/ai-check.js): its own words must be what is shown. No answer in time fails.
                await Js("window.__aiCheck=null;window.__yoga2AiCheck().then(r=>{window.__aiCheck=r},e=>{window.__aiCheck=[{question:'?',ok:false,reply:String(e)}]});return true");
                var answers = await Wait("return window.__aiCheck", 240);
                if (answers.ValueKind != JsonValueKind.Array || answers.GetArrayLength() == 0) Record("the AI answers", false, answers);
                else foreach (var answer in answers.EnumerateArray()) Record($"the AI answers 「{answer.GetProperty("question").GetString()}」", answer.GetProperty("ok").GetBoolean(), answer);
            }
        }
        else
        {
            Record("local AI loads", null, "no model in " + MainForm.ModelFolder + " (the self-test does not download)");
            await Js("document.getElementById('voice-input').value='慢一點';document.getElementById('voice-form').requestSubmit();return true");
            await Task.Delay(1500);
            var slow = await Js("return Number(document.querySelector('[data-speed][aria-pressed=\"true\"]').dataset.speed)");
            Record("fixed voice phrase still works (慢一點)", slow.ValueKind == JsonValueKind.Number && slow.GetDouble() == 0.5, slow);
        }
        // 娛樂模式的關卡: level 1 from the map to its lesson and back (the page's own check, the same on every app).
        var level = await Js("return window.__yoga2Levels ? await window.__yoga2Levels.selfTest() : null");
        Record("level 1: show, lesson, back to the map", level.ValueKind == JsonValueKind.Object && level.GetProperty("ok").GetBoolean(), level);
        var editor = await Js("return window.__yoga2LookEditor ? await window.__yoga2LookEditor() : null");
        Record("the look editor opens in this app, its coach comes out as a GLB, and it shuts (#3124)", editor.ValueKind == JsonValueKind.Object && editor.GetProperty("ok").GetBoolean(), editor);
        // The stores' rule (#1650, flow/custom.js): nothing made for one player here, and the host never asked for it.
        var custom = await Js("return window.__yoga2Custom ? window.__yoga2Custom() : null");
        Record("no player-made outfits, pets or buildings in the app (#1650)", custom.ValueKind == JsonValueKind.Object && custom.GetProperty("ok").GetBoolean(), custom);
        int failed = checks.FindAll(c => (string?)c["status"] == "fail").Count;
        File.WriteAllText(output, JsonSerializer.Serialize(new Dictionary<string, object?> { ["failed"] = failed, ["seconds"] = (int)(DateTime.UtcNow - started).TotalSeconds, ["checks"] = checks }, new JsonSerializerOptions { WriteIndented = true }));
        Environment.Exit(failed == 0 ? 0 : 1);
    }
}
