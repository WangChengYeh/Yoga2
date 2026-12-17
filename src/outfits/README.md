# 一張照片加一件衣服

Cosplay 館的衣服和褲子都在這個資料夾：一件一個 `<id>.json`（名字、上衣或褲子、尺寸）和一張布料圖 `public/outfits/<id>.webp`。三位教練都能穿，不用替每個人各做一份。

## 用照片做

```
npm run outfit-photo -- ~/Downloads/tee.jpg striped-tee 條紋上衣 --top
npm run outfit-photo -- ~/Downloads/jeans.jpg jeans 牛仔褲 --bottom
npm run outfit-photo -- ~/Downloads/me.jpg my-look 我的
```

- 第一個是照片，第二個是英文小寫的 id，後面是大家看到的名字。
- **攤平或掛著拍最好**：整件入鏡、正面、後面是素色而且和衣服不同色。
- 照片裡有人穿著也可以：正面站好、手離開身體。不寫 `--top`、`--bottom` 就上衣和褲子一起做（`my-look-top`、`my-look-bottom`）。
- 要有 Blender（`sh scripts/ready.sh animal` 會看）。去背用 Mac 內建的功能；別的電腦請自己給一張遮罩 `--mask mask.png`，衣服是白的、其他是黑的。

做完打開 `test-results/outfits/<id>.jpg`：最上面是照片，下面是三位教練從正面、側面、背面試穿。尺寸不對就自己給，加 `--again` 重做：

| 尺寸 | 意思 |
|---|---|
| `--sleeve` | 袖長：0 沒有袖子，.5 到手肘，1 到手腕 |
| `--hem` | 上衣下擺：0 在髖部，.4 在肋骨下（最短） |
| `--neck` | 領口多深：0 貼著脖子 |
| `--length` | 褲長：.5 到膝蓋，.95 到腳踝 |
| `--waist` | 褲腰多高 |
| `--loose` | 多寬鬆：0 貼身，1 很寬 |

照片只拍得到正面：背面用同一塊布，胸前單獨的圖案不會重複到背後。

## 放進 App 之前

- 只用自己的、或作者允許的圖樣。不要品牌標誌、別人的角色。
- 照片只在這台電腦上看，不上傳，也不進 repo；存下來的只有布料圖。
- 衣服至少遮住教練原本運動服遮住的地方；尺寸給得更短，App 也會自動放長（`src/coach/model/wear.js` 的 `AT_LEAST`）。
- 試穿圖先給人看過、說好，再發 PR。`npm run check` 要過。

## 不用照片

自己畫也可以：上衣是三格並排（正面、背面、袖子），褲子是兩格（正面、背面），每格 384×384，上緣是領口或褲腰。存成 `public/outfits/<id>.webp`，照著現成的 `.json` 寫一份（`sha` 是檔案 SHA-256 的前 12 個字，`bytes` 是大小），再跑 `npm run levels`。
