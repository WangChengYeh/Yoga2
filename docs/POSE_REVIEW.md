# 教練姿勢檢查（2026-12-12）

人：「所有的姿勢，網路尋找相似的，不同方向要確認站姿正確，model 要拍照比對」。

每一課每個停留的中間，三位教練（Luna、阿橘、阿中）各從手機畫面、正面、斜前、側面、背面各拍一張，並從骨架量角度：

```
npm run build && npm run test:pose-review        # 全部課程
ONLY=y1-squat,side npm run test:pose-review     # 只拍幾課
COACH=orange,man npm run test:pose-review       # 只拍幾位教練（luna、orange、man）
ZOOM=3 ONLY=y1-squat npm run test:pose-review   # 放大
```

輸出在 `test-results/pose-sheet/all-<課程>.png`，角度在 `all-measures.json`；阿橘和阿中的檔名後面多 `-orange`、`-man`。每一列也寫這個動作的參考檢查：綠色 ✓ 都通過，紅色 ✗ 寫出哪一條不合。

參考資料：[references/exercise-analysis.pdf](references/exercise-analysis.pdf)（運動訓練重點整理，人提供），以及下表連到的網頁。網頁照片只拿來對照，不放進 repo。

## 量的是什麼

`src/coach/watch/pose-measure.js` 的 `MEASURES`，動作的 checks 用這些名字：

| measure | 意思 |
|---|---|
| kneeBend／straightKnee | 彎得較多／較直的膝蓋彎幾度（0 是伸直） |
| hipBend | 髖關節彎幾度（0 是站直） |
| trunkForward／trunkSide | 上身往前（負的是後仰）／往旁邊傾幾度 |
| armRaise／armRaiseLow | 較高／較低的手臂從垂下抬起幾度（90 平舉） |
| elbowBend、armGap | 手肘彎幾度；兩隻上臂夾幾度 |
| feetWidth | 兩腳踝距離是兩肩關節距離的幾倍 |
| kneePastToe、kneeInside | 彎的膝蓋比腳尖前面幾公分；正面看比腳踝靠內幾公分 |
| pelvisTurn、twist | 骨盆轉幾度；胸口比骨盆多轉幾度 |

## 每個動作的參考和檢查

每個動作都列出參考（`references`）和照參考量的檢查（`checks`）：內建的 6 個在 `src/courses/references.js`，課程包的 14 個在 JSON 裡（格式見 [course-packs/README.md](../course-packs/README.md)）。`tests/pose-references.test.js` 把教練擺到每個停留，量到的不在參考範圍內就失敗，並寫出哪一課、哪一句、出自哪個參考。把深蹲改回舊的樣子，這個測試會說：「深蹲 13 秒：『膝蓋順腳尖方向、不內夾』（運動訓練重點整理）要最多 4 公分，量到 kneeInside = 5」。

量不到的（呼吸、肩胛、腳尖勾起、力量從哪裡來）只寫在參考和口令裡，由 Claude 看畫出來的圖，把看到的寫進 PR（[RULES.md](RULES.md)「工作方式」第 19 條）。

## 結果

