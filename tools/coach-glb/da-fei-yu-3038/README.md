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
