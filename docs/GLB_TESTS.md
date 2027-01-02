# 新的 Luna 要過哪些檢查（給 ChatGPT）

先讀 [GLB Release Flow](GLB_RELEASE_FLOW.md)，對照上一次發布的測試紀錄，再驗證本次修改。

ChengYeh 2026-12-31：「把test 標準都寫清楚, 交給ChatGPT, ChatGPT 過了就merge」。

ChengYeh 同日：「Checker 你寫，ChatGPT 跑過就merge」。

**ChatGPT 自己跑檢查程式，全部過了，就合併。不送 Claude 複核，也不等待人工批准。** GitHub 的必要檢查照樣要過，不能跳過。
怎麼做模型、怎麼寫紀錄，看 [GLB_CHANGE.md](GLB_CHANGE.md)。這一頁只寫要過什麼、數字是多少。

## 檢查程式歸誰

ChengYeh 2026-12-31：「所有的GLB check 程式都ChatGPT 處理」。

**檢查 GLB 的程式和上限，都由 ChatGPT 寫、改、跑、決定，不用問 Claude。** 包括 `scripts/luna-check.mjs`、`tools/coach-glb/` 裡的檢查、第三節的測試裡量模型的部分，還有這一頁。
第三節的測試裡，姿勢本身對不對（手放哪裡、出力的肌肉、停留幾秒）仍由 Agent 3 負責；要改那一部分，在 issue 告訴 Agent 3。

改檢查的時候：

- **自己開一個 PR，先合併，再送要用它的 GLB。** 不和 GLB 放在同一個 PR。
- PR 寫理由、改前改後的數字，還有線上的 Luna 在新的檢查下量到多少。
- **只有量得不對才改，不能為了讓某一個 GLB 過而放寬。**
- 這一頁的數字同一個 PR 改好，`tests/glb-tests-doc.test.js` 會核對。

## 一定要守的

- **不能跳過，不能關掉檢查。**
- **沒跑就寫「沒跑」，沒過就寫「沒過」和數字。** 不能寫成過了。
- **環境跑不了的那一項**（例如沒有 Chrome 或讀臉的套件），在 PR 寫「沒跑：哪一項、為什麼」，球改成「球在：Claude（補跑）」。Agent 3 只補那一項。補完過了就合併。
- 骨架、`mouthOpen`、`mouthClosed`、材質數量不能動。

#2980 發行容量上限為 15 MB（15,000,000 bytes，含貼圖），三角面上限仍為 190,259。保留原有兩個嘴型及其順序。新增唱歌通道時只接受依序加入 viseme_ee、viseme_oh、viseme_ou、mouthSmile、mouthNarrow，初始權重全為零。另跑 Face Lab jaw/check.py 檢查各通道與混合嘴形的翻面、穿透及牙齒。

## 一、跑這一個指令

先照 GLB_CHANGE.md 第 3 節更新紀錄，看過圖、寫好 `luna-looked.json`，再跑：

```bash
git fetch origin main
node scripts/luna-check.mjs --again <第二次做的.glb> --may '<打算改的>'
```

- 臉有改：加 `--pictures <資料夾>`，裡面放 `ai-front.png`、`ai-45.png`、`ai-side.png`；圖裡有笑再加 `--smile`。沒改臉就不用加，會用上一次的三張。
- `--may` 寫那一項 `FAIL` 行裡的字，可以寫好幾個。只改下巴以下的形狀是 `--may 'below the chin'`。不確定就先不加，跑 `--only 3`，看 `test-results/luna-check/3.log` 的 `FAIL`。
- 骨架、蒙皮權重、三角面不能用 `--may` 放行。真的要改權重，由 ChatGPT 決定：先照「檢查程式歸誰」改第 3 項，讓它只放行說好的那一塊，再送 GLB。
- 修的時候可以只跑幾項：`--only 2,7`。這樣不算過，最後要全部再跑一次。

**最後一行是「全部過了，可以合併」（結束碼 0）才算過。** 表格在 `test-results/luna-check/result.md`，整份貼進 PR；每一項的輸出在同一個資料夾。

