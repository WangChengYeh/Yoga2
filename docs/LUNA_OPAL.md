# Luna 的眼球、角膜與三視角檢查

這份筆記記錄 2026-12-24 的 **Lotus → Opal** 原型。Lotus 把眼睛畫在臉上，Opal 在原臉前加上兩顆封閉眼球和兩片透明角膜。目的是讓轉頭時的眼白輪廓、虹膜位置和反光可以分開調整。

這次只收錄技術文件。原型模型、產生器和參考圖未隨文件提交。正式換模仍照 [改 GLB 的流程](GLB_CHANGE.md)，合格門檻見 [COACH_GLB_OK.md](COACH_GLB_OK.md)。

## 先判斷要改哪裡

固定同一組相機、光源、表情和畫面尺寸，先比較改前與改後的 GLB，再對照同角度的參考圖。每次只改一組參數。若只有一個角度看起來不對，先確認參考圖的轉頭角度與鏡頭透視。

| 畫面上的問題 | 先檢查 | 怎麼驗證 |
|---|---|---|
| 正面瞳孔偏向一邊 | 左右眼的局部座標、虹膜中心和 UV 方向 | 以兩個眼角為基準，逐眼比對瞳孔中心 |
| 45° 遠側眼露出太多 | 鼻根和內眼角的前後遮擋、眼球突出量 | 暫時關閉角膜，左右各轉 45°，看遠側眼是否被鼻樑自然遮住 |
| 側面眼白越過睫毛 | 眼瞼邊界、眼球深度和睫毛根部 | 放大外輪廓，依序顯示臉、眼球、角膜、睫毛 |
| 眼神像玻璃珠、反光有兩份 | 貼圖亮點與角膜高光疊加 | 固定相機移動主光，再關掉貼圖亮點做對照 |
| 嘴角或下巴只在閉嘴時變尖 | 量測時是否套用了閉嘴表情 | 分別看靜止、閉嘴、張嘴和中間值，檢查嘴唇片與下顎接縫 |

## 從眼瞼邊界建眼球

1. **標眼瞼。** 在正面圖由內眼角走到外眼角，上、下眼瞼各取九個對應點。用保形分段三次插值（PCHIP）得到上下邊界。沿眼寬取 65 欄，兩條邊界間取 25 列。每隻眼都要校正，左右翻轉時也要反轉三角形繞序。
2. **取臉的深度。** 把取樣點投到頭部三角形的 XY 平面，以重心座標內插 Z。多片重疊時取朝向正面相機的最外層。若有點找不到臉面，先查座標原點和單位。原型在局部座標以毫米計算，寫回 glTF 時換回公尺。
3. **做封閉眼球。** 保留眼裂形狀，讓中央稍微向前。從眼裂周界往頭內延伸 12 圈，最後收束到後極。每眼 7,472 個三角形。檢查每條無向邊都由兩個面共用、三角形面積大於零，並另看法線方向和穿插。這個外形配合固定眼瞼，直接旋轉整顆會使邊界錯位。
4. **加獨立角膜。** 複製眼裂表面，依虹膜位置向前拱起，每片 3,072 個三角形。角膜只覆蓋可見區，周邊有 176 條開放邊是預期結果。別用封閉眼球的判定方式檢查角膜。
5. **綁定。** 由 skin 的 joints 查出 Head 在關節陣列的位置。Lotus 為 32，換模型應重新查找。四個新增 primitive 的 Head 權重都是 1，沿用 mouthOpen 和 mouthClosed 兩個槽位，眼部位移為零。逐一比對原始骨架、原網格權重與嘴型資料。

### Opal 的取樣與深度參數

以下數值只適用這版正面裁切座標。X 從內眼角向外增加，影像 Y 向下，T 從上眼瞼的 0 到下眼瞼的 1。上、下界插值後，Y 取兩界之間的線性內插值。局部 +Z 指向臉的前方。

