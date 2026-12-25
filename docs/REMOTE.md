# 讓 AI 操作（REST 和 MCP）

App 裡有一個小 server，讓使用者自己的 AI 操作 App：上課、走小鎮、移動鏡頭、讓教練說話、看 3D 畫面。issue 2271。iPhone 有；Android 照這份的介面做；網頁版和 Mac、Windows 沒有。

## 使用者怎麼開

1. ⋯ →「語音與 AI」→ 打開「讓 AI 操作（同一個 Wi-Fi）」。預設關著；打開後會記住，⋯ 上有一個綠點。
2. 按「複製連線資料」，貼給自己的 AI。裡面有位置、key 和「先讀 `/agent.md`」。
3. 不用了就關掉；key 給錯人就按「換一把 key」，舊的馬上不能用。

手機沒連 Wi-Fi 時沒有位置，「複製連線資料」按不了，那一行字會說要先連上 Wi-Fi。只有同一個 Wi-Fi 裡的 AI 連得進來：跑在自己電腦上的可以，跑在雲端的不行。

App 要在畫面上才連得到；手機鎖住或切走就停，回來自己再開。

## 只有一個聲音

ChengYeh（2026-12-25）：「你负责听，然后把想要做的事情交给 App。你开口的部分交给 App 开。」連上的 AI 只負責聽；要對使用者說的話用 `say`，由教練說，排在她自己的話後面。`is_speaking` 問她現在有沒有在講話。有 AI 連上時，她的聲音照常。

## 介面

每個要求都帶 `Authorization: Bearer <key>`。

| | 做什麼 |
|---|---|
| `GET /agent.md` | 給 AI 的完整說明，從指令清單產生 |
| `GET /tools`、`POST /tools/<指令>` | 全部指令；做一個指令，內容是參數的 JSON |
| `GET /state`、`/lessons`、`/levels`、`/screenshot` | 現在、課程、關卡、3D 畫面（JPEG，長邊最多 1024） |
| `POST /mcp` | MCP，Streamable HTTP，回答一律是 JSON，不開串流、沒有 session |

MCP 接兩代：[2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http)（每個要求自己帶版本，`server/discover`）和 2025 的三版（先 `initialize`）。用 Claude Code 接：

```
claude mcp add --transport http yoga http://<手機的位置>:47200/mcp --header "Authorization: Bearer <key>"
```

指令只有一份清單，在 `src/flow/remote-commands.js`；REST、MCP 和說明都從它來，加指令只改那裡。每個指令走的路和按按鈕、說口令一樣；小鎮和關卡的直接用教練原本的工具（`src/coach/talk/coach-tools.js`）。

**不開放**：相機和麥克風、相機畫面、回報問題（會公開上傳）、刪除或上傳使用者的東西、拍照存檔、房間裡的選擇（會放走寵物、移除造型）、這個開關和 key。

## 怎麼保護

| 規則 | 在哪 |
|---|---|
| 預設關著，只有使用者能開 | `ios/Yoga2/RemoteServer.swift` |
| 只收同一個 Wi-Fi：從 Wi-Fi 的位址進來、對方在同一個網段。行動網路、VPN、別的網段不收 | `RemoteGuard.onWiFi` |
| 帶 `Origin` 的（瀏覽器裡的網頁）和 `Host` 不是這支手機位置的，403 | `RemoteGuard.refuses` |
| 沒有 key 或不對，401，內容不讀 | 同上 |
| key 在手機上產生（約 128 位元），只存在這支手機的鑰匙圈，不進備份、日誌、除錯包和截圖；頁面上蓋著，按了才看得到 | `RemoteKey`、`src/devices/platform/remote-switch.js` |
| 標頭最多 16 KB、內容 64 KB、同時 8 個、每個 30 秒 | `RemoteGuard`、`RemoteServer` |

**知道的限制**：是 http，沒有加密，同一個 Wi-Fi 裡有心的人看得到 key，所以只在自己的 Wi-Fi 開。連上的 AI 看得到 3D 畫面和上課進度，會送到那個 AI 的公司；選單和隱私權政策都有寫。

## 原生端和頁面怎麼接

原生端只有開關、key、Wi-Fi 的規則和收發，不懂指令。

- 頁面 → 原生：`look`、`on`、`off`、`new-key`，回 `{ on, address, key, problem }`。iPhone 是 `messageHandlers.yoga2Remote`；Android 是 `Yoga2RemoteNative.ask(字)`，回 JSON 文字。
- 原生 → 頁面：`await window.__yoga2Remote.handle({ method, path, headers, body })`，回 `{ status, type, body, base64?, headers? }`。`headers` 的名字用小寫，不含 `authorization`。不能等 promise 的 WebView 叫 `handleFor(號碼, 要求)`，回答從 `Yoga2RemoteNative.answer(號碼, JSON 文字)` 來。
- 頁面還沒載好（包括換課程）：回 503。

## 測試

`tests/remote.test.js`（指令、說明、REST、兩代 MCP、開關）、`tests/remote-native.test.js`（在 Mac 上把 `RemoteGuard.swift` 編起來跑）。收發本身由 iPhone App 的自我測試走一遍（`ios/test.sh`，`--remote` 只跑這一項）：關著沒有回應、打開後沒有 key 被拒絕、有 key 能做、再關掉又沒有回應。模擬器裡用 127.0.0.1 當它的 Wi-Fi（Mac 的防火牆會擋住從 Wi-Fi 位址進來的），所以真的 Wi-Fi 那一段只有手機上試得到。