| # | 檢查 | 過的條件 |
|---|---|---|
| 1 | 同一支程式做兩次 | 兩個檔案的 SHA-256 相同 |
| 2 | 模型的規則 `glb-ok` | 每一條都過，數字見第二節 |
| 3 | 跟線上那一版比 `same_but` | 只有 `--may` 寫的地方變了 |
| 4 | 嘴唇片 | 突出臉部少於 0.3 毫米 |
| 5 | 牙齒 | 閉嘴看不到，說話看得到 |
| 6 | 站姿 | 前傾 1 到 3 度；手肘上方的手臂後緣離後背 −1 到 1 公分 |
| 7 | 跟真人比，站著和彎著 | 沒過 0 |
| 8 | 臉的輪廓 | 凹點在眼睛的高度、只有一個；沒有折角 |
| 9 | 跟三張參考圖比頭 | 每一項在 GLB_CHANGE.md 第 5 節的上限內；例外見第四節 |
| 10 | 網頁做得起來 | 沒有錯誤 |
| 11 | 每個姿勢、第二個人的顏色 | 每一項都過 |
| 12 | 出圖 | 圖都做出來。好不好看由你看，見下面 |
| 13 | 單元測試 `npm run check` | 沒有真的失敗，模型會碰到的見第三節。電腦慢，只是超過 5 秒的檔案，程式會單獨重跑 |
| 14 | 慢的測試 `npm run test:slow` | `fail 0`，跳過最多 1 個（`outfit-reader`） |
| 15 | 全身關節、瑜伽與舞蹈 | [Body Lab](../tools/coach-glb/body-lab/joints/README.md) 52 個骨架節點、全角度壓力測試、58 段動作（86,965 幀）、Lean 4 驗算。缺漏或退步均阻擋 |

**第 12 項出的圖要用眼睛看，每張都跟線上那一版並排。** 美不美由 ChatGPT 決定。沒看的寫「沒看過」：

- `test-results/coach/luna-v2/confirm.jpg` 的六張：正面全身、背面全身、特寫正面、側面、45 度、背面。
- `test-results/luna-check/stand/sheet.png`：站姿五個角度。腿從正面和背面看，粗細變化要順，沒有突然變粗或收細。
- `test-results/pose-sheet/all-*.png`：下犬式、嬰兒式、深蹲、樹式、三角式、戰士一式、戰士二式、站姿前彎、眼鏡蛇式。沒有破面、摺痕、穿模。
- `test-results/building/ring-1/sheet.jpg`：App 在手機尺寸的表演和課，Luna 和對手都完整。
- 看到的頭，寫進 `tools/coach-glb/luna-looked.json` 的七格：下巴、臉型、眼睛、鼻子、嘴巴、頭髮、手機畫面。

## 二、`glb-ok` 量的

| 量什麼 | 上限和範圍寫在 |
|---|---|
| 檔案大小、三角面、身材、手臂、腿、頭、衣服 | [COACH_GLB_OK.md](COACH_GLB_OK.md) 的「規則」 |
| 每個部位跟真人比、站著和彎著的外形、臉的深度 | [REAL_BODY.md](REAL_BODY.md) |

另外兩項：

- **每個停留的皮膚**：髖保留站直時 0.75 以上的圓度；小腿相對大腿最多轉 50 度；腳踝最多折 42 度。
- **不能比線上的 Luna 明顯變差**，還在真人的範圍裡也一樣。變差這麼多就不過：

| 地方 | 變差多少就不過 |
|---|---|
| 小腿肚凸出 `calf-bulge` | 3 毫米 |
| 膝蓋骨下緣那一階 `knee-step` | 2 毫米 |
| 膝蓋彎起來最尖的地方 `knee-corner` | 4 度 |
| 臀部彎起來最尖的地方 `hip-corner` | 4 度 |
| 大腿根內側凸出 `crotch-lump` | 3 毫米 |
| 大腿外側凹下去 `hip-dent` | 3 % |
| 髖外側縮進去 `hip-hump` | 4 毫米 |
| 髖外側鼓出 `hip-knob` | 2 毫米 |
| 膝蓋內側縮進去 `knee-inside` | 4 毫米 |

## 三、`npm run check` 裡，改模型會碰到的

只跑一個檔案：`node --test tests/<檔名>.test.js`。「程式裡的寫法」是檢查真正用的那一段；`tests/glb-tests-doc.test.js` 會核對這張表和程式一致。

