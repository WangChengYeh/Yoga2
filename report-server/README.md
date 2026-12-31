# Yoga2 回報伺服器（Python，issue 251）

網頁和 App 的「回報問題」把**只有診斷資料**的除錯包（`report.zip`：`diagnostics.json`、`memory-diagnostics.json`，和按下那一刻的畫面 `scene.png`——畫的是 3D 和介面，不含相機影像，issue 250、297）POST 到這個伺服器。伺服器把它開成 WangChengYeh/Yoga2 的 GitHub issue，再回傳 issue 連結。

- 只用 Python 標準函式庫。
- issue 標題是 `[回報] vX.Y.Z <id>`，標籤是 `app-report`。內容有失敗紀錄（`failures`）、AI／相機／場景狀態，和使用者說明。
- 原始檔案放在分支 `debug-reports/<id>`。
- 使用者寫的說明和裝置送來的資料，在 issue 裡只以純文字區塊出現（`told()`，issue 2082）：看得出是引用的資料，不是指令，也不會變成連結或提醒別人。
- 同一份回報（同一個 id）不會開兩個 issue。
- 只收 `scene.png` 這一張畫面（最大 8 MB，要是真的 PNG）；其他圖片、相機畫面（`camera.png`）一律拒收。
- 同一個 IP 一小時最多 30 份，一天全部最多 200 份（`server.py` 的 `PER_IP_HOUR`、`PER_DAY`，issue 1322）。

## 執行

```sh
python3 report-server/server.py --port 8790        # 用 gh auth token
GITHUB_TOKEN=<token> python3 report-server/server.py # 或指定 token（要能寫 Yoga2 的 contents 和 issues）
```

手機上的網頁是 HTTPS，所以伺服器要有 HTTPS 網址（tunnel 或反向代理）。網址設定在兩個地方之一：

- **全部的人**：寫進 `index.html` 的 `data-report-url`。
- **主機自己公開的網址**：`tunnel.py` 開好通道後發布 `report-url.json`（只在 `report-url` 分支，不寫 `main`，issue 2079），網頁從那裡讀（`src/devices/net/host.js`）。
- **本機測試**：`?report=http://localhost:8790` 只接受這台電腦的測試伺服器，只在那次開頁有效、不記住（issue 685，見下方「介面」後面那段）。

本機測試可以用 `http://localhost:8790`。

沒有設定網址時，「回報問題」會請人按「下載除錯包」（裡面有這一刻的螢幕照），再自己附到 issue。網頁加 `?report=off` 就不連主機，也是這樣。

## 介面

- `GET /api/status` → `{"ready": true, "outfits": …, "buildings": …, "pets": …}`：後三個說造型、建築公司、寵物店現在開著沒有（每次問都看雲端硬碟的資料夾還在不在）
- `POST /api/report`：
  - body 是 zip
  - 標頭 `X-Report-Id: <uuid>`
  - 可選標頭 `X-Report-Note`（URL 編碼的說明）
  - 成功回傳 `{"url": "https://github.com/WangChengYeh/Yoga2/issues/N", "reused": false}`
  - 錯誤回傳 `{"error": "..."}`，狀態碼 400／413／429／502

**主機上關著的部分回 503**（建築公司、造型、寵物店：主機啟動時沒有 Drive 資料夾，或執行中 Drive 不見了；資料夾回來就自己恢復）。App 看到 503 就當主機現在不在，等一下再問；404 只表示「主機開著，但沒有這一個」。

## 測試

```sh
npm run test:report-server
```

## 手機怎麼連到這台電腦上的伺服器（issue 251）

網站是 https。瀏覽器不讓 https 的網頁連到 http 的區域網路位址（Mixed Content），所以伺服器要有 HTTPS 網址：`tunnel.py` 開兩條通道（ngrok 固定網址、Cloudflare 臨時網址，見下面「公開網址」），把接得上的網址寫到分支 `report-url` 的 `report-url.json`。網頁和 App 每次先讀這個檔案，所以網址換了不用發新版。通道停了會自己重開，並寫上新網址。

### 誰開主機、怎麼開（issue 1033）

**主機的啟動、公開網址、保持開著由 Claude 負責**（人 2026-12-19，#1033：「ChatGPT 只負責照片到GLB」）。ChatGPT 只改照片做成 GLB 的那一段（`outfits.py`、`outfit-rules.json`、`scripts/outfit-job.mjs` 等）。

現在由 LaunchAgent（`tw.yoga2.report-host`，`host.py install` 裝的）開著，Mac 登入後自己開，停了會自己再開。紀錄在 `~/Library/Logs/yoga2-host.log`。它用的 checkout 是 `~/Documents/Claude/yoga2-release2`。

**換程式並重開**（先問 ChengYeh；重開時回報、Cosplay、建築和雲端的 AI 會斷十幾秒，正在做的造型要重送）：

