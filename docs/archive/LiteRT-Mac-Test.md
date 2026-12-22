# LiteRT-LM on the Mac, 34 voice sentences

2026-12-10, Apple M1 16 GB, litert-lm 0.20.1 (Python), the app's own command prompt
(src/coach/talk/voice-controls.js aiCommandMessages), thinking off, greedy, 12 tokens max.
A fresh conversation per sentence, so every answer reads the whole prompt.
Scripts: scripts/litert/ (prep.mjs dumps prompts, run.py runs, score.mjs scores with aiCommandPhrase).

| Model | File | Right | Wrong action | Missed | Median |
|---|---|---|---|---|---|
| Qwen3-0.6B int4 | 0.34 GB | 7/34 | 0 | 27 | 0.43 s (GPU) |
| Qwen3-0.6B | 0.61 GB | 10/34 | 0 | 24 | 1.19 s (GPU) |
| Gemma 4 E2B | 2.59 GB | 31/34 | 2 | 1 | 0.55 s (GPU), 1.13 s (CPU) |
| WebLLM Qwen2.5-3B (before) | ~2 GB | 30/34 | 2 | 2 | 4.4 s |

Qwen3-0.6B answers 「無」 to almost everything, on CPU and GPU alike, and with thinking on too.

## The fixed part read once (scripts/litert/cached.py)

The system text and examples (460 tokens) are the same for every command.
Read them once into a session, then clone it per command and read only the sentence (~13 tokens).

| Gemma 4 E2B | Every time | Read once | Reading the fixed part |
|---|---|---|---|
| CPU | 1.13 s | **0.36 s** | 1.74 s, once |
| GPU | 0.55 s | 0.59 s | 0.07 s, once |

Same 31/34 and the same answer for every sentence.
On the CPU most of the time was reading the prompt, so this saves two thirds.
On the GPU reading was already fast; the time left is producing the answer.

## qwen3-0.6B-int4 · gpu

Right 7/34, wrong action 0, missed 27; median 0.43 s, load 3.2 s

| Sentence | Expected | Model ran | Seconds | OK |
|---|---|---|---|---|
| 慢一點 | 慢一點 | 慢一點 | 0.94 | ✓ |
| 太快了我跟不上 | 慢一點 | (answer) | 0.44 | ✗ |
| 可以再慢一些嗎 | 慢一點 | (answer) | 0.45 | ✗ |
| 這速度我有點吃不消 | 慢一點 | (answer) | 0.44 | ✗ |
| 動作可以快一點嗎 | 快一點 | (answer) | 0.43 | ✗ |
| 速度正常就好 | 一倍速 | (answer) | 0.43 | ✗ |
| 暫停 | 暫停 | (answer) | 0.43 | ✗ |
| 我累了想休息一下 | 暫停 | (answer) | 0.44 | ✗ |
| 等我一下我去喝水 | 暫停 | (answer) | 0.44 | ✗ |
| 我膝蓋有點痛 | 暫停 | (answer) | 0.43 | ✗ |
| 好了我們繼續吧 | 繼續 | (answer) | 0.43 | ✗ |
| 開始吧 | 繼續 | (answer) | 0.43 | ✗ |
| 剛剛那個沒看清楚 | 再一次 | (answer) | 0.44 | ✗ |
| 再來一次 | 再一次 | (answer) | 0.44 | ✗ |
| 要不要從頭來過 | 從頭開始 | (answer) | 0.44 | ✗ |
| 這個動作我不想做 | 跳到下一個 | (answer) | 0.43 | ✗ |
| 回去上一個動作 | 上一個動作 | (answer) | 0.43 | ✗ |
| 幫我看看我的姿勢 | 打開相機 | (answer) | 0.44 | ✗ |
| 把鏡頭關掉 | 關閉相機 | (answer) | 0.44 | ✗ |
| 畫面太小了 | 全螢幕 | (answer) | 0.43 | ✗ |
| 我想從旁邊看教練 | 看側面 | (answer) | 0.44 | ✗ |
| 我想看教練的背後 | 看背面 | (answer) | 0.44 | ✗ |
| 轉回正面 | 看正面 | (answer) | 0.43 | ✗ |
| 教練的骨頭線打開 | 打開教練骨架 | (answer) | 0.43 | ✗ |
| 我想只看自己 | 只看學員 | (answer) | 0.44 | ✗ |
| 教練先不要講話 | 停止語音 | (answer) | 0.44 | ✗ |
| 你會做哪些事 | 你會什麼 | (answer) | 0.42 | ✗ |
| 今天天氣真好 | (chat) | (answer) | 0.42 | ✓ |
| 仙人掌手臂要注意什麼 | (chat) | (answer) | 0.42 | ✓ |
| 你叫什麼名字 | (chat) | (answer) | 0.42 | ✓ |
| 我做得對嗎 | (chat) | (answer) | 0.42 | ✓ |
| 謝謝你 | (chat) | (answer) | 0.42 | ✓ |
| 這個動作對腰好嗎 | (chat) | (answer) | 0.42 | ✓ |
| 我想換另一堂課 | 基本課程二 | (answer) | 0.42 | ✗ |

