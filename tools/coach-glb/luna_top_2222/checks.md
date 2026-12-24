# #2222 交接紀錄

| 成品 | SHA-256 |
| --- | --- |
| #2218 輸入 | `d1d09cb2f00a1ac69f1289cd05e2345573621ee0db325f12b8d29e37a07d1ede` |
| 兩次重建相同 | `5ab123154695d9107ee82234fadb079c37b7102ee781db2636cea69b7114f6a7` |

Body JPEG 只改到 245,025 個區塊中的 1,748 個。其餘 bufferView 內容不變。20 個背肩截面的左右平均差從 2.997 降到 0.174 mm。領口皮膚裡衣色權重大於 10% 的取樣從 2,034 降到 0。見 [背肩](back.jpg)、[樹式領口](neckline.jpg)。

| 檢查 | 結果 |
| --- | --- |
| 1. glb-ok | 完整輸出在下方，含 37 種停留姿勢的蒙皮 |
| 2. npm run check | 通過 2,232，失敗 0，取消 0，略過 20 項平台或工具相依測試。首次多組瀏覽器並跑時有兩項取消，限制為兩核心重跑完成。 |
| 3. npm run test:slow | 通過 16，失敗 0，Linux 略過一項需要 Mac 與 Blender 的往返讀衣測試 |
| 4. pose-sheet | 四張各 58 姿勢。另看樹式最右格，NOVA 與沙灘隊友頸旁、兩側下緣及胸口未再見零碎衣色。ROXY 金髮的額前未見整塊漏染。 |
| 5. coach | [六視圖](confirm.jpg) 及整張 sheet 已看。58 姿勢無撕裂，抬臂肩折角 37°、36°、36°。耳後棕色髮流往髮髻，未見明顯灰塊、菱形重複或深色接縫。後頸髮尾仍偏短且下緣略齊，頸部未見粉紅印、黃邊或暗線。 |
| 6. pose-review | 55 個停留各五視角，Luna 180 項量測無超限，與前一版的 all-measures.json 逐位元相同。背肩放下、平舉到高舉均連續。腋下和膝蓋未見新穿模。深彎、貓牛式布面局部仍有像素級深點，位置偏離領口。 |
| 7. coach-outline | 已查看 outline.svg。輪廓點圖 JSON 及 SVG 與原檔相同。凹點、平滑及下巴折角均通過，最大位移 0 mm。側面凹點只記錄。 |
| 8. AI 比較 | 臉沒改。沿用 #2218 的 [45°](ai-45.png)、[側面](ai-side.png)。 |

姿勢圖在 0.20.49 啟動。更新到 0.20.50 後重新建置，重跑套件、慢測及模型檢查。送件時接上 0.20.51，來源模型、換色邏輯、姿勢指令及量測不變，重跑輪廓和小圖 31 項均通過。沒有變更原先測試條件。

## 原始量測

```text
before.glb left/right mean, max, maximum second difference (mm) 2.9965732 6.482132 1.8729095
after.glb left/right mean, max, maximum second difference (mm) 0.17380333 0.44792175 0.6763077
before.glb samples 17826 top > 10% 2034 top > 50% 122
after.glb samples 17826 top > 10% 0 top > 50% 0
before.glb -1 luna multiple or missing edges 0 of 161 max jump 0.5 mm
before.glb -1 twin multiple or missing edges 0 of 161 max jump 1 mm
before.glb 1 luna multiple or missing edges 0 of 161 max jump 1 mm
before.glb 1 twin multiple or missing edges 0 of 161 max jump 1 mm
after.glb -1 luna multiple or missing edges 0 of 161 max jump 0.5 mm
after.glb -1 twin multiple or missing edges 0 of 161 max jump 1 mm
after.glb 1 luna multiple or missing edges 0 of 161 max jump 1 mm
after.glb 1 twin multiple or missing edges 0 of 161 max jump 1 mm
public/models/luna-v2.glb
 ok   bytes              12378148       <= 12471000                            GLB file size (12.38 MB)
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
  ok   cloth left unrecoloured: 0.000% of 1665175 texels (limit 0.500%)
  ok   skin recoloured as cloth: 0.000% of 3206160 texels (limit 0.050%)
  ok   charcoal shorts cloth painted the top colour: 0.000% of 1665175 texels (limit 0.050%)
  ok   lavender top cloth painted the shorts colour: 0.000% of 1665175 texels (limit 0.050%)
  ok   hair left unrecoloured: 0.853% of 5963844 texels (limit 2.000%)
  ok   hair strands left unrecoloured: 0.000% of 55555 texels (limit 2.000%)
  ok   foe hair not blond on screen: 0.000% of 15922 pixels (limit 2.000%)
  ok   neck recoloured as hair: 0.000% of 29512 texels (limit 0.100%)
  ok   face recoloured as hair: 0.000% of 1510504 texels (limit 0.100%)
public/models/luna-v2.glb  5ab123154695d910
the record: d1d09cb2f00a1ac6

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
