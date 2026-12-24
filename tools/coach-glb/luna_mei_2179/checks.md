# Luna Mei #2179 驗收紀錄

2026-12-25 · Linux x86-64 · Node 24.24.0 · Chromium 軟體渲染。未做手機實機驗證。

[前後微笑](smile.jpg) · [腋下](armholes.jpg) · [褲管](hems.jpg) · [耳後與頸側](warrior.jpg) · [六視圖](confirm.jpg) · [輪廓點圖](points.svg) · [輪廓疊圖](outline.svg) · [重建步驟](README.md)

## 變更範圍

從 `main` 的 `f118b60` 讀取 #2207 留下的原檔。重建兩次，再與本 PR 的 GLB 比對，三份逐位元相同。送出前同步到 `f6ca86e`（#2215），原 GLB 和渲染程式未變，已重跑完整 `npm run check`。之後同步的 `b428ac4`（#2216）僅更新兩份文件。Khronos glTF Validator 報告 0 錯誤，0 警告。

| 檔案 | 大小（bytes） | SHA-256 |
| --- | ---: | --- |
| 原檔 | 12,377,824 | `dc60b4f4dbf741a45b37c9d55c868fda06d241154f4b2bd7a9a9cd6c5e06e304` |
| 新版 | 12,378,600 | `d1d09cb2f00a1ac69f1289cd05e2345573621ee0db325f12b8d29e37a07d1ede` |

兩版同為 190,259 個三角面。比較 201 個 buffer views，只有 10 個改變（6、8、13、37、79、160、169、176、177、188）。包括 Body、Head、TeethPhoto 三張貼圖、四組頂點色、兩組局部頭髮法線和舌根的頂點位置。外部頂點、UV、骨架、蒙皮權重、表情、材質設定、髮型、燈光與衣服配色不變。腳本重新取樣構圖外框，採樣點從 1,227 變成 1,226，遊戲邏輯和測試門檻均未改動。

- 樹式第 17 秒，兩側各掃 161 列，相鄰列相距 0.5 mm。褲口每側取 680 個方向，沿高度每 0.2 mm 取樣。異常指單條掃描線上沒有衣服與皮膚的交界，或交界超過一次。這是附加量測，原專案檢查與門檻完整保留。
- Body 圖中衣緣以外的 JPEG 區塊逐像素比對相同。最終解碼後，共 1,671 個 8 × 8 區塊有變化。牙齒貼圖改變 1,439 個像素，透明度不變。
- 正面和左右 35° 的微笑對照採用相同鏡頭、光源與表情。牙色較白，仍有琺瑯質明暗和齒縫陰影。兩側嘴角黃綠色減少，與兩旁膚色銜接。放大 NOVA 青色褲口仍能見到細微淺色過渡。

| 掃描 | 原異常數 | 新異常數 | 最大相鄰跳幅 |
| --- | ---: | ---: | ---: |
| 腋下原色 | 22 / 322 | 0 / 322 | 16.5 → 1 mm |
| 腋下換色 | 63 / 322 | 0 / 322 | 20 → 1 mm |
| 褲口原色 | 43 / 1,360 | 0 / 1,360 | — |
| 褲口換色 | 570 / 1,360 | 0 / 1,360 | — |

## 戰士二式的耳後與頸側

使用 `ONLY=y1-warrior-2 COACH=luna ZOOM=3 npm run test:pose-review` 在兩版各拍一次，對照第 19.5 秒和第 54.5 秒的斜前與背面。

- 髮髻下面原本有明顯灰色硬邊。將兩片髮面在耳後的法線漸接，修整後髮局部明暗。變更集中在 3,183 個頭皮髮區法線、1,631 個後髮法線。Head JPEG 僅轉移髮片所在區域的亮度係數，保留色度。解碼後有 1,077 個區塊改變，保留原本的髮絲紋理。
- 頸側粉紅印是舌根轉動時穿出皮膚。只內收 20 / 264 個舌頭頂點，最大位移 5.6 mm。舌尖、外側皮膚、嘴形和說話變形資料都未變。兩次轉頭均看不到原有粉紅印。
- 局部補充檢查涵蓋 58 個姿勢定格與站姿。原模型只有戰士二式舌根和頸側皮膚相交，第 19.5 秒有 62 對三角面，第 54.5 秒有 60 對，修後均為 0。兩側各抽測 66 種開閉嘴權重組合，共 132 組，修後無相交。

