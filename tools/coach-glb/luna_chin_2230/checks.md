# Luna 頭部目視與量測紀錄 · #2230

本版從 [#2249](https://github.com/WangChengYeh/Yoga2/pull/2249) 接續。請先看[三個鏡位與三種表情](README.md#三種表情的近照)。每張依序是 AI 參照、#2249、本版。AI 是微笑照片，兩版 GLB 以相同鏡頭、光源及表情權重渲染。以下是我在 Linux 上的逐項觀察，專案的 Mac 複核仍待完成。

## 放大後逐項核對

| # | 檢查處 | 目視 | 我看到的差異 |
| --- | --- | --- | --- |
| 1 | 臉、耳前、下顎和脖子 | 像 | [閉嘴正面](review/close-idle-front.jpg)可以從兩頰沿下顎看到頸部，原本黃白臉邊接灰褐脖子的色帶消失。[張嘴側面](review/close-open-side.jpg)沒有出現舊版唇片後方的粉紅斜邊。 |
| 2 | 45° 下顎角 | 像 | [微笑](review/close-45.jpg)和[張嘴](review/close-open-45.jpg)時，耳垂下方順著鬢髮往下巴收。#2249 那段凸起、接著突然凹進去的亮脊已收平。 |
| 3 | 正面兩頰到下巴 | 像 | [微笑正面](review/close-front.jpg)的兩側轉折連成弧，下巴後方不再露出一大片深色下顎。[張嘴正面](review/close-open-front.jpg)畫面右邊仍有淡淡的下顎陰影。 |
| 4 | 嘴角外側和笑時的折線 | 像 | [閉嘴側面](review/close-idle-side.jpg)和[微笑側面](review/close-side.jpg)沒有看到從嘴角往下延伸的長折線。保留笑時嘴角本身的陰影。 |
| 5 | 耳上髮量 | 像 | [正面](review/compare-front.jpg)的耳輪上方收窄，兩側髮際順著太陽穴進入耳前，保留原來的頭頂和髮髻。 |
| 6 | 額前與兩側髮絲 | 像 | [斜側](review/compare-45.jpg)的鬢髮能看見底下皮膚，向臉頰彎回的粗黑髮束變淡。瀏海仍比 AI 圖梳得整齊。 |

## 參照圖和輪廓

[正面](match-front.jpg)、[斜側](match-45.jpg)、[側面](match-side.jpg)已逐張看過。眼窩在眼睛高度，側面鼻尖較尖、鼻樑較直。笑容比照片窄一點，牙齒較明亮。固定角度的照片和下表的自動配準分開處理，AI 斜側的後腦與臉朝向不同，依專案標準只計下臉和下緣。正面與側面參照的髮頂在這次配準後相差 1.34 mm。

第 8 項採原始[量測上限](../match-limits.json)，[本次輸出](../luna-match.json)的平均與第 90 百分位如下。長度單位為毫米。

| 選角 | 部位 | 平均 / P90 | 上限 |
| --- | --- | ---: | ---: |
| 0° | 頭頂 | 3.10 / 4.71 | 3.5 / 6 |
| 0° | 臉頰 | 1.36 / 2.61 | 2 / 3.5 |
| 0° | 下顎和下巴 | 1.02 / 2.49 | 2 / 3.5 |
| 42° | 臉頰到下巴 | 0.40 / 0.94 | 1 / 2 |
| 42° | 下巴下緣 | 0.69 / 1.15 | 1.8 / 3 |
| 83° | 嘴巴到下巴 | 0.91 / 1.47 | 1 / 2 |
| 83° | 下巴下緣 | 0.86 / 1.42 | 1.8 / 3 |
| 83° | 髮頂 | 1.23 / 2.58 | 3.5 / 6 |
| 83° | 後腦 | 1.33 / 3.68 | 3.5 / 6 |

[深度轉角檢查](check_turns.py)讀取同一 GLB 的三張深度圖，每張各取 191 點。視角 −3°、0°、+3° 的下巴轉角從 #2249 的 14.8°、17.2°、20.7° 變為 **15.8°、16.5°、17.4°**。三組都在 18° 內，−3° 比上版多了 1°。

第 7 項的[輪廓圖](outline.svg)另以 3 mm 相鄰線段檢查眼窩和嘴下的折角。+45° 閉嘴、微笑、全笑的凹點均在眼睛下 1 mm，−45° 分別為上方 0.5、2、2 mm。最大折角 27.4° 在 +45° 全笑。對專案基準的最大位置差為 9.96 mm（+35° 閉嘴，眼上 46 mm 處）。兩個輪廓測試檔共 30 項通過。

## 模型與遊戲畫面

- GLB 重建兩次逐位元相同，SHA-256 為 `6bc962033849de668844cd07dc61ad27ad1d35bccdbc02c772fc736db6886958`。12,361,484 / 12,471,000 bytes，190,259 / 190,259 面。glb-ok 全過，臉部相鄰法線平均夾角 2.56°，上限 3°。
- 身高 1646.417 mm。52 個關節、綁定、權重、UV、索引、衣服圖集、嘴部中央開口動作保持不變。張嘴只修外側下顎的位移，五個閉嘴權重均無超出補片的取樣。八種嘴型沒有新增翻面或塌陷。
- 229 組頭身接點在原形及兩個動作均重合，法線與 RGB 都一致。4,532 個 Body 和 13,985 個 Head 頂點色有變動，已逐點重算並檢查衣服相鄰三角面。#2222 上背左右差平均 0.174 mm、最大 0.448 mm。17,826 個領口樣本中沒有衣色權重超過 10% 的樣本。兩側各 161 條袖口樣本均無多邊或斷邊。
- 已看完[六張確認照](confirm.jpg)、舉手與動作圖。正背面全身上衣與短褲和前版相同。兩耳後到髮髻沒有新接線或菱形色塊，後腦中央仍有規整的縱向髮流。後頸有長短不同的細髮，未見黃邊或頸部中斷。額前髮色是褐色，兩側細絲透膚。
- [遊戲畫面](phone.png)來自 Chromium 390 × 844 視窗。臉和脖子同色，頭部沒有顯得過寬。畫面細節受解析度限制，接縫判讀以九張近照為主。未使用實體 iPhone。

## 測試和動作檢查

1. `glb-ok` 共 29 項通過。下方保留全部結果。場景中的顯示身高為 1.72 m，與 GLB 綁定座標的高度分開計算。
2. `npm run check` 整批結果為 **pass 2271 / fail 1 / cancelled 0 / skipped 24**。初跑兩個遊戲操作測試（#1876、#1954）在同時渲染時超過 5 秒。逐檔用原本的 5000 ms 限制重跑，兩檔共 4 項通過。0.20.55 整批重跑兩項也都通過。仍待處理的是 `tests/face-match.test.js` 的 #2218 目視簽核。新模型的數據已寫入 `luna-match.json`。[流程](../../../docs/GLB_CHANGE.md)指定 Mac 複核後填寫 `luna-looked.json`，本次保留原紀錄，沒有代簽。更新到 0.20.54 時，另外執行其影響範圍的測試，60 項通過、1 項需要 Mac。同步 0.20.55 時另驗證異動的單元測試與下載、頭像測試，24 項通過、3 項需要 JDK、Android SDK 或 Mac。測試門檻均未改。
3. `npm run test:slow` 為 **pass 21 / fail 0 / cancelled 0 / skipped 1**。跳過的是需要 Mac 與 Blender 的服裝回讀。含 0.20.55 新增的 5 項 iOS 測試。
4. `npm run test:pose-sheet` 共四人，每人 58 格。檢視四張長圖時沒有看到新的染髮漏塊或衣服大面積串色。逐類結果如下。
5. `npm run coach` 58 個姿勢未報皮膚或衣物破裂。已檢視動作總覽及 [confirm.jpg](confirm.jpg)。使用 Linux Chromium 軟體渲染。
6. `npm run test:pose-review` 產出 96 個檔案。Luna 共 55 個定格、每個五個鏡頭，180 項動作檢查沒有異常。看過肩膀、腋下、上舉、下蹲和屈膝的畫面，沒有看到新破面或衣服穿出。其他角色中阿中沒有異常，阿橘另有 15 個定格被標記。這次只改 Luna。
7. 眼眶、折角及平滑度已做自動檢查並看過 [outline.svg](outline.svg)。
8. 三個角度的 AI 比對在 Linux 完成，數字和肉眼觀察見上。Mac 複核待辦。

### 四人姿勢圖取樣

```text
  ok   cloth left unrecoloured: 0.000% of 1665175 texels (limit 0.500%)
  ok   skin recoloured as cloth: 0.000% of 3206160 texels (limit 0.050%)
  ok   charcoal shorts cloth painted the top colour: 0.000% of 1665175 texels (limit 0.050%)
  ok   lavender top cloth painted the shorts colour: 0.000% of 1665175 texels (limit 0.050%)
  ok   hair left unrecoloured: 0.864% of 5886684 texels (limit 2.000%)
  ok   hair strands left unrecoloured: 0.000% of 41604 texels (limit 2.000%)
  ok   foe hair not blond on screen: 0.059% of 15325 pixels (limit 2.000%)
  ok   neck recoloured as hair: 0.000% of 29512 texels (limit 0.100%)
  ok   face recoloured as hair: 0.000% of 1541121 texels (limit 0.100%)
```

### glb-ok 全部結果

```text
public/models/luna-v2.glb
 ok   bytes              12361484       <= 12471000                            GLB file size (12.36 MB)
 ok   triangles          190259         <= 190259                              triangles in all mesh primitives
 ok   face-light         2.56           < 3                                    lower face: mean angle between neighbouring normals, degrees (no creases under a side light)
 ok   wrist-Left         2.7            < 4                                    Left wrist: deepest notch in the outline, mm
 ok   wrist-Right        3.2            < 4                                    Right wrist: deepest notch in the outline, mm
 ok   bust               0.7031         > 0.697                                bust: height of its most forward point, share of her height (lifted, not drooping)
 ok   belly              0.1051         < 0.115                                belly: front to back at the waist, share of her height
 ok   crotch             0.4527         > 0.45                                 crotch: its height, share of her height (not a long trunk on short legs)
 ok   hips               0.2093         < 0.215                                hips: widest from side to side, share of her height
 ok   calf               0.0517         < 0.053                                calf: one leg's width at 18 % of her height, share of her height
 ok   back               0.0095         < 0.015                                upper back behind the small of the back, share of her height
 ok   ears               1.086          < 1.13                                 ears: width over the ears / width of the face in front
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
