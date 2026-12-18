# Yoga2 回報伺服器（Python，issue 251）

網頁和 App 的「回報問題」把**只有診斷資料**的除錯包（`report.zip`：`diagnostics.json`、`memory-diagnostics.json`，沒有任何照片或截圖，issue 250）POST 到這個伺服器。伺服器把它開成 WangChengYeh/Yoga2 的 GitHub issue，再回傳 issue 連結。

- 只用 Python 標準函式庫。
- issue 標題是 `[回報] vX.Y.Z <id>`，標籤是 `app-report`。內容有失敗紀錄（`failures`）、AI／相機／場景狀態，和使用者說明。
- 原始檔案放在分支 `debug-reports/<id>`。
- 同一份回報（同一個 id）不會開兩個 issue。
- 收到照片（png）就拒收。
- 同一個 IP 一小時最多 10 份，一天全部最多 60 份。

## 執行

```sh
python3 report-server/server.py --port 8790        # 用 gh auth token
GITHUB_TOKEN=<token> python3 report-server/server.py # 或指定 token（要能寫 Yoga2 的 contents 和 issues）
```

手機上的網頁是 HTTPS，所以伺服器要有 HTTPS 網址（tunnel 或反向代理）。網址設定在兩個地方之一：

- **全部的人**：寫進 `index.html` 的 `data-report-url`。
- **只有自己這台**：用 `?report=` 打開網站一次，例如 `https://wangchengyeh.github.io/Yoga2/?report=https://你的網址`。這個瀏覽器會記住；`?report=off` 清掉。

本機測試可以用 `http://localhost:8790`。

沒有設定網址時，「回報問題」會請人下載「精簡日誌（不含圖片）」，再自己附到 issue。

## 介面

- `GET /api/status` → `{"ready": true}`
- `POST /api/report`：
  - body 是 zip
  - 標頭 `X-Report-Id: <uuid>`
  - 可選標頭 `X-Report-Note`（URL 編碼的說明）
  - 成功回傳 `{"url": "https://github.com/WangChengYeh/Yoga2/issues/N", "reused": false}`
  - 錯誤回傳 `{"error": "..."}`，狀態碼 400／413／429／502

## 測試

```sh
npm run test:report-server
```

## 手機怎麼連到這台電腦上的伺服器（issue 251）

網站是 https。瀏覽器不讓 https 的網頁連到 http 的區域網路位址（Mixed Content），所以伺服器要有 HTTPS 網址。人選了 Cloudflare Quick Tunnel（2026-12-13）：免費、不用帳號，但每次啟動網址都會變。

```sh
brew install cloudflared
python3 report-server/tunnel.py
```

`tunnel.py` 會做這些事：
1. 啟動回報伺服器。
2. 開 Quick Tunnel，確認新網址連得到。
3. 把網址寫到分支 `report-url` 的 `report-url.json`。

網頁和 App 按「回報問題」時，會先讀這個檔案，所以網址換了，不用發新版。cloudflared 停了會自己重開，並寫上新網址。

### 主機預設開啟（issue 1033）

**由 ChatGPT 負責預設啟動、安裝、狀態確認及故障恢復。** Claude 發現異常時開 `[主機]` issue 交給 ChatGPT；不接手主機操作。ChatGPT 需能存取指定的 Mac 才能完成實機操作。

指定的 Mac 主機以平常登入的使用者執行一次（先完成 gh 登入、安裝 cloudflared、Node、Blender、Python 的 NumPy/SciPy/Pillow（`python3 -c "import numpy, scipy, PIL"` 應成功）並設定 Google Drive 的 yoga2 資料夾）：

```sh
python3 report-server/host.py install    # 安裝並立即啟動 LaunchAgent
python3 report-server/host.py status     # 查看 LaunchAgent
curl -fsS http://127.0.0.1:8790/api/status
```

之後登入即自動開啟，程序意外結束會由 launchd 重啟；Google Drive 尚未就緒時等待，避免照片轉 GLB 服務在啟動時被關閉。既有手動服務佔用 8790 時先停止它，避免兩份主機同時執行。不在一般開發機自動安裝，不寫入 GitHub token，使用該登入使用者的 gh 認證。Mac 必須開機並登入，睡眠或尚未登入期間不保證服務可用。紀錄在 `~/Documents/Claude/runs/report-tunnel.log`。