## 眼窩與下巴

`node scripts/coach-outline.mjs --record --pictures …` 對照 #2207 的輪廓並更新[專案紀錄](../luna-outline.json)，24 組左右視角及表情的最大位移均為 0 mm。45° 六組都只有一個主要凹點，離眼高最多 2 mm。眼周最大轉角 11.1°，下唇至下巴最大轉角 23.9°。未超過原門檻 4 mm、15°、30°。正負 90° 的凹點為鼻樑，依原程式只記錄。

| 角度 / 閉唇權重 | 凹點距眼高（mm） | 主凹深度（≥ 1 mm） | 次凹深度（≤ 0.5 mm） | 眼周轉角 | 下巴轉角 |
| --- | ---: | ---: | ---: | ---: | ---: |
| +45° / 1 | +1 | 2.43 | 0.12 | 8.3° | 11.5° |
| +45° / 0.21 | +1 | 2.25 | 0.08 | 10.5° | 17.6° |
| +45° / 0 | +1 | 2.20 | 0.05 | 11.1° | 21.4° |
| −45° / 1 | −0.5 | 1.97 | 0.10 | 8.6° | 16.2° |
| −45° / 0.21 | −2 | 1.89 | 0.01 | 9.9° | 13.5° |
| −45° / 0 | −2 | 1.89 | 0.03 | 10.4° | 23.9° |

另對兩版分別執行 `node scripts/luna-contour.mjs` 並以 `cmp` 比對。12 條曲線的 4,034 個採樣點、48 個凹凸轉折點和整份 SVG 均完全相同。原始與新版 `points.json` 的 SHA-256 均為 `1ad760e95a4eb7c6d4130c7cb09152c9c180b4ed35897b66f95e2ea14fe2185f`。

依 #2179 第 8 項，臉未位移，略過對 AI 圖的毫米擬合。隨附先前的 [AI 斜側圖](ai-45.png) 和 [AI 正側圖](ai-side.png)，兩張都已記錄指紋。第一張沿用之前 45° 對照的原始斜側圖，沒有精確標定相機角度。

## 專案檢查

| 第 5 節 | 結果 |
| --- | --- |
| 1 · `node scripts/glb-ok.mjs public/models/luna-v2.glb` | 29 / 29，詳細量測見下方。 |
| 2 · `npm run check` | 2,242 項，2,222 通過，0 失敗，20 略過。JDK 17 項、Android SDK 2 項、swiftc 1 項。 |
| 3 · `npm run test:slow` | 17 項，16 通過，0 失敗。Linux 略過 1 項需 Mac 與 Blender 的服裝讀取測試。 |
| 4 · `npm run build && npm run test:pose-sheet` | 4 套各 58 姿勢，9 項換色檢查均通過。另以 `--only y1-tree` 檢視樹式左右腳。 |
| 5 · `npm run coach -- public/models/luna-v2.glb` | 已檢視正背面全身及正面、側面、45°、背面四張特寫，並對照 `sheet.jpg`。 |
| 6 · `npm run test:pose-review` | 3 位角色共 93 張姿勢圖和 3 份量測。檢視各 55 個定格，每個定格含手機、正面、斜前、側面、背面。Luna 180 / 180，與 #2207 的姿勢量測檔一致。 |
| 7 · `node scripts/coach-outline.mjs --record --pictures …` | 24 組位移均為 0 mm。疊圖曲線重合，未見紅圈。另跑 `node --test tests/luna-eye-contour.test.js tests/coach-outline.test.js`，30 / 30 通過。 |
| 8 · AI 參考 | 依 #2179 免做毫米擬合，已附兩張 AI 參考圖和指紋。 |

- 樹式最右側「胸口、腋下」格中，Luna、ROXY、NOVA、沙灘隊友的袖口連續。褲口保留原本邊帶。額前碎髮與 ROXY 金髮都有實際取樣，未見大片漏染。
- 耳後髮流延伸到髮髻，沒有原先的灰塊或明顯菱形重複。後頸髮際線有細髮和高低差，局部仍有些髮絲紋理差異。未見新增的黃邊、斷色或暗線。
- Luna 舉手、樹式、戰士二式、下蹲和跪姿的肩部、腋下和膝蓋未見新增破面、穿模或突兀摺痕。
- 其他角色維持原狀。阿中 180 / 180，阿橘有 15 項參考量測超出範圍。另從原始 `f118b60` 建置，以 `COACH=orange npm run test:pose-review` 重跑，兩份 `all-measures-orange.json` 完全相同，SHA-256 均為 `7834b4eb0b548b8a725f83733662ce444e1ff74838824859bdeba82b3f6fd509`。

