# Luna 腿部目視與量測紀錄 · #2232

這次從 #2230 新頭部的 GLB 重做雙腿。前後兩欄都使用這個頭，方便單看腿的變化。[三張 AI 全身圖、三組站姿、疊圖與五個動作](README.md)逐張核對過。以下是 Linux 的結果，仍待 Mac 複核。

## 全身看起來如何

- [手機尺寸的遊戲畫面](phone.png)是 Chromium 390 × 844 的截圖，尚未上實體 iPhone。從髮髻到腳底都在畫面裡，膝部比上段小腿窄，兩邊膝蓋都有亮面。亮面比 AI 集中，膝下的陰影較明顯。
- [正面](standing-front.jpg)的大腿內側從褲管向膝蓋收攏，兩腳之間的空隙仍稍大。原模型的腳掌位置和站距沒有變。[背面](standing-back.jpg)小腿上段更飽滿，往腳踝變細。放大看最寬處外緣有小段近直線。
- [側面](standing-side.jpg)大腿前側較飽滿。離地 600 mm 的前後厚度增加約 13.2 mm，仍比 AI 圖少 8.3 mm。貼近褲管處保留原頂點，前緣還有輕微起伏。[腿寬曲線](legs-side.jpg)能看到差距集中在褲管下方。
- [深蹲](pose-squat.jpg)、[戰士二式](pose-warrior.jpg)、[弓步](pose-lunge.jpg)左右兩膝的外緣在屈曲時保持連續，未見新的凹洞、翻面或穿出褲管。[樹式](pose-tree.jpg)的抬腳貼靠大腿，站立腳仍踩在地面。[前彎](pose-fold.jpg)的腿接近伸直，可以檢查膝蓋亮面及伸直後的輪廓。沒有把這一張當成深屈膝測試。

## 與 AI 全身照的差距

[對位方法](METHODS.md) · [原始量測](legs.json)。以下是單腿投影寬度或側面厚度，單位為毫米。膝下最窄處和髕骨中央是不同位置。AI 圖的比例以髮頂和地面換算，數值是投影估計。

| 項目 | AI | #2230 新頭版 | 本次 |
| --- | ---: | ---: | ---: |
| 正面大腿，離地 600 | 139.2 | 135.9 | 141.0 |
| 正面膝蓋，離地 454 | 105.5 | 108.8 | 105.2 |
| 正面膝下最窄處 | 98.3 | 106.0 | 97.7 |
| 正面小腿最寬處 | 112.9 | 112.8 | 116.2 |
| 正面小腿最寬處離地 | 340 | 347 | 340 |
| 側面大腿，離地 600 | 175.8 | 154.3 | 167.5 |
| 側面小腿最厚處 | 133.9 | 118.0 | 132.6 |
| 背面膝下最窄處 | 102.0 | 106.0 | 97.7 |

- 離地 140 至 650 mm 的平均絕對寬度誤差分別為[正面](legs-front.jpg) 3.88 → 2.95、[側面](legs-side.jpg) 12.83 → 3.53、[背面](legs-back.jpg) 4.77 → 4.09 mm。背面下段小腿單獨看是 5.30 → 5.87 mm，仍比參照圖細。
- [兩版各 23 個鏡頭](boards.json)使用相同的姿勢和相機設定。站姿、深蹲、戰士二式、弓步、前彎的八個下肢關節位置沒變。樹式由遊戲按內側表面計算接觸，兩側支撐腳的腳踝與趾根差距都小於 1e-8 mm。抬腳踝最多差 0.851 mm，抬腳趾根最多差 1.985 mm。這是動作解算的差異，綁定和原始腳掌頂點沒有改動。

### 換腳時的接觸

上一個候選版雖然通過定格檢查，樹式第 33 秒的接觸讀值卻有 26.7 mm，超出原有 26 mm 上限。本版縮小大腿前側靠內的一段 Z 向位移。原版樹式測試 7 項和腿部動作測試 5 項均通過。另加 [check-tree.mjs](check-tree.mjs)，使用同一個 treeFoot 估算器，四段升降每 0.1 秒各量一次，每個版本共 144 筆。30 秒換邊，兩腳各取一筆。

| 時間（秒） | 原始 #2230 最大值（mm） | 修改後最大值（mm） |
| --- | ---: | ---: |
| 3–7 | 17.8 | 21.8 |
| 27–30 | 16.5 | 21.8 |
| 30–34 | 21.1 | 24.9 |
| 54–57 | 19.4 | 23.5 |

兩版最高值都在 33 秒。本版離上限還有 1.1 mm，比原模型多 3.8 mm。讀值依小腿和大腿骨軸附近的皮膚半徑估算，允許軟組織接觸。這個結果不能解讀成腳掌與皮膚完全零重疊。

## GLB 與頭部複測

