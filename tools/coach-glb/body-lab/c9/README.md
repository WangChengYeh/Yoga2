# C9 左腿彎曲實驗 · #2949

C9 由 #2981 合併。以下用 v0.21.9 的正式 J3b（`49339a924f25`）和 App 動作程式複測，未使用 C5S 特例。

| 項目 | 正式版實測 | 驗收 |
|---|---|---|
| 下犬式 18 秒膝後，左／右 | 0.848／0.848 | > 0.80 |
| 嬰兒式 28 秒膝後，左／右 | 0.895／0.930 | > 0.80，另驗接觸與穿透 |
| 深蹲 10 秒膝後，左／右 | 0.816／0.824 | > 0.80 |
| 戰士二式 15 秒右膝前 | 0.923 | > 0.90 |
| 樹式／嬰兒式褲口相對站姿最大增量 | 1.377／1.396 mm | ≤ 1.5 mm |
| 眼鏡蛇式 25.5 秒左手／右手／頭離墊 | 0.34／0.63／1.30 cm | < 1.5 cm |
| 眼鏡蛇式 32 秒豎脊肌排名 | 第 3 | 前 3 |
| 髖部最大轉角 | 17.7° | ≤ 20° |
| 大腿根內側凸出，右／左 | 11.4／10.5 mm | ≤ 12 mm |

[膝後量法](../../../../tests/helpers/knee-back.js) 在大腿與小腿夾角低於 40° 時以站姿厚度和可用接觸空間的較小值為分母，要求間距 ≤ 3 mm 且交叉數為零。不可將嬰兒式數值和原先以站姿厚度為分母的 0.17 直接相比。三角式用 [App 的 TRIANGLE](../../../../src/coach/lesson/luna-bend.js) 0.06。

在 Body 網格依模型座標 y = 220 mm 水平切三角面，取各腿交線最外與最內的 x 差。C5S 左／右 91.36／91.37 mm，C9 與 J3b 均為 74.19／74.20 mm。此為固定高度截面寬度，與照片投影或圍度分開記錄。

在根目錄重跑。12 個檔案合計 61 項通過，bent-body 八項達標、兩項僅列數據。

```sh
node --test tests/{rig-legs,hip-crease,hip-corner,knee-contact,skin-ease,luna-bend,body-through,pose-knowledge,floor-contacts,floor-skin,body-simulator,rig-2}.test.js
node scripts/bent-body.mjs public/models/luna-v2.glb
node scripts/glb-ok.mjs public/models/luna-v2.glb
```

![膝蓋放大](zoom.png)
![同斜度疊圖與 116 個截面](left.png)

[搜狐舞台照](https://www.sohu.com/a/246135840_100162938) 採用 640×438 版本，SHA-256 為 77364a7bb63530f244f8dc063e62c1af812478466c36023db9577bac723f58da。只存量測資料 reference.json。髖點有遮擋，角度取二維估計。將 Luna 等比換算到 158 cm、固定相機與舞姿，依左腿膝心平移對齊。大腿向右 22.34°，小腿向右 4.88°。高跟鞋與赤足有差異。沒有從單張照片推算圍度。

左腿髖、膝、踝為 0、100、200。量測 60 至 175 沿腿軸法線的投影寬度，膝心前後 8% 平滑旋轉截線。C8 到 C9 的平均寬度誤差從 0.41 到 0.47 原圖像素，換來較平順的輪廓。依固定渲染裁切取 alpha 過半的兩側外緣，以原圖一像素標準差去鋸齒，再量前後各四像素割線的轉角。內側最大值從 14.55° 降為 8.33°，外側從 13.88° 降為 6.46°。回歸測試只適用這個固定左腿站位，不替代其他角度、深彎或正式驗收。

## 重建與驗證

從 Yoga2 根目錄執行。需要 Python 3、NumPy、SciPy、Pillow、Node、npm ci 和 Chrome。非 macOS 請設定 CHROMIUM_BIN。

```sh
p=tools/coach-glb/body-lab/c9
d=$(mktemp -d)
git show e7649d209:public/models/luna-v2.glb > "$d/C5S.glb"
bash "$p/build.sh" "$d/C5S.glb" "$d/C9.glb"
shasum -a 256 "$d/C9.glb"
bash "$p/report.sh"
```

C9 SHA-256 為 9039e9c601471effcdd63e89fc55fca29616bd72aaa4ea357df955377981592d。standing.py 從 C5S 建 C7。correct.py 依 C8 固定投影與座標微分，將平滑目標轉回網格位移並鏡射到另一腿，保留 C7 站姿。C8 與 C9 共用 lunaC8 欄位，單開 GLB 看不到動態變化。runtime.patch 僅供隔離試驗，基於 02bd82e88。15° 起開始套用，22–25° 全量，45° 歸零。未變更正式檢查。

在獨立測試工作樹內可重拍兩版。保留原始 C8 校準輸入，重拍輸出寫入暫存目錄。

```sh
export PYTHONPATH=tools/coach-glb:tools/coach-glb/body-lab
python3 "$p/standing.py" "$d/C5S.glb" "$d/C7.glb"
python3 "$p/c8.py" "$d/C7.glb" "$d/C8.glb"
git apply "$p/runtime.patch"
node "$p/render.mjs" "$d/C8.glb" "$d/C8"
node "$p/render.mjs" "$d/C9.glb" "$d/C9"
git apply -R "$p/runtime.patch"
cp "$p/"{test_c9.py,measure.py,reference.json,quality.py} "$d/"
(cd "$d" && python3 measure.py && python3 test_c9.py)
```
