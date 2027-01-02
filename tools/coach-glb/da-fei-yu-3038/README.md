# 大肥魚的裙邊與圍裙（#3038）

Python 3、NumPy、SciPy。在專案根目錄執行。輸入固定為 #3020 的模型，保留貼圖、骨架、嘴型與授權。長度以正面設定稿 1222 px 對應 1.72 m 換算。

```sh
git show 620331902:public/coaches/da-fei-yu.glb > /tmp/dfy-original.glb
python3 tools/coach-glb/da-fei-yu-3038/sew.py /tmp/dfy-original.glb /tmp/dfy-stitched.glb
```

前後片的折邊有 108 點。將後片 16 條較長的邊各切成兩段，再按方位將 124 個位置及四欄骨架權重逐一交給蕾絲。材質分開儲存，接縫重合。兩側各加 80 段荷葉邊接到腰後。穿上後仍由 24 片裙布帶動。

- [修改前](before.webp) 和 [接好後](stitched.webp) 的正面、斜側、左右側、背面與局部。尾鰭上的黑點另修。
- [踢腿原圖](kick-old.webp) 和 [踢腿調整後](kick-new.webp) 依序為霓虹心跳 66.8 秒、City Flow 58.5 秒、全壘打舞 7.7 秒。
- [六視角](stitched.jpg)。以 Yoga2 的幾何與骨架渲染，沒有另外引入角色圖。

`tests/skirt.test.js` 檢查綁定及動作。原本的最近點距離增量保留為 spread，open 另量每一個接點的絕對距離。兩個測量都進入既有的外型清單。

## 尾鰭、站位、手指與頭髮

```sh
python3 tools/coach-glb/da-fei-yu-3038/finish.py /tmp/dfy-stitched.glb /tmp/dfy-finished.glb
git show 08961e5ac:public/coaches/da-fei-yu.glb | cmp /tmp/dfy-finished.glb -
node --test tests/looks-big-head.test.js tests/skirt.test.js tests/dance-key-poses.test.js tests/dance-hips.test.js tests/da-fei-yu.test.js
```

Yoga2 用站立時的外框對齊整個模型和骨架。單純平移 GLB 會被抵消，因此把鯨尾往上、往內彎，讓髮梢和裙邊決定左右與前後的中線。尾鰭貼圖避開原稿上的眼睛。肩後髮束改跟著上背，耳鰭和結飾移離手臂上舉路徑。裙內回折的布也往上收，讓出腿部空間。

兩手補上無名指及每指的第二、第三指節。測試固定手腕，用實際蒙皮後的指尖在手腕座標內量握拳和指向的位移。課程和表演沿用既有外型清單。手臂進入頭部外框的距離包含耳飾與頭髮，並非實際被遮住的長度。

- [修前手勢、全身和表演](prior.webp) · [修後同角度](result.webp)
- [尾鰭和接縫](angles.webp) · [踢腿](fitkicks.webp) · [最終六視角](finished.jpg)

## 頸後髮流與腰後鯨尾

輸入是 #3047 的 GLB。把前面兩步產生的模型留作中間檔，再執行下列指令。

```sh
git show 08961e5ac:public/coaches/da-fei-yu.glb > /tmp/dfy-bow.glb
python3 tools/coach-glb/da-fei-yu-3038/hair.py /tmp/dfy-bow.glb /tmp/dfy-flow.glb
git show ba4adaafd:public/coaches/da-fei-yu.glb | cmp /tmp/dfy-flow.glb -
npm run coach -- /tmp/dfy-flow.glb
```

- 後腦接長髮的網格從 9 圈加密到 41 圈。後髮沿著頭、頸、上背依序混合。髮束各自按長度展開 UV，避開原畫的耳鰭輪廓和腰後蝴蝶結。
- 鯨尾從蝴蝶結下方伸出。GLB 的 WhaleTail 關節掛在 Hips 下方，站姿時保持原來的中心線。Yoga2 在掛裙片時將後方中央裙片的旋轉套到這個關節，讓尾身、淺色腹部和兩片尾鰭一起轉。缺少這個關節的模型維持原行為。
- 《霓虹心跳》64.4 至 68.2 秒，每秒 30 個姿勢，首尾合計 115 幀。比較頸後正中及左右各三條經線，對應原網格的第 0 至 4 圈與新網格的第 0 至 20 圈。相鄰線段最大折角由 36.63° 降至 7.46°。這是網格平滑度，與螢幕更新率無關。

[修前](nape-before.webp) · [修後](nape-after.webp) · [側面](profile.webp) · [同一時間踢腿](kick.jpg) · [六視角](flow.jpg)

## 依藍色女僕三視圖重塑後髮和鯨尾

