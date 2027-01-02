# 教練姿勢檢查（2026-12-12）

人：「所有的姿勢，網路尋找相似的，不同方向要確認站姿正確，model 要拍照比對」。

每一課每個停留的中間，三位教練（Luna、阿橘、阿中）各從手機畫面、正面、斜前、側面、背面各拍一張，並從骨架量角度：

```
npm run build && npm run test:pose-review        # 全部課程
ONLY=y1-squat,side npm run test:pose-review     # 只拍幾課
COACH=orange,man npm run test:pose-review       # 只拍幾位教練（luna、orange、man）
ZOOM=3 ONLY=y1-squat npm run test:pose-review   # 放大
```

在 Mac 上用顯示卡畫（人 2026-12-25：「改用顯示卡」），把處理器留給別的工作；GitHub 的機器沒有顯示卡，用處理器畫。在 Mac 上要用處理器畫，前面加 `YOGA2_SOFTWARE=1`。`test:pose-sheet` 和拍畫面的工具用同一條規則（`scripts/chrome.mjs` 的 `drawWith`）。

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
| feetWidth | 兩腳踝距離是兩肩關節距離（立體的，轉身或側彎時也一樣）的幾倍 |
| kneePastToe、kneeInside | 彎的膝蓋順著那隻腳的方向，比腳尖前面幾公分；比腳踝往大腳趾那邊倒幾公分 |
| pelvisTurn、twist | 骨盆轉幾度；胸口比骨盆多轉幾度 |

三角式兩腳至少張開 2.5 個肩寬，是照她的示範定的（她 3.3，只張開 5 度是 2.1）；看過的教學頁都沒有寫步寬的數字。

每一項檢查都配了一個故意做錯的姿勢（`tests/pose-wrong.test.js`）：做錯了還過，測試就失敗。

## 每個動作的參考和檢查

每個動作都列出參考（`references`）和照參考量的檢查（`checks`）：內建的 11 個在 `src/courses/references.js`，課程包的 21 個在 JSON 裡（格式見 [course-packs/README.md](../course-packs/README.md)）。`tests/pose-references.test.js` 把教練擺到每個停留，量到的不在參考範圍內就失敗，並寫出哪一課、哪一句、出自哪個參考。把深蹲改回舊的樣子，這個測試會說：「深蹲 13 秒：『膝蓋順腳尖方向、不內夾』（運動訓練重點整理）要最多 4 公分，量到 kneeInside = 5」。

量不到的（呼吸、肩胛、腳尖勾起、力量從哪裡來）只寫在參考和口令裡，由 Claude 看畫出來的圖，把看到的寫進 PR（[RULES.md](RULES.md)「工作方式」第 19 條）。

## 結果

每個停留照兩份以上的教學頁對過：站的寬度、膝蓋和腳尖的方向、關節角度、脊椎、手掌、頭和視線。角度從 Luna 的骨架量；三位教練都從正面、斜前、側面、背面畫出來看。「初學版」是教學頁也教、比最深的樣子淺的做法，寫明是哪一種。

