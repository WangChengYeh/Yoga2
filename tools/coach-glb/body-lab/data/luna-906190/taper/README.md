# 真人大腿到膝前的收細趨勢

[量測定位圖](https://drive.google.com/file/d/1oi0WpmP3V5cStj1rX5As50oKnBw-cE_O/view?usp=drivesdk) · [原圖、署名及 Drive 參考](sources.csv) · [定位與數值](human.csv)

取專案既有 6 張不同瑜伽動作照及 2024 環球小姐初賽圖輯 4 張。環球小姐編號沿用上層 README 的圖輯序號，61 雙腿交疊排除。其餘每圖只選一腿。照片可能是同一人，不合併成族群統計。選美資料只供站姿參考。未使用人口平均值。

以左上角為原點，向右、向下為正。在 trace.py 列明的顯示框手工估計髖、膝、踝及可見邊界。髖到膝為 0–100%，每隔 10% 取垂線和兩側輪廓折線的交點。mid_100 為該段長度除以 50% 處長度乘 100。90% 仍在膝前。角度為照片投影，伸直算 0°。在此目錄執行 python3 trace.py 可從人工座標重建表格。

每個動作只有一張，透視、服裝和關節估點都會影響結果。樹式和嬰兒式以衣褶估計，與深蹲均略過 80%、90%。初賽圖腿寬僅十多至二十多個像素，端點相差一像素就可能改變數個百分點。表中小數供重算，不代表精度。無法由此推算圍度或毫米，也不作為硬性驗收值。

## 同姿勢比較

[選美站姿圖](https://drive.google.com/file/d/1QdhrYQJogEo81oHzONfuq7qU3J1LOY32/view?usp=drivesdk) · [膝蓋對照](https://drive.google.com/file/d/1-g944brNpECmE00VzMsJbndcqCDAKG7i/view?usp=drivesdk) · [試作 GLB](https://drive.google.com/file/d/1W-Hhdyuq_AVN6K3-qQGglgwM6qOTAkaj/view?usp=drivesdk) · [重跑程式、原始渲染及紀錄](https://drive.google.com/file/d/124szsdMXOYWAoqqrT3aC-jY7ZGw0zQRD/view?usp=drivesdk)

最終試作 e3.glb 的 SHA-256 為 `cdbdb6993d3e589d10ac7c97e1e4b1c53fd71a30ac00827e06ca6c6a75527196`。使用同一份檔案做三個站姿和教學動作。三圍 90／61／90 cm，肩寬比 1.90。

[站姿比較](pageant.csv) 的 ref 對應 [sources.csv](sources.csv)。以 Three.js 旋轉骨架配合照片。從正面畫面向下的垂直線量髖到膝的傾角，向畫面右為正。以照片中選定的腿校準，此角度不作獨立驗證。軀幹、手勢、腳部和深度為近似，未重建步態或高跟鞋。leg 指 Luna 自己的左右。Luna 於 1100 × 1760 渲染上，沿股骨軸垂線取至兩側背景的距離，以中段寬度標準化。difference_pp 為 Luna 減真人。此處只比較腿部輪廓。

[戰士二式](warrior.csv) 採用教學骨架正面投影的股骨長約 387.75 mm，沿軸取五處垂線與腿部網格投影的交點。v 為上次試作，hb 為第一輪修正，e3 為本次試作。19.5 秒第 70% 位置從約 103 降到 102，仍有先增後減的趨勢。真人照和 GLB 彎膝角度不同。

[逐筆複核](audit.csv) 對應上層 review.csv 的行序。base 是原始髖部模型，trial 是 v，first_fix 是 hb，final 是 e3。確認 60 筆均下降，使用原本相同的門檻重跑 [31 堂課及 186 個時點](e3-all.csv) 未觸發新警示。[膝窩投影](e3-flex.csv) 另有 8 筆遮擋或局部輪廓，不能判為通過。折角是相鄰三角面的法向夾角，與膝關節彎曲角度不同。此為抽樣回歸，未宣稱無穿模或逐幀通過。