```sh
cd ~/Documents/Claude/yoga2-release2 && git fetch --tags && git checkout --detach vX.Y.Z
launchctl kill SIGTERM gui/$(id -u)/tw.yoga2.report-host; sleep 3; launchctl kickstart gui/$(id -u)/tw.yoga2.report-host
curl -H "ngrok-skip-browser-warning: 1" https://clad-unreached-thrill.ngrok-free.dev/api/status
```

看到 `"ready": true`、`urls` 有兩個網址才算好（通道回來要一兩分鐘）。不好就 checkout 原來的版本再重開。重開後，雲端的 AI 要等手機打開 App 一次才連得到。

主機程式改了（`server.py`、`outfit_*.py`、`buildings.py`）發版後就照上面換一次。事前要有：gh 登入、cloudflared、ngrok（見下）、Node、Blender、Python 的 NumPy/SciPy/Pillow（`python3 -c "import numpy, scipy, PIL"`）和 Google Drive 的 yoga2 資料夾。

另外兩種做法：Tailscale（`tailscale serve 8790`，只有自己的裝置連得到，Mac 和 iPhone 都要裝 App），或自簽憑證（iPhone 要信任憑證）。

固定網址可以寫進 `index.html` 的 `data-report-url`；有設定時，就不讀 `report-url.json`。`?report=<網址>` 只接受這台電腦（`localhost`／`127.0.0.1`）的測試伺服器，只在那次開頁有效、不記住（issue 685：網頁網址不能換掉回報的收件者）。

## 建築公司（issue 1007、1042，Claude 負責）

玩家在網頁版的建築公司（商店 App 不連主機，沒有這一項）說想要的房子（可以加一張照片），送到這裡：
- `POST /api/building`：標頭 `X-Building-Id`（16 個小寫十六進位字），body 是 JSON `{ "text": "…", "photo": "JPEG 的 base64" }`（照片可以沒有）。存進 Drive 的 `yoga2/buildings/<ID>/`（`request.json`、`photo.jpg`），在 GitHub 開一個只寫 ID 的 `[蓋樓請求] <ID>` issue（標籤 `building-request`），回 202。描述和照片不上 GitHub。
- `GET /api/building/<ID>`：`{ "state": "queued" | "building" | "done" | "failed", "why"?, "name"?, "version"? }`；沒有這個 ID 回 404。
- `GET /api/building/<ID>/look.jpg`：這一棟的小圖，挑房子時看。
- `POST /api/building/<ID>/redo`：重做一棟（issue 1241）。標頭 `X-Player-Id` 是主人的字串，body 和第一次一樣，再加 `once`（App 這次重做的編號，16 個小寫十六進位字：回答在路上掉了、App 從另一條網址再送一次時，同一個編號只算一次）。人自己再按一次是新的編號，但前一次重做還在等的時候仍算同一個：還沒開始蓋就換成最新的描述，已經在蓋、描述又一樣就不再加，都不另開 issue；新的蓋好以前，大家看到的還是原本那一棟。
- `POST /api/building/<ID>/claim`：以前蓋的房子認領一次，記成 `X-Player-Id` 的。
- `GET /api/building/<ID>/building.zip`：蓋好（`done`）才給；重做中（有 `version`）給原本那一棟。
- GitHub 當時不收 issue：請求照樣收下，要開的 issue 記在那一棟的 `unfiled.json`（只有 ID，沒有描述），下一則開得成時、或主機重開時補開。

`state.json` 和 `building.zip` 由 Claude 蓋樓時用 `scripts/building-pack.mjs` 寫進 Drive。拒絕的條件在 `building-rules.json`，每次收請求都重新讀。程式在 `buildings.py`，測試在 `test_server.py` 的 `BuildingTests`。

### 玩家字串和綁定碼（`buildings.py`）

一台裝置一個字串（16 個小寫十六進位字，標頭 `X-Player-Id`），存在 `owner.json`；也可以有名字（`names.json`）。清單只給名字和 ID，沒有描述和照片。

**字串是給人看的，改東西要金鑰**（`player_keys.py`，issue 2088）。每台裝置自己做一把金鑰（64 個小寫十六進位字，標頭 `X-Player-Key`），不顯示、不在清單和回報裡；主機只存它的 SHA-256（Drive 的 `yoga2/player-keys.json`）。重做、移除、認領、拿綁定碼都要驗；不對就回 403，`why` 是 `key` 或 `old`。

- 新玩家：第一次送東西時就登記。
- 有金鑰以前的玩家（`old`）：字串早就公開，不能誰先來就算誰的。App 會顯示 6 位確認碼（7 天內有效），請他寫在「回報問題」的說明裡（圖裡的碼會遮住）；收到後在主機的 Mac 上接受。確認是本人才接受：

```bash
python3 report-server/player_keys.py                  # 等著的確認碼
python3 report-server/player_keys.py accept 123456
```

- 新手機：在原本的手機拿綁定碼，輸入後新手機的金鑰一起登記，原本的照樣能用。一個玩家最多 12 台。
- 主機程式要重開才會生效。