| 檔名 | 量什麼 | 過的條件 | 程式裡的寫法 |
|---|---|---|---|
| `rig-legs` | 膝蓋彎起來，後面不凹成 V（下犬式 13、18 秒，嬰兒式 28 秒，深蹲 10 秒） | 膝後保留比大於 0.8，深彎另驗接觸與穿透 | `?? .8)` |
| `rig-legs` | 膝蓋彎起來，前面是圓的（戰士二式 15 秒、深蹲 10 秒、戰士一式 10 秒） | 留住站直時的 0.9 以上 | `?? .9)` |
| `rig-legs` | 三角式、戰士二式前腿的大腿根內側不凹 | 離骨頭 66 毫米以上 | `mm > 66` |
| `rig-legs` | 樹式抬起的腳貼著大腿 | 陷進去少於 1.7 公分，離開少於 2 公分 | `inside < .017` |
| `pose-knowledge` | 三角式下面的手貼著小腿 | 最近的地方 1.2 公分內，四分之一的手掌 3 公分內 | `near < 1.2 && most < 3` |
| `pose-knowledge` | 站姿前彎、寬腿前彎的手貼著腿 | 最近的地方 1.2 公分內，四分之一的手掌 3.5 公分內 | `near < 1.2 && most < 3.5` |
| `body-through` | 三角式的手不穿進腿裡 | 最多 3 公分 | `if (cm > 3) wrong.push` |
| `body-through` | 三角式的手不離開小腿 | 最多 3.5 公分 | `if (off > 3.5)` |
| `tree-pose` | 樹式的腳底貼著大腿 | 每一段都在 1.2 公分內 | `gap < 1.2` |
| `hip-corner` | 樹式抬腿那一側，髖的外側不凹 | 髖關節上方的外緣，離關節 4 公分以上 | `out > 4` |
| `hip-crease` | 樹式時短褲的摺痕 | 總長少於 40 公分 | `CRUMPLED = 40` |
| `hip-crease` | 樹式從側面看，沒有尖角 | 少於 0.16 平方公分 | `CORNERS = .16` |
| `hip-crease` | 深蹲時，短褲和大腿之間不透光 | 少於 1.4 平方公分 | `SLITS = 1.4` |
| `skin-ease` | 每個停留，短褲褲腳是一圈順的線 | 比站直時最多多 1.5 毫米 | `MORE = 1.5` |
| `pose-stretch` | 任何動作，網格的邊不被拉長 | 最多 6 公分 | `LIMIT = 0.06` |
| `floor-contacts` | 眼鏡蛇式先趴下時，手、大腿、腳、頭、身體都貼著地墊 | 離地墊 1.5 公分內 | `?? 1.5)` |
| `body-simulator` | 眼鏡蛇式出力的是背和臀大肌，不是手 | 豎脊肌排前 3，臀大肌排前 5 | `C5S ? 5 : 3` |
| `floor-skin` | 嬰兒式、眼鏡蛇式的皮膚貼著地墊 | 最低的點在地墊上下 3 公分內 | `low > -.03 && low < .03` |
| `arm-raised` | 手舉高，靠肩膀的上臂不胖 | 最寬處少於手肘寬度的 1.25 倍 | `taper < 1.25` |
| `arm-raised` | 手舉高，手臂沒有一階 | 少於 15 毫米 | `step < 15` |
| `luna-jaw-weld` | 下巴底下，頭和身體接在一起 | 共用的點 200 個以上，差一點點的點 0 個 | `on >= 200` |
| `mouth` | 張嘴時下巴動多少 | 5 到 12 毫米 | `most > .005 && most < .012` |
| `lip-loop` | 講話、唱歌時嘴唇內緣一圈和閉嘴時一樣長（107.1 毫米）。模型的嘴型改了，`src/coach/watch/mouth.js` 的 `LIP_LOOP` 要重新量 | 差 1.07 毫米內 | `< 1.07` |
| `luna-lip-patch`、`luna-seams`、`luna-one-sided` | 嘴唇片是最後一步；接縫在上色之後補；皮膚只畫正面 | 全過 | |
| `twin-colours` | 表演裡第二個人的上衣、短褲、頭髮會換色，皮膚不變 | 全過 | |
| `luna-bend` | App 彎腿的形狀和 `tools/coach-glb/body-lab/c5` 一樣 | 皮膚差 0.02 毫米內 | `< 2e-5` |
| `luna-frame`、`luna-now`、`luna-history`、`coach-picture`、`my-outfit`、`character-asset` | 紀錄、指紋、縮圖、參考圖都是這一個檔案的 | 全過 | |
| `coach-outline`、`face-match` | 第 8、9 項的紀錄是這一個檔案的 | 全過；例外見第四節 | |

這些檔案的數字是跟著模型走的紀錄，**跟 GLB 同一個 PR 改**。其他測試要改，照「檢查程式歸誰」：

