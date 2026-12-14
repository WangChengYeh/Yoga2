# 網頁程式的模組架構

這份文件說明 `src/` 裡的模組怎麼分層、每一件事由誰負責。要改功能或解 issue 之前先看這裡：先找到「這件事歸誰管」，改那個模組，不要在呼叫的地方另外補一段。

多平台的分工（網頁和四個 App 之間，語音、AI、3D 各由誰做）在 [ARCHITECTURE.md](ARCHITECTURE.md)；關卡的流程在 [PLAY_LEVELS.md](PLAY_LEVELS.md)。

## 分層

```text
┌──────────────────────────────────────────────────────────────────────┐
│ 主程式  app.js                                                       │
│   建立所有模組、把它們接起來、跑主迴圈（animate）                    │
└──────────────────────────────────────────────────────────────────────┘
        │ 建立、每一格呼叫                       │ 按住／放開
        ▼                                        ▼
┌───────────────┬───────────────┬──────────────┬──────────────┬────────┐
│ 瑜伽課        │ 關卡          │ 娛樂模式     │ 語音與 AI    │ 相機   │
│ course.js     │ play-levels.js│ play-mode.js │ voice-panel  │ pose-  │
│ rig.js        │ shows/ venues/│ play-motion  │ voice-session│ panel  │
│ guidance.js   │ show-rig.js   │ play-world   │ local-ai.js  │ camera-│
│ courses/      │ levels/       │ coach-tools  │ hint-*.js    │ session│
└───────────────┴───────────────┴──────────────┴──────────────┴────────┘
        │                 │                │              │
        ▼                 ▼                ▼              ▼
┌──────────────────────────────────────────────────────────────────────┐
│ 共用服務（不認識上面任何一塊）                                       │
│   pause.js 暫停 · sound-unlock.js 聲音 · media-wish.js 相機麥克風意願│
│   runtime-log / failure-log / activity-log 紀錄 · report-* 回報      │
│   workload-scheduler / performance-policy 工作排程 · versioned.js    │
└──────────────────────────────────────────────────────────────────────┘
        │
        ▼
┌──────────────────────────────────────────────────────────────────────┐
│ 3D 畫面  practice-scene.js（renderer、相機、OrbitControls、燈光）    │
│          auto-framing.js · camera-gestures.js · coach-look.js        │
└──────────────────────────────────────────────────────────────────────┘
```

規則：

- 上層可以叫下層，下層不可以叫上層。共用服務不 import 任何功能模組，需要的東西由 `app.js` 在建立時傳進去（函式或登記）。
- 同一層的兩塊不直接互叫。要互動就透過 `app.js` 傳進去的函式，或透過共用服務。例如關卡要讓語音停聽，用的是 `app.js` 傳給它的 `voice.pause()`，不是自己 import `voice-panel.js`。
- 純計算（不碰 DOM、不碰 three.js 的場景）獨立成小模組，這樣才能直接寫單元測試：`play-levels-state.js`、`level-layout.js`、`pause.js`、`report-core.js`、`show-camera.js` 都是。

## 誰擁有什麼

每一件「狀態」只有一個擁有者。其他模組要它改變，是請擁有者改，不是自己記一份再還原。