| 姿勢 | 參考要點 | 量到的 | 判定 |
|---|---|---|---|
| 站姿上舉伸展、晨光山式 | 雙手上舉，可成 V 字；肩膀放鬆；腳與髖同寬（[Yoga Journal](https://www.yogajournal.com/poses/upward-salute/)、[YogaUOnline](https://yogauonline.com/?p=11881)） | 臂 158–166°，兩臂夾 27°；膝微彎 9° | 正確 |
| 左右側伸展 | 雙手在頭上、從腰側彎、胸口朝前、骨盆不轉（要不要把髖推向對側，來源不一） | 上身側傾 15–16°，兩臂平行（夾 2°），骨盆不轉 | 正確 |
| 展臂開胸、山式暖身（山式的變化：手平舉；山式本身手垂在身側） | 手臂在肩膀高度，不要拱腰撐開胸口（[Fitwill](https://fitwill.app/exercise/9682/standing-hands-behind-chest-stretch/)） | 臂 90°，上身不後仰（軀前 1°） | 正確 |
| 仙人掌手臂 | 上臂平舉、手肘 90°（[CommonSpirit](https://www.commonspirit.org/conditions-treatments/goalpost-stretch)） | 臂 90°、肘 90°；抬手時上臂往外轉約 80°，掌心朝前 | 2026-12-23 改正（#2019）：以前停住的角度對，抬手的過程上臂只轉 7°，手肘往旁邊折、掌心朝外。舉過肩的動作（站姿上舉、側伸展、單手上舉）本來往內轉，也改成往外轉（[Orthobullets](https://www.orthobullets.com/shoulder-and-elbow/3032/glenohumeral-joint-anatomy-stabilizer-and-biomechanics)、[UW Orthopaedics](https://orthop.washington.edu/patient-care/articles/shoulder/humeroscapular-positions-and-motion.html)）。過程用 `ONLY=cactus AT=1.5,2,2.5,3,5 npm run test:pose-review` 看 |
| 左右單手上舉 | 單手上舉，身體不歪 | 臂 166°，軀側 1° | 正確 |
| 星星式 | 雙腳打開、腳尖微外，身體直立，手臂展開（[WorkoutLabs](https://workoutlabs.com/yoga-poses-guide/five-pointed-star-utthita-tadasana)） | 腳寬 1.9 倍肩寬，手臂斜上 135° | 正確（手臂斜上是 X 形的變化；腳比網頁說的 3–4 呎窄，適合初學） |
| 站姿前彎 | 從髖關節前傾、膝蓋可微彎，不追求深度（課程寫 `anyDepth`：比教練淺不扣分）（[Yoga International](https://yogainternational.com/article/view/standing-forward-bend)、PDF 腳筋拉伸「從髖關節前傾、不弓背」） | 髖彎 60°、上身前傾 52°、膝 9° | 正確 |
| 深度前彎、前彎柔軟度、晚間放鬆前彎 | 上身往下垂到腿前、髖在腳踝上方（[Yoga Journal](https://www.yogajournal.com/poses/standing-forward-bend-2)） | 上身前傾 148°（`fold-deep` fold 145），手垂到腳邊 | 正確（#1782，ChengYeh 選「改 3D 姿勢」；檢查加了上身前傾至少 135°） |
| 站姿扭轉、左右扭轉、進階左右扭轉 | 雙手往前平舉，吸氣拉長、吐氣轉；骨盆朝前，從脊椎中段轉，頭跟著脊椎（[Peloton](https://www.onepeloton.com/blog/yoga-twists)） | 骨盆 -2°，胸 44–48° | 正確 |
| 深蹲（三課） | 膝蓋順腳尖、不內夾，背打直，臀往後，腳跟踩地（PDF；[Cleveland Clinic](https://health.clevelandclinic.org/proper-squat-form)、[Sweat](https://sweat.com/blogs/fitness/squats)） | 膝蓋比腳踝靠內 0–1 公分，膝 96°、上身前傾 27°、腳跟 0 | 正確（膝蓋過腳尖 13 公分，網頁說深蹲時正常） |
| 戰士一式 | 前膝在腳踝上方、後腳約 45°、後腳跟踩地、骨盆朝前（[Liforme](https://liforme.com/blogs/blog/how-to-do-warrior-one)、[Yoga International](https://yogainternational.com/article/view/five-things-you-might-not-know-about-warrior-i)） | 前膝 55°、不過腳尖、骨盆 -2°、後腳跟 0 | 正確，但前膝彎得淺（參考約 90°） |
| 戰士二式 | 前膝在腳踝上方、大腿接近水平，上身直立，手臂與地面平行，看前手（[Yoga International](https://yogainternational.com/article/view/the-five-most-common-alignment-mistakes-in-warrior-ii)） | 前膝 53°、膝在腳踝上方、軀前 1°、臂 90°、頭轉向前手 | 正確，但前膝彎得淺 |
| 眼鏡蛇式 | 胸口抬起、手肘微彎、骨盆貼地（[Yoga Journal](https://www.yogajournal.com/poses/cobra-pose/)） | 手肘彎 15°、上身前傾 25°、骨盆貼地 | 正確（檢查：手肘最多 30°，#1782） |

## 三位教練一張一張看（2026-12-24，v0.20.33）

上面的表量的是 Luna。三位教練每個停留的五個方向都由 Claude 看過，在 Mac 的 Chrome 畫的，不是手機。同一課裡重複的停留（貓牛式後 6 個、深蹲肌力後 2 個）沒有另外看，每位共看 47 個。

| 教練 | 看到的 | 參考檢查沒過的 |
|---|---|---|
| Luna | 沒看到錯。嬰兒式膝蓋後面沒看到凹陷（#2094 量到 0.76） | 無 |
| 阿橘 | 手短、頭大：舉手時手肘彎著繞過頭；前彎和下犬式時頭很靠近墊子。沒看到別的錯 | 舉手（armRaise 103–118）、側伸展（armGap 103）、深蹲（kneeBend 116）、眼鏡蛇式（elbowBend 65）、貓牛式（trunkForward 53）、深度前彎（trunkForward 116） |
| 阿中 | 背心下襬在深蹲、前彎時拉到褲襠和臀部，已收短（[#2105](https://github.com/WangChengYeh/Yoga2/issues/2105)）。姿勢本身沒看到錯 | 深蹲（kneeBend 113）、戰士二式（kneePastToe 4，參考最多 3）、眼鏡蛇式（elbowBend 44） |

## 姿勢怎麼擺才對

- 深蹲膝蓋不內夾：`src/coach/lesson/rig.js` 先張開一部分，再彎膝，最後大腿往外轉一點（`KNEE_OUT`），膝蓋在腳的正上方。先彎膝再張開不行：大腿已經朝前，張開只把腳往外推，膝蓋留在裡面。`tests/rig.test.js`「squat: knees over the feet」量三課深蹲。
- 皮膚不塌：髖和手肘各多一個「轉一半」的關節（`rig.js` 的 `halfJoints`）。兩根骨頭共用的皮膚跟著它分兩步轉，不會直接取兩邊的中間、陷進關節裡。膝蓋本來就有（`roundKnees`）。髖部的前面不加：那裡的皮膚本來就會折進去，硬撐著會在短褲和大腿之間留一道縫。樹式的大腿還往外轉，那一半關節只跟著抬、少跟著轉（`TREE_TURNS`），胯下才不會皺成一團。不用改 GLB。
- 膝蓋只往一個方向摺：樹式先把大腿往外轉，讓膝蓋正面背對腳跟，小腿再從伸直的位置摺起來（`treeFoot`）；直接把小腿指過去，小腿的皮膚會扭成一束。
- 手臂繞過頭：站好時量每個教練的頭有多寬、手臂多粗（`measureBulk`），手舉過頭會碰到頭時，上臂往外張開到剛好不碰，前臂再往上收（`swingClear`）。Luna 和阿中的頭比肩膀窄，照原本的角度；阿橘的頭比肩膀寬，手臂繞著頭往上。前彎、下犬式、嬰兒式也一樣。
- 三角式的下手：往前移到不穿過腿，手肘最多彎 20° 讓手回到小腿前面，手掌貼著小腿，大拇指在旁邊（`handOnShin`）。
- 眼鏡蛇式、牛式抬起的頭看前面（`LOOK`），不管教練的脖子站著時斜多少。
- 向前馬步的後腳：腳踝最多往前摺 30°（`ANKLE_FOLD`），再低就把腳跟抬起來，腳趾平踩在墊子上。

## 還沒改，等人決定

- 戰士一、二式，前膝只彎 53–55°。
- 眼鏡蛇式：文字教低的（用背的力量抬，手只輕推），3D 是手臂快伸直的高眼鏡蛇（#1782 人選的），照文字做的人會被扣分。