- 重建兩次逐位元相同。SHA-256 為 `ebd6efd29973b401a176c47179f42a6d590e2c3d165ffa2d233b80db4ca4c9a7`。身高 1646.417 mm，12,363,204 / 12,471,000 bytes，190,259 / 190,259 面。
- [逐面驗證](validation.json)記錄 927 個裸腿頂點，最大位移 16.822 mm。1,564 個相關三角面在 58 個課程定格（37 個不同姿勢）的最小法線內積為 0.87833，最小面積比 0.71822，沒有翻面。褲管、足部、關節、骨架、權重、頭部及嘴型資料保留。
- 膝部重新製作法線與貼圖。Body 圖集共 245,025 個區塊，允許改動其中 1,262 個。實際解碼後有 1,261 個區塊、71,474 個像素變更。區外像素及其他貼圖相同。#2222 上背左右平均差 0.174 mm、最大 0.448 mm，17,826 個領口樣本沒有衣色權重超出 10% 的點，兩側袖口各 161 條樣本沒有多邊或斷邊。
- [六張確認照](confirm.jpg)正背全身、頭部正背、45° 和側面均已看過。額前是褐色細髮，後腦髮流有規整的直紋，後頸髮尾細，耳下至頸部沒有原來的黃灰斷層。頭身比例與新頭版相同。
- 重新輸出[輪廓圖](outline.svg)與[三個角度的比對](../luna-match.json)。與新頭的配準資料只有 GLB 指紋不同。[頭部近照與測量表](../luna_chin_2230/checks.md)保留為來源紀錄。正面 −3°、0°、+3° 的下巴轉角為 15.8°、16.5°、17.4°，上限 18°。+45° 眼窩在眼睛下方 1 mm，最大折角 27.4° 在 +45° 全笑。輪廓兩個測試檔共 30 項通過。

## 測試和動作檢查

1. `glb-ok` 共 29 項通過。下方保留全部結果。場景中的顯示身高為 1.72 m，與 GLB 綁定座標的高度分開計算。
2. `npm run check` 整批結果為 **pass 2271 / fail 1 / cancelled 0 / skipped 24**。仍待處理的是 `tests/face-match.test.js` 的 #2218 目視簽核。新模型的數據已寫入 `luna-match.json`。[流程](../../../docs/GLB_CHANGE.md)指定 Mac 複核後填寫 `luna-looked.json`，本次保留原紀錄，沒有代簽。同步 0.20.55 時另驗證異動的單元測試與下載、頭像測試，24 項通過、3 項需要 JDK、Android SDK 或 Mac。測試門檻均未改。
3. `npm run test:slow` 為 **pass 21 / fail 0 / cancelled 0 / skipped 1**。跳過的是需要 Mac 與 Blender 的服裝回讀。
4. `npm run test:pose-sheet` 共四人，每人 58 格。檢視四張長圖時沒有看到新的染髮漏塊或衣服大面積串色。逐類結果如下。
5. `npm run coach` 58 個姿勢未報皮膚或衣物破裂。已檢視動作總覽及 [confirm.jpg](confirm.jpg)。使用 Linux Chromium 軟體渲染。
6. `npm run test:pose-review` 產出 96 個檔案。Luna 共 55 個定格、每個五個鏡頭，180 項動作檢查沒有異常。看過肩膀、腋下、上舉、下蹲和屈膝的畫面，沒有看到新破面或衣服穿出。其他角色中阿中沒有異常，阿橘另有 15 個定格被標記。這次只改 Luna。
7. 眼眶、折角及平滑度已做自動檢查並看過 [outline.svg](outline.svg)。
8. 三個角度的 AI 比對在 Linux 完成，數字和肉眼觀察見上。Mac 複核待辦。

### 四人姿勢圖取樣

```text
  ok   cloth left unrecoloured: 0.000% of 1665175 texels (limit 0.500%)
  ok   skin recoloured as cloth: 0.000% of 3203881 texels (limit 0.050%)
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
 ok   bytes              12363204       <= 12471000                            GLB file size (12.36 MB)
 ok   triangles          190259         <= 190259                              triangles in all mesh primitives
 ok   face-light         2.56           < 3                                    lower face: mean angle between neighbouring normals, degrees (no creases under a side light)
 ok   wrist-Left         2.7            < 4                                    Left wrist: deepest notch in the outline, mm
 ok   wrist-Right        3.2            < 4                                    Right wrist: deepest notch in the outline, mm
 ok   bust               0.7031         > 0.697                                bust: height of its most forward point, share of her height (lifted, not drooping)
 ok   belly              0.1051         < 0.115                                belly: front to back at the waist, share of her height
 ok   crotch             0.4527         > 0.45                                 crotch: its height, share of her height (not a long trunk on short legs)
 ok   hips               0.2093         < 0.215                                hips: widest from side to side, share of her height
 ok   calf               0.0516         < 0.053                                calf: one leg's width at 18 % of her height, share of her height
 ok   back               0.0095         < 0.015                                upper back behind the small of the back, share of her height
 ok   ears               1.086          < 1.13                                 ears: width over the ears / width of the face in front
 ok   knee-Left          0.21 / 0.78    past > 0.7, the two sum to 1 ± 0.1     Left knee: shin's share of the skin 2 cm before / past the joint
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
