# 02 號站姿與大腿收窄試作

[台灣泳裝站姿](https://drive.google.com/file/d/1csUa7hjAAnBBBI0ej9r4-9BKtH0oV0_L/view?usp=drivesdk) · [亞洲全身照](https://drive.google.com/file/d/13Ptm2faRqkl99YZNygj7Qw99UAWJIAyO/view?usp=drivesdk) · [02 號同角度比較](https://drive.google.com/file/d/1Xca55M7jZDoF6JH1Dz6yoLC-348GS8h6/view?usp=drivesdk) · [C1 試作檔與完整檢查](https://drive.google.com/file/d/1S6xiwW03HV6TU3Jpop41zt6Wk-NPYeGu/view?usp=drivesdk)

[sources.csv](sources.csv) 逐張記錄原始出處和受限 Drive 參考。亞洲三人取自 2025 TC Candler 臉孔榜的[中央社報導](https://www.cna.com.tw/news/amov/202512290002.aspx)與[CNA 報導](https://www.channelnewsasia.com/lifestyle/entertainment/tc-candler-most-beautiful-handsome-faces-2025-5743301)。無身材排名意義。台灣三圍另取[劉琦報導](https://style.udn.com/style/story/8065/970170)及[個人自述](https://www.showgirl.com.tw/card/S0002452)，與泳裝照不同人。

[widths.csv](widths.csv) 為六張站姿的 E3 基線。真人手動標出髖膝踝，取髖至膝 50%、70%、90%、膝和膝至踝 30% 的水平投影寬。腿寬以大腿中段為 100，小腿對膝以膝為 100。其餘長度以肩線到踝的高度為 100。肩點、腰髖和服裝輪廓不等同骨骼或圍度。空格表示遮擋或無法定基準。02 號轉身、07 號腿部重疊、藝人服裝與高跟鞋均影響判讀。02 號中段僅 59 px，單邊差 1 px 就會改變約 1.7 點，不能宣稱精準匹配。

[focus.csv](focus.csv) 另將 02 號模型轉身參數從 −32° 改成 −58°，三版同鏡頭。角度為目測。C1 使用這張圖調參，不能用它驗證泛化能力。[trial.csv](trial.csv) 為骨段垂直截面，[flex.csv](flex.csv) 為戰士二式沿大腿投影垂線寬度，兩者使用毫米。S1 先修站姿，B1 接著修彎曲，C1 重新分配中段和膝上厚度。均為靜態網格，未加入動作切換。

**僅供外觀複核。** [膝窩檢查](cflex.csv) 有 8 筆接觸或基準不可比。E3 和 C1 以共同峰值時間比對，補入 wide-fold 8.5 秒和 y1-fold 11 秒，5,264 筆有 [111 項警示](flags.csv)，未通過全動作驗收。完整原始 CSV 在試作壓縮檔。C1 SHA-256 為 a3e7db345c7958cfa2c09ba289facd213caa8ca4b5645e213906b8f12d4c3758。

## 重跑

A 指向本目錄，K 指向獨立輸出目錄。將[原始 E3](https://drive.google.com/file/d/1W-Hhdyuq_AVN6K3-qQGglgwM6qOTAkaj/view) 及來源表照片按檔名放在 K。從已建置 dist 的 Yoga2 644d0a169 根目錄執行，依賴見 Body Lab README。

~~~sh
set -e
export K A
export PYTHONPATH="$A/../..:$PWD/tools/coach-glb/luna_body_2952:$PWD/tools/coach-glb/luna_hip_2949:$PWD/tools/coach-glb"
python "$A/taper.py" "$K/e3.glb" "$K/S1.glb"
python "$A/flex.py" "$K/S1.glb" "$K/B1.glb"
python "$A/shape02.py" "$K/B1.glb" "$K/C1.glb"
python "$A/pose.py" "$K/e3.glb" "$K/rendered"
for id in E3 B1 C1; do
  file="$K/$id.glb"
  if [ "$id" = E3 ]; then file="$K/e3.glb"; fi
  python "$A/turn.py" "$file" "$K/t$id"
  python "$A/stand.py" "$file" "$K/$id"
done
node "$A/read.mjs" "$K/e3.glb" "$K/B1.glb" "$K/C1.glb"
cd "$K"
python "$A/compare.py" e3.glb S1.glb B1.glb C1.glb
python "$A/station.py" e3.glb B1.glb C1.glb > stations.txt
python "$A/measure_tw.py"
python "$A/focus.py"
python "$A/trial.py"
~~~

用 Chrome 開啟 focus.html、static.html、warrior.html。全動作檢查沿用 [Body Lab 的抽樣方法](../luna-906190/README.md)，比較時將上述兩個時間加入臨時副本的 peak-times.json，原有閾值不變。