```sh
t=tools/coach-glb/da-fei-yu-3038
f=public/coaches/da-fei-yu.glb
git show ba4adaafd:$f > /tmp/dfy-flow.glb
python3 $t/proportions.py /tmp/dfy-flow.glb /tmp/dfy-fit.glb
git show 853ddf7d2:$f | cmp /tmp/dfy-fit.glb -
node $t/measure-fit.mjs /tmp/dfy-flow.glb /tmp/dfy-fit.glb
node $t/measure-nape.mjs /tmp/dfy-flow.glb /tmp/dfy-fit.glb
```

[側面](side-fit.jpg) · [背面](back-fit.jpg) · [正面](front-fit.jpg)

從呆毛頂端到鞋底等比例縮放，側面原圖高 538 px，背面 554 px。原圖的側面軸線取腳踝與腰帶中心附近 x=606，模型用骨盆的垂直軸。插畫輪廓取近似值。站姿下量蒙皮頂點，單位為身高百分比。

| 部位 | 原圖 | #3059 | 重塑後 |
|---|---:|---:|---:|
| 背面髮寬 | 70.9 | 58.7 | 70.7 |
| 背面髮尾距頂 | 73.8 | 58.9 | 74.0 |
| 側面髮束向後伸 | 41.3 | 20.1 | 40.7 |
| 側面尾鰭向後伸 | 43.5 | 20.4 | 44.6 |
| 側面尾巴最低點距頂 | 90.1 | 82.5 | 90.1 |

正面畫的尾鰭比背面更往外伸，單一靜態模型優先對齊側面及背面。保留原有裙長、頭部與關節。長尾影響站姿的外框中心，因此僅這個版本在 Hips 設定 centerOnHips，縮放後重新取站姿骨盆的位置。頸後 115 幀折角第 95 百分位由 5.86° 降至 4.33°，最大由 7.46° 降至 6.92°。

## 長髮貼背與分層髮尾（#3089）

[站姿 90°、125°、180°](locks89.jpg) · [前彎、嬰兒式第 20 秒](fold89.jpg)

```sh
t=tools/coach-glb/da-fei-yu-3038
f=public/coaches/da-fei-yu.glb
git show 853ddf7d2:$f > /tmp/dfy-fit.glb
python3 $t/drape.py /tmp/dfy-fit.glb /tmp/dfy-drape.glb
git show 3a61d88f8:$f | cmp /tmp/dfy-drape.glb -
python3 $t/check-drape.py /tmp/dfy-fit.glb /tmp/dfy-drape.glb
node $t/measure-fit.mjs /tmp/dfy-fit.glb /tmp/dfy-drape.glb
node $t/measure-drape.mjs /tmp/dfy-fit.glb /tmp/dfy-drape.glb
```

收回外飄的髮帶，十束長髮沿背部重排，末端漸細並分開。保留原骨架和權重。站姿髮寬維持身高的 70.7%，髮尾距頂 74.0%，側面後伸從 40.7% 收至 20.1%。這是靜態網格配合既有蒙皮，沒有新增重力模擬。

每束取最末一圈的中心，減去往前六圈的中心高度。十束中的最大值在前彎由 +5.3 cm 變為 −0.2 cm，在嬰兒式由 +8.1 cm 變為 −11.1 cm。正值代表上翹。兩個姿勢都取第 20 秒。

大肥魚的六個形變通道不符合 Luna 檢查器的入口條件。check-drape.py 直接對這十束呼叫 Body Lab 的 inside，在每個三角面中心沿三個方向取最多相距 2 mm 的顏色。4,088 個面中，平均色階差超過 6 的面由 466 減到 59。這個程式也核對只有指定髮束、後髮的位置、法線和 UV 允許變化。

## 眨眼

[正面與斜側面，睜眼、半閉、閉眼](blink.jpg)

```sh
t=tools/coach-glb/da-fei-yu-3038
f=public/coaches/da-fei-yu.glb
git show 3a61d88f8:$f > /tmp/dfy-drape.glb
python3 $t/blink.py /tmp/dfy-drape.glb /tmp/dfy-blink.glb
cmp /tmp/dfy-blink.glb $f
node --test tests/da-fei-yu.test.js
```

GLB 第七個形變 eyeBlink 同時控制雙眼，0 睜眼，1 閉眼。前六個嘴型的資料與順序不變。眼睛畫在臉上，沿原臉部曲面將上下眼皮收至睫毛弧線，保留眼角位置。Yoga2 在畫面更新時依呼吸時鐘驅動，閉合 80 ms，停留 50 ms，再用 130 ms 睜開。外部檢視器可直接調 eyeBlink 權重。