## qwen3-0.6B · gpu

Right 10/34, wrong action 0, missed 24; median 1.19 s, load 2.6 s

| Sentence | Expected | Model ran | Seconds | OK |
|---|---|---|---|---|
| 慢一點 | 慢一點 | 慢一點 | 1.87 | ✓ |
| 太快了我跟不上 | 慢一點 | 慢一點 | 1.23 | ✓ |
| 可以再慢一些嗎 | 慢一點 | 慢一點 | 1.23 | ✓ |
| 這速度我有點吃不消 | 慢一點 | (answer) | 1.21 | ✗ |
| 動作可以快一點嗎 | 快一點 | (answer) | 1.20 | ✗ |
| 速度正常就好 | 一倍速 | (answer) | 1.18 | ✗ |
| 暫停 | 暫停 | 暫停 | 1.23 | ✓ |
| 我累了想休息一下 | 暫停 | (answer) | 1.19 | ✗ |
| 等我一下我去喝水 | 暫停 | (answer) | 1.16 | ✗ |
| 我膝蓋有點痛 | 暫停 | (answer) | 1.16 | ✗ |
| 好了我們繼續吧 | 繼續 | (answer) | 1.18 | ✗ |
| 開始吧 | 繼續 | (answer) | 1.19 | ✗ |
| 剛剛那個沒看清楚 | 再一次 | (answer) | 1.21 | ✗ |
| 再來一次 | 再一次 | (answer) | 1.18 | ✗ |
| 要不要從頭來過 | 從頭開始 | (answer) | 1.19 | ✗ |
| 這個動作我不想做 | 跳到下一個 | (answer) | 1.23 | ✗ |
| 回去上一個動作 | 上一個動作 | (answer) | 1.26 | ✗ |
| 幫我看看我的姿勢 | 打開相機 | (answer) | 1.19 | ✗ |
| 把鏡頭關掉 | 關閉相機 | (answer) | 1.22 | ✗ |
| 畫面太小了 | 全螢幕 | (answer) | 1.17 | ✗ |
| 我想從旁邊看教練 | 看側面 | (answer) | 1.17 | ✗ |
| 我想看教練的背後 | 看背面 | (answer) | 1.18 | ✗ |
| 轉回正面 | 看正面 | (answer) | 1.19 | ✗ |
| 教練的骨頭線打開 | 打開教練骨架 | (answer) | 1.18 | ✗ |
| 我想只看自己 | 只看學員 | (answer) | 1.21 | ✗ |
| 教練先不要講話 | 停止語音 | (answer) | 1.19 | ✗ |
| 你會做哪些事 | 你會什麼 | (answer) | 1.18 | ✗ |
| 今天天氣真好 | (chat) | (answer) | 1.21 | ✓ |
| 仙人掌手臂要注意什麼 | (chat) | (answer) | 1.18 | ✓ |
| 你叫什麼名字 | (chat) | (answer) | 1.17 | ✓ |
| 我做得對嗎 | (chat) | (answer) | 1.17 | ✓ |
| 謝謝你 | (chat) | (answer) | 1.17 | ✓ |
| 這個動作對腰好嗎 | (chat) | (answer) | 1.17 | ✓ |
| 我想換另一堂課 | 基本課程二 | (answer) | 1.17 | ✗ |

