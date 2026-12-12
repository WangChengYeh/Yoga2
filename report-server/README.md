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

網站是 https。瀏覽器不讓 https 的網頁連到 http 的區域網路位址（例如 `http://192.168.x.x:8790`），會擋成 Mixed Content，iPhone Safari 也一樣。Chrome 連 `127.0.0.1` 也要先跳出允許視窗。所以只在區域網路上開 http 伺服器，手機用不到。伺服器要有 HTTPS 網址，三種做法：

| 做法 | 誰連得到 | 要人做的事 |
|---|---|---|
| Tailscale：`tailscale serve 8790` | 只有你自己的裝置（Mac、iPhone 都裝 Tailscale、登入同一個帳號） | 兩台都裝 Tailscale App 並登入 |
| Cloudflare Tunnel：`cloudflared tunnel --url http://127.0.0.1:8790` | 任何人有網址都連得到（有次數限制） | 安裝 cloudflared；Mac 要開著 |
| 自簽憑證：伺服器用 `--cert`、`--key`（還沒做） | 同一個 Wi-Fi | iPhone 安裝並信任憑證 |

拿到 HTTPS 網址後，寫進 `index.html` 的 `data-report-url`，或在手機用 `?report=<網址>` 打開網站一次。

