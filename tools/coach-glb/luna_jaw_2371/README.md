# Luna #2371 下巴、仰視下顎與上睫毛

從 #2466 已合併的 `f3fdd0dd…` 接著做。照片沿用 [AI 正面](../luna_chin_2230/ai-front.png)、[45°](../luna_chin_2230/ai-45.png)、[側面](../luna_chin_2230/ai-side.png)。

## 重建及驗證

在專案根目錄依 [GLB_CHANGE.md](../../../docs/GLB_CHANGE.md) 安裝依賴。用 Python 3.12、NumPy 1.26.4、SciPy、OpenCV、Pillow、Matplotlib 和專案的網頁建置。

```sh
set -eu
d=tools/coach-glb/luna_jaw_2371
w=$(mktemp -d)
git show 0f0045394f7c76a964d87e8f440a03f1849f861f:public/models/luna-v2.glb > "$w/From2466.glb"
for v in a b; do python3 "$d/curve.py" "$w/From2466.glb" "$w/$v.glb"; done
cmp "$w/a.glb" "$w/b.glb"
echo "42e3292a3558fe763e2c17b82a7132fc2ab6a76fbd477a9300280793b70cfc8b  $w/a.glb" | shasum -a 256 -c   # 這一步當時做出來的，不是現在 App 裡的
for check in verify_curve measure cheek_states; do
  python3 "$d/$check.py" "$w/From2466.glb" "$w/a.glb"
done
python3 tools/coach-glb/face_depth.py "$w/a.glb" --before "$w/From2466.glb" --out "$w/depth"
python3 tools/coach-glb/luna_chin_2230/lip_cover.py "$w/a.glb"
python3 tools/coach-glb/teeth_rays.py "$w/a.glb"
npm run build
node "$d/low.mjs" "$w/From2466.glb" "$w/before"
node "$d/low.mjs" "$w/a.glb" "$w/after"
```

## 形狀和光影

- 先取下 LipPatch。下巴前部往兩側展開，沿深度退讓以保留 45° 的轉折，並把外側下顎的下緣收圓。最後焊接 229 對下巴頂點，放回原唇片。露齒笑時每 0.5 mm 取樣，取 z > 35 mm 的前方皮膚寬度。這和 MediaPipe 圖片的估計寬度是兩種量法。
- 在閉嘴座標把下半臉的三個網格一起取樣，依面的面積及頂點間的距離加權平均法線。高斯權重標準差 7.4 mm，取樣半徑 20 mm，避開嘴唇。離中線 33–56 mm、高 1410–1440 mm、z 至少 40 mm 的邊，兩端法線夾角平均／P90 從 3.33°／7.10° 降到 3.18°／6.37°。整臉依專案的側光規則量為 2.81°。
- [低角度和法線](review/low.jpg)與[睫毛特寫](review/lashes.jpg)均為上排 #2466、下排本版。透視鏡頭離地 1.12 公尺，與臉的水平距離 0.75 公尺，正面及左右各 40°。嘴角外的水平亮線淡掉，耳前仍有一點明暗變化。
- 只改第 10 個網格末尾 42 根上睫毛。各有七個三角形截面，沿眼皮調整根部間隔，改變長短、往外的方向和尾端上彎量。種子固定 2466。根部平均半徑 0.155 → 0.225 mm，末端 0.037 → 0.040 mm。放大看已分出長短和彎度，極細的末端在小畫面仍可能有取樣鋸齒。
- [閉嘴深度圖](review/depth-map.png)、[橫切面](review/depth-cuts.png)、[深度數值](review/depth.json)、[投影輪廓](review/outline.svg)。眼頭、鼻下和上唇深度不變，嘴巴高度離中線 30–50 mm 的後退量由 16.0 變成 16.3 mm。表情位移、眼球、眉毛、頭髮、貼圖、腿和衣服不變。

| 高度（mm） | #2466 寬度（mm） | 本版寬度（mm） |
|---|---:|---:|
| 1395 | 43.5 | 47.5 |
| 1400 | 62 | 66 |
| 1405 | 77.5 | 77 |
| 1410 | 90 | 87 |
| 1415 | 99.5 | 96.5 |
| 1420 | 106.5 | 106 |
| 1425 | 113 | 115 |
| 1430 | 118.5 | 122 |
| 1435 | 120.5 | 123.5 |

下巴底部與靠近嘴巴的兩側加寬。兩段之間的下顎轉角收進去，最多少 3 mm。另用 0° 和 −3° 兩個角度檢查輪廓，因為同一模型在 Linux 與 Mac 的最佳對齊角度可能不同。Mac 的正式數值請獨立重測。

## 畫面核對

- [正面](review/front.jpg)、[45°](review/45.jpg)、[側面](review/side.jpg)從左到右是 AI、本版、疊線、#2466。[六視圖](review/confirm.jpg)和[側光與微笑](review/side-light.jpg)另列。
- Linux 量到的正面下顎平均／P90 是 1.68／2.99 mm，轉角 15.5°。另採用上一版 Mac 選的 −3° 角度、不鏡像，套用相同的輪廓比對後為 1.69／2.99 mm，15.4°。45° 嘴巴以下 0.74／1.73 mm，底部 1.42／2.86 mm。自動估計的嘴巴和下巴寬度比 AI 窄 10.0% 和 28.7%，對照圖仍可看出差距。
- 在 Linux 以手機窗口產生 18 張小鎮畫面，[節錄閉嘴和說話](review/phone.jpg)。嘴唇閉合和說話後復位正常。這些照片均由軟體渲染。