## 原始檢查輸出

### glb-ok

```text
public/models/luna-v2.glb
 ok   bytes              12378600       <= 12471000                            GLB file size (12.38 MB)
 ok   triangles          190259         <= 190259                              triangles in all mesh primitives
 ok   face-light         2.55           < 3                                    lower face: mean angle between neighbouring normals, degrees (no creases under a side light)
 ok   wrist-Left         2.7            < 4                                    Left wrist: deepest notch in the outline, mm
 ok   wrist-Right        3.2            < 4                                    Right wrist: deepest notch in the outline, mm
 ok   bust               0.7031         > 0.697                                bust: height of its most forward point, share of her height (lifted, not drooping)
 ok   belly              0.1051         < 0.115                                belly: front to back at the waist, share of her height
 ok   crotch             0.4527         > 0.45                                 crotch: its height, share of her height (not a long trunk on short legs)
 ok   hips               0.2093         < 0.215                                hips: widest from side to side, share of her height
 ok   calf               0.0517         < 0.053                                calf: one leg's width at 18 % of her height, share of her height
 ok   back               0.0095         < 0.015                                upper back behind the small of the back, share of her height
 ok   ears               1.033          < 1.13                                 ears: width over the ears / width of the face in front
 ok   knee-Left          0.22 / 0.79    past > 0.7, the two sum to 1 ± 0.1     Left knee: shin's share of the skin 2 cm before / past the joint
 ok   knee-Right         0.21 / 0.78    past > 0.7, the two sum to 1 ± 0.1     Right knee: shin's share of the skin 2 cm before / past the joint
 ok   arm-round-Left     1.06           0.87 – 1.15                            Left upper arm: section, front-to-back / up-and-down
 ok   arm-corners-Left   1.16           < 1.3                                  Left upper arm: outline's furthest / nearest distance from the section's middle (no corners)
 ok   arm-girth-Left     25.8           23 – 26.5                              Left upper arm: girth of the section, cm (not a stick, not heavy)
 ok   forearm-Left       0.834          < 0.89                                 Left forearm's outline / upper arm's
 ok   arm-even-Left      2.3            < 5.5                                  Left arm: largest bump along the arm, mm
 ok   elbow-Left         0.19 / 0.8     past < 0.88, the two sum to 1 ± 0.08   Left elbow: forearm's share of the skin 2 cm before / past the joint
 ok   arm-round-Right    1.07           0.87 – 1.15                            Right upper arm: section, front-to-back / up-and-down
 ok   arm-corners-Right  1.28           < 1.3                                  Right upper arm: outline's furthest / nearest distance from the section's middle (no corners)
 ok   arm-girth-Right    24.3           23 – 26.5                              Right upper arm: girth of the section, cm (not a stick, not heavy)
 ok   forearm-Right      0.822          < 0.89                                 Right forearm's outline / upper arm's
 ok   arm-even-Right     2.4            < 5.5                                  Right arm: largest bump along the arm, mm
 ok   elbow-Right        0.2 / 0.81     past < 0.88, the two sum to 1 ± 0.08   Right elbow: forearm's share of the skin 2 cm before / past the joint
 ok   skin               37 holds       no hip, knee or ankle failures         skin in every distinct lesson hold (#2060)
 ok   top-back           0.049          < 0.15                                 top: share of the back's sides painted as the top (racerback)
 ok   top-hem            1.071 / 1.071  both < 1.073, within 0.005             top: hem height front / back, m
the coach's GLB is OK
```

### test:pose-sheet

```text
  ok   cloth left unrecoloured: 0.000% of 1671363 texels (limit 0.500%)
  ok   skin recoloured as cloth: 0.000% of 3186689 texels (limit 0.050%)
  ok   charcoal shorts cloth painted the top colour: 0.000% of 1671363 texels (limit 0.050%)
  ok   lavender top cloth painted the shorts colour: 0.000% of 1671363 texels (limit 0.050%)
  ok   hair left unrecoloured: 0.853% of 5963844 texels (limit 2.000%)
  ok   hair strands left unrecoloured: 0.000% of 55555 texels (limit 2.000%)
  ok   foe hair not blond on screen: 0.000% of 15922 pixels (limit 2.000%)
  ok   neck recoloured as hair: 0.000% of 29512 texels (limit 0.100%)
  ok   face recoloured as hair: 0.000% of 1510504 texels (limit 0.100%)
```