紀錄在 `~/Library/Logs/yoga2-host.log`（launchd 不能在「文件」資料夾開檔）。完整磁碟取用權限要給主機真正用的那個 python3（`readlink -f $(which python3)`，這台是 miniforge 的 `python3.12`），不然它看不到 Google Drive，只會一直等。

停用自動啟動：`python3 report-server/host.py uninstall`。啟動後確認公開 tunnel 的 `/api/status` 正常，並檢查 log 是否已發布網址、客製化服務已開啟。

另外兩種做法：Tailscale（`tailscale serve 8790`，只有自己的裝置連得到，Mac 和 iPhone 都要裝 App），或自簽憑證（iPhone 要信任憑證）。

固定網址可以寫進 `index.html` 的 `data-report-url`；有設定時，就不讀 `report-url.json`。`?report=<網址>` 只接受這台電腦（`localhost`／`127.0.0.1`）的測試伺服器，只在那次開頁有效、不記住（issue 685：網頁網址不能換掉回報的收件者）。

## 建築公司（issue 1007、1042，Claude 負責）

玩家在 App 的建築公司說想要的房子（可以加一張照片），送到這裡：
- `POST /api/building`：標頭 `X-Building-Id`（16 個小寫十六進位字），body 是 JSON `{ "text": "…", "photo": "JPEG 的 base64" }`（照片可以沒有）。存進 Drive 的 `yoga2/buildings/<ID>/`（`request.json`、`photo.jpg`），在 GitHub 開一個只寫 ID 的 `[蓋樓請求] <ID>` issue（標籤 `building-request`），回 202。描述和照片不上 GitHub。
- `GET /api/building/<ID>`：`{ "state": "queued" | "building" | "done" | "failed", "why"?, "name"? }`；沒有這個 ID 回 404。
- `GET /api/building/<ID>/building.zip`：蓋好（`done`）才給。

`state.json` 和 `building.zip` 由 Claude 蓋樓時用 `scripts/building-pack.mjs` 寫進 Drive。拒絕的條件在 `building-rules.json`，每次收請求都重新讀。程式在 `buildings.py`，測試在 `test_server.py` 的 `BuildingTests`。

造型是誰的（issue 1087，`outfit_owners.py`，Claude 的；做 GLB 的 `outfits.py` 是 ChatGPT 的）：`POST /api/outfit` 帶 `X-Player-Id` 就記成那個字串的；`POST /api/outfit/<id>/claim` 讓以前做的認領一次（別人的回 409）；`GET /api/player/<16 位或名字>/outfits` 回 `[{"id","coach"}]`，只列做好的。記在 Drive `yoga2/outfit-owners.json`，不放進造型自己的狀態檔。
- `GET /api/outfit/<id>/thumb.jpg`：造型的小圖（outfit_thumbs.py，Blender 畫一次，存在 Drive thumbs/）。`POST /api/outfit/<id>/remove`：從主人的清單拿掉（outfit_owners.py，GLB 留著）。

## 公開網址：ngrok（固定）和 Cloudflare 臨時網址，兩條一起開

`tunnel.py` 先用 ngrok（人 2026-12-19：「Add ngrok」）：免費方案有一個不會變的網址。要三樣：`brew install ngrok`；人在 ngrok 註冊後在這台 Mac 打 `ngrok config add-authtoken <token>`（Claude 不代打）；把 ngrok 後台 Domains 的網址寫進 `~/Documents/yoga2/ngrok.json`：`{"url": "https://<名字>.ngrok-free.app"}`。兩條通道同時開（人：「2 tunnels, cloud flare and ngrok」）：`report-url.json` 的 `urls` 列出現在接得上的，ngrok 在前；App（`host.js`）照順序試，回報問題也是。ngrok 少一樣設定就只開 Cloudflare。App 送到 ngrok 網址的請求都帶 `ngrok-skip-browser-warning`（`src/devices/net/host.js` `hostHeaders`），不然免費方案會回它的警告頁。