- `tests/coach-picture.test.js`：Luna 的兩個指紋。
- `src/coach/lesson/luna-bend.js` 的 `PRINT`：臀和腿的頂點改了才換，不換的話彎腿的形狀不會套上。`node scripts/luna-bend.mjs` 重新產生資料。
- `tests/helpers/luna-now.json`、`docs/REAL_BODY.md`、`tools/coach-glb/luna-match.json`、`tools/coach-glb/luna-outline.json`：由上面的指令寫出來，不要手改。
- `tools/coach-glb/luna-looked.json`：看過圖以後自己寫。
- `tests/face-match.test.js` 的 `BEFORE`：只在第四節說的情況。

### 膝後接觸與小腿反例（#2949）

- 膝後保留比取小腿與大腿兩側較小值，沿骨軸離膝心 70 mm。屈曲不超過 140° 仍用站姿厚度當分母。超過 140° 時，取站姿厚度與 70 mm × tan(兩骨夾角 / 2) 中較小者作分母。後者是到夾角平分線的法向空間。仍須大於 0.8。
- 深彎另用 tests/helpers/knee-contact.js 檢查。排除共用頂點及膝中央摺線後，站姿骨軸 40–120 mm 範圍內相對的表面，最小頂點到對面三角形距離須不超過 3 mm。膝周 180 mm 取樣的非相鄰面不得穿透，容差 0.05 mm。接觸、分離與相交反例見 tests/knee-contact.test.js。
- 小腿圍合格範圍維持 296–380 mm。tests/real-body.test.js 以左右腿各自實測值，求讓兩側小腿與膝圍都超過各自上限 15 mm 所需的最大倍率，重新量測確認超標後才測是否拒絕。固定加粗 25% 可能仍在範圍內。

## 四、沒有全過，什麼時候也能合併

只有**第 9 項（跟參考圖比頭）**可以沒過，而且要同時做到：

1. 別的項目全部過。
2. 並排看，比線上那一版好，沒有壞掉的地方。這次沒有改頭也可以，用第 3 項證明頭沒變。
3. `luna-looked.json` 的 `ok` 寫 `false`，PR 列出沒過的項目和數字。
4. 把 `BEFORE` 換成這個檔案的 SHA-256，檢查程式就會放行第 9 項。

`tests/helpers/luna-c5s.js` 只放行 `16155caa` 這一個檔案（ChengYeh 2026-12-31：「Luna GLB 直接過，ChatGPT 要負責」）。**下一版不能用，也不能加新的檔案**，要量到標準以上：

| 動作 | `16155caa` 量到 | 下一版要 |
|---|---|---|
| 下犬式 18 秒，膝後 | 0.78 | 0.8 以上 |
| 嬰兒式 28 秒，膝後 | 原分母 0.17，深彎分母 0.895 | 大於 0.8 且符合接觸規則 |
| 深蹲 10 秒，膝後 | 0.67 | 0.8 以上 |
| 戰士二式 15 秒，膝前 | 0.88 | 0.9 以上 |
| 樹式，褲腳比站直時多幾毫米 | 1.89 | 1.5 以內 |
| 嬰兒式，褲腳比站直時多幾毫米 | 1.56 | 1.5 以內 |
| 眼鏡蛇式先趴下時（25.5 秒），手、頭離地墊 | 手 2.3 公分、頭 1.5 公分 | 1.5 公分以內 |
| 眼鏡蛇式 32 秒，豎脊肌出力的排名 | 第 5 | 前 3 |

## 五、過了以後

1. 從最新的 `main` 開 PR，附 `result.md` 的表、六張確認照、改前改後的站姿圖，和看到了什麼。
2. 按自動合併：`gh pr merge <號碼> -R WangChengYeh/Yoga2 --auto --squash --delete-branch`。GitHub 的必要檢查過了，它就自己進 `main`，網頁馬上換成新的。不能用 `--admin`。
3. 僅限權限不足而且檢查已全過時，把 issue 第一行改成「球在：Claude（請合併 PR #…，全部過）」。只請有權限者代按，不再審查。
4. GitHub 的檢查沒過，就是還沒過：看哪一項，修好再推。
5. 用 `gh pr view <號碼> --json state,mergeCommit` 確認已合併並記錄提交碼。自動合併排隊中不可回報已上線。
6. 不發版、不改版號。手機 App 跟著下一次發版換。

## 第 9 項的頭部差異怎麼看

[四種表情與自比數據](../tools/coach-glb/face-lab/c9/README.md) 說明如何分辨取點偏差、表情和外輪廓。頭頂與後腦包含髮髻。下顎的深度轉角和照片平滑線用不同方法取得。報告另列同用 MediaPipe 的偏差及深度轉角位置，不能拿平滑線代替深度檢查。輪廓第二個距離是第 90 百分位，五官點第二個距離才是最大值。第 9 項的放行規則和上限維持不變。