| 事情 | 擁有者 | 其他人怎麼用 |
|---|---|---|
| **暫停**：教練的所有事一起停、一起繼續 | `pause.js` | 要暫停的人 `pause.hold('名字')`，好了 `pause.release('名字')`。會動、會出聲的東西 `pause.register('名字', { pause, resume })`。 |
| **手動鏡頭歸誰**（`controls.enabled`） | `app.js` 主迴圈裡一行 | 沒有人設定它。規則是「沒暫停、也沒有表演在用鏡頭 → 人可以轉」，每一格照規則算。 |
| **瑜伽課的時間和播放狀態**（`state.time`、`state.playing`） | `app.js` 的 `dispatch` | `dispatch({ type: 'play' / 'pause' / 'seek' / 'tick' })`。 |
| **關卡走到哪一步**（地圖 → 進場 → 表演 → 上墊 → 上課 → 結果） | `play-levels-state.js`（規則）、`play-levels.js`（執行） | `levels.command(...)`、畫面上的按鈕。 |
| **表演的時間、音樂、結束時刻** | `play-levels.js` | `levels.pause()` / `levels.resume()`（由暫停模組叫）、`levels.showTime`（只讀）。 |
| **教練在地圖上的位置和動作** | `play-mode.js`、`play-motion.js` | `playMode.run([...])`；每一格由主迴圈給它經過的時間。 |
| **地圖上程式的鏡頭和人的調整量** | `play-mode.js`（`aim`、`adjust`） | 換場景時 `aim(kind, { now: true })` 歸零。 |
| **表演中人的鏡頭調整量** | `show-camera.js` | 關卡每一格讀 `adjust`。 |
| **聲音能不能出、音樂播放** | `sound-unlock.js` | `sound.play(src, { at })`、`sound.prepare(src)`。 |
| **相機和麥克風要不要開** | `media-wish.js`（意願）、`default-media.js`（照意願開關） | 按鈕和語音指令改的是意願。 |
| **教練說話、聽人說話** | `voice-session.js`（一次一句、回音處理）、`voice-panel.js`（誰可以說） | `voicePanel.say()`、`sayInTurn()`；暫停時 `hush()` / `unhush()`。 |
| **AI 模型的選擇和載入** | `llm-choice.js`（順序）、`local-ai.js`（載入、對話） | App 只照 `llm-choice.js` 的順序做。 |
| **姿勢觀察和分數** | `pose-panel.js` | `posePanel.diagnostics`、`mouthTalking()`。 |
| **版本號** | `release.js`（由 `package.json` 產生） | `versioned(url)` 在檔名後加版本。 |
| **失敗和事件紀錄** | `failure-log.js`、`runtime-log.js`、`activity-log.js` | 只呼叫 `record(...)`；回報包由 `report-panel.js` 組。 |

## 暫停模組

`pause.js` 是「教練暫停」唯一的入口（issue 578）。

```text
選單打開 ── pause.hold('menu') ──┐
（之後別的東西也可以按住）       ├─► pause.js ──► 瑜伽課  ：dispatch pause／play
選單關閉 ── pause.release('menu')┘       │        關卡    ：levels.pause()／resume()
                                         │                  表演和音樂停在原處；跳舞表演的結束時間後移
                                         │        語音    ：voicePanel.hush()／unhush()
                                         └──────► 主迴圈  ：走路、轉身、跳舞的時間不前進
                                                            手動鏡頭這段時間不歸人
```

- 可以同時有好幾個「按住的人」，最後一個放開才恢復。
- 每個登記的東西只停「當時正在跑的」，並且自己記住，恢復時只把那些接回去。
- 恢復的順序和暫停相反。其中一個出錯會記進失敗紀錄，其他的照常。
- 事件 `pause`（on／off 和是誰按住的）會記進回報包；`window.__yoga2Pause()` 可以看現在的狀態。

**新增一件會動或會出聲的事**時，要在建立它的地方登記到暫停模組。**新增一個需要教練停下來的畫面**（例如某個對話框）時，只呼叫 `hold` / `release`，不要自己去停課程或表演。

## 主迴圈

`app.js` 的 `animate` 每一格依序做：

1. 瑜伽課往前走（`dispatch({ type: 'tick' })`），只有在上課而且不在娛樂模式時。
2. 擺教練的姿勢，三選一：關卡的表演（`levels.frame()`）、娛樂模式的走跳舞（`playMode.update(dt)`，暫停時 `dt` 是 0）、瑜伽課的動作（`pose(...)`）。
3. `levels.update()`：關卡的計時和地圖視角。
4. 決定手動鏡頭歸誰，然後 `controls.update()`。
5. 提示和語音的更新（暫停時不做）。
6. 自動取景、畫出這一格。

凡是「每一格要做」的事都放在這裡，不要另外開自己的 `requestAnimationFrame`；這樣暫停、畫面隱藏、降低更新率才會一起生效。

## 解 issue 時怎麼動架構

1. 先問「這件事歸誰管」。表裡找不到擁有者，或是有兩個地方各管一半，那就是 bug 的來源：先把擁有者定下來。
2. 不要在呼叫端「記住原狀、做完還原」。兩個地方都這樣做，就會互相把對方改過的值當成原狀（issue 579：表演和選單各自還原手動鏡頭，最後永久關閉）。改成由一個地方照規則算。
3. 不要在呼叫端為新的情況多補一個呼叫（issue 578：選單裡先有「暫停課程」，再補「暫停表演」，下一次又會漏掉走路和說話）。改成共用的模組，讓每一塊自己登記。
4. 改完把這份文件的表更新，並且讓新模組有自己的單元測試；issue 的情境另外放進 `scripts/release-test.mjs` 的 issue 區。