- `GET /api/player/<字串或名字>/buildings`：他蓋好的房子；`GET /api/buildings/public`：全部蓋好的房子。
- `GET /api/players/public`：公開的字串，`[{"id", "count", "names"}]`，每個字串蓋了幾棟（issue 1088）。
- `GET /api/player/<字串>/name`：這個字串叫什麼名字，沒有就是空的。
- `POST /api/player/pair`：綁定新手機，給 `X-Player-Id` 的字串一個 6 位數的碼 `{"code", "seconds"}`，10 分鐘內有效、只能用一次。`POST /api/player/pair/<6 位數>`：新手機拿碼換回那個字串 `{"player"}`；同一個位址一小時打錯 8 次就擋下。

## 寵物店（issue 1220，`pets.py`）

- `POST /api/pet`：標頭 `X-Pet-Id`（16 個小寫十六進位字），body 是一張 JPG 或 PNG（最大 6 MB）。回 202。這台 Mac 用 Vision 看是貓還是狗和毛色，看完就刪掉照片；只把看出來的幾個數字存在 Drive 的 `yoga2/pets/<ID>/pet.json`。照片不上 GitHub，也不進 Drive。
- `GET /api/pet/<ID>`：`{ "state": "queued" | "working" | "done" | "failed", "pet"?, "why"? }`。
- 同一個 IP 一小時最多 10 張，一天全部最多 200 張。
- 等著看的照片只在主機這一次執行的暫存資料夾：主機重開後，還沒看的回 `failed`，請人再送一次（和造型一樣）。

## iPhone 自我測試的結果（`selftests.py`）

`POST /api/self-test/<這一輪>/<檔名>`：TestFlight 版的 App 用 `--report-to` 開起來時，把自我測試的檔案送到這裡，存在這台 Mac 的 `~/Documents/Claude/runs/self-test/`。只收 `ios/device-test.sh --installed` 先開好資料夾的那一輪，只收 json、log、png，其他回 404。

## 造型

做一套造型的流程和 `/api/outfit` 在 [src/outfits/README.md](../src/outfits/README.md)「客製化」。

造型是誰的（issue 1087，`outfit_owners.py`，Claude 的；做 GLB 的 `outfits.py` 是 ChatGPT 的）：`POST /api/outfit` 帶 `X-Player-Id` 就記成那個字串的；`POST /api/outfit/<id>/claim` 讓以前做的認領一次（別人的回 409）；`GET /api/player/<16 位或名字>/outfits` 回 `[{"id","coach"}]`，只列做好的。記在 Drive `yoga2/outfit-owners.json`，不放進造型自己的狀態檔。
- `GET /api/outfit/<id>/thumb.jpg`：造型的小圖（outfit_thumbs.py，Blender 畫一次，存在 Drive thumbs/）。`POST /api/outfit/<id>/remove`：從主人的清單拿掉（outfit_owners.py，GLB 留著）。

## 夜總會客製舞曲（`nightclub.py`）

仿 Cosplay 館全自動接單生產，只產純資料檔（`song.mp3` + `song.json`），不生成程式碼：
- `POST /api/nightclub`：帶 `X-Nightclub-Id`（16 位 hex）、`X-Player-Id`、`X-Player-Key`，JSON `{"prompt", "style", "title"?}`，回 202 排隊；主機跑 `node scripts/nightclub-job.mjs`（Gemini 寫詞 + Lyria 4 作曲 + `ffmpeg` 響度正規化 + `scripts/measure-song-beat.py` 量節拍），成品存進 Google Drive `yoga2/nightclub/`。
- `GET /api/nightclub/<id>`（進度）、`GET /api/nightclub/<id>/song.json`（編舞與歌詞）、`GET /api/nightclub/<id>/song.mp3`（音檔）。
- `POST /api/nightclub/<id>/claim`、`POST /api/nightclub/<id>/remove`、`GET /api/player/<16 位或名字>/nightclub`：所有權與清單管理，規則與額度上限（預設每 IP 每小時 5 首、全站每日 30 首）在 `report-server/nightclub-rules.json`（熱重載）。
- 僅網頁版開放，商店 App（iOS / Android / Mac / Windows）依 `src/flow/custom.js` 自動隱藏且不呼叫 `/api/nightclub`。

## 公開網址：ngrok（固定）和 Cloudflare 臨時網址，兩條一起開

`tunnel.py` 先用 ngrok（人 2026-12-19：「Add ngrok」）：免費方案有一個不會變的網址。要三樣：`brew install ngrok`；人在 ngrok 註冊後在這台 Mac 打 `ngrok config add-authtoken <token>`（Claude 不代打）；把 ngrok 後台 Domains 的網址寫進 `~/Documents/yoga2/ngrok.json`：`{"url": "https://<名字>.ngrok-free.app"}`。兩條通道同時開（人：「2 tunnels, cloud flare and ngrok」）：`report-url.json` 的 `urls` 列出現在接得上的，ngrok 在前；App（`host.js`）照順序試，回報問題也是。ngrok 少一樣設定就只開 Cloudflare。App 送到 ngrok 網址的請求都帶 `ngrok-skip-browser-warning`（`src/devices/net/host.js` `hostHeaders`），不然免費方案會回它的警告頁。