| 姿勢 | 教學頁怎麼說 | Luna | 版本 |
|---|---|---|---|
| 站姿上舉伸展、晨光山式 | 雙手上舉、手心相對，可成 V 字，肩膀遠離耳朵、肋骨不往前推；肩頸有傷不舉過頭（[Everyday Yoga](https://www.everydayyoga.com/blogs/guides/how-to-do-upward-salute-in-yoga)）；腳與髖同寬（[Yoga Journal](https://www.yogajournal.com/poses/upward-salute/)、[YogaUOnline](https://yogauonline.com/?p=11881)） | 手臂在身體的平面裡往上，上身直立 | 一般 |
| 左右側伸展 | 雙手在頭上、從腰側彎、胸口朝前、骨盆不轉、髖在腳踝上方、兩邊的腰都拉長（[NC State](https://yoga.chass.ncsu.edu/asana/standing-poses/)、[YogaUOnline](https://www.yogauonline.com/yoga-practice-tips-and-inspiration/yoga-practice-tips-3-moves-avoid-side-bending-and-what-do-instead)） | 側傾 15–16°，兩臂平行，骨盆不轉，每邊停 15 秒（[Yoga Basics](https://www.yogabasics.com/asana/crescent-moon/)：2 到 6 個呼吸） | 初學版：小幅度 |
| 山式暖身 | 站直、重量平均、腳與髖同寬；手平舉是這一課的變化（[Yoga Journal](https://www.yogajournal.com/poses/mountain-pose/)、[Cleveland Clinic](https://health.clevelandclinic.org/mountain-pose)） | 腿在髖的正下方，手平舉、手心朝下 | 一般 |
| 展臂開胸 | 手臂在肩膀高度往後、掌心朝前，胸口抬起，不拱下背（[ACE](https://www.acefitness.org/resources/everyone/exercise-library/209/standing-chest-stretch/)） | 掌心朝前，手臂往後約 23°，胸口抬 10°、從上背抬 | 一般 |
| 仙人掌手臂 | 上臂平舉、手肘 90°（[CommonSpirit](https://www.commonspirit.org/conditions-treatments/goalpost-stretch)） | 臂 90°、肘 90°，掌心朝前；舉過肩時上臂往外轉（[Orthobullets](https://www.orthobullets.com/shoulder-and-elbow/3032/glenohumeral-joint-anatomy-stabilizer-and-biomechanics)），量法 `tests/arm-turns.test.js` | 一般 |
| 左右單手上舉、手臂畫圈、前臂外轉 | 身體不歪、手肘的位置不動；前臂外轉時肩胛輕輕往後收（[AAOS](https://www.orthoinfo.org/en/recovery/rotator-cuff-and-shoulder-conditioning-program/)） | 臂 166°、軀側 1° | 一般 |
| 手後背接觸 | 一手從上、手心貼背、手指朝下；一手從下、手背貼背、手指朝上；手肘一個朝上一個朝下，碰不到用毛巾（[Yoga Journal](https://www.yogajournal.com/poses/cow-face-pose/)、[WebMD](https://www.webmd.com/fitness-exercise/how-to-do-cow-face-yoga-pose)） | 上面的手肘朝上在頭旁邊，手指沿著脊椎朝下；下面的前臂橫過背，手背貼背、手指斜斜朝上 | 初學版：不相扣 |
| 星星式 | 雙腳打開 3–4 呎、腳尖微外，膝蓋不鎖死、肩膀放鬆，手臂平舉（[Everyday Yoga](https://everydayyoga.com/blogs/guides/how-to-do-star-pose-in-yoga)、[WorkoutLabs](https://workoutlabs.com/yoga-poses-guide/five-pointed-star-utthita-tadasana)） | 每條腿往外 26°、兩腳約 1 公尺、腳尖往外 27° | 一般 |
| 站姿前彎 | 從髖折、背拉長、膝蓋可微彎，手扶小腿或磚；骨質疏鬆的人不彎著背往下（[Royal Osteoporosis Society](https://www.theros.org.uk/information-and-support/exercise/how-to-exercise-safely-for-bones/)），先問醫師（[Yoga Journal](https://www.yogajournal.com/poses/standing-forward-bend/)、[Yoga International](https://yogainternational.com/article/view/standing-forward-bend)、[Liforme](https://liforme.com/blogs/blog/yoga-poses-standing-forward-fold)） | 上身前傾約 112°、膝彎 11°、手掌貼在小腿上 | 初學版：手在小腿，不到地 |
| 前彎柔軟度、晚間放鬆、深度前彎 | 上身垂向腿、頭頂朝下，手掌或指尖在腳旁的地上，髖在腳的上方（[Yoga Journal](https://www.yogajournal.com/poses/standing-forward-bend/)、[Yoga Basics](https://www.yogabasics.com/asana/standing-forward-fold/)） | 上身前傾約 148°、膝彎 16°、指尖在腳旁的墊子上，頭在小腿前面 | 一般；阿橘手短，扶在小腿 |
| 寬腿前彎 | 雙腳打開 3–4 呎以上、腳尖朝前，背打直從髖折，髖在腳踝上方，手到地、磚或小腿；起身膝蓋微彎、頭暈先停（[Liforme](https://liforme.com/blogs/blog/wide-legged-standing-forward-bend-prasarita-padottanasana)、[YogaUOnline](https://yogauonline.com/yoga-poses/wide-legged-standing-forward-bend-pose/)） | 兩腳約 1 公尺、背接近水平、手在小腿上段 | 初學版：背平、不低頭 |
| 站姿扭轉、左右扭轉、進階左右扭轉 | 吸氣拉長、吐氣轉；骨盆朝前，從脊椎中段轉，頭跟著脊椎；骨質疏鬆的人不轉到底、先問醫師（[Osteoporosis Canada](https://osteoporosis.ca/?p=22995)、[Yoga International](https://yogainternational.com/article/view/yoga-and-osteoporosis-the-dos-and-donts)）（[Peloton](https://www.onepeloton.com/blog/yoga-twists)、[Art of Living](https://www.artofliving.org/yoga/yoga-poses/standing-spinal-twist)） | 骨盆不動，胸口轉約 46° | 一般 |
| 深蹲（三課） | 腳尖微外、膝蓋順腳尖，背打直，臀往後，腳跟踩地，頭朝前；腳跟離地或背拱起就別再往下（[ACE](https://www.acefitness.org/resources/everyone/exercise-library/135/bodyweight-squat/)）；不憋氣，憋氣會讓血壓上升（[American Heart Association](https://www.heart.org/en/health-topics/high-blood-pressure/changes-you-can-make-to-manage-high-blood-pressure/getting-active-to-control-high-blood-pressure)）（[Cleveland Clinic](https://health.clevelandclinic.org/proper-squat-form)、[Sweat](https://sweat.com/blogs/fitness/squats)） | 腳尖往外約 15°、膝蓋在腳的方向，大腿接近水平，臉朝前 | 一般 |
| 弓箭步 | 前膝在腳踝上方，後膝在髖的下方、離地一點，上身直立（[NC State](https://yoga.chass.ncsu.edu/asana/standing-poses/)、[Liforme](https://liforme.com/blogs/blog/low-crescent-lunge-pose)） | 前膝在腳踝正上方、後大腿斜後約 20°、後膝彎約 60°，後腳跟在腳趾上方 | 一般 |
| 戰士一式 | 前膝在腳踝上方、大腿往水平，後腳約 45° 踩平，兩腳左右一個髖寬，骨盆盡量朝前、不硬轉（[Liforme](https://liforme.com/blogs/blog/how-to-do-warrior-one)、[Yoga International](https://yogainternational.com/article/view/five-things-you-might-not-know-about-warrior-i)） | 前大腿比水平高約 20° | 初學版：前膝彎得比 90° 淺，後腳跟才踩得住 |
| 戰士二式 | 前膝在腳踝上方、對準第二趾，大腿接近水平，上身直立，手臂平舉，看前手（[Yoga International](https://yogainternational.com/article/view/the-five-most-common-alignment-mistakes-in-warrior-ii)、[Liforme](https://liforme.com/blogs/blog/how-to-do-warrior-two)） | 前大腿比水平高約 15°、膝在腳踝正上方 | 一般，比全深淺一點 |
| 側蹲式 | 一腳往旁邊打直，另一腳蹲下：膝蓋對準第二趾、不內扣，臀部往後坐，蹲的那隻腳跟踩地；先半蹲，全蹲是進階（[ACE](https://www.acefitness.org/resources/everyone/exercise-library/50/side-lunge/)、[Liforme](https://liforme.com/blogs/blog/side-lunge-pose-skandasana)、[Gaia](https://gaia.com/article/ardha-malasana-half-squat-pose)） | 半蹲膝彎約 95°、上身前傾約 19°；全蹲膝彎約 141°、前傾約 32°，直腿腳跟著地、腳尖朝上；兩膝都在腳尖方向上 | 半蹲和全蹲各停一次，停在半蹲也算對 |
| 三角式 | 吐氣從髖往前腳倒、骨盆跟著倒，兩側腰都長、背不拱，下手輕放在小腿或磚，手臂上下一直線，吸氣起來；兩腿伸直時髖部不會完全疊起來，不要求「完全打開」（[Yoga International](https://yogainternational.com/article/view/trikonasana-tricks-7-tips-for-refining-your-triangle-pose)、[Yoga Journal](https://www.yogajournal.com/poses/extended-triangle-pose/)、[YogaUOnline](https://yogauonline.com/yoga-poses/triangle-pose/)） | 骨盆倒 42°（阿橘 31°）、手掌斜搭在小腿上（手腕彎 10° 以內、手肘 7° 以內、手臂左右偏 10° 以內），看前面 | 初學版：手在小腿、不抬頭 |
| 樹式 | 腳掌貼站立腿大腿內側、避開膝蓋，骨盆水平朝前，抬起的膝蓋不硬往後壓（[YogaUOnline](https://yogauonline.com/yoga-poses/tree-pose/)、[Yoga Journal](https://www.yogajournal.com/poses/tree-pose-2/)、[Dr. Weil](https://www.drweil.com/health-wellness/balanced-living/exercise-fitness/tree-pose/)） | 腳掌貼住大腿，骨盆水平；每邊先雙手放胸前 10 秒，再往上舉 10 秒 | 一般 |
| 貓牛式 | 手在肩下、膝在髖下；牛抬胸、貓把背拱圓、頭放鬆（[Yoga Basics 貓](https://www.yogabasics.com/asana/cat/)、[牛](https://www.yogabasics.com/asana/dog-tilt/)、[Yoga Journal](https://www.yogajournal.com/poses/cow-pose/)、[HealthLinkBC](https://www.healthlinkbc.ca/healthwise/yoga-cat-cow-pose)）；彎背會壓到脊椎，骨質疏鬆的人先諮詢（[Royal Osteoporosis Society](https://www.theros.org.uk/information-and-support/exercise/how-to-exercise-safely-for-bones/)） | 背有明顯的圓和凹，手和膝蓋從頭到尾留在原地：背拱圓時變短 11 公分，由手臂（約 11°）和大腿（約 4°）斜一點補上 | 一般 |
| 嬰兒式 | 臀部往腳跟坐、膝蓋可打開，額頭貼地，手往前；吐氣往下、吸氣起來（[Yoga Basics](https://www.yogabasics.com/asana/child/)、[Yoga Journal](https://www.yogajournal.com/poses/child-s-pose/)、[Cleveland Clinic](https://health.clevelandclinic.org/childs-pose)）；背是圓的，骨質疏鬆、椎間盤突出的人先諮詢（來源同貓牛式） | 臀在腳跟上、額頭貼墊 | 一般 |
| 眼鏡蛇式 | 胸口抬起、恥骨和大腿貼地、手肘彎著，脖子順著背、不仰頭，高度看自己（[Yoga Basics](https://www.yogabasics.com/asana/cobra/)、[Yoga Journal](https://www.yogajournal.com/poses/cobra-pose-2/)，課程包的 `yj-cobra`） | 先低的 10 秒：手肘彎約 105°、肩膀離地約身高的 19%、手只輕推（[beYogi](https://beyogi.com/learn-yoga/poses/baby-cobra-pose/)、WebMD）；再高的 10 秒：手肘彎約 30°、約 30%。兩個骨盆都貼近墊子 | 低的先教，高的是選做（人選的高度）；停在哪一個都算對 |
| 下犬式 | 臀部最高的倒 V，背先拉長，背拱起就彎膝蓋，肩膀遠離耳朵、頭放鬆，腳跟不必落地（[Yoga Basics](https://www.yogabasics.com/asana/downward-facing-dog/)、[Yoga Journal](https://www.yogajournal.com/poses/downward-facing-dog/)、[Yoga International](https://yogainternational.com/article/view/7-common-misconceptions-about-down-dog/)） | 背和手臂一直線、腿直 | 一般 |

弓箭步教哪一種（#2663）：上身直立、重心在兩腳中間的靜態弓步（前膝在腳踝上方，後膝朝地；來源同上表），不是上身往前、力量壓在前腳的那種。照這個姿勢算，兩腳各約一半（Luna 前 47%、後 53%），不改姿勢也不改數字。[一篇 2025 年的論文](https://pmc.ncbi.nlm.nih.gov/articles/PMC12408075/)引用的數字是後腳佔 25–45%，比我們的少一點；它引的原始研究打不開，不知道那時上身直不直，所以不拿來當標準。

嬰兒式不畫受力圈，也不說哪條肌肉用力（#2662）：上身趴在大腿上、臀部坐在腳跟上，大腿和腳跟各分走多少沒有查到量過的數字；不算這一份，胸口會被算成 Luna 55%、阿中 22%、阿橘 0%，都不能信（`simulator.js` 的 `folded`）。伸展照樣說。

三角式用到哪些肌肉（#2268）：模擬器算出最用力的是前腿臀大肌、後腿臀中肌和上面那側的腹斜肌。[一篇 2018 年的研究](https://pmc.ncbi.nlm.nih.gov/articles/PMC6134746)也說腹外斜肌和臀大、臀中肌用力，但臀大肌在後腿，而且只有一個人，除了腹外斜肌都是模擬的。腰方肌、腹橫肌、旋轉肌群、前鋸肌、斜方肌和胸鎖乳突肌，模擬器沒有分開算，不在身上標。

「現在用力」的數字從哪裡來（#2632、#2633，在 `src/coach/body/mass.js` 和 `simulator.js` 的 `STRENGTH`）：

- 身體每一段的重量和重心是 de Leva 1996 女性的表，加起來 1.00（大腿 14.78%、頭 6.68%）。
- 肌力有量測來源的：股四頭肌、髖往外（[Daun 和 Kibele 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6405087/)、[Whiler 等 2017](https://pmc.ncbi.nlm.nih.gov/articles/PMC5963550/)）、髖往內、手腕（[Decostre 等 2015](https://pmc.ncbi.nlm.nih.gov/articles/PMC4322806/)）。其他是估計。
- 樹式站著的那條腿：關節要撐的力和量到的一樣（[Wang 等 2013](https://pmc.ncbi.nlm.nih.gov/articles/PMC3557154/)），但人的臀中肌訊號只有最大用力時（MVIC）的 11.5%（31 個年輕人，[Lehecka 等 2021](https://pmc.ncbi.nlm.nih.gov/articles/PMC8168988/) 推測是靠在髖的軟組織上）。訊號和力量不能直接比；軟組織分擔多少沒有人量過，程式用**估計**的 55%，所以標「中」，不標「重」。

## 三位教練一張一張看（2026-12-24）

上面的表量的是 Luna。26 個不同的停留，三位教練從正面、斜前、側面、背面畫出來，Claude 看過，三位沒參與擺姿勢的助手也只憑圖評過。是在電腦上用程式的骨架和模型畫的，不是手機。

| 教練 | 看到的 | 參考檢查沒過的 |
|---|---|---|
| Luna | 姿勢對。三角式前腿內側的短褲鼓起一塊，是模型的褲子 | 無 |
| 阿中 | 姿勢對。背心下襬已收短，彎腰時不再拉到臀部（[#2105](https://github.com/WangChengYeh/Yoga2/issues/2105)） | 無 |
| 阿橘 | 身體做不到的寫在下面「阿橘做不到的」；牛式的尾巴碰到頭；手掌是一整塊，拇指收不進來 | 只有下面寫的那幾項，用他自己的數字 |

## 姿勢怎麼擺才對

- 深蹲膝蓋不內夾：`src/coach/lesson/rig.js` 先張開一部分，再彎膝，最後大腿往外轉一點（`KNEE_OUT`），膝蓋在腳的正上方。先彎膝再張開不行：大腿已經朝前，張開只把腳往外推，膝蓋留在裡面。`tests/rig.test.js`「squat: knees over the feet」量三課深蹲。腳先站開、腳尖朝外 16°，才往下蹲；從那時到站直，兩隻腳留在原地，也不在墊子上轉，最後一次站直了才收腳：`tests/lesson-steps-squat.test.js`「issue 2627」量三位教練。
- 皮膚不塌：髖和手肘各多一個「轉一半」的關節（`rig.js` 的 `halfJoints`）。兩根骨頭共用的皮膚跟著它分兩步轉，不會直接取兩邊的中間、陷進關節裡。膝蓋本來就有（`roundKnees`）。髖部的前面不加：那裡的皮膚本來就會折進去，硬撐著會在短褲和大腿之間留一道縫。樹式的大腿還往外轉，那一半關節只跟著抬、少跟著轉（`TREE_TURNS`），胯下才不會皺成一團。不用改 GLB。
- 膝蓋只往一個方向摺：樹式先把大腿往外轉，讓膝蓋正面背對腳跟，小腿再從伸直的位置摺起來（`treeFoot`）；直接把小腿指過去，小腿的皮膚會扭成一束。
- 手臂繞過頭：站好時量每個教練的頭有多寬、手臂多粗（`measureBulk`），手舉過頭會碰到頭時，上臂往外張開到剛好不碰，前臂跟著往外一點，手肘接近打直（`swingClear`）。Luna 和阿中的頭比肩膀窄，照原本的角度；阿橘的頭比肩膀寬，手臂繞著頭往上。前彎也一樣。下犬式和嬰兒式手要在墊子上（半寬 36 公分），所以阿橘的手臂貼進臉頰的毛（`FLOOR_GIVE`），前臂往前直伸；他腿短，下犬式軀幹只斜 28 度，腿往後斜 20 度。
- 垂下的手會找地方扶：前彎時扶在小腿前面（高一點時扶大腿，避開膝蓋），很深時指尖點在墊子上、在腳的兩旁，手腕不折成直角，扶在腿上時最多彎 30°，不夠時手指從指根往上翹、貼平在腿上（`fingersFlat`；`handsInFold`、`TIPS_DOWN`、`WRIST_MOST`）；三角式的下手順著前臂往下、斜搭在小腿上，手掌最多朝小腿轉 10°（`SHIN_WRIST`），手臂伸到幾乎全直，會碰到腿才彎一點（`onShin`），手指放鬆微彎、拇指收在旁邊（`restHand`）；照 [Yoga Journal 的示範照片](https://www.yogajournal.com/poses/extended-triangle-pose/)，手不沿著小腿放，那樣手腕要折到 57°。用每個教練自己的腿有多粗去算，手貼著皮膚，不懸空也不陷進去。
- 往旁邊彎、兩腳打開或蹲下時，垂下的手貼著大腿外側，不穿進腿裡（`rig.js` 的 `swingClear`、`intoLeg`；`tests/body-through.test.js`）。
- 前彎的膝蓋自動留 10–16° 的彎，髖部往後一點（`FOLD_SOFT`、`FOLD_BACK`），重量在腳掌上；頭從脖子直直垂下來，在小腿前面。
- 動起來每一格都接得上：手繞過膝蓋時慢慢滑過去（`KNEE`），手臂的彎度用試的找到剛好不碰腿的地方，躺下的姿勢每次都從站好的骨頭重新擺，手和拇指照前臂轉。檢查：`tests/pose-jumps-*.test.js`。
- 深前彎的指尖只是放在墊子上，不撐體重：腳出力（Yoga Journal：重量在前腳掌；Liforme：指尖放在地上）。沒有找到量過的數字，所以手撐多少是**估計**，每隻手約 1 %（`simulator.js` 的 `FINGERTIPS`）。用力的是大腿後側和臀部，前臂不亮。
- 手後背接觸：動作裡的 `behind`（正的從上、負的從下）把手放到脊椎上（`handOnBack`），背有多厚照每個教練量（`measureBack`），手腕最多彎 26°（`WRIST_SIDE`），大拇指收在手旁邊，不陷進背（`thumbIn`）。
- 站姿腿垂直：模型站好時腿往外斜的（阿中、阿橘），先擺成髖、膝、腳踝上下一直線（`STANCE_SLANT`），前膝才不會倒向一邊。
- 三角式由骨盆帶著倒（`TILT_HIP`），腰只補剩下的；骨盆寬腿短的（阿橘）少倒一點，胯下的皮膚才不皺。
- 眼鏡蛇式、牛式抬起的頭看前面（`LOOK`），不管教練的脖子站著時斜多少。
- 弓箭步的後腳：腳踝最多往前摺 30°（`ANKLE_FOLD`），再低就把腳跟抬起來，腳趾平踩在墊子上。

### 阿橘做不到的

參考檢查三位教練都跑（`tests/pose-references.test.js`）。阿中和 Luna 用同一套數字。阿橘的頭比肩膀寬、手只到頭頂高、腿短而髖寬，下面幾項有他自己的數字，做到他身體的極限：

- 雙手上舉（站姿上舉、側伸展、單手上舉、晨光山式、樹式、戰士一）：上臂抬到 147°、手肘幾乎打直，貼著臉頰往上，手和耳朵一樣高；再往內手臂會穿過頭。他舉手時肩膀不往上提，因為從頭的下方過去反而要張得更開。
- 深的前彎：手扶在小腿，頭頂先到墊子，上身前傾 113°。
- 手後背接觸：下面的手肘比較開，兩手碰不到。
- 牛式：手比大腿短，背從臀部往肩膀斜下來。
- 嬰兒式：頭大，額頭貼墊時背是拱的。
- 星星式、寬腿前彎：腿打開的角度一樣，因為髖寬，和髖寬的比例小一點。

## 站姿的重心

站著的動作，人站直，重心落在腳踝前面一點，不在腳跟（人 2026-12-29 看三種站法的側面圖選的）。規則只有一份：`src/coach/lesson/rig.js` 的 `balance()`，每一課、每位教練都用它，樹式也是。

- **站多直**：從腳踝到肩膀的線，三位教練都往前約 2 度。真人女性是 2.5 ± 1.3 度，男性 2.6 ± 1.1 度（[Postural Evaluation in Young Healthy Adults](https://pmc.ncbi.nlm.nih.gov/articles/PMC9680464/) 表 2 的 body alignment，100 人；文中沒寫量的是哪兩點）。`scripts/coach/stand.mjs` 的側面圖會畫線、寫出度數。
- **落在哪裡**：站直時，腳踝到腳尖的 13%（`MID_NEAR`）起，到腳掌長度的一半（`MID_FAR`，從腳跟算起）為止，用每位教練自己的腳量。近的一端從腳踝算，所以腳跟長短不影響站多直；Luna 約在腳踝前面 2.4 公分、腳掌的 29%。安靜站著的人，重心也在腳踝前面幾公分，靠小腿後側一直出力（[Le Mouel、Brette 2017](https://pmc.ncbi.nlm.nih.gov/articles/PMC5529402)）；量到的壓力中心在腳長的 31–58%（[Fujiwara 等 2010](https://www.jstage.jst.go.jp/article/jpa2/29/6/29_6_197/_article/-char/en)，只看得到摘要）。
- **蹲下、兩腳大開時**：髖離腳踝的高度不到腿長的 82%（深蹲、三角式、戰士），重心從腳掌的 40% 起（`MID_BENT`），82% 到 88% 之間慢慢過去（`UPRIGHT`）。站直的規則不動這些動作。
- **怎麼過去**：腿從腳踝傾，把骨盆帶過去；骨盆、上身和手的角度不變，腳底平放、不滑。
- **用力的地方**：重心在腳踝後面時，是小腿前側（脛前肌）拉住她；在前面時，是小腿後側。
- **樹式**：一隻腳站的時候，重心從腳掌的 28% 起就算到位（`MID_ONE`，從腳跟算起），抬腳時慢慢過去。一條腿撐全身，再往前的話，站著那條腿的腿後肌群會用到四分之一以上的力氣。
- 腳轉向外的動作（戰士二式、三角式、星星式）照腳尖的方向算；弓箭步的重心在兩腳之間。

`tests/standing-weight.test.js` 量三位教練雙腳並排的每個停留。

## 眼鏡蛇式抬多高就算對

課文寫「腰有壓迫感就降低高度」，所以胸口離開墊子約 6 公分就算對，不叫人再抬；教練示範低的或高的時候都一樣，從 6 公分到高的那個都對；完全趴著照樣說「上半身抬高一點」。低的眼鏡蛇只離地幾英寸（[Gokhale Method](https://gokhalemethod.com/blog/70645)），下背不舒服就停在低的位置（[Healthline](https://www.healthline.com/health/fitness/backbends)、[Inside Yoga](https://insideyoga.org/blog/why-does-my-cobra-pose-cause-back-pain/)）。沒有資料給出最低要幾公分；6 公分是照「幾英寸」取的，也離趴著夠遠：相機模型會把低的胸口看高 2 到 5 度。規則在 `src/coach/watch/pose-compare.js` 的 `allowed()`，測試在 `tests/pose-comfort-low.test.js`。

## 樹式的手放哪裡就算對

先教雙手放胸前，站穩了再說「可以的話，雙手往上舉」（[YogaUOnline](https://yogauonline.com/yoga-poses/tree-pose/)：站穩後先放胸前，幾個呼吸後再試著往上舉）。教練示範哪一個都一樣：放胸前和舉高都算對、都累積停留時間。她示範放胸前時，手垂著的人聽到的是「雙手放到胸前」。高血壓的人整堂都可以留在胸前，和注意事項一致。

## 等人或瑜伽老師決定

- 眼鏡蛇式高的那個要多高：現在的高度是人選的。低的那個照參考做。
