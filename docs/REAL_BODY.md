# 教練的身體和真人比

每一個新的教練 GLB 都要量這張表：每個部位量到多少、真人建議值、差多少（ChengYeh 2026-12-29：「把每一段的量測跟真人的建議值都做成這樣」「以後一個 GLB 進來就是要查這些」）。

**這是參考，不是正式標準。** 數字是從公開的人體尺寸調查和少數側面照整理的，用來看出「哪裡不像真人」。好不好看，還是要看圖。

## 怎麼量

```bash
node scripts/real-body.mjs public/models/luna-v2.glb
```

- 有新的部位超出範圍，就以失敗結束。`node scripts/glb-ok.mjs` 和單元測試 `tests/real-body-coaches.test.js`（每個 PR 都跑）也會量，用的是同一份程式 `tests/helpers/real-body.js`。
- 換了 Luna 的 GLB，加 `--write` 再跑一次，下面的表就會換成新的數字，跟 GLB 放在同一個 PR。
- 肩膀和背部只用骨架、蒙皮權重和網格量測，換裝不會改變同一副身體的數值。

## 現在的 Luna

「右／左」是 Luna 自己的右邊和左邊。只有一個數字的，是整個身體量一次。

<!-- real-body -->
量的檔案：`public/models/luna-v2.glb`，SHA-256 `883fce2a8f9e…`。單位：毫米。

| 部位 | 量什麼 | 量到（右／左） | 真人建議值 | 放行範圍 | 差多少（右／左） | 判斷 |
| --- | --- | --- | --- | --- | --- | --- |
| 脖子 | 最細一圈 | 274 | 316 | 276 到 356 | −42 | 只列出：資料沒寫量在脖子哪個高度 |
| 肩膀 | 手臂根部比上臂前緣往前鼓多少（站姿） | 5.6／2.2 | 3 | −4 到 10 | +3／−1 | 在範圍內 |
| 肩膀 | 最前面的皮膚比上臂前緣往前多少（站姿） | 9.3／8.4 | 25 | 2 到 41 | −16／−17 | 在範圍內 |
| 肩膀 | 前後總厚（站姿） | 144／137 | 136 | 122 到 149 | +8／+1 | 在範圍內 |
| 手臂 | 垂下來時，上臂後緣在背的前面多少（站姿） | 10.1／3.2 | 13 | −4 到 34 | −3／−10 | 在範圍內 |
| 背 | 上背比後腰往後多少 | 17.2 | — | — | — | 只列出：沒有找到真人數字 |
| 上臂 | 中段一圈 | 259／259 | 251 | 207 到 295 | +8／+8 | 在範圍內 |
| 手肘 | 一圈（伸直） | 220／228 | 225 | 198 到 252 | −4／+3 | 在範圍內 |
| 前臂 | 最粗一圈 | 212／214 | 212 | 178 到 246 | 0／+2 | 在範圍內 |
| 手腕 | 最細一圈 | 144／153 | 146 | 132 到 160 | −2／+7 | 在範圍內 |
| 手 | 手腕關節到中指尖 | 164／165 | 165 | 147 到 183 | −1／0 | 在範圍內 |
| 腰 | 最細一圈 | 625 | 700 | 579 到 821 | −75 | 在範圍內 |
| 臀 | 左右寬 | 323 | 322 | 290 到 354 | +1 | 在範圍內 |
| 臀 | 前後厚 | 211 | 210 | 177 到 243 | +1 | 在範圍內 |
| 臀 | 一圈（臀部最翹的高度） | 908 | 914 | 819 到 1009 | −6 | 在範圍內 |
| 髖 | 髖關節點離身體中線 | 111／112 | 80 | 71 到 89 | +31／+32 | 只列出：骨架的位置，現在規定不動 |
| 大腿 | 最粗一圈 | 520／520 | 546 | 470 到 622 | −26／−26 | 在範圍內 |
| 膝蓋 | 一圈 | 321／318 | 349 | 309 到 389 | −28／−31 | 在範圍內 |
| 膝蓋 | 左右寬 | 93／91 | 102 | 88 到 116 | −9／−11 | 在範圍內 |
| 膝蓋 | 前後厚 | 111／111 | 105 | 91 到 119 | +6／+6 | 在範圍內 |
| 小腿 | 最粗一圈 | 301／300 | 338 | 296 到 380 | −37／−38 | 在範圍內 |
| 小腿 | 前後厚 | 101／101 | 103 | 91 到 115 | −2／−2 | 在範圍內 |
| 腳踝 | 小腿最細一圈 | 192／190 | 207 | 183 到 231 | −15／−17 | 在範圍內 |
| 腳踝 | 踝骨一圈 | 237／236 | 231 | 209 到 253 | +6／+5 | 在範圍內 |
| 腳跟 | 腳跟在腳踝後緣的後面多少 | 9.4／10.4 | 7 | −4 到 17 | +2／+3 | 在範圍內 |
| 腳 | 腳長 | 223／223 | 235 | 220 到 250 | −12／−12 | 在範圍內 |
<!-- /real-body -->

