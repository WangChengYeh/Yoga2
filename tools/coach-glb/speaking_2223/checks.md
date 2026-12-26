# #2223 說話測試

這是 2026-12-25 加上嘴型時的紀錄。阿橘 2026-12-26 換了臉（大圓眼、微笑），現在的成品是 6,187,628 位元組、SHA-256 `ab39a7a3241a771e3bdd96b3fb3cfa38d5b27c666657d93fa973c030d7b7c03b`；下面阿橘的數字是換臉前的。

| 成品 | 位元組 / 上限 | 兩次重建相同的 SHA-256 |
| --- | --- | --- |
| 阿中 | 6,892,880 / 7,022,000 | `6930b31b614e7ef756302da936d504a9162a09a2c5b1a9a674250b2c7cb2f8a0` |
| 阿橘 | 6,341,852 / 6,641,000 | `e6ffe8b2a6046452b7707cca58154f9b53bc1427849deb3fefd7907d7290f768` |

1. npm run check 通過 2,234，失敗及取消均為 0，略過 20 項平台相依測試。Python 照片教練測試 7 項通過。glTF 驗證各 0 錯誤，原有非根節點蒙皮警告各 6、4 個。
2. npm run test:slow 通過 16，失敗 0，Linux 略過一項需要 Mac 和 Blender 的衣服測試。
3. [阿中六視圖](man/confirm.jpg)、[阿橘六視圖](orange/confirm.jpg) 均看過。兩個模型各 58 姿勢未撕裂。身形、衣服與閉嘴表情沒有可見變化。
4. 改前改後以 COACH=man,orange 跑 pose-review。兩份 all-measures JSON 各自逐位元相同，55 個停留、180 項量測。阿中 0 個、阿橘 15 個停留超出一般規格，阿橘與 main 相同，清單如下。各看 31 張五視角圖，舉手、前彎閉嘴無可見裂口。渲染像素有微差。
5. [阿中](man-compare.jpg) 與 [阿橘](orange-compare.jpg) 三方向原圖、0、0.5、1 同相機對照。阿中下唇向下 9.191 mm，下巴 8.777 mm，口腔暗色且沒有牙齒。阿橘沿嘴線開合，下唇 32.894 mm、下巴 26.04 mm，舌頭在口腔內。未看到上唇或鬍鬚牽動。閉嘴 600 × 600 圖阿中像素相同，阿橘每色頻平均絕對差不超過 0.008 / 255，並非逐像素相同。
6. 瀏覽器中從 Cosplay 館依序選兩位，執行 `__yoga2Mouth('大家好，我們開始。')`。兩位 supported 都為 true，六個及兩個形變通道同步，句中張開峰值約 0.540 和 0.435，結束時回到 0。此 Chromium 無語音引擎，模擬語音開始與結束事件，使用實際 App 嘴型驅動。未驗證聽感與實機音畫同步。另在站姿、兩側戰士二式與前彎驅動嘴型，結束後座標回復。

姿勢基準於 0.20.49 取得，更新到 0.20.50 重跑建置、一般測試與慢測。最後把阿橘原先相同的眼部緩衝區共用，重跑阿橘 coach 與姿勢全圖，31 張與共用前逐位元相同。0.20.51 來源模型及嘴型控制不變，重跑嘴型、小圖與衣櫃 16 項全過。

## 數據

```text
man c3f710a1a03552e7c43feeb4e1b873b00f19aca891b38ac3f5237833e99b83f8
55 poses 180 checks outside 0
man 31 pixel exact 0 mean 0.029518311386112432 max 53 >4 9501 of 75636000 worst { file: 'all-y1-fold-man.png', mae: 0.04887943571844095 }
orange 7834b4eb0b548b8a725f83733662ce444e1ff74838824859bdeba82b3f6fd509
55 poses 180 checks outside 15 reach-hold, side-right, side-left, alternate-left, alternate-right, star-hold, wide-fold-hold, y1-morning-sun-3, y1-deep-fold-5, y1-tree-3, y1-tree-6, y1-cat-cow-3, y1-cat-cow-7, y1-cat-cow-11, y1-cat-cow-15
orange 31 pixel exact 0 mean 0.15094556824792427 max 35 >4 80941 of 75636000 worst { file: 'all-y1-fold-orange.png', mae: 0.19485747527632344 }
man 0 MAE 0 max 0 >4 0
man 45 MAE 0 max 0 >4 0
man 90 MAE 0 max 0 >4 0
orange 0 MAE 0.006406481481481482 max 32 >4 99
orange 45 MAE 0.007757407407407407 max 50 >4 219
orange 90 MAE 0.0017490740740740741 max 24 >4 68
man reach 0 degrees 0.00 world max mm 14.406 frames >.2 87 rest exact
man y1-warrior-2 19.5 degrees 71.62 world max mm 14.406 frames >.2 87 rest exact
man y1-warrior-2 54.5 degrees 71.62 world max mm 14.406 frames >.2 87 rest exact
man y1-fold 29 degrees 134.14 world max mm 14.406 frames >.2 87 rest exact
orange reach 0 degrees 0.00 world max mm 36.684 frames >.2 87 rest exact
orange y1-warrior-2 19.5 degrees 71.62 world max mm 36.683 frames >.2 87 rest exact
orange y1-warrior-2 54.5 degrees 71.62 world max mm 36.683 frames >.2 87 rest exact
orange y1-fold 29 degrees 132.53 world max mm 36.684 frames >.2 87 rest exact
```
