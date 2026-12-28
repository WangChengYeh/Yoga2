# Luna V6 的眉心瀏海和上睫毛

從 `aa9410ba37e4776ab2379fb163a643fe28f8d938` 的 `public/models/luna-v2.glb` 重建。輸入必須是 #2927 版本。若沒有這個提交的歷史，可以先用 [luna_2924](../luna_2924/README.md) 重建輸入。程式會核對完整 SHA-256，不會把輸出當作下一次輸入。

## 重建

在專案根目錄執行。驗證環境為 Linux x86-64、Python 3.12.16、jpeglib 的 libjpeg 6b。為了得到相同的 JPEG 係數和打包結果，兩次都用相同的環境。

```sh
w=$(mktemp -d)
python3 -m venv "$w/venv"
. "$w/venv/bin/activate"
python -m pip install numpy==1.26.4 scipy==1.15.3 Pillow==13.0.0 opencv-python-headless==4.10.0.84 jpeglib==1.0.2
git show aa9410ba37e4776ab2379fb163a643fe28f8d938:public/models/luna-v2.glb > "$w/in.glb"
for name in a b
do
  python tools/coach-glb/luna_v6_fringe_lashes/build.py "$w/in.glb" "$w/$name.glb"
done
cmp "$w/a.glb" "$w/b.glb"
shasum -a 256 "$w/in.glb" "$w/a.glb" "$w/b.glb"
node scripts/glb-ok.mjs "$w/a.glb"
```

| 檔案 | 位元組 | SHA-256 |
|---|---:|---|
| 輸入 | 12,338,952 | `1a2aed0e35843acc9b782d20350db73a1d049fee0c5ca34184f75d1a361df560` |
| 輸出 | 12,338,212 | `60defe2bbbc8db619b4f147b9e98f2a53b9fa88ab4a72f5f5fe9ca5ee9ee36fe` |

## 修改範圍

索引從 0 開始，距離以毫米計。

- 暫取下最後一片 LipPatch。將 Head 的貼圖像素投影到正面，在同一平面處理 UV 接縫兩側。只在眉間和額頭左側遮罩內估算髮絲下的明暗，從乾淨額頭移入毛孔細節。在左右上眼瞼各沿自己的褶線取樣，淡化穿過褶線的直向筆觸，保留眼線。只加回局部 JPEG 係數差，避免整張皮膚和下巴接縫再壓縮。
- 第 17 個 primitive 保留髮際線根部。只調整第 7、11、19 條髮片的走向、深度和頂點透明度。每條髮片五列頂點各有不同的淡出位置。其餘 20 條及共用的透明貼圖不變。
- 第 10 個 primitive 的前 162 點屬於後腦，保留原樣。接下來 42 根上睫毛沿原來的七個三角截面重排。從正面取上眼瞼表面最前方的交點，根部中心沿 Z 埋入 0.16 毫米。沿新曲線轉動截面和法線，讓內側短、外側稍長，從 Head 原貼圖取兩種深棕色。平均根部半徑 0.222 → 0.087，末端 0.094 → 0.027。
- 再跑原本的焊接，要求下巴已經密合。最後放回原 LipPatch。輸出前逐一核對未編輯的 buffer view 和兩個 primitive 內保留區的頂點資料。沒有重畫整張貼圖或重製嘴形。

## 比對

`same_but.py` 需要 MediaPipe。使用 Tasks 時讓 `scripts/coach/data/face_landmarker.task` 指向專案的 `public/models/face_landmarker.task`，這份本機模型不用提交。

```sh
python -m pip install mediapipe==1.5.0
python tools/coach-glb/same_but.py "$w/in.glb" "$w/a.glb" \
  --may 'Head [0/10] TEXCOORD_0' \
  --may 'LashesBrows [0/17] positions' \
  --may 'LashesBrows [0/17] COLOR_0' \
  --may 'eyes: outline'
```

最後一項需要留意。檢查會把共用 Head 材質的睫毛放進眼部地標最近三點的搜尋。這版觸發 2.818 毫米的警告，原門檻為小於 0.05 毫米。因此另外核對第 1 個 primitive 的皮膚及眼瞼、兩眼和角膜的頂點完全不變。程式本身鎖住這些資料。Head 的法線、位置及其原尺寸貼圖由工具直接判讀，不接受多餘的 `--may`。