```text
X      = [88, 99, 112, 128, 144, 160, 177, 194, 211]
上眼瞼 = [103, 85, 72, 65, 62, 64, 70, 80, 90]
下眼瞼 = [105, 103, 102, 102, 102, 102, 100, 96, 92]

右眼 x = -X × 0.229 mm
左眼 x = (X + 7) × 0.229 mm
兩眼 y = (112 - Y) × 0.229 mm
局部原點 = (2, 1497, 0) mm
w = sin(π T) × sin(π (X - 88) / 123)
眼球前表面 Z = 臉面 Z + 0.055 + 0.19 w
角膜 Z = 眼球前表面 Z + 0.05 + 1.12 w exp(-((X - 141) / 35)²)
```

以上偏移量沿 Z 軸計算。眼角處的 w 接近零，讓角膜貼近眼球。輪廓仍穿出眼瞼時，先查取樣位置，再調中央拱高。

## 分開處理顏色、反光和輪廓

- **眼睛。** 兩眼共用一張 256 × 256 的 PNG，上下各半。以離瞳孔中心的距離決定瞳孔、虹膜、深色外圈和眼白，再依極角加入放射狀紋理。上眼瞼投影處壓暗，眼角和下緣帶一點暖色。眼球粗糙度為 0.82。角膜用 `alphaMode=BLEND`、alpha 0.082、粗糙度 0.265、金屬度 0。部分亮點畫在貼圖上，角膜提供隨光源變化的反光。此版未實作光學折射、獨立視線或眨眼。原臉仍在眼球後方，要檢查極端角度會不會露出舊眼睛。
- **皮膚與頭髮。** 保留 4096 × 4096 臉部底色，在 512 × 512 線性粗糙度圖的綠色通道區分鼻尖、眼周、嘴唇、臉頰和頭髮。Three.js 會將取樣值乘上材質的粗糙度係數。髮髻若出現直條亮紋，先看髮絲與底層法線是否連續。原型用附近六個頭部頂點的平均法線，往後腦漸增混合量，再正規化。
- **嘴唇、下顎和頸部。** 先在閉嘴表情量側面深度，把修正量平滑帶回靜止網格。正面控制唇線，側面控制唇緣突出量，接近嘴角逐漸減少側面取樣。下巴底部跨 Head 與 Body，要連同共用接縫一起看。更多輪廓調整見 [教練的臉型](COACH_FACE.md)。

## 重拍三個角度

原型使用 Three.js 正交相機、1000 × 1000 畫面、頭部不俯仰、mouthOpen = 0、mouthClosed = 1。正面是較緊的裁切。比較不同角度的距離時，先將像素差乘以該列的視野高度再除以 1000，換算成毫米。

| 角度 | 垂直視野（mm） | 注視點 Y（mm） | 相機局部 X 平移（mm） |
|---|---:|---:|---:|
| 正面 | 229 | 1497 | 2 |
| 45° | 296 | 1501 | −14 |
| 側面 | 296 | 1503 | −26 |

相機在模型前方 3 公尺處起步，水平位置取 `(-3 sin θ, 3 cos θ)` 作為世界 X、Z。對準同高度的中軸後再沿相機局部 X 平移。輸出比較圖時，左欄放參考圖，右欄放重新載入 GLB 的渲染。另存相同裁切的前後版本，避免用不同焦段或後製掩蓋差異。

## 整合前核對

| 項目 | Lotus | Opal |
|---|---:|---:|
| 頂點 | 85,762 | 96,488 |
| 三角形 | 147,597 | 168,685 |
| 材質 | 10 | 14 |
| 內嵌圖片 | 7 | 8 |
| 圖片總像素 | 33,470,288 | 33,535,824 |

Opal 距離當時匯入上限 33,554,432 像素只剩 **18,608**。縮小 PNG 的檔案大小不會減少像素數。若要再加貼圖，先重算所有內嵌影像的寬乘高總和，並核對 [GLB 匯入規格](GLB_IMPORT.md)。