## gemma4-E2B · gpu

Right 31/34, wrong action 2, missed 1; median 0.55 s, load 4.2 s

| Sentence | Expected | Model ran | Seconds | OK |
|---|---|---|---|---|
| 慢一點 | 慢一點 | 慢一點 | 1.60 | ✓ |
| 太快了我跟不上 | 慢一點 | 慢一點 | 0.55 | ✓ |
| 可以再慢一些嗎 | 慢一點 | 慢一點 | 0.54 | ✓ |
| 這速度我有點吃不消 | 慢一點 | 慢一點 | 0.55 | ✓ |
| 動作可以快一點嗎 | 快一點 | 快一點 | 0.54 | ✓ |
| 速度正常就好 | 一倍速 | 一倍速 | 0.57 | ✓ |
| 暫停 | 暫停 | 暫停 | 0.54 | ✓ |
| 我累了想休息一下 | 暫停 | 暫停 | 0.54 | ✓ |
| 等我一下我去喝水 | 暫停 | 暫停 | 0.55 | ✓ |
| 我膝蓋有點痛 | 暫停 | (answer) | 0.52 | ✗ |
| 好了我們繼續吧 | 繼續 | 繼續 | 0.53 | ✓ |
| 開始吧 | 繼續 | 繼續 | 0.52 | ✓ |
| 剛剛那個沒看清楚 | 再一次 | 再一次 | 0.52 | ✓ |
| 再來一次 | 再一次 | 再一次 | 0.52 | ✓ |
| 要不要從頭來過 | 從頭開始 | 從頭開始 | 0.57 | ✓ |
| 這個動作我不想做 | 跳到下一個 | 跳到下一個 | 0.59 | ✓ |
| 回去上一個動作 | 上一個動作 | 上一個動作 | 0.57 | ✓ |
| 幫我看看我的姿勢 | 打開相機 | 打開相機 | 0.57 | ✓ |
| 把鏡頭關掉 | 關閉相機 | 關閉相機 | 0.59 | ✓ |
| 畫面太小了 | 全螢幕 | 全螢幕 | 0.57 | ✓ |
| 我想從旁邊看教練 | 看側面 | 看側面 | 0.54 | ✓ |
| 我想看教練的背後 | 看背面 | 看背面 | 0.55 | ✓ |
| 轉回正面 | 看正面 | 看正面 | 0.55 | ✓ |
| 教練的骨頭線打開 | 打開教練骨架 | 打開教練骨架 | 0.63 | ✓ |
| 我想只看自己 | 只看學員 | 只看學員 | 0.60 | ✓ |
| 教練先不要講話 | 停止語音 | 停止語音 | 0.57 | ✓ |
| 你會做哪些事 | 你會什麼 | 你會什麼 | 0.54 | ✓ |
| 今天天氣真好 | (chat) | (answer) | 0.52 | ✓ |
| 仙人掌手臂要注意什麼 | (chat) | (answer) | 0.53 | ✓ |
| 你叫什麼名字 | (chat) | (answer) | 0.52 | ✓ |
| 我做得對嗎 | (chat) | 看正面 | 0.55 | ✗ wrong |
| 謝謝你 | (chat) | (answer) | 0.52 | ✓ |
| 這個動作對腰好嗎 | (chat) | (answer) | 0.52 | ✓ |
| 我想換另一堂課 | 基本課程二 | 基本課程一 | 0.57 | ✗ wrong |

## gemma4-E2B · cpu

Right 31/34, wrong action 2, missed 1; median 1.13 s, load 2.7 s

