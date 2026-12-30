# GLB Release Flow

Luna 由 ChatGPT 負責驗證、開 PR、直接合併及確認上線。2026-12-31 起不送 Claude 複核。**先讀 Claude 當初的測試紀錄，再親自重跑。** GitHub 必要檢查與模型驗收仍須通過。其他教練與 Cosplay 主機維持原分工。

## 1. 先找上一次實際發布的版本

從最新 main 找最後一次改動正式模型的提交，讀對應 PR 的測試段落、失敗與未跑項目、當時的測試程式和看圖紀錄。核對模型 SHA、動作時間、視角、裝置及是否有只對單一檔案生效的條件。把前版 PR 和 SHA 寫進新 PR。

```sh
git fetch origin main
model=public/models/luna-v2.glb
base=$(git log -1 --format=%H origin/main -- "$model")
git show -s --format='%h %s' "$base"
git show "$base:$model" | shasum -a 256
git show "$base:tools/coach-glb/luna-looked.json"
git diff "$base" origin/main -- scripts/luna-check.mjs tests/ docs/GLB_TESTS.md
```

以 [Claude 的 #2967](https://github.com/WangChengYeh/Yoga2/pull/2967) 為例，執行 `gh pr view 2967 --json body,comments` 並對照 [當時的檢查程式](https://github.com/WangChengYeh/Yoga2/blob/e7649d209/scripts/luna-check.mjs)。該次對過 182 個時間點、7 個姿勢並排，並在電腦以 428×800 檢視三個表演及接續課程。沒有實機測試，沒有跑 face_depth.py，沒有逐張看完 pose-review。14 項記錄為 13 過，第 3 項權重差異未過，第 9 項依當時規則放行。這些結果只描述那一次發布。

## 2. 先跑基準，再跑候選檔

在乾淨的主線工作目錄和候選工作目錄，使用相同相依套件、相同測試版本與同一組動作。以下是 #2949 的快速比對，完整驗收仍需第 4 步。

```sh
node --test tests/skin-ease.test.js tests/rig-legs.test.js tests/body-simulator.test.js tests/floor-contacts.test.js
```

逐項記錄原值、新值、門檻、姿勢與時間。先查 [C5S 的檔案判定](../tests/helpers/luna-c5s.js)、上述四個測試與 [臉部比對](../tests/face-match.test.js)。C5S 的部分條件按檔案指紋生效，換貼圖也會改變指紋。即使網格相同，兩次通過數仍可能不同。保留實測數字，不複製舊指紋豁免、不放寬門檻。

## 3. 修補與看圖

依 [GLB_CHANGE](GLB_CHANGE.md) 從上架模型製作、更新來源和檢查紀錄，獨立重建第二份。涉及貼圖時用 [Body Lab](../tools/coach-glb/body-lab/README.md) 依序 Check、Patch、Check。確認只有預期的資料改動，放大檢視同姿勢、同鏡頭、同光線的前後圖。涉及動作時同時查看實際執行的彎曲修正與接觸點。記錄看過哪些圖、哪個時間點、哪些沒看，分開寫桌面模擬與實機結果。

## 4. 完整驗收

依 [GLB_TESTS](GLB_TESTS.md) 跑全部 14 項。以下命令限只修改第 0 張身體貼圖的情況，其他改動依該文件選用參數。

```sh
node scripts/luna-check.mjs --again /path/to/rebuilt.glb --may 'picture 0'
```

只有完整執行且末行為「全部過了，可以合併」才送模型 PR。失敗先看 test-results/luna-check/ 下對應編號的日誌，由 ChatGPT 修正、重建並完整重跑。技術疑問可以另記在 issue，無須交給 Claude 再審。純工具或流程文件可獨立驗證、獨立合併，不能據此宣稱模型已上線。

## 5. 直接合併與確認

PR 附 test-results/luna-check/result.md、六張確認照、前後對照圖、測試差異與未驗項目。ChatGPT 自行開啟自動合併，追蹤到 GitHub 必要檢查通過。不得用管理權限跳過檢查。

```sh
gh pr merge "$PR" --auto --squash --delete-branch
gh pr checks "$PR" --watch
gh pr view "$PR" --json state,mergeCommit
```

確認 MERGED、合併提交碼及 main 的模型 SHA，核對網站部署與實際提供的模型後才回報網頁上線。若只合併工具，明確標示模型版本未變。手機 App 隨下次發版更新。
