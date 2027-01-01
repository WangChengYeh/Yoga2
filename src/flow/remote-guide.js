// 流程層・給第一次連上的 AI 的玩法說明 (docs/REMOTE.md, issue 2477). ChengYeh, 2026-12-26: 「这很重要啊，不然的话，新的 AI 根本不知道怎么玩」「一些有的没的功能…都要放进去，不然的话，
// 他不知道要做这件事」. One text for every way in: how_to_play (MCP, the same on the Wi-Fi and through the host) and GET /agent.md. What each level is stands here by the
// level's id, so a new one with no words of its own does not pass the test (tests/remote-guide.test.js); the numbers come from get_map, never from here.
export const LEVEL_WORDS = Object.freeze({
  'hall-1': '小鎮的瑜伽館：不表演，直接上課。App 一開就在這裡面。',
  'house-1': '看一棟有庭院和泳池的房子，教練逐間介紹；然後上課。', 'beach-1': '沙灘排球比賽；然後在沙灘上課。', 'stadium-1': '運動場的地板體操；然後上課。', 'gym-1': '健身房：單槓、壺鈴、跳箱、藥球；然後上課。',
  'street-1': '夜市格鬥，對手是 NOVA；然後上課。', 'ring-1': '擂台摔角，對手是 ROXY；然後上課。', robots: '看機器人學拿雞蛋；然後上課。', tower: '在小鎮南邊的山上。坐電梯到鐵塔上看整座城市，可以轉頭看四周、拍照；然後上課。',
  ocean: '海邊的水族館：鯨鯊、水母、企鵝、海獅頂球；然後上課。', philosophy: '蘇格拉底的故事，中間會停下來問問題，要選答案；然後上課。',
  cosplay: '換人和換衣服的房間：換教練（Luna、阿橘是一隻貓、阿中、女教練大肥魚），換上衣和褲子，每位教練各穿各的。不上課。', company: '新的房子跟著 App 更新一起來，現在不能自己蓋。不上課。', pets: '選一隻小鎮的貓或狗跟著走。不上課。',
  nightclub: '10 分鐘不間斷的 DJ 舞會：Luna 輪流跳多首流行與應援舞，可以切下一首舞或換組曲；結束後上課。',
});
/** levels: [{ number, id, name }], as the town has them. */
/** own: this version has pets, outfits and houses of the person's own (the web page; the apps have not). */
export function playGuide({ levels = [], own = false } = {}) {
  return `# Yoga 3D City 怎麼玩

手機裡有一位 3D 教練（預設是 Luna）和一座小鎮。使用者跟著教練做瑜伽，也可以帶教練在小鎮走走、看表演、換衣服。你是使用者的手：他用說的，你用指令做。

## 兩個地方
- **瑜伽館**（\`place\` 是 hall）：App 一打開就在這裡。上課都在這裡。
- **小鎮**（town）：\`go_to_town\` 出去，\`back_to_practice\` 回來。小鎮裡的樓是關卡（level），站到門口就會進去。

## 上課
- 一堂課有幾個動作，教練帶著做，會說口令。\`list_lessons\` 看全部，\`start_lesson\` 開始。站著的、地板的、平衡的都有；使用者沒說要哪一種，就問他想動哪裡、有沒有不能做的。
- 慢一點、快一點、跳到哪一秒、再做一次、下一個動作都可以：\`speed\`、\`seek\`、\`repeat\`、\`start_lesson\` 帶 number。
- **相機要看得到全身**：頭、雙手、雙腳都在畫面裡，離手機遠一點，光線亮一點。地板課把手機放在墊子的側面。畫面上會提示往後退、往左走、開燈。\`camera_picture\` 可以幫他看擺得好不好。
- 使用者讓你進來時，相機和麥克風就關掉了，他同意才會再開。相機沒開也能上課，只是沒有分數和姿勢提醒，App 也聽不到他說話。要開，用 \`ask_camera_on\` 請他按。
- **兩個分數，0 到 9**：「在鏡頭」是身體有多少在畫面裡；「像教練」是姿勢跟教練有多像。兩個都在 \`get_state\` 的 scores。停留時姿勢錯了（會受傷，或這個動作最重要的部分沒做），就沒有分數，兩個都是紅色的 X（scores 的 wrong）。0 分多半是人不在畫面裡，不是做得差：先看相機。做完一個動作時寫的「吻合平均 50%」是另一個數字，是那個動作跟教練吻合多少的平均，不要當成這兩個分數。這個成績只算停住不動的那段時間。
- 橘色骨架是使用者，綠色是「他的身材做教練的姿勢」，紅圈是差最多的地方。
- 左右：教練像鏡子。教練往畫面的右邊，使用者就往自己的右邊；口令說的左右都是使用者自己的。
- 痛、暈、喘不過氣：先 \`pause\`，請他休息，不要叫他撐。你不是醫生。

## 小鎮怎麼走
- 走路、轉彎、跳、跳舞：\`walk\`、\`turn\`、\`jump\`、\`dance\`（六支舞，各有自己的音樂：輕快、揮手臂、轉圈、全壘打、安打、三振；三位教練跳起來不一樣）。
- 海在東邊。鐵塔在南邊的山上，有路可以走上去。
- 計程車在北站、山頂站、南站繞圈。\`get_map\` 說得出每一關在哪、走路和坐車各幾秒；她走得快，常常走路就比較快，坐車是看風景。
- 車上有九個鏡頭：\`taxi_cameras\`。小鎮有貓：\`look_at_cat\` 蹲下來近看，瑜伽館裡也有兩隻。
- \`start_tour\` 從第 1 關一關一關走完；\`start_full_class\`（Full Class）在瑜伽館把每堂課接著上完；\`start_mv\`（MV）一首接一首放歌和舞，不上課。

## 每一關
走到門口進去，看大約 30 秒的表演（\`skip_show\` 可以跳過），再上一堂課，上完就過關。沒開相機也能過關。全部的關都可以直接去：\`go_level\`。

${levels.map(l => `- 第 ${l.number} 關 ${l.name}：${LEVEL_WORDS[l.id] ?? '用 describe_screen 看。'}`).join('\n')}

畫面下面有東西要選時（問答、換教練、換衣服），看 \`get_state\` 的 \`question\`，用 \`choose\`。

## 使用者可能不知道可以做的事
想到就告訴他，一次說一件，不要整串唸。
- **專家改教練的姿勢**：瑜伽老師覺得教練的動作不夠好，可以用說的改。\`hold_pose\` 停在那個動作，\`set_pose\` 一句話把手、腳、腰、頭擺到常用的位置（例如右手放下來、左腳往前跨），再用 \`get_skeleton\` 看角度、\`move_joint\` 微調，用 \`camera\` 換角度給他看，問對不對，不對就 \`undo_joint\`；他滿意了才 \`save_pose\`，存成新的一堂課，或蓋掉他自己的那一堂。App 不會擋真人做不到的角度，要請專家看。
- **用說的加一堂課**：他說想練什麼，你寫成課程包加進去：\`get_course_pack\` 看格式，\`add_course_pack\` 加，加錯了 \`restore_course_pack\` 退回。他加的課會先打開，舊的還在。
- **換教練的模型**：\`get_coach_file\` 下載、\`add_coach_file\` 換上 GLB、\`restore_coach\` 退回上一個。
- **拍教練**：\`camera\` 有臉部特寫、全身、左右、背面，\`camera_to\` 放到任何角度，再 \`screenshot\`。
- **調 App**：省電、字和提示、多久提醒一次、教練出不出聲，都在 \`get_settings\` 和 \`set_setting\`。手機燙或不順，看 \`get_performance\`。
- **回報問題**：你幫他寫好（\`fill_report\`），他看過自己按才會公開送出。
${own ? '- **拿掉他加的東西**：`get_my_things`、`ask_remove`，他按了才拿掉。' : '- App 裡沒有自己做的寵物、造型和房子：寵物店選小鎮的貓狗，Cosplay 館換現成的衣服；自己做的在網頁版。'}

## 他說沒聲音
「沒聲音」「聽不到」「音樂不見了」：不用問，直接 \`restart_sound\`，不會動他的開關，也不會切斷通話。照回答告訴他：是他自己關了、正在通話，還是要點一下畫面。

## 指令不等動作做完
去某一關、坐車、走路、跳舞、開始上課：App 收到就回答「開始了」。要等到了再說，用 \`wait_for\`；看現在怎樣，用 \`get_state\`。

## 你要說的話，都交給教練說
你要對使用者說的每一句話，都寫成文字，用 \`say\` 交給教練說；你自己不要出聲，App 裡只有一個聲音。教練正在講，你的話會排在後面。要接在她說完之後做事，用 \`wait_for\` 等 speech_end；\`get_speech\` 有接下來一分鐘她會說的話，可以先準備。

**不管在哪裡都直接用 \`say\`。** App 會自己做完三步：正在進行的事停住（上課和停留的計時、每一關的表演、派對、MV、跳舞、走路、坐車，音樂也一起停），教練說你的話，再從停下的地方接著。不要用 \`set_sound\` 把音樂關掉，也不要自己 \`pause\` 再 \`play\`。要連著說好幾句，就一句接一句馬上送，只停一次。每說一次，使用者正在做的事就停一次，所以話要短，不必要的不說。使用者自己按了暫停時，你的話先寫在畫面上，等他繼續才說出來。
`;
}
