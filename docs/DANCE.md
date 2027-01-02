# 跳舞：舞步和音樂

教練會跳十六支舞：原本六支（輕快、揮手臂、轉圈、三振、安打、全壘打），加上十支以多元舞台與古典風格為靈感、透過骨架提取與音樂性重建的新舞風：天后勁舞 `diva`、甜心舞 `sweet`、韓系花漾舞 `kpop`、酷帥街舞 `hiphop`、復古放克舞 `waack`、拉丁天后舞 `latin`、冷酷 DJ 卡點舞 `club`、敦煌飛天舞 `dunhuang`、艦長女團舞 `captain`、深情抒情舞 `lyrical`。人 2026-12-26：「各式各样的跳舞都重新弄一次吧」「从源头，整个跳舞的理论跟整个动作这些全部都要，还有音乐啊这些的全部要结合在一起」。這份寫：照什麼道理編、十六支舞各跳什麼、程式怎麼分、怎麼檢查、怎麼加新的。

舞步都是各種舞裡人人會用的基本步，自己排的，不照哪個人、哪個球隊的編舞；音樂是程式當場合成的，不是誰的歌，也沒有錄音檔。

## 一張時間表，身體和音樂都照它

`src/devices/sound-out/dance-time.js` 是唯一寫拍子的地方：每支舞多快、舞步的順序、哪一步的第幾拍有聲音。身體（`coach/roam/dance/`）和音樂（`cheer.js`）都讀它，所以手合起來的那一刻聽到拍手，最後一個和弦響的時候擺出最後的姿勢。

一支舞是：1 拍預備 → 四拍一步的舞步（兩步是舞者數的一個八拍）→ 長度需要時加 2 拍的小過門 → 3 拍結尾（擺姿勢、停住、站好）。2 到 30 秒都這樣排，拍子最多快慢 16%，讓結尾剛好落在最後；3 秒以下的短舞會再快一點。

## 照什麼道理

