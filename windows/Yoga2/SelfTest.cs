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
    readonly CoreWebView2 core; readonly string output; readonly string model; readonly Form form;
    readonly List<Dictionary<string, object?>> checks = new();
    readonly DateTime started = DateTime.UtcNow;

    public SelfTest(CoreWebView2 core, string output, string model, Form form) { this.core = core; this.output = output; this.model = model; this.form = form; }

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
        var flags = await Js($"return window.__yoga2AIControl===true&&window.__yoga2AIModel==='{model}'&&window.__yoga2App==='windows'");
        Record("AI control flags", flags.ValueKind == JsonValueKind.True, flags);
        var shim = await Js("return window.webkitSpeechRecognition&&window.webkitSpeechRecognition.name");
        Record("speech recognition comes from Windows", shim.ToString() == "AppSpeechRecognition", shim);
        var scene = await Wait("return document.getElementById('loading').hidden?document.getElementById('lesson-title').textContent:null", 120);
        Record("3D scene ready", scene.ValueKind == JsonValueKind.String, scene);
        var gpu = await Js("if(!navigator.gpu)return 'no navigator.gpu';const a=await navigator.gpu.requestAdapter();return a?(a.features.has('shader-f16')?'adapter f16':'adapter'):'no adapter'");
        Record("WebGPU", gpu.ToString().StartsWith("adapter"), gpu);
        if (gpu.ToString() == "adapter")
        {
            // A GPU without 16-bit math (GitHub's software GPU) cannot run the packed model:
            // the app must say so and keep the fixed voice phrases working.
            var told = await Wait("const t=document.getElementById('local-ai-status').textContent;return /GPU_NO_F16|GEMMA_NO_F16/.test(t)?'told':null", 120);
            Record("no-f16 GPU: AI says it cannot run here", told.ValueKind == JsonValueKind.String, told);
            Record("local AI loads", null, "this machine's GPU has no shader-f16");
            await Js("document.getElementById('voice-input').value='慢一點';document.getElementById('voice-form').requestSubmit();return true");
            await Task.Delay(1500);
            var slow = await Js("return Number(document.querySelector('[data-speed][aria-pressed=\"true\"]').dataset.speed)");
            Record("fixed voice phrase still works (慢一點)", slow.ValueKind == JsonValueKind.Number && slow.GetDouble() == 0.5, slow);
        }
        else if (gpu.ToString() == "adapter f16")
        {
            var ready = await Wait("const t=document.getElementById('local-ai-status').textContent;return t.startsWith('AI 對話已開啟')?t:(/失敗|無法|錯誤/.test(t)?'ERROR '+t:null)", 1800);
            Record("local AI loads", ready.ValueKind == JsonValueKind.String && !ready.ToString().StartsWith("ERROR"), ready);
            if (ready.ValueKind == JsonValueKind.String && !ready.ToString().StartsWith("ERROR"))
            {
                await Js("document.getElementById('voice-reply').textContent='';document.getElementById('voice-input').value='太快了我跟不上';document.getElementById('voice-form').requestSubmit();return true");
                await Wait("return document.getElementById('voice-reply').textContent||null", 90);
                await Task.Delay(800);
                var speed = await Js("return Number(document.querySelector('[data-speed][aria-pressed=\"true\"]').dataset.speed)");
                Record("AI runs 「太快了我跟不上」", speed.ValueKind == JsonValueKind.Number && speed.GetDouble() == 0.5, speed);
            }
        }
        else Record("local AI loads", null, "no WebGPU on this machine");
        int failed = checks.FindAll(c => (string?)c["status"] == "fail").Count;
        File.WriteAllText(output, JsonSerializer.Serialize(new Dictionary<string, object?> { ["aiModel"] = model, ["failed"] = failed, ["seconds"] = (int)(DateTime.UtcNow - started).TotalSeconds, ["checks"] = checks }, new JsonSerializerOptions { WriteIndented = true }));
        Environment.Exit(failed == 0 ? 0 : 1);
    }
}