原型的兩次輸出逐位元一致，通過模型檢查與 58 個姿勢的破面檢查。當時全站測試未全過。45° 的遠側眼仍露出偏多。這些結果只描述該次原型，不能作為正式換模的驗收紀錄。

- Lotus SHA-256 `7c5cc70c4f2b035dffcac461cebe1e1fb74880607c6a7c83833e2b0b1960894a`
- Opal SHA-256 `3857298173ea8e915599f96c7744403c85a58e1a8642297f35a894a66cf85338`

**正式整合有兩項差異要先處理。** 新增四個材質要先取得同意。原型在已有嘴唇片的 Lotus 上加入眼部，雖然 LipPatch 仍排在最後，製作順序和正式流程不同。整合時把眼部製作移到接縫處理前，依序執行 `seam_paint.py`、`weld_seam.py`、`lip_patch.py`，重新建兩次，照 [改 GLB 的流程](GLB_CHANGE.md) 完成驗收。

## 補充實驗：Lily 的嘴角與下顎

Lily 從 Opal 開始，保留眼部結構。下面是另一次原型測試，數值不適用於其他頭型。

- **嘴寬與嘴角深度。** 在閉嘴時以嘴部中線為中心，靠近唇線的水平偏移量縮小 14%，往兩頰漸退。嘴角附近向前移，最大位移約 5.7 mm。只縮正面寬度會讓 45° 的嘴角看起來仍然過長。
- **下顎曲線。** 讓下巴兩側到耳下的曲線連續。將 Head 和 Body 同位置的點合併計算，在下顎遮罩內用相鄰頂點的平均位置與法線做 18 次局部平滑，再把共用點寫回兩個網格。對照側面以防過度平滑使下巴縮短。平滑方法的背景見文獻 6。
- **說話。** 用同一相機依序檢查閉嘴、露齒、半開和全開。若牙齒下有一條不隨下唇移動的粉線，單獨顯示 TeethPhoto 與 LipPhoto，確認牙齒貼圖的透明遮罩是否夾帶下唇。Lily 修剪了這段遮罩，並把 mouthOpen 的位移倍率調為 0.68。正式採用前仍須確認嘴型變更，檢查語音同步和各角度的牙齒遮擋。

量測用 1000 × 1000 正面閉嘴圖，取第 737 至 796 列（從 0 起算）每欄綠色通道的最小值，沿水平方向用 σ = 1 像素的高斯濾波平滑。在第 316 至 684 欄內，以低於 75 的最外兩點之差估計深色唇線跨度。Opal 為 275 像素，Lily 為 237 像素，縮小約 13.8%。此量法受陰影與唇色影響，只用於同光源下的版本對照，不能代表解剖嘴寬或美感分數。

Lily SHA-256 `45d28ba7c62c29c2c672a37e35847cd4a39ca135eb1b6b9d97983f22568c57ef`。該檔通過 26 項模型檢查，以及下顎接縫與嘴唇片共 3 項測試。尚未完成全站與實機驗收。

## 參考文獻與實作依據

查閱日期為 2026-12-24。下列來源說明演算法、渲染原理與檔案格式。眼瞼座標、曲面偏移、粗糙度、相機設定、網格統計、SHA-256 及嘴寬量測來自本頁各版原型。模型與參考圖沒有隨文件提交。

### 眼部幾何與數值方法