## 膝蓋、小腿、臀部、手肘：站著和彎著的外形

量的是從側面看的外形，站著一次，再加上全部課程的每一個停留姿勢（ChengYeh 2026-12-29：「姿勢都會有一段凸起」）。

```bash
node scripts/bent-body.mjs public/models/luna-v2.glb
```

<!-- bent-body -->
量的檔案：`public/models/luna-v2.glb`，SHA-256 `883fce2a8f9e…`。

| 部位 | 量什麼 | 量到（右／左） | 真人（平均） | 最多放行 | 判斷 | 真人照片 |
| --- | --- | --- | --- | --- | --- | --- |
| 小腿肚 | 站著，比膝蓋後面到腳踝後面的連線凸出多少 | 20.8／20.7 毫米 | 23（4 張站姿側面照：26、24、24、17） | 30 | 在範圍內 | [照片](https://drive.google.com/file/d/1V-vMtEtmrEpD8vI4Nj0kIPorQtkNgJFY/view)，[來源](https://www.pexels.com/photo/womans-legs-on-white-surface-9486662/) |
| 膝蓋前面 | 站著，膝蓋骨下緣那一階：高 20 毫米之內往前多少 | 11.2／10.9 毫米 | 8（5 個膝蓋的側面照：10、10、7、7、5） | 12 | 在範圍內 | [照片](https://drive.google.com/file/d/1V-vMtEtmrEpD8vI4Nj0kIPorQtkNgJFY/view)，[來源](https://www.pexels.com/photo/womans-legs-on-white-surface-9486662/) |
| 膝蓋前面 | 彎著（45 到 120 度），輪廓最尖的地方：8 毫米之內轉幾度 | 22.8／22.3 度 | 18（4 個人、5 個彎著的膝蓋的側面照：21、20、18、17、15） | 24 | 在範圍內 | [照片](https://drive.google.com/file/d/1iSL_fZC9S_rYiojUcM8ODzQncBA5IliQ/view)，[來源](https://www.pexels.com/photo/women-working-out-in-the-room-6516212/) |
| 臀部 | 髖彎著（60 度以上），從側面看輪廓最尖的地方：8 毫米之內轉幾度 | 17.6 度 | 11（4 張側面照（嬰兒式、站姿前彎、深蹲、下犬式）：17、10、9、7） | 20 | 在範圍內 | [照片](https://drive.google.com/file/d/1f10uJTahV1c8oYrBplyxOnAzsbngyZLa/view)，[來源](https://www.pexels.com/photo/woman-in-a-downward-dog-yoga-pose-17440643/) |
| 大腿根 | 兩腿往旁邊打開，從正面看大腿內側比胯下最高點到膝蓋內側的直線凸出多少 | 11.9／6.7 毫米 | 3（2 張正面照、4 條腿（三角式、戰士二式）：8、3、2、0） | 12 | 在範圍內 | [照片](https://drive.google.com/file/d/1a608pA-aWfp2JNl3CjUA28S3eJR7-Ogl/view)，[來源](https://www.pexels.com/photo/woman-doing-yoga-in-triangle-pose-6454064/) |
| 大腿根外側 | 從正面看，大腿外側在髖旁邊最細的地方，比大腿中段細幾成 | 18.5／18.9 % | 5（3 張正面照、5 條腿（三角式、戰士二式、樹式）：15、8、3、0、0） | 20 | 在範圍內 | [照片](https://drive.google.com/file/d/1b4AcMQis5nwGSPUZRqbiYj9ouHqinvYW/view)，[來源](https://www.pexels.com/photo/woman-exercising-in-a-red-outfit-17440740/) |
| 大腿根外側 | 從正面看，髖的外側往大腿，每 63 毫米最多縮進去多少（鼓一塊再凹下去） | 25.5／23.6 毫米 | 13（3 張正面照、5 條腿（三角式、戰士二式、樹式）：26、13、13、10、4） | 32 | 在範圍內 | [照片](https://drive.google.com/file/d/1b4AcMQis5nwGSPUZRqbiYj9ouHqinvYW/view)，[來源](https://www.pexels.com/photo/woman-exercising-in-a-red-outfit-17440740/) |
| 大腿根外側 | 從正面看，髖關節上面 60 毫米到大腿中間，比前後各 44 毫米的連線鼓出多少 | 22.7／22.5 毫米 | 10（3 張正面照、6 條腿（三角式、戰士二式、樹式）：31、8、7、7、5、5） | — | 只列出：真人側彎時腰和髖之間也鼓，只跟現在的 Luna 比 | [照片](https://drive.google.com/file/d/1a608pA-aWfp2JNl3CjUA28S3eJR7-Ogl/view)，[來源](https://www.pexels.com/photo/woman-doing-yoga-in-triangle-pose-6454064/) |
| 膝蓋內側 | 腿伸直、從正面看，大腿內側到小腿之間每 63 毫米最多縮進去多少 | 21.1／21.1 毫米 | 13（2 張正面照、3 條伸直的腿：21、14、3） | 25 | 在範圍內 | [照片](https://drive.google.com/file/d/1a608pA-aWfp2JNl3CjUA28S3eJR7-Ogl/view)，[來源](https://www.pexels.com/photo/woman-doing-yoga-in-triangle-pose-6454064/) |
| 手肘 | 彎著（60 到 110 度），輪廓最尖的地方：8 毫米之內轉幾度 | 31.6／30.6 度 | 36（1 張側面照：36） | — | 只列出：真人照片只有 1 張 | [照片](https://drive.google.com/file/d/1sXl59wXEJiTD1wueF4nvKvDwsHVb9wSR/view)，[來源](https://www.pexels.com/photo/woman-lifting-violet-dumbbell-5714267/) |
<!-- /bent-body -->

### 不能比現在的 Luna 明顯變差

真人的範圍只說「像不像真的人」，不說「有沒有比換掉的那個差」。2026-12-29 交的一版（`4955395`）每一項都在範圍裡，戰士二式的大腿外側卻多了一個角（ChengYeh：「why check do not work?」）。所以每個停留姿勢、每一邊都再跟現在的 Luna 比一次，數字在 `tests/helpers/luna-now.json`：

- 差多少才算，寫在 `tests/helpers/bent-body.js` 的 `WORSE`（2 到 4 毫米、3 到 4 度、3%），而且要比真人的平均更遠。
- 變差的每一處都印出來，指令以失敗結束。那一版會印出 6 處。
- 髖關節上面 60 毫米到大腿中間的角（`hip-knob`）只跟現在的 Luna 比。真人側彎時，腰和髖之間也會鼓，所以沒有範圍。

- **小腿肚**：從膝關節高度的腿後緣，到腳踝後面最凹的地方連一條線，小腿肚最多超出這條線多少。
- **膝蓋骨下緣那一階**：真人也有一階，站著的時候 5 到 10 毫米，所以不是要做成平的。
- **膝蓋最尖的地方**：真人彎著的膝蓋是一條順的弧線；模型的點太少，外形就變成一段一段的直線，角全擠在點上。只看 45 到 120 度，再彎的真人照片還沒有。
- **臀部**：髖彎起來的時候，真人的臀部是一條很順的弧線（穿緊身褲量的），Luna 的角一樣擠在點上。跟膝蓋是同一個原因。
- **大腿根**：腿往旁邊打開（戰士二式、三角式、樹式），一般的蒙皮會在胯下旁邊鼓出一包、在髖的外側凹進去，真人是順的線。App 在載入時把髖彎到幾個角度，把那一圈皮膚撫平，存成 morph target，動作時照大腿的方向混合（`src/coach/lesson/skin-ease.js`，#2949）。鼓從 52 毫米降到 12，外側從腰到大腿中段，用彎得最少的面接起來，三角式和戰士二式就是一條順的線；凹從 47% 降到 19%。大腿折到肚子上時不做。樹式的腳貼在另一腿上，內側不量。
- **大腿根外側、膝蓋內側**：從正面把大腿每 5% 切一刀，量骨頭到兩邊皮膚多遠（`tests/helpers/leg-sides.js`），所以是整條輪廓一起看，不是一個點。量兩個數字：髖旁邊比大腿中段細幾成（凹進去），和往下 63 毫米之內縮進去多少（鼓一塊再凹下去）。只量前一個的時候，把髖那裡撐鼓也會過，2026-12-29 早上的版本就是這樣：凹只有 19%，鼓卻有 43 毫米。前面有手或肚子擋住的那一邊不量。
- **褲子上的小白點、褲口的毛邊**：不是外形，是貼圖縮小時把旁邊的膚色也算進來。`src/devices/display/coach-look.js` 讓身體的貼圖用斜看也清楚的取樣（anisotropy 8），也不縮到比留白（15 個像素）還小。新的 GLB，每一塊貼圖外面至少要留 8 個像素同色的邊。
- **真人不能被標紅**：照片裡真人的外形也存成數字（`tests/helpers/real-outlines.js`），用同一支程式量，有一個人超出範圍，`tests/leg-sides.test.js` 就不過。現在 3 個人、6 條腿，標錯 0 個。人還太少，體型也都偏瘦，之後要再加。
- **誰造成的**：超出範圍的，程式會用模型自己的皮膚再彎一次（關掉我們的修正）。還是超出，就是模型的形狀或關節；只有在 App 裡才超出，就是我們的程式。
- **褲口**：褲口是畫在皮膚上的一圈線，跟著皮膚走。每個動作它都要是一圈順的線，最多比站著多 1.5 毫米。
- **胯下的寬度**：戰士二式把 Luna 擺成照片那個人的角度，胯下最高點往下 30 毫米的地方，真人寬 92 毫米，Luna 約 150。差的大多是髖關節離太遠：兩邊相距 233 毫米，照片裡的人是 159 到 176。這要改骨架。
- **手肘**：真人的手肘彎起來本來就尖，Luna 差不多，所以不用修；真人照片只有 1 張，只列出來。
- 肩膀、手腕、腳踝彎起來的外形還沒有比：還沒有夠清楚的真人照片。
- 要改的是模型的形狀和點的疏密。在膝蓋前面、小腿肚後面和臀部補點，總三角形還是不能超過 [GLB_CHANGE.md](GLB_CHANGE.md) 的上限。

## 真人參考照片

照片不放在這個 repo，放在 ChengYeh 自己的 Google Drive，只有他打得開。別人請看來源頁面。清單和程式讀的是同一份：`tests/helpers/real-photos.js`。

| 動作 | 側別 | 照片 | 來源 | 攝影 | 授權 | 適合比什麼 |
| --- | --- | --- | --- | --- | --- | --- |
| 站姿 | 側面 | [站姿-側面-1.jpg](https://drive.google.com/file/d/1V-vMtEtmrEpD8vI4Nj0kIPorQtkNgJFY/view) | [Pexels](https://www.pexels.com/photo/womans-legs-on-white-surface-9486662/) | ROCKETMANN TEAM | [Pexels](https://www.pexels.com/license/) | 小腿肚、膝蓋骨下緣、腳踝 |
| 深蹲 | 側面 | [深蹲-側面-1.jpg](https://drive.google.com/file/d/1iSL_fZC9S_rYiojUcM8ODzQncBA5IliQ/view) | [Pexels](https://www.pexels.com/photo/women-working-out-in-the-room-6516212/) | Polina Tankilevitch | [Pexels](https://www.pexels.com/license/) | 膝蓋彎起來的外形、背和小腿的角度 |
| 貓牛 | 側面 | [貓牛-側面-1.jpg](https://drive.google.com/file/d/1XK94L9LZef57o4zFcQcXNYDARKRFgqLW/view) | [Pexels](https://www.pexels.com/photo/woman-practising-yoga-in-yellow-outfit-17572172/) | Vi Nguyen | [Pexels](https://www.pexels.com/license/) | 拱背的弧度、手臂和大腿的角度 |
| 下犬 | 側面 | [下犬-側面-1.jpg](https://drive.google.com/file/d/1f10uJTahV1c8oYrBplyxOnAzsbngyZLa/view) | [Pexels](https://www.pexels.com/photo/woman-in-a-downward-dog-yoga-pose-17440643/) | Vi Nguyen | [Pexels](https://www.pexels.com/license/) | 臀部輪廓、倒 V 的角度 |
| 嬰兒 | 側面 | [嬰兒-側面-1.jpg](https://drive.google.com/file/d/12ZxBjFaMchdv2oyE8yf-Eksjg4bFtE-8/view) | [Pexels](https://www.pexels.com/photo/a-woman-doing-yoga-on-a-white-background-17572175/) | Vi Nguyen | [Pexels](https://www.pexels.com/license/) | 臀部輪廓、坐到腳跟 |
| 站姿前彎 | 側面 | [站姿前彎-側面-1.jpg](https://drive.google.com/file/d/19Ti34MuSbkrAdYX9F-W-ba_SgRqWOapR/view) | [Pexels](https://www.pexels.com/photo/woman-practising-yoga-17440584/) | Vi Nguyen | [Pexels](https://www.pexels.com/license/) | 臀部輪廓、腿直不直 |
| 手肘 | 側面 | [手肘-側面-1.jpg](https://drive.google.com/file/d/1sXl59wXEJiTD1wueF4nvKvDwsHVb9wSR/view) | [Pexels](https://www.pexels.com/photo/woman-lifting-violet-dumbbell-5714267/) | kaboompics | [Pexels](https://www.pexels.com/license/) | 手肘彎起來的外形 |
| 弓箭步 | 側面 | [弓箭步-側面-1.jpg](https://drive.google.com/file/d/1wM_UDCrv6ej3j5ENlmjPSjgWWFlo2Y3c/view) | [Pexels](https://www.pexels.com/photo/woman-exercising-in-leggings-17440739/) | Vi Nguyen | [Pexels](https://www.pexels.com/license/) | 前膝和上身；後腿是伸直的高弓步 |
| 戰士二 | 正面 | [戰士二-正面-1.jpg](https://drive.google.com/file/d/1b4AcMQis5nwGSPUZRqbiYj9ouHqinvYW/view) | [Pexels](https://www.pexels.com/photo/woman-exercising-in-a-red-outfit-17440740/) | Vi Nguyen | [Pexels](https://www.pexels.com/license/) | 手臂平舉；前膝彎得比較淺 |
| 樹式 | 正面 | [樹式-正面-1.jpg](https://drive.google.com/file/d/14JrfXT314NfzztUXwBJYICiEP2k4rTYA/view) | [Pexels](https://www.pexels.com/photo/sportive-woman-doing-vrksasana-posture-with-raised-arms-6454197/) | Marta Wave | [Pexels](https://www.pexels.com/license/) | 抬起的膝蓋、手臂上舉 |
| 眼鏡蛇 | 側面 | [眼鏡蛇-側面-1.jpg](https://drive.google.com/file/d/1GrrWIrAevbIahY3H_USzc7eSsk5nJBXM/view) | [Pexels](https://www.pexels.com/photo/woman-exercising-in-leggings-17440608/) | Vi Nguyen | [Pexels](https://www.pexels.com/license/) | 胸口抬起；鏡頭偏 10 到 15 度 |
| 三角 | 正面 | [三角-正面-1.jpg](https://drive.google.com/file/d/1a608pA-aWfp2JNl3CjUA28S3eJR7-Ogl/view) | [Pexels](https://www.pexels.com/photo/woman-doing-yoga-in-triangle-pose-6454064/) | Marta Wave | [Pexels](https://www.pexels.com/license/) | 側彎、兩手一直線 |
| 寬腿前彎 | 正面 | [寬腿前彎-正面-1.jpg](https://drive.google.com/file/d/1mr5yT92YQT0BaXn4gzRhrTxx1097s_lQ/view) | [Pexels](https://www.pexels.com/photo/slim-woman-doing-yoga-in-wide-legged-forward-bend-pose-6454068/) | Marta Wave | [Pexels](https://www.pexels.com/license/) | 腿打開的寬度；鏡頭很近 |
| 雙手上舉 | 側面 | [雙手上舉-側面-1.jpg](https://drive.google.com/file/d/1Sv-FVsgSHyiO5tN7TjjWbqOkoyxhDDZY/view) | [Pexels](https://www.pexels.com/photo/a-woman-doing-yoga-exercise-6739050/) | Polina Tankilevitch | [Pexels](https://www.pexels.com/license/) | 手臂和身體的線；有點後仰 |
| 站姿 | 側面 | [站姿-側面-2.jpg](https://drive.google.com/file/d/1Snq05J277_C3IgicLCd8GqneTAvindF8/view) | [Pexels](https://www.pexels.com/photo/slim-woman-in-sportswear-measuring-weight-on-scales-6975460/) | SHVETS production | [Pexels](https://www.pexels.com/license/) | 臀、大腿、膝蓋、小腿；不比脖子和手臂 |
| 戰士一 | 側面 | [戰士一-側面-1.jpg](https://drive.google.com/file/d/1SwoeUnYjfq_olTQC9sarSd8GjS1O5S_A/view) | [Pexels](https://www.pexels.com/photo/dynamic-yoga-pose-by-female-yogi-in-studio-31427102/) | Anil Sharma | [Pexels](https://www.pexels.com/license/) | 腿的位置；上身後仰，要換更好的 |
| 貓牛 | 側面 | [貓牛-側面-2.jpg](https://drive.google.com/file/d/1tOkb2OXhSRuzgi4OsQPwy02khoSkTEI-/view) | [Pexels](https://www.pexels.com/photo/a-woman-doing-yoga-on-the-sand-8534495/) | KoolShooters | [Pexels](https://www.pexels.com/license/) | 牛式的背；頭沒抬高，要換更好的 |

數字另外還用了幾張圖庫的側面照，那幾張沒有授權存下來，只留量到的數字。

## 判斷

| 判斷 | 意思 |
| --- | --- |
| 在範圍內 | 在放行範圍裡。跟建議值差一點沒關係，真人本來就不一樣 |
| 已知，等修 | 現在這一個 Luna 檔案就超出範圍，記在 `WAITING` 或 `BENT_WAITING`。外形的部分（`BENT_WAITING`）只有這個檔案可以等：換一個新的 GLB，每一項都要在範圍內才放行（ChengYeh 2026-12-29：「你要修，不是就這樣放過」） |
| 沒過 | 超出範圍，而且不是已知的。照 [GLB_CHANGE.md](GLB_CHANGE.md) 第 6 節處理，不能改範圍讓它過 |
| 只列出 | 只印數字，不判斷，原因寫在後面 |

- **修好一項**：程式會說「請把 `WAITING`（或 `BENT_WAITING`）的那一行拿掉」，在修好它的同一個 PR 拿掉，之後就不能再退回去。
- **放行範圍**：調查資料用平均 ± 2 個標準差，20 個人裡大約 19 個在裡面。照片用最小到最大，兩邊各多留 4 毫米的判讀誤差。
- 修模型時請對著**建議值**做，不是對著範圍的邊邊。各 issue 自己寫的驗收數字比較嚴，照 issue。

## 量法

- 單位是毫米。除了寫「站姿」的，都量 GLB 原本的 T 姿勢。
- 一圈：在那個高度切一刀，用皮尺拉直繞一圈（凹進去的地方不貼）。手臂垂直骨頭切，身體和腿水平切。
- 膝蓋、小腿、腳踝的高度照 Luna 的膝關節高度換算，換一個高一點或矮一點的教練也量得到同一個地方。
- 站姿是 App 裡站著的樣子，從側面看：把上臂前緣往上延長成一條線，肩膀比這條線往前多少，就是鼓多少（#2941 的量法）。從肩關節向前，每 0.5 毫米取側面可見的網格點，手臂骨骼權重總和低於 30% 即進入軀幹。後緣取截面最後方，上背與後腰則取身體中線左右 50 毫米內的輪廓（#3093）。
- 手臂垂下來的位置：肩關節往下 150 毫米，上臂的後緣在背的後緣前面多少。

## 真人數字從哪裡來

不放照片，只列來源。

- 上臂、手腕、腰、臀、大腿、膝蓋一圈、腳踝：韓國國家人體尺寸調查第 6 次（2010），20 到 29 歲女性 611 位，平均身高 160.3 公分。[論文](https://koreascience.kr/article/JAKO201208636391568.pdf)
- 膝蓋的寬和厚、小腿：韓國女大學生 150 位（小腿、膝蓋的寬和厚）。那篇的寬度欄位錯了一列，照最小值和最大值對回來。[論文](https://koreascience.kr/article/JAKO201111436238095.pdf)
- 手肘：韓國釜山 20 到 24 歲女學生 124 位，平均身高 160.5 公分。[論文](https://koreascience.kr/article/JAKO201015233599285.pdf)
- 脖子、前臂：日本女大學生 60 位。[論文](https://www.jstage.jst.go.jp/article/hjms/66/4/66_109/_html/-char/en)
- 手長：香港和日本成年女性。[資料](https://personal.cityu.edu.hk/meachan/Online%20Anthropometry/Chapter2/Ch2-28.htm)
- 腳長：亞洲門市的女性腳掃描 10,733 份，最多人是 235 毫米；沒有公布標準差，範圍取上下 15 毫米。[論文](https://pmc.ncbi.nlm.nih.gov/articles/PMC6914786)
- 髖關節：髖關節位置的研究公式，腿長是估的。[論文](https://minerva-access.unimelb.edu.au/server/api/core/bitstreams/5606ba04-48c5-5e73-9a36-f590a10af89e/content)
- 肩膀：6 張女性側面照，換算成 Luna 的手臂粗細。手臂位置：5 張女性側面照。腳跟：5 張女性側面照。都是圖庫的公開頁面，照片沒有存進來。

## 要知道的限制

- 肩膀、手臂位置和腳跟只有 5、6 張照片，沒有體型較大的人，也不知道鏡頭和手臂轉了多少。這幾項的範圍最粗。
- 調查的人都是東亞女性，身高約 160 公分，跟 Luna 的設定一樣。教練高很多或矮很多，要先換數字。
- 都是女性的數字，所以男教練阿中不比；阿橘是貓，大肥魚是大頭短身的 Q 版鯨魚角色，兩者都不適用成年女性的身材比例。要比阿中，得另外找男性的數字。
- 背沒有找到同樣量法的真人數字。脖子的資料沒有寫量在哪個高度，所以只列出。
- 上面那張大表只量站著和手張開的樣子；彎起來看下面那張小表。有沒有塌，由 [COACH_GLB_OK.md](COACH_GLB_OK.md) 的皮膚檢查和看圖負責。

## 臉的深度

`node scripts/glb-ok.mjs` 會列出臉上 8 個地方比鼻尖後面幾毫米，嘴巴閉著量，程式在 `tests/helpers/face-depth.js`（目前只有 Luna）。現在的 Luna（`761b2cfa`）全部在範圍內。

| 地方 | 東亞成年女性 | 西方（白人）成年女性 | 目標 | 放行 |
| --- | --- | --- | --- | --- |
| 鼻子旁邊（離中線 20） | 約 21（換算，1） | 28.9（2） | 25 | 22 到 29 |
| 臉頰，瞳孔下方（離中線 30） | 約 28（換算，3、4、5） | 30.8（2） | 28 | 26 到 31 |
| 眼睛下面（離中線 30） | 沒找到 | 34.7（2） | 29 | 27.5 到 35 |
| 顴骨（離中線 47） | 沒找到 | 36.6（2） | 35 | 33.5 到 38 |
| 鼻根 | 約 24（換算，3、6） | 沒找到 | 24 | 22.5 到 27 |
| 上唇 | 10.4（6） | 12.3（2） | 15 | 9 到 16 |
| 下巴 | 19.4（6） | 18.6（2） | 23 | 16 到 24.5 |
| 唇下凹，比下巴更凹 | 1.7（6） | 2.7（2） | 2 | 0.5 到 5 |

- 目標照東亞女性，再往現在的 Luna 靠一點，讓她還是同一個人。鼻子旁邊取兩邊的中間，是 ChengYeh 選的。眼睛下面和顴骨沒有東亞成年人的數字，目標是我們挑的。
- 換算的是把幾篇論文的平均加起來，可能差 3 毫米左右。
- **臉上記的方向**：模型每一點記著自己朝哪邊，光只看它。它跟真的表面差太多，光就照不出鼻子和臉頰。中間那一點最多差 8 度，現在的 Luna 差 7.5 度，之前那一版（`2e3760e7`）差 13.5 度。

來源：

1. 香港女性 52 人，3D 掃描：<https://repository.hku.hk/bitstream/10722/196268/1/Content.pdf>
2. 美國白人女性 26 人（模特兒），側面 X 光：<https://moroortodontia.com.br/leitura/arnett1999.pdf>
3. 韓國女性 41 人，側面 X 光：<https://ecommons.luc.edu/cgi/viewcontent.cgi?article=4383&context=luc_theses>
4. 台灣女性 30 人：<https://www.mdpi.com/2077-0383/8/12/2106>
5. 日本 73 人，男女合併，躺著做 CT：<https://academic.oup.com/asjopenforum/article/doi/10.1093/asjof/ojaf122/8265401>
6. 中國北方女性 59 人：<https://html.rhhz.net/JLDXXBYXB/html/20160122.htm>