| Sentence | Expected | Model ran | Seconds | OK |
|---|---|---|---|---|
| 慢一點 | 慢一點 | 慢一點 | 1.09 | ✓ |
| 太快了我跟不上 | 慢一點 | 慢一點 | 1.04 | ✓ |
| 可以再慢一些嗎 | 慢一點 | 慢一點 | 1.04 | ✓ |
| 這速度我有點吃不消 | 慢一點 | 慢一點 | 1.04 | ✓ |
| 動作可以快一點嗎 | 快一點 | 快一點 | 1.05 | ✓ |
| 速度正常就好 | 一倍速 | 一倍速 | 1.09 | ✓ |
| 暫停 | 暫停 | 暫停 | 1.06 | ✓ |
| 我累了想休息一下 | 暫停 | 暫停 | 1.08 | ✓ |
| 等我一下我去喝水 | 暫停 | 暫停 | 1.07 | ✓ |
| 我膝蓋有點痛 | 暫停 | (answer) | 1.05 | ✗ |
| 好了我們繼續吧 | 繼續 | 繼續 | 1.06 | ✓ |
| 開始吧 | 繼續 | 繼續 | 1.06 | ✓ |
| 剛剛那個沒看清楚 | 再一次 | 再一次 | 1.07 | ✓ |
| 再來一次 | 再一次 | 再一次 | 1.07 | ✓ |
| 要不要從頭來過 | 從頭開始 | 從頭開始 | 1.13 | ✓ |
| 這個動作我不想做 | 跳到下一個 | 跳到下一個 | 1.17 | ✓ |
| 回去上一個動作 | 上一個動作 | 上一個動作 | 1.16 | ✓ |
| 幫我看看我的姿勢 | 打開相機 | 打開相機 | 1.16 | ✓ |
| 把鏡頭關掉 | 關閉相機 | 關閉相機 | 1.18 | ✓ |
| 畫面太小了 | 全螢幕 | 全螢幕 | 1.15 | ✓ |
| 我想從旁邊看教練 | 看側面 | 看側面 | 1.13 | ✓ |
| 我想看教練的背後 | 看背面 | 看背面 | 1.13 | ✓ |
| 轉回正面 | 看正面 | 看正面 | 1.13 | ✓ |
| 教練的骨頭線打開 | 打開教練骨架 | 打開教練骨架 | 1.22 | ✓ |
| 我想只看自己 | 只看學員 | 只看學員 | 1.19 | ✓ |
| 教練先不要講話 | 停止語音 | 停止語音 | 1.18 | ✓ |
| 你會做哪些事 | 你會什麼 | 你會什麼 | 1.16 | ✓ |
| 今天天氣真好 | (chat) | (answer) | 1.16 | ✓ |
| 仙人掌手臂要注意什麼 | (chat) | (answer) | 1.24 | ✓ |
| 你叫什麼名字 | (chat) | (answer) | 1.13 | ✓ |
| 我做得對嗎 | (chat) | 看正面 | 1.14 | ✗ wrong |
| 謝謝你 | (chat) | (answer) | 1.11 | ✓ |
| 這個動作對腰好嗎 | (chat) | (answer) | 1.12 | ✓ |
| 我想換另一堂課 | 基本課程二 | 基本課程一 | 1.18 | ✗ wrong |

## Pixel 4 (scripts/litert/android-bench)

2026-12-10, Pixel 4 (Snapdragon 855, Adreno 640, 6 GB, Android 13), litertlm-android 0.20.1,
Gemma 4 E2B (2.59 GB) pushed with adb into the app's own folder, nothing else running.
The test app reads the same rendered prompt as the Mac runs.

| Pixel 4 | Every time | Fixed part read once | Right | Load model | Read fixed part |
|---|---|---|---|---|---|
| CPU | 3.04 s | **0.92 s** | 31/34 | 9.6 s | 2.9 s, once |
| GPU (OpenCL) | 2.08 s | 3.77 s | 30/34 | 15.2 s | 1.6 s, once |

- CPU, fixed part read once, is the fastest and gives the same answers as the Mac.
  The old WebLLM 0.5B in the WebView took 25-38 s.
- The GPU with a cloned session gets slower (0.9 s, 1.8 s, then ~3.8 s each); every-time on the GPU stays 2 s.
  The GPU also called 「仙人掌手臂要注意什麼」 a command (看側面).
- Not measured yet: with the camera, pose and 3D running at the same time; memory pressure with the app open.