| 道理 | 說的是什麼 | 在程式的哪裡 | 出處 |
|---|---|---|---|
| **八拍** | 音樂四拍一小節，舞者兩小節數一個八拍；拍子中間的「and」也能踩 | `dance-time.js`；舞步的每個動作寫在第幾拍，2.5 就是第 2 拍後的 and | [Steezy：音樂性](https://www.steezy.co/posts/basics-dance-musicality) |
| **動作在拍點到** | 看得到的「到位」要落在音樂的拍點上；評分的方法也是量動作停下來的時刻離拍點多近 | 每個動作寫的是「第幾拍到」，不是「第幾拍開始」；到了停一下 | [DanceFormer（Beat Consistency Score）](https://arxiv.org/pdf/2103.10206v2) |
| **重心** | 走一步是把重心移到新的那隻腳上，另一隻腳才空得出來動 | `choreo.js` 的 `goes`：骨盆先移到要站的腳上，另一隻腳才離地；站著的腳不動 | [Wikipedia：Weight transfer](https://en.wikipedia.org/wiki/Weight_transfer_(dancing)) |
| **轉身** | 站著的腳用前腳掌跟著轉，腳跟離地一點；大腿在胯裡轉不了多遠，腳不跟就會扭到 | `choreo.js` 的 `footYaw`：腳尖和骨盆最多差 60 度（往外）、38 度（往內），超過就跟著轉；歌裡換舞步時也一樣（`dance-party.js` 的 `lerpDance`） | 以前差到 144 度，四位教練都有（#3034） |
| **胯和肩** | 站哪隻腳，胯就到哪邊；肩膀和胯反方向轉 | `moves.js` 的 `hips`、`chest` | [CSULB：Hips](https://home.csulb.edu/~kwest/wido/articles/hips.pdf) |
| **好看在軀幹** | 看的人覺得跳得好的，胯擺得大、兩腿動得不一樣、手臂稍微不對稱；脖子和軀幹動得多又有變化 | 每一步都有胯、胸、頭自己的動作；兩隻手多半做不一樣的事 | [McCarty 等 2017](https://pmc.ncbi.nlm.nih.gov/articles/PMC5299992/)、[Neave 等 2011](https://pmc.ncbi.nlm.nih.gov/articles/PMC3061152) |
| **分開動** | 爵士的基礎：頭、肩、胸、胯各自動，有切分拍 | 每個部位有自己的時間表 | [LibreTexts：Jazz technique](https://human.libretexts.org/Bookshelves/Dance/Dance_Studies%3A_Choreographing_Dance_and_Life_(Worth)/05%3A_American_Jazz_Dance/5.03%3A_Defining_Jazz_Technique) |
| **先後和餘勢** | 身體不會每個部位同時到、同時停：重的先動，末端晚到，過頭一點再回來 | 胯先、胸晚 0.05 拍、頭晚 0.1 拍；手過頭 7% 再回來（`PARTS`、`SETTLE`） | [UIC：Follow through](https://www.evl.uic.edu/ralph/508S99/follow.html) |
| **編舞的結構** | 重複讓人認得，對比讓人想看，最後回來 | 每支六種舞步，左右各來一次，排成 12 步一輪；有開頭、有結尾 | [Dance Spirit](https://dancespirit.com/how-to-structure-a-dance/)、[CODE：舞蹈的元素](https://www.code.on.ca/section/compositional-elements) |
| **恰恰** | 踩步在前半拍、胯在後半拍；數「二、三、恰恰恰」 | 轉圈的舞：慢兩步、快三步（1、2、3 and 4） | [Wikipedia：Cha-cha-cha](https://en.wikipedia.org/wiki/Cha-cha-cha_(dance)) |
| **啦啦隊的手** | 高 V、低 V、T、匕首手；手在身體稍前面、打直、一到就停 | 安打、全壘打的手（`arms.js`） | [LAUSD：Cheer／Pom](https://sites.google.com/lausd.net/dance-resource-book/dance-styles/cheer-pom) |
| **甩手和波浪** | Waacking 是手臂繞著肩膀甩過頭；手波一個關節接一個關節過去 | 揮手臂的舞 | [Steezy：Waacking](https://www.steezy.co/posts/waacking-voguing) |

## 十六支舞

| 舞 | 一分鐘幾拍 | 舞步（六種四拍，左右都跳） | 音樂 | 感覺 |
|---|---|---|---|---|
| 輕快 `happy` | 120 | 左右踏步彈指、藤蔓步拍手、扭扭、腳跟點地、走一圈、開合小跳 | 每拍大鼓、電鋼琴、跳八度的低音 | 流行、迪斯可 |
| 揮手臂 `arms` | 104 | 手波從一隻手到另一隻手、身體波浪、甩手、大風車、直角、頭上擺 | 長和弦、分散和弦、鈴聲 | 手在說話，柔和對俐落 |
| 轉圈 `spin` | 116 | 恰恰基本步、定點轉、紐約步、移動轉、繞著一腳轉、8 字胯 | 牛鈴、康加鼓、鋼琴切分 | 拉丁，每一輪都有轉圈 |
| 三振 `strikeout` | 100 | 叉腰慢踏、揮空聳肩、主審拉弓、出局的拇指、抱胸抖肩、機器人 | 低音號、木魚、搖擺拍 | 面無表情，有點好笑 |
| 安打 `hit` | 128 | 原地踏步拍手、揮棒起跑、出拳、踢腿、「安全！」、繞手 | 小號、銅管、低音號的進行曲 | 加油的隊伍 |
| 全壘打 `homerun` | 138 | 高低抖手、揮棒看球飛出去、繞壘一圈、開合跳、高踢腿、看台的波浪 | 大鼓、銅管、號角；繞壘時一聲大鈸 | 最大、最高興 |
| 天后勁舞 `diva` | 124 | 貓步伸展、Vogue 框架、低重心胯震、360 甩頭轉、胸震切分、舞台台步 | 小調電音舞曲（Am–F–Dm–E）、康加、合成鋪底與銅管 | 氣場、俐落線條與折手 |
| 甜心舞 `sweet` | 118 | 頭頂光環擺手、托腮可愛步、微蹲扭胯、點指舞、輕快小跳、原地轉圈 | 明亮大調（C–G–Am–F）、清脆鋼琴、沙鈴與鈴聲主旋律 | 甜美、彈跳與親和力 |
| 韓系花漾舞 `kpop` | 112 | 手掌開花綻放、對角點指與搭肩、花瓣臂波、皇冠框頭、深蹲下沉起跳、拂手旋轉 | 小調 Trap-Pop（Em–C–G–B）、響棒切分、低音、鋪底與撥弦 | 都會流行、柔中帶利 |
| 酷帥街舞 `hiphop` | 98 | 直角折手框架、低重心律動、深蹲起手震肩、腳跟酷帥踏步、胸廓切分、360 定格轉 | 重拍 Trap-Hop（Dm–Bb–Gm–A）、木魚、16 分鈸、電鋼琴與合成簧管 | 低重心、硬派酷帥 |
| 復古放克舞 `waack` | 126 | 對角迪斯可點指、頭頂甩手星爆、大跨步側點、放克抖肩、靈魂列車拍手、復古旋轉 | 明亮 Disco-Funk（F–Dm–Bb–C）、四拍大鼓、牛鈴、切分電琴與小號 | 復古閃耀、動感奔放 |
| 拉丁天后舞 `latin` | 106 | 寬幅海風搖擺、古巴 8 字繞胯、熱情側傾伸展、雷鬼頓沉胯、佛朗明哥絲帶手、拉丁旋轉 | Bossa-Reggaeton（Am–Dm–G–C）、康加、3-2 響棒、鋼琴與撥弦吉他 | 暖陽海風、柔韌律動 |
| 冷酷 DJ 卡點舞 `club` | 128 | 寬站重拍下沉、雙臂交替下劈、額前敬禮急停、單邊頂肩胸震、360 甩頭切拍、高舉控場 | Bass House（Fm–Db–Bbm–C）、四拍大鼓、牛鈴、低音與合成簧管 | 高冷、俐落卡點與舞台壓迫感 |
| 敦煌飛天舞 `dunhuang` | 88 | 蓮花托舉、三道彎 S 型曲線、雲手平圓橫掃、立掌佛手印、壁畫反折腕亮相、飛天旋轉 | 古風電音（Dm–Bb–C–Am）、慢板大鼓、琵琶撥弦、鈴聲與鋪底 | 空靈、雕塑感與壁畫仙氣 |
| 艦長女團舞 `captain` | 122 | 背身插腰雙踢腿、雙段搖胯步、甩髮回眸轉圈、警報背影定格轉正、艦長 360 轉身敬禮、重拍正面交錯甩手 | 女團電音（Em–C–G–B）、四拍大鼓、響棒、木魚、電鋼琴分散和弦與銅管 | 帥氣女團、背影定格與轉身氣場 |
| 深情抒情舞 `lyrical` | 96 | 船頭雙臂展翅迎風、深情撫胸詠唱、海風流袖滑步、仰望星海展臂、慢板浪漫華爾滋轉、甲板晚風微步 | 抒情管弦民謠（E–B–A–B）、柔和鼓組、豎琴分散和弦、鋼琴與長笛鈴音 | 浪漫、史詩深情與迎風舒展 |

三位教練各有自己的樣子（`choreo.js` 的 `MANNERS`、`moves.js` 的 `@orange`、`@man`）：Luna 照舞步跳；阿中胯小、肩膀大，安打和全壘打最後秀二頭肌；阿橘走路左右搖，另有轉過去搖屁股、貓掌打蒼蠅、企鵝走路，結尾是兩隻手掌貼著臉（人 2026-12-26：搞笑的可愛風）。人自己的 GLB 照 Luna 跳。

**鏡頭**：在她正前方，照螢幕的形狀退到兩手打開、舉高都看得到；直拿的手機上她至少佔畫面一半高，和表演一樣（`devices/stage-camera/director.js` 的 `danceShot`）。

**怎麼叫她跳**：說「跳舞」、完整舞名（「天后勁舞」），或「跳」「舞」加上舞風（「跳個拉丁」）。只有舞風的詞不算：「花開花了」「我想學拉丁文」是聊天，交給 AI 回答（`coach-tools.js` 的 `parseMovement`）。

**脖子**：轉圈時頭留在正面，到脖子的極限（`choreo.js` 的 `NECK`）就跟著轉過去，沒有折角。頭和胸口最多差 75 度；三支棒球應援的揮棒動作自己轉得比較多，最多 88 度（`tests/dance.test.js`）。

## 程式怎麼分

| 檔案 | 做什麼 |
|---|---|
| `src/devices/sound-out/dance-time.js` | 時間表：速度、順序、哪一拍有聲音。只有數字 |
| `src/devices/sound-out/cheer.js` | 照時間表寫出每支舞的音符，當場合成 |
| `src/coach/roam/dance/moves.js` | 舞步：第幾拍哪隻腳踩哪裡，手、胯、胸、頭、肩到哪裡 |
| `src/coach/roam/dance/arms.js` | 手臂的姿勢，有名字 |
| `src/coach/roam/dance/choreo.js` | 編舞：這一刻每個部位在哪（`danceAt(style, seconds, t, coach)`） |
| `src/coach/lesson/dance-pose.js` | 把那一刻擺到她的骨架上：腳踩在地上不動，膝蓋、骨盆照腳算；手臂照方向，手指照名字 |
| `src/coach/roam/play-motion.js` | 什麼時候跳、跳多久、中途叫停時 0.35 秒回到站姿 |

教練的 GLB 不用改，每一位用同一套舞步。

## 裙子

身體是一個接一個的：**腿、腰、裙子、裙邊**。不管擺什麼姿勢，相接的兩邊都要對得上（人 2027-01-01：「第一个是这个关系式是要对的嘛，腿跟腰，然后腰跟裙子，然后裙子跟裙边」「一个连一个」「裙子就是在腿的外面啊」）。

- **頭大手短的教練**：手放頭邊、插腰、舉高，照每位教練自己的頭和腰量（`dance-pose.js` 的 `HEAD`、`clearHead`）：上臂先往外讓開，前臂照樣往上；往外張的耳朵和長髮不算頭；手不擋住眼睛；往下放的手不用讓（#3033）。
- **腰和裙子**：裙子整圈掛在腰上，不跟著哪一條大腿轉。轉身時腳還踩著、大腿轉得比腰多，以前裙子前面就被帶走，白邊缺一塊（#3033）。
- **腿和裙子**：腿抬起來、跨開，只把裙子往外推，不會穿出來。
- **裙子和裙邊**：裙布、圍裙、蕾絲在同一個位置就跟同一片，不會分開。

做法在 `src/coach/lesson/skirt.js`。模型裡有名字以 `Skirt` 開頭的骨頭、裙布和蕾絲的點綁在上面，App 就知道那是裙子；之後有裙子的教練照這樣做，就自己有。

## 怎麼檢查

- `tests/dance.test.js`：任何長度都從站好開始、站好結束；沒有一格跳太遠；腳離地時重心不在那隻腳上；身體在拍點到位；有聲音的那一拍手剛好到；六支都不一樣；直拿的手機上手和腳都在畫面裡。
- `tests/dance-luna.test.js`、`dance-man.test.js`、`dance-orange.test.js`：真的模型、真的骨架跳完每一步，站著的腳不滑、腳底不穿過地面、拍手時兩手真的合上、關節不翻。
- `tests/dance-hips.test.js`：每支舞、每位教練，還有歌裡從一支舞換到另一支，腳都跟得上胯，大腿不會扭過頭。
- `tests/dance-key-poses.test.js`：四位教練、十二支舞的每個定點：插腰的手在腰上、拍手兩手合上、舉高的手真的在上面、托腮的手在臉邊。
- `tests/skirt.test.js`：有裙子的教練，每支舞和每一課停住的姿勢：裙襬整圈都在、沒有折進去，布不在腿裡面，蕾絲沒有離開裙襬。量法在 `tests/helpers/skirt-check.js`；新的有裙子的教練加進 `COACHES` 那一行。
- `npm run build && node scripts/dance-sheet.mjs`：每一拍一張圖，六支舞、三位教練；`VIDEO=1` 錄成有音樂的影片。改了舞步，畫出來一張一張看（[RULES.md](RULES.md)「工作方式」第 19 條）。

## 從本地影片提取 3D 骨架參考

`scripts/extract-dance-pose.py` 可從本地影片檔（如 MP4）透過 MediaPipe 3D Pose 提取舞者骨架，自動轉成 `arms.js` 用的胸口局部向量 `[out, up, forward]`（`upper` / `fore`）、骨盆／胸口／頭角與腳距，並用最遠點採樣挑出 8 個代表性姿勢存成 `*_poses.json` 與 `*_skeleton.jpg` 骨架疊圖：

```bash
python3 scripts/extract-dance-pose.py --video dance.mp4 --start 10 --end 45 --out test-results/extracted/demo
```

## 原創人聲舞曲與 3D MV 製作

要替舞步創作原創帶人聲演唱的中英文舞曲、量測精準 BPM／字幕對時、驅動 Luna／大肥魚唱歌對嘴、接單客製舞曲並輸出 1080×1920 3D 夜總會 MV（含 8 首成品索引與完整參數），見 [DANCE_MV.md](DANCE_MV.md)（工具：`scripts/measure-song-beat.py`、`scripts/render-dance-mv.mjs`、`scripts/nightclub-job.mjs`）。

## 加一種舞步

1. `moves.js` 在那支舞裡寫四拍：`steps`（第幾拍、哪隻腳、踩在哪）、`arms`、`hips`、`chest`、`head`；結束時面向和開始一樣。
2. 有聲音的拍寫進 `dance-time.js` 的 `HITS`，把名字放進 `TEMPOS` 的 `moves`；加 `~` 是左右相反。
3. 跑上面兩種檢查。