1. Pascal Berard、Derek Bradley、Maurizio Nitti、Thabo Beeler、Markus Gross（2014），[High-Quality Capture of Eyes](https://studios.disneyresearch.com/2014/11/19/high-quality-capture-of-eyes/)，ACM SIGGRAPH Asia。說明鞏膜、角膜與虹膜的獨立形狀。Opal 採用眼裂取樣，沒有使用論文的多相機掃描系統。
2. F. N. Fritsch、J. Butland（1984），[A Method for Constructing Local Monotone Piecewise Cubic Interpolants](https://doi.org/10.1137/0905021)，SIAM Journal on Scientific and Statistical Computing 5(2)，300–304。上、下眼瞼保形插值的數學背景。
3. SciPy，[PchipInterpolator](https://docs.scipy.org/doc/scipy/reference/generated/scipy.interpolate.PchipInterpolator.html)。眼瞼分段三次插值、斜率選擇與避免過衝。
4. Three.js，[Triangle](https://threejs.org/docs/pages/Triangle.html) 的 `getBarycoord`。說明用三角形重心座標插值。原型在 XY 平面自行算權重，再套用至 Z。
5. SciPy，[cKDTree.query](https://docs.scipy.org/doc/scipy/reference/generated/scipy.spatial.cKDTree.query.html)。髮絲與底層頭部網格的近鄰查詢。
6. Open3D，[Mesh](https://www.open3d.org/docs/release/tutorial/geometry/mesh.html) 的 Mesh properties、Average、Laplacian。網格邊界、鄰點平滑與收縮風險。Lily 用稀疏鄰接矩陣自行實作。

### 材質、頭髮與渲染

7. Epic Games，[Photorealistic Character](https://dev.epicgames.com/documentation/en-us/unreal-engine/photorealistic-character?application_version=4.27)，Unreal Engine 4.27。對照 Skin Shading、Hair Shading 及 Eye Shading，理解粗糙度分區、髮片邊緣、虹膜深度與角膜折射。Opal 使用 glTF 透明混合，沒有移植 Unreal 的眼球著色器。
8. Epic Games，[Hair Rendering and Simulation](https://dev.epicgames.com/documentation/en-us/unreal-engine/hair-rendering-and-simulation-in-unreal-engine)。髮絲與髮片表現方式的延伸閱讀。
9. Arti Sergeev（2018），[Tips On Normal Map Baking For Hair Cards](https://80.lv/articles/tips-on-normal-map-baking-for-hair-cards)，80 Level。髮片法線與高光的製作案例。
10. Three.js，[MeshStandardMaterial](https://threejs.org/docs/pages/MeshStandardMaterial.html) 的 `roughness` 和 `roughnessMap`。核對綠色通道、線性資料與材質係數的乘法關係。
11. Three.js，[OrthographicCamera](https://threejs.org/docs/pages/OrthographicCamera.html)。核對正交視野、裁切範圍及相機距離與成像大小的關係。
12. Khronos Group，[glTF 2.0 Specification](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html)，§3.7.2.2、§3.7.3、§3.8、§3.9.2、§3.9.4。核對表情目標、蒙皮關節索引、貼圖、金屬度與粗糙度、透明混合。
13. Three.js，[GLTFLoader](https://threejs.org/docs/pages/GLTFLoader.html)。載入 GLB，檢查網格、材質與表情目標。

### Yoga2 專案內的依據

| 要核對的項目 | 文件或程式 |
|---|---|
| 換模順序與合格門檻 | [改 GLB 的流程](GLB_CHANGE.md)、[教練模型檢查](COACH_GLB_OK.md)、[臉型擬合](COACH_FACE.md) |
| 匯入容量和貼圖像素 | [GLB 匯入規格](GLB_IMPORT.md)、[glb-file.js](../src/coach/model/glb-file.js) |
| 閉嘴片與說話表情 | [lip_patch.py](../tools/coach-glb/lip_patch.py)、[mouth.js](../src/coach/watch/mouth.js) |
| 接縫與嘴型回歸測試 | [luna-jaw-weld.test.js](../tests/luna-jaw-weld.test.js)、[luna-lip-patch.test.js](../tests/luna-lip-patch.test.js) |
| 模型數據與姿勢檢查 | [glb-ok.mjs](../scripts/glb-ok.mjs)、[coach.mjs](../scripts/coach.mjs) |