### coach-outline

```text
public/models/luna-v2.glb  d1d09cb2f00a1ac6
the record: dc60b4f4dbf741a4

 ok   0/1       jaw 4.9° at 97.5 mm                                   moved 0 mm at most, -55 mm from the eye
 ok   0/0.21    jaw 4.9° at 98.5 mm                                   moved 0 mm at most, -55 mm from the eye
 ok   0/0       jaw 5.5° at 93.5 mm                                   moved 0 mm at most, -55 mm from the eye
 ok   -0/1      jaw 17.9° at 98 mm                                    moved 0 mm at most, -55 mm from the eye
 ok   -0/0.21   jaw 4.5° at 96.5 mm                                   moved 0 mm at most, -55 mm from the eye
 ok   -0/0      jaw 5.1° at 97 mm                                     moved 0 mm at most, -55 mm from the eye
 ok   35/1      jaw 5.1° at 97.5 mm                                   moved 0 mm at most, -55 mm from the eye
 ok   35/0.21   jaw 11° at 100 mm                                     moved 0 mm at most, -55 mm from the eye
 ok   35/0      jaw 10.6° at 100 mm                                   moved 0 mm at most, -55 mm from the eye
 ok   -35/1     jaw 13° at 100 mm                                     moved 0 mm at most, -55 mm from the eye
 ok   -35/0.21  jaw 14.8° at 99 mm                                    moved 0 mm at most, -55 mm from the eye
 ok   -35/0     jaw 15.4° at 100 mm                                   moved 0 mm at most, -55 mm from the eye
 ok   45/1      jaw 11.5° at 100 mm      hollow 1 mm from the eye     moved 0 mm at most, -55 mm from the eye
 ok   45/0.21   jaw 17.6° at 100 mm      hollow 1 mm from the eye     moved 0 mm at most, -55 mm from the eye
 ok   45/0      jaw 21.4° at 100 mm      hollow 1 mm from the eye     moved 0 mm at most, -55 mm from the eye
 ok   -45/1     jaw 16.2° at 98 mm       hollow -0.5 mm from the eye  moved 0 mm at most, -55 mm from the eye
 ok   -45/0.21  jaw 13.5° at 97 mm       hollow -2 mm from the eye    moved 0 mm at most, -55 mm from the eye
 ok   -45/0     jaw 23.9° at 100 mm      hollow -2 mm from the eye    moved 0 mm at most, -55 mm from the eye
  -   90/1      not judged               hollow -11.5 mm from the eye moved 0 mm at most, -55 mm from the eye
  -   90/0.21   not judged               hollow -10.5 mm from the eye moved 0 mm at most, -55 mm from the eye
  -   90/0      not judged               hollow -10.5 mm from the eye moved 0 mm at most, -55 mm from the eye
  -   -90/1     not judged               hollow -12 mm from the eye   moved 0 mm at most, -55 mm from the eye
  -   -90/0.21  not judged               hollow -11 mm from the eye   moved 0 mm at most, -55 mm from the eye
  -   -90/0     not judged               hollow -11 mm from the eye   moved 0 mm at most, -55 mm from the eye

the outline is OK. Now look at test-results/coach-outline/outline.svg
recorded in tools/coach-glb/luna-outline.json
```

### check-sleeves

```text
before.glb -1 luna multiple or missing edges 12 of 161 max jump 8 mm
before.glb -1 twin multiple or missing edges 55 of 161 max jump 14 mm
before.glb 1 luna multiple or missing edges 10 of 161 max jump 16.5 mm
before.glb 1 twin multiple or missing edges 8 of 161 max jump 20 mm
after.glb -1 luna multiple or missing edges 0 of 161 max jump 0.5 mm
after.glb -1 twin multiple or missing edges 0 of 161 max jump 1 mm
after.glb 1 luna multiple or missing edges 0 of 161 max jump 1 mm
after.glb 1 twin multiple or missing edges 0 of 161 max jump 1 mm
```
