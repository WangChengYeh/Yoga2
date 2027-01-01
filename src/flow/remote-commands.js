// 流程層・讓 AI 操作 (docs/REMOTE.md, issue 2271): what a connected AI can do, one list for REST, MCP and the guide (remote-http.js).
// Every command goes the way its button or its spoken word goes; the town's and the levels' are the coach's own tools (coach/talk/coach-tools.js).
// The person agreed that everything goes to the AI that is connected, the camera's picture too (devices/platform/ai-consent.js). Not here, on purpose:
// turning the camera on and taking away what is theirs (asked for; the person's own press does it: remote-things.js), the press on 回報問題 (it uploads publicly; fill_report writes its line), anything that deletes or uploads the person's things, keys and
// passwords, the server's own switch.
import { tr, trAll, trLines } from '../devices/language/index.js?v=0.21.23';
import { playGuide } from './remote-guide.js?v=0.21.23';
import { ENDS, MOST_SECONDS } from './remote-talk.js?v=0.21.23';
import { THING_KINDS } from './remote-things.js?v=0.21.23';
import { COACH_TOOLS, LEVEL_TOOLS, describeTool, parseShowPhrase } from '../coach/talk/coach-tools.js?v=0.21.23';
import { FORGOTTEN, SETTINGS } from './remote-menu.js?v=0.21.23';
import { PACK_MAX_BYTES } from '../courses/pack.js?v=0.21.23';
import { PART } from './remote-packs.js?v=0.21.23';
import { PIECE, PARTS } from './remote-coach.js?v=0.21.23';
import { ALL_PLACES, PLACED_PARTS } from '../coach/lesson/pose-places.js?v=0.21.23';
import { JOINTS, TOWARD } from '../coach/lesson/adjust.js?v=0.21.23';
import { SPEEDS } from '../coach/lesson/course.js?v=0.21.23';

const none = { type: 'object', properties: {}, additionalProperties: false };
const takes = (properties, required = Object.keys(properties)) => ({ type: 'object', properties, required, additionalProperties: false });
export const SAY_MOST = 200; // characters she is given to say at once
// The camera's words, as devices/stage-camera hold() takes them; reset and overview are done otherwise.
const CAMERA = { closeup: { name: 'closeup' }, whole: { name: 'whole' }, front: { name: 'front' }, left: { name: 'left' }, right: { name: 'right' }, back: { name: 'back' }, closer: { closer: 1 / .7 }, farther: { closer: .7 }, higher: { upBy: 15 }, lower: { upBy: -15 }, turn_left: { turnBy: 30 }, turn_right: { turnBy: -30 }, reset: null, overview: null };
const MOST_STEPS = 10, MOST_WAIT = 15; // seconds in all: the line to the cloud waits no longer for an answer
const GROUPS = [
  ['先讀這個', [
    ['how_to_play', '第一次連上先讀一次：這個 App 怎麼玩。兩個地方、上課和分數、相機怎麼擺、小鎮和計程車、每一關有什麼，還有使用者可能不知道可以做的事（例如專家用說的改教練的姿勢、用說的加一堂課）。', none],
  ]],
  ['一次做完', [
    ['do_steps', `一次送好幾步，照順序做，少來回幾次；一步沒成就停在那裡，回答每一步的結果。換課程會重新載入頁面，也停在那一步，後面的過幾秒再送。最多 ${MOST_STEPS} 步。每一步是 {"name":"指令","args":{…},"wait":秒}：args 沒有就不寫；wait 是做完等幾秒再做下一步（例如等她轉過去再拍照），全部加起來最多 ${MOST_WAIT} 秒。name 可以是 list_commands 裡的任何一個，你自己的工具清單裡沒有的也行。`, takes({ steps: { type: 'array', minItems: 1, maxItems: MOST_STEPS, items: { type: 'object', properties: { name: { type: 'string' }, args: { type: 'object' }, wait: { type: 'number', minimum: 0, maximum: MOST_WAIT } }, required: ['name'] } } })],
    ['list_commands', 'App 現在有哪些指令、各要什麼參數。App 更新後你的工具清單可能還是舊的：使用者要的事清單裡沒有，先看這裡，再用 do_steps 叫它。name：只看這一個的參數；不寫就是全部的名稱和說明。', takes({ name: { type: 'string', maxLength: 40 } }, [])],
  ]],
  ['看現在', [
    ['get_state', '現在在哪裡、上課進度、速度、選單開著沒、教練有沒有在講話，還有左上角的兩個分數（scores：在鏡頭、像教練，都是 0 到 9；沒有就是現在沒有在量）。', none],
    ['is_speaking', '教練現在有沒有在講話（speaking），或有話排著要講（waiting）。要接在她說完之後做事，可以先問。', none],
    ['get_speech', '教練正在說的那一句、排著等說的、接下來一分鐘預計要說的（課程的口令、表演的台詞、計程車到站），各還有幾秒，和剛說過的幾句。要先準備下一步、或要避開她說話，看這個。aloud 是 false 就是沒出聲，字還是會在畫面上。', none],
    ['wait_event', `停著等使用者對你說話。他一開口，App 就把正在進行的事全部停住；說完，這裡馬上回答，你用 say 簡短回答，教練說完就從停住的地方接著，你再叫一次 wait_event。不用帶任何參數。回答：ask 是等你回答的話；events 是上次叫到這次之間發生的每一件事，一件一行，前面是幾點幾分幾秒（換歌、換畫面、換動作、教練說的話、App 自己做掉的口令）；more 是還剩幾件，再叫一次就接著給；lost 是有東西不在了。沒有 ask，就是等了 ${MOST_SECONDS} 秒沒有人對你說話：馬上再叫一次。kinds：還想等別的事才寫，可以寫好幾個：${Object.entries(ENDS).map(([k, v]) => `${k} ${v}`).join('、')}；發生了回答裡有 happened。cursor：上一次的回答沒有收到時，帶更早那次回答的 cursor，就從那裡重新給。seconds：最多等幾秒，不寫就是 ${MOST_SECONDS}。`, takes({ kinds: { type: 'array', minItems: 1, maxItems: Object.keys(ENDS).length, items: { type: 'string', enum: Object.keys(ENDS) } }, cursor: { type: 'string', minLength: 1, maxLength: 40 }, seconds: { type: 'number', minimum: 1, maximum: MOST_SECONDS } }, [])],
    ['list_lessons', '全部課程和每個動作（start_lesson 用的 course 和 number）。', none],
    ['list_levels', '小鎮的關卡：號碼、名稱、過了沒（go_level 用的 number）。要去遠的地方，先用 get_map 看怎麼去最快。', none],
    ['get_map', '整張小鎮的地圖：每一關和計程車北站、南站、山頂站在哪裡，從教練現在的地方走路和坐計程車各要幾秒、哪個快。使用者說要去哪裡時先看這個。', none],
    ['describe_screen', '現在畫面的文字說明：在哪裡、教練在中間還是旁邊、面向哪裡、左邊右邊各有什麼、下面在問什麼。左右是看手機的人的左右。things 有每樣東西的位置：x、y 從 -1 到 1，high 是佔畫面多高。被擋住的東西也可能列出來；要確定就用 screenshot。', none],
    ['screenshot', '拍一張現在的 3D 畫面（JPEG）：教練和場景，不是使用者。', none],
    ['camera_picture', '拍一張現在相機看到的（JPEG）：使用者本人，沒有鏡射。相機沒開就回答沒開，不會給舊的。', none],
    ['get_pose', '使用者現在的姿勢：關節位置、在鏡頭和像教練的分數、提醒的話；還有教練現在的關節。', none],
    ['get_talk', '說過的話：使用者說的（App 辨識出來的字）和教練說的。since：只要這個時間之後的（上次回答裡的 at），不寫是全部。', takes({ since: { type: 'number', minimum: 0, maximum: 1e15 } }, [])],
    ['get_context', '一次給齊：這堂課每個動作的步驟、口令、要點、注意事項和檢查標準，現在的姿勢，這堂課到現在的姿勢紀錄，說過的話，設定和裝置，App 自己的 AI。開始時拿一次，之後用 since 只拿新的。內容長會分頁：回答裡有 next，就用 next 再要下一頁。', takes({ since: { type: 'number', minimum: 0, maximum: 1e15 }, next: { type: 'string', maxLength: 40 } }, [])],
  ]],
  ['說話', [
    ['say', `讓教練說一句話，也寫在畫面上。你要對使用者說的話一律把文字送到這裡，你自己不要出聲：只有一個聲音。說話時 App 會自己停住正在進行的事（上課、表演、MV、跳舞、走路），教練說完再從原處接著，不用關音樂，也不用先暫停。最多 ${SAY_MOST} 個字；她正在講就排在後面。`, takes({ text: { type: 'string', minLength: 1, maxLength: SAY_MOST } })],
    ['be_quiet', '讓教練馬上不要講了，排著的話也不講。', none],
  ]],
  ['聲音、麥克風、相機和 App 自己的 AI', [
    ['set_sound', 'App 的聲音開或關，兩種分開：coach 教練說話，music 音樂和音效；all 兩種一起。關掉教練說話時，say 只寫在畫面上。不要為了讓教練說話去關音樂：say 會自己處理。App 的聲音會和別的 App 一起出來，不會切斷通話。現在開著沒，看 get_state 的 sound。連線結束會還原。', takes({ part: { type: 'string', enum: ['coach', 'music', 'all'] }, on: { type: 'boolean' } })],
    ['restart_sound', '使用者說「沒聲音」「聽不到」「音樂不見了」時，可以主動用：重新啟動音樂和教練的聲音。不動使用者的開關，不切斷通話。回答會說清楚：正在播、現在沒有要放的音樂、使用者自己關了、別的 App 在通話，或要請使用者點一下畫面。', none],
    ['set_microphone', 'App 的麥克風。使用者讓你進來時，App 的麥克風和相機就關掉了。關（on: false）馬上關；開（on: true）只能請：教練請使用者自己按麥克風圖、再按「同意」，不會跳出視窗，你不能代按；看 get_state 的 microphone_on。相機不用開：看得到使用者的嘴巴時，由嘴巴決定聽不聽；看不到（相機關著、臉不在畫面裡）就只靠麥克風。這是上瑜伽課時的麥克風（一直開著聽）。課以外的地方（小鎮、計程車、表演、夜總會、MV）看得到他的嘴巴就直接說；看不到就關著，他按一下畫面中間下方的麥克風說一句，講完自己關，按著不放就一直聽；你開不了那個。別的 App 正在通話時開不了：通話優先。', takes({ on: { type: 'boolean' } })],
    ['set_local_ai', 'App 自己的 AI（在手機上跑的小模型）開或關。你在當教練的助手時可以關掉，讓手機涼一點、只有你回答。連線結束會還原。', takes({ on: { type: 'boolean' } })],
    ['camera_off', '關掉相機。', none],
    ['ask_camera_on', '請使用者打開相機（他讓你進來時就關掉了）：教練請他自己按相機圖、再按「同意」，不會跳出視窗。你不能代按；看 get_state 的 camera_on。', none],
  ]],
  ['上課', [
    ['start_lesson', '回瑜伽館開始一堂課。course：課程的 id，不寫是現在這一堂；number：從第幾個動作開始，不寫是第 1 個。換到別的課程時頁面會重新載入，約 5 到 20 秒後 get_state 才有回答。', takes({ course: { type: 'string' }, number: { type: 'integer', minimum: 1, maximum: 99 } }, [])],
    ['play', '繼續上課或繼續表演。', none], ['pause', '暫停上課或暫停表演。', none],
    ['repeat', '現在這個動作再做一次。', none], ['restart', '這堂課從頭開始。', none],
    ['seek', '跳到這堂課的第幾秒（get_state 的 lesson.seconds）。', takes({ seconds: { type: 'number', minimum: 0, maximum: 36000 } })],
    ['speed', '上課的速度，只有這四種。', takes({ rate: { type: 'number', enum: [...SPEEDS] } })],
  ]],
  ['選單和畫面', [
    ['open_menu', '打開選單（教練會停下來等）。', none], ['close_menu', '關上選單。', none],
    ['start_tour', 'Tour：從第 1 關開始，有課的關各走一次（Cosplay 館這種沒有課的不去）。', none], ['stop_tour', '停止 Tour。', none],
    ['start_full_class', 'Full Class：在瑜伽館一堂接一堂上完每堂課（選單裡的同一個名字；以前叫 Yoga）。', none], ['stop_full_class', '停止 Full Class。', none],
    ['start_mv', 'MV：夜總會的歌一首接一首，只有歌、舞、運鏡和歌詞，不上課（選單裡的同一個名字）。換歌用 choose：1 下一首，2 上一首。放的時候要對使用者說話，直接用 say：MV 會自己停住，教練說完再接著放。', none], ['stop_mv', '停止 MV，回到小鎮。', none],
    ['get_settings', '選單裡全部的設定：名稱、現在的值、可以選哪些、是什麼。', none],
    ['set_setting', '改一個設定，跟使用者自己改一樣；會不會記住，看 get_settings 的 remembered（false：換課程或重新打開 App 就回到原來的）。name 和 value 用 get_settings 裡的；開關是 on、off。', takes({ name: { type: 'string', enum: Object.keys(SETTINGS) }, value: { type: 'string', minLength: 1, maxLength: 20 } })],
    ['get_performance', '效能：3D、相機、辨識姿勢每秒幾次，App 用掉的 CPU 和 GPU 時間（估算），顯示卡記憶體，手機多熱，錯誤紀錄。拿不到的會寫 null 和原因，不會猜。', none],
    ['fill_report', '幫使用者把「回報問題」填好：選單會打開，note 是發生什麼事（一行，會變成公開 issue 的標題，不要寫個人資料）。不會送出：請使用者看過，自己按「回報問題」，才會連同日誌和螢幕照公開上傳到 GitHub。', takes({ note: { type: 'string', minLength: 1, maxLength: 80 } })],
    ['get_report', '「回報問題」現在填的那一行、是不是正在傳送、畫面上寫的結果。', none],
    ['performance_mark', '效能監測：baseline 把現在記成基準，reset 清掉統計重新算。', takes({ action: { type: 'string', enum: ['baseline', 'reset'] } })],
  ]],
  ['拍教練的鏡頭', [
    ['camera', '拍教練的鏡頭（不是使用者的相機），上課、每一關的表演、小鎮都能用，會跟著她走：closeup 臉部特寫（和眼睛一樣高）、whole 全身、front 正面、left 她的左邊、right 她的右邊、back 背面、closer 拉近、farther 拉遠、higher 升高、lower 降低、turn_left 往她的左邊轉 30 度、turn_right 往她的右邊轉 30 度、reset 還原成 App 自己的鏡頭、overview 俯瞰整個小鎮（只在小鎮）。現在的角度和距離在 get_state 的 view。換地方會自動還原。', takes({ action: { type: 'string', enum: Object.keys(CAMERA) } })],
    ['camera_to', '把鏡頭放到指定的位置，沒寫的不變。turn：繞著她的角度，0 正面、90 她的左邊、180 背面、-90 她的右邊；up：比她的眼睛高幾度，0 平視，負的是從下往上拍；distance：離她的眼睛幾公尺。碰到牆或地面會停在前面。', takes({ turn: { type: 'number', minimum: -180, maximum: 180 }, up: { type: 'number', minimum: -80, maximum: 89 }, distance: { type: 'number', minimum: .3, maximum: 400 } }, [])],
  ]],
  ['只有使用者能按的：你準備，他確認', [
    ['get_answer', '你上次請使用者確認的事（ask_remove）怎麼了。state：waiting 還在等、yes 按了、no 不要、gone 連線斷過、failed 按了但沒做成；says 是結果。', none],
    ['get_my_things', '使用者自己加的東西：寵物（pet）、造型（outfit）、房子（building），各自從 1 編號，有名字。', none],
    ['ask_remove', '請使用者拿掉一個自己加的東西：手機上寫清楚是哪一個、會怎樣，使用者按了才拿掉。kind 和 number 用 get_my_things 的。你不能代按；結果用 get_answer 看。', takes({ kind: { type: 'string', enum: THING_KINDS }, number: { type: 'integer', minimum: 1, maximum: 999 } })],
  ]],
  ['小鎮裡的貓、畫面上的選擇', [
    ['look_at_cat', '近看一隻貓，或跟著她的寵物：教練蹲下來，從她的眼睛看出去。number：第幾隻，1 是最近的（get_state 的 cats：kind 是貓 cat 或狗 dog，hers 是跟著她的那隻）；遠的她會先走過去。', takes({ number: { type: 'integer', minimum: 1, maximum: 99 } })],
    ['taxi_cameras', '計程車的九個車上鏡頭，在畫面中間分九格，跟使用者點那台車一樣：on 打開或關掉。看她坐的那一台，沒坐車就看第一台；打開後用 screenshot 看得到。', takes({ on: { type: 'boolean' } })],
    ['leave_cat', '不看貓了，鏡頭回到原來的地方。', none],
    ['choose', '按畫面上的一個選項（哲學課堂、看房這類問答，和房間裡的選擇）。number 用 get_state 的 question.options；標了 person_only 的只有使用者自己能按。', takes({ number: { type: 'integer', minimum: 1, maximum: 99 } })],
  ]],
  ['教練的骨架：讀、動、存成課', [
    ['get_skeleton', '教練現在整副骨架。joints 每個關節：at 位置，公分 [她的左邊, 高度, 她的前面]，從墊子上她髖部正下方算；up 這一段比水平高幾度、toward 朝哪（0 她的正前方、90 她的左邊）；bend 和前一段夾幾度（0 是直的）。measures 是整體的量法：膝蓋彎幾度、上身前傾幾度等。', none],
    ['hold_pose', '讓教練停在現在這堂課的一個姿勢上不動，才好一點一點改。number：第幾個動作，不寫是現在這個；seconds：這個動作的第幾秒，不寫就停在它停留的中間。', takes({ number: { type: 'integer', minimum: 1, maximum: 99 }, seconds: { type: 'number', minimum: 0, maximum: 3600 } }, [])],
    ['set_pose', `一句話把教練的手、腳、腰或頭擺到常用的位置，相關的關節一起到自然的角度，腳照樣踩在墊子上；要先停著（hold_pose）。part 的左右是教練自己的左右；使用者說的是畫面上的左右，就加 sides: screen。to：手 up 往上舉直、side 平舉、front 往前伸、hip 叉腰、down 放下來；腳 lift 抬起來、step_forward 往前跨、step_back 往後跨、apart 打開、bend 膝蓋彎、straight 站直；腰 bend_forward 往前彎、lean_back 往後仰、side_left／side_right 側彎、turn_left／turn_right 轉、straight 打直；頭 up 抬頭、down 低頭、turn_left／turn_right 轉、tilt_left／tilt_right 側、straight 回正。做完用 screenshot 看，再用 move_joint 微調；undo_joint 退一步就是退掉這整個動作。`, takes({ part: { type: 'string', enum: [...PLACED_PARTS] }, to: { type: 'string', enum: [...ALL_PLACES] }, sides: { type: 'string', enum: ['coach', 'screen'] } }, ['part', 'to'])],
    ['move_joint', `動教練的一個關節，馬上看得到；要先停著（hold_pose）。toward：這一段的末端往哪邊去，left、right 是她自己的左右，turn_left、turn_right 是繞著自己轉；手指用 curl、open。degrees：幾度。一步一步疊上去，做錯用 undo_joint。trunk 是整個上身連骨盆（腿不動），waist、chest 只彎背。每動一次都用 screenshot 或 get_skeleton 看，教練不會自己擋下做不到的姿勢。`, takes({ joint: { type: 'string', enum: [...JOINTS] }, toward: { type: 'string', enum: [...TOWARD] }, degrees: { type: 'number', minimum: .5, maximum: 180 } })],
    ['undo_joint', '退掉最後幾步 move_joint 或 set_pose（一個 set_pose 算一步）。steps：幾步，不寫是一步；要全部退掉寫 40。', takes({ steps: { type: 'integer', minimum: 1, maximum: 40 } }, [])],
    ['save_pose', '姿勢滿意了，存成課程。mode：new 存成新的一堂課（舊的留著），要寫 name（課程名稱，20 字內）和 pack（新的 id：小寫英文、數字、-）；replace 換掉原來那一堂（舊的可以用 restore_course_pack 退回去）。同一個動作裡一樣的姿勢會一起改。加好後頁面重新載入。', takes({ mode: { type: 'string', enum: ['new', 'replace'] }, name: { type: 'string', maxLength: 20 }, pack: { type: 'string', maxLength: 40 } }, ['mode'])],
  ]],
  ['課程包：下載、改、加進來', [
    ['get_course_pack', '下載課程包。不寫 pack：給全部課程包的清單和格式說明，先讀這個。寫 pack（清單裡的 id）：那一包的全部內容，改好用 add_course_pack 送回來。內容長會分頁：回答有 next，就用同一個 pack 和 next 再要。', takes({ pack: { type: 'string', maxLength: 40 }, next: { type: 'integer', minimum: 0, maximum: 1e6 } }, [])],
    ['add_course_pack', `把課程包加進來，只存在這支手機上。pack：整包 JSON 文字，最多 ${PACK_MAX_BYTES / 1024} KB；一次最多 ${PART} 個字，太長就分幾次送，part 從 1 開始、of 是總共幾次，最後一次送到才檢查。沒過會說哪裡錯，改好再送。同一個 id 會取代舊的（舊的留著，可以用 restore_course_pack 退回去）；要兩堂都留著，就換一個 id 和課程名稱。加好後頁面重新載入，約 5 到 20 秒，再用 start_lesson 上新課。`, takes({ pack: { type: 'string', minLength: 1, maxLength: PART }, part: { type: 'integer', minimum: 1, maximum: 50 }, of: { type: 'integer', minimum: 1, maximum: 50 } }, ['pack'])],
    ['restore_course_pack', '課程包退回上一版；沒有上一版而是內建的，就還原成內建的。再退一次會回到現在這版。', takes({ pack: { type: 'string', maxLength: 40 } })],
  ]],
  ['教練的模型（GLB）：下載、換上、退回', [
    ['get_coach_file', `下載現在教練的 GLB，分段給 base64。part 從 1 開始，回答的 of 是總共幾段（一段 ${PIECE} 個位元組）。檔案有好幾 MB，用程式拿，不要一段一段讀。`, takes({ part: { type: 'integer', minimum: 1, maximum: PARTS } }, [])],
    ['add_coach_file', '換上一個教練的 GLB，只存在這支手機上，最多 30 MB。用 data 分段送 base64：part 從 1 開始、of 是總共幾段，一段最多 30000 個位元組。App 會檢查骨架，不能用就說原因，教練不變。原來的教練留著，可以用 restore_coach 退回。', takes({ name: { type: 'string', maxLength: 80 }, data: { type: 'string', maxLength: 42000 }, part: { type: 'integer', minimum: 1, maximum: PARTS }, of: { type: 'integer', minimum: 1, maximum: PARTS } }, [])],
    ['restore_coach', '退回教練：previous 是上一個，luna 是 App 自己的 Luna。被換下來的留著一個。', takes({ to: { type: 'string', enum: ['previous', 'luna'] } })],
  ]],
  ['小鎮和關卡', [
    ['go_to_town', '離開瑜伽館，到外面的小鎮。走路、跳舞、坐計程車、俯瞰都要先到小鎮。', none],
    ...COACH_TOOLS.filter(t => t.name !== 'camera').map(t => [t.name, t.description, { additionalProperties: false, ...t.inputSchema }]),
    ['again_level', '這一關再做一次（過關後）。', none],
    ['skip_show', '跳過表演，直接上課。', none],
  ]],
];
// What an AI's own app asks before it lets it (MCP's tool annotations; ChatGPT asks the person each time where nothing is said): looking changes
// nothing, and nothing here deletes anything or reaches beyond the app.
const LOOKS = new Set(['how_to_play', 'get_state', 'is_speaking', 'get_speech', 'wait_event', 'list_lessons', 'list_levels', 'get_map', 'list_commands', 'screenshot', 'camera_picture', 'get_pose', 'get_talk', 'get_context', 'get_settings', 'get_performance', 'get_report', 'get_answer', 'get_my_things', 'get_course_pack', 'get_skeleton', 'describe_screen', 'get_coach_file']);
const hints = name => Object.freeze({ readOnlyHint: LOOKS.has(name), destructiveHint: false, openWorldHint: false });
export const REMOTE_GROUPS = Object.freeze(GROUPS.map(([name, tools]) => Object.freeze({ name, tools: Object.freeze(tools.map(([n, description, inputSchema]) => Object.freeze({ name: n, description, inputSchema, annotations: hints(n) }))) })));
export const REMOTE_TOOLS = Object.freeze(REMOTE_GROUPS.flatMap(g => g.tools));
const BEFORE = Object.freeze({ start_yoga: 'start_full_class', stop_yoga: 'stop_full_class', wait_for: 'wait_event' }) /* what one was called before (issue 2536): done as ever, not listed */, TAKEN = { wait_for: ({ what, ...rest }) => ({ ...rest, ...(what === undefined ? {} : { kinds: [what] }) }) } /* and what it took then */, args_ = (name, args) => (Object.hasOwn(TAKEN, name) && args && typeof args === 'object' ? TAKEN[name](args) : args), now = name => (Object.hasOwn(BEFORE, name) ? BEFORE[name] : name), TOOL = new Map(REMOTE_TOOLS.map(t => [t.name, t])), COACH = new Set([...COACH_TOOLS.map(t => t.name).filter(n => n !== 'camera'), 'again_level']), OF_LEVELS = new Set(LEVEL_TOOLS);

/** What is wrong with the arguments, in words, or null. */
export function wrongArguments({ inputSchema: s }, args) {
  if (args === null || typeof args !== 'object' || Array.isArray(args)) return '參數要是一個 JSON 物件。';
  for (const key of Object.keys(args)) if (!Object.hasOwn(s.properties, key)) return `沒有「${key}」這個參數。`;
  for (const key of s.required || []) if (args[key] === undefined) return `少了參數「${key}」。`;
  for (const [key, value] of Object.entries(args)) {
    const want = s.properties[key];
    if (want.type === 'array') { if (!Array.isArray(value) || value.length < (want.minItems || 0) || value.length > want.maxItems) return `「${key}」要是 ${want.minItems || 0} 到 ${want.maxItems} 項的陣列。`; const only = want.items?.enum, odd = only && value.find(v => !only.includes(v)); if (odd !== undefined && only) return `「${key}」只能是 ${only.join('、')}。`; continue; }
    const right = want.type === 'integer' ? Number.isInteger(value) : want.type === 'number' ? Number.isFinite(value) : typeof value === want.type;
    if (!right) return `「${key}」要是 ${want.type}。`;
    if (want.enum && !want.enum.includes(value)) return `「${key}」只能是 ${want.enum.join('、')}。`;
    if (value < want.minimum || value > want.maximum) return `「${key}」要在 ${want.minimum} 到 ${want.maximum}。`;
    if (want.type === 'string' && (value.trim().length < (want.minLength || 0) || value.length > (want.maxLength ?? 200))) return `「${key}」要有字，最多 ${want.maxLength ?? 200} 個字。`;
  }
  return null;
}

/**
 * app: what the page gives (app.js): ready(), state() → what get_state says, courses() → [{ id, name, current, lessons: [{ number, name, seconds }] }], levels() → the
 * levels' flow or null, town() → play-mode's { active(), api } or null, lesson: { start(number), open(course, number), dispatch(action) }, inLesson(), inHall() (in the yoga hall, no Tour on),
 * menu: { open(), close() }, press(id): the button's own press, settings: { all(), set(name, value) } (remote-menu.js), performance: { now(), mark(action) }, cats: { list(), go(number), leave() }, question() → { ask, options, acting } or null, answer(number), packs: { get(pack, next), add(text, part, of), back(pack) } (remote-packs.js), quiet(), coachFile: { get(part), add(…), restore(to) } (remote-coach.js), body: { read(), hold(number, seconds), move(step), undo(n), save(asked) } (remote-body.js), look: { hold(what) → false: she is not there, reset(), now() → the numbers, kitten() } (the camera on her), say(text) → false when her voice is off,
 * speaking() → { speaking, waiting }, screen() → { words, things } (screen-words.js), picture() → { mime, base64 } | Promise, camera() → the same or null when it is not on, pose(), talk(since), context({ since, next })
 * → null: no such page, microphone(on), sound(part, on), restartSound() → Promise, localAI(on), cameraOff() → { ok, text } | { ok: false, error }.
 * words(text): how this device is called, or none.
 * → { list(), call(name, args) → Promise<{ ok, text?, data?, image?, error?, why? }> }; why: 'unknown' | 'arguments' | 'now' (it cannot be done now) | 'failed'.
 */
export function createRemoteCommands(app, { pause = ms => new Promise(done => setTimeout(done, ms)) } = {}) {
  const words = app.words ?? (text => text); // as this device is called: written for a phone (devices/platform ofDevice)
  const no = error => ({ ok: false, why: 'now', error: words(String(error)) }), did = (text, data) => ({ ok: true, text: words(String(text ?? '')), ...(data === undefined ? {} : { data }) });
  // In English the answer is put into English here, on its way out, and nowhere before: all but a pack or a model as it is written (changed and sent back).
  const AS_WRITTEN = new Set(['get_course_pack', 'get_coach_file']), out = (r, name, args = {}) => ({ ...r, ...(r.text ? { text: trLines(r.text) } : {}), ...(r.error ? { error: trLines(r.error) } : {}), ...(r.data === undefined || AS_WRITTEN.has(name) && (name !== 'get_course_pack' || args?.pack !== undefined) ? {} : { data: trAll(r.data) }) });
  const asked = r => (r.ok ? did(r.text || '手機上在問使用者了，等他按。用 get_answer 看結果。') : no(r.why)); // what only the person's own press does
  const said = r => (r.ok ? did(r.text) : no(r.error));
  const NO_LESSON = '現在沒有在上課。先用 start_lesson。';
  const show = name => app.levels()?.command({ name, arguments: {} }, 'remote') ?? null; // null: no show on now
  const lesson = (action, text) => { if (!app.inLesson()) return no(NO_LESSON); app.menu.close(); app.lesson.dispatch({ ...action, by: 'remote' }); return did(text); };
  const run = (which, start) => {
    const flow = app.levels(); if (!flow) return no('小鎮還在準備，等一下再試。');
    if (Boolean(flow.tourRunning) === start) return no(start ? 'Tour、Full Class 或 MV 正在走，先停下來。' : '現在沒有在走。');
    app.press(which); return did(start ? '開始了。' : app.inLesson?.() ? '不會再接下一堂了；這一堂課還在上，要停下來用 pause。' : '停下來了。');
  };
  const held = what => { app.menu.close(); return app.look.hold(what) ? did('好，鏡頭過去了。', app.look.now()) : no('教練還沒出來，等一下再試。'); };
  const does = {
    get_state: () => did('', app.state()),
    is_speaking: () => did('', app.speaking()),
    list_lessons: () => did('', app.courses()),
    list_levels: () => { const s = app.levels()?.state; return s ? did('', s.levels.map(l => ({ number: l.number, name: l.name, done: s.done.includes(l.id) }))) : no('小鎮還在準備，等一下再試。'); },
    how_to_play: () => did(playGuide({ levels: app.levels()?.state.levels ?? [], own: there({ name: 'ask_remove' }) })), get_speech: () => did('', app.talks.now()),
    async wait_event(args, who) { return did('', await app.wait(args, who)); },
    list_commands: ({ name }) => (name === undefined ? did('', commands.list().map(t => ({ name: t.name, about: t.description, args: Object.keys(t.inputSchema.properties) }))) : TOOL.has(now(name)) ? did('', { name: now(name), about: here(TOOL.get(now(name))).description, args: here(TOOL.get(now(name))).inputSchema }) : no(`沒有「${name}」這個指令。`)),
    async do_steps({ steps }, who) {
      // All of it looked at first: nothing is half done because of a word in the last step.
      let waits = 0; for (const [i, s] of steps.entries()) {
        const tool = s && typeof s === 'object' && !Array.isArray(s) ? TOOL.get(now(s.name)) : null, bad = !tool || s.name === 'do_steps' ? `沒有「${s?.name ?? ''}」這個指令。` : Object.keys(s).some(k => !['name', 'args', 'wait'].includes(k)) ? '一步只有 name、args、wait。' : wrongArguments(tool, args_(s.name, s.args ?? {})) || (s.wait !== undefined && !(Number.isFinite(s.wait) && s.wait >= 0) ? '「wait」要是秒數。' : null);
        if (bad) return { ok: false, why: 'arguments', error: `第 ${i + 1} 步：${bad} 一步都還沒做。` }; waits += (s.wait || 0) + (now(s.name) === 'wait_event' ? s.args?.seconds ?? MOST_SECONDS : 0);
      }
      if (waits > MOST_WAIT) return { ok: false, why: 'arguments', error: `等的時間加起來最多 ${MOST_WAIT} 秒。一步都還沒做。` };
      const results = []; let image = null;
      for (const s of steps) {
        const r = await commands.call(s.name, s.args ?? {}); if (r.image) image = r.image;
        results.push({ name: s.name, ok: r.ok, ...(r.ok ? { ...(r.text ? { text: r.text } : {}), ...(r.data === undefined ? {} : { data: r.data }) } : { error: r.error }) });
        if (!r.ok || r.data?.reloading) break; if (s.wait) await pause(s.wait * 1000);
      }
      const last = results.at(-1), all = last.ok && results.length === steps.length, loads = last.ok && !all;
      return { ...did(all ? `${steps.length} 步都做了。` : loads ? `做到第 ${results.length} 步，頁面重新載入中。後面的還沒做：等 5 到 20 秒再送。` : `做到第 ${results.length} 步停下來：${last.error}`, { done: results.filter(r => r.ok).length, of: steps.length, steps: results }), ...(image ? { image } : {}) };
    },
    get_map: () => { const m = app.map(); return m ? did('', m) : no('地圖還沒畫好。先用 go_to_town 到小鎮。'); },
    taxi_cameras: ({ on }) => (app.carCameras(on) ? did(on ? '車上的九個鏡頭打開了。' : '關掉了。') : no('現在看不到計程車。先到小鎮（go_to_town），不要在關卡裡或看著貓。')),
    describe_screen() { const s = app.screen(); return s ? did(s.words, { things: s.things }) : no('3D 畫面還沒好。'); },
    async screenshot() { const image = await app.picture(); return image ? { ok: true, text: '現在的 3D 畫面', image } : no('3D 畫面還沒好。'); },
    camera_picture() { const image = app.camera(); return image ? { ok: true, text: '現在相機看到的', image } : no('相機沒開，或還沒有畫面。只有使用者自己能打開：用 ask_camera_on 請他按。'); },
    get_pose: () => did('', app.pose()),
    get_talk: ({ since }) => did('', app.talk(since)),
    get_context({ since, next }) { const page = app.context({ since, next }); return page ? did(page.next ? `第 ${page.page} 頁，共 ${page.pages} 頁。下一頁：get_context {"next":"${page.next}"}` : '', page) : { ok: false, why: 'arguments', error: '沒有這一頁，或太久了。不寫 next，重新拿一次。' }; },
    set_microphone: ({ on }) => said(app.microphone(on)), set_sound: ({ part, on }) => said(app.sound(part, on)), restart_sound: async () => { const r = await app.restartSound(); return r.ok ? did(r.text, r.data) : no(r.error); }, set_local_ai: ({ on }) => said(app.localAI(on)), camera_off: () => said(app.cameraOff()),
    ask_camera_on: () => said(app.askCamera()), ask_remove: ({ kind, number }) => asked(app.things.askRemove(kind, number)), get_my_things: () => did('', app.things.list()),
    get_answer: () => { const a = app.asked(); return a ? did({ waiting: '還在等使用者按。', yes: '使用者按了。', no: '使用者說不要。', gone: '連線斷過，那個問題收掉了，要就再問一次。', failed: '使用者按了，但是沒做成。' }[a.state], a) : no('你還沒請使用者確認過什麼。'); },
    say: ({ text }) => (app.say(text.trim()) === false ? did('教練的聲音關著，只寫在畫面上。') : did(app.stands?.() ? '好，先停在這裡，教練說完會自己接著。' : '好，教練會說。')),
    start_lesson({ course, number = 1 }) {
      const all = app.courses(), one = course === undefined ? all.find(c => c.current) : all.find(c => c.id === course);
      if (!one) return { ok: false, why: 'arguments', error: `沒有「${course}」這堂課。用 list_lessons 看有哪些。` };
      const move = one.lessons[number - 1]; if (!move) return { ok: false, why: 'arguments', error: `「${one.name}」只有 ${one.lessons.length} 個動作。` };
      app.menu.close();
      if (one.current && app.inHall()) { app.lesson.start(number); return did(`開始「${one.name}」，從「${move.name}」。`); }
      app.lesson.open(one.id, number); return did(`換到「${one.name}」，從「${move.name}」。頁面重新載入中。`, { reloading: true });
    },
    // Between two lessons or levels of the Tour or Yoga she waits, as when it is said (issue 2389): 「停下來了」, and seconds later the next one began.
    play() { if (app.levels()?.tourWait?.(false)) return did('繼續。'); const said = show('show_resume'); if (said) app.menu.close(); /* open, it holds the show still */ return said ? did(said) : lesson({ type: 'play' }, '繼續。'); },
    pause() { const waits = app.levels()?.tourWait?.(true), said = show('show_pause'); if (said) return did(said); if (waits) { if (app.inLesson()) app.lesson.dispatch({ type: 'pause', by: 'remote' }); return did('停下來了。'); } if (!app.inLesson()) return no(NO_LESSON); app.lesson.dispatch({ type: 'pause', by: 'remote' }); return did('停下來了。'); },
    repeat: () => lesson({ type: 'repeat' }, '這個動作再做一次。'),
    restart: () => lesson({ type: 'restart' }, '從頭開始。'),
    // Past its end it said 「跳到第 36000 秒」, and the lesson was over (issue 2657).
    seek({ seconds }) { const lasts = app.inLesson() ? app.state().lesson?.duration : null; return seconds > lasts && lasts ? { ok: false, why: 'arguments', error: `這堂課只有 ${Math.floor(lasts)} 秒，還在原來的地方。` } : lesson({ type: 'seek', time: seconds }, `跳到第 ${seconds} 秒。`); },
    speed({ rate }) { app.lesson.dispatch({ type: 'speed', speed: rate, by: 'remote' }); return did(`速度 ${rate} 倍。`); },
    open_menu() { app.menu.open(); return did('選單打開了。'); },
    close_menu() { app.menu.close(); return did('選單關上了。'); },
    start_tour: () => run('tour-start', true), stop_tour: () => run('tour-start', false),
    start_full_class: () => run('yoga-start', true), stop_full_class: () => run('yoga-start', false), start_mv: () => run('mv-start', true), stop_mv: () => run('mv-start', false),
    fill_report({ note }) { const r = app.report.fill(note); return r.ok ? did('填好了，還沒送出。請使用者看過，自己按「回報問題」才會公開送出。', app.report.now()) : no(r.why); },
    get_report: () => did('', app.report.now()),
    get_settings: () => did('', app.settings.all()),
    set_setting({ name, value }) { const r = app.settings.set(name, value); return r.ok ? did(`「${name}」現在是 ${r.value}。${FORGOTTEN.includes(name) ? '不會記住：換課程或重新打開 App 就回到原來的。' : ''}`, { name, value: r.value }) : { ok: false, why: 'arguments', error: r.error }; },
    get_performance: () => did('', app.performance.now()),
    performance_mark({ action }) { app.performance.mark(action); return did(action === 'reset' ? '清掉了，重新算。' : '記成基準了。'); },
    be_quiet() { app.quiet(); return did('好，不講了。'); },
    look_at_cat({ number }) { app.menu.close(); const one = app.cats.list().find(c => c.number === number); return app.cats.go(number) ? did(`好，去看${one?.hers ? '跟著她的' : ''}那隻${one?.kind === 'dog' ? '狗' : '貓'}。`) : no(app.cats.list().length ? `沒有第 ${number} 隻，或現在過不去。` : '這裡現在沒有貓可以看；到小鎮或瑜伽館。'); },
    leave_cat: () => (app.cats.leave() ? did('好，回來了。') : no('現在沒有在看貓。')),
    choose({ number }) {
      const q = app.question(); if (!q) return no('現在畫面上沒有要選的。'); if (q.acting) return no('教練正在演，等一下才能選。');
      const one = q.options[number - 1]; if (!one) return { ok: false, why: 'arguments', error: `只有 ${q.options.length} 個選項。` };
      if (one.person_only) return no(`「${one.text}」只有使用者自己能按。`); if (one.why_not) return no(`「${one.text}」：${one.why_not}。`);
      app.menu.close(); return app.answer(number) === false ? no('現在選不了，等一下再試。') : did(`選了「${one.text}」。`);
    },
    get_skeleton() { const s = app.body.read(); return s ? did('', s) : no('教練還沒出來，等一下再試。'); },
    hold_pose({ number, seconds }) { if (!app.inLesson()) return no(NO_LESSON); app.menu.close(); const at = app.body.hold(number, seconds); return at ? did(`停在「${at.name}」第 ${at.seconds} 秒。`, at) : { ok: false, why: 'arguments', error: '這堂課沒有這個動作，或沒有這一秒。' }; },
    set_pose(asked) { if (!app.inLesson()) return no(NO_LESSON); const r = app.body.place(asked); return r.ok ? did(`好，教練的${r.said}。這個姿勢改了 ${r.steps} 步。`, r.now) : { ...no(r.error), ...(r.why ? { why: r.why } : {}) }; },
    move_joint(step) { if (!app.inLesson()) return no(NO_LESSON); const r = app.body.move(step); return r.ok ? did(`動了。這個姿勢改了 ${r.steps} 步。`, r.now) : no(r.error); },
    undo_joint({ steps = 1 }) { const n = app.body.undo(steps); return n ? did(`退了 ${n} 步。`, app.body.read()) : no('沒有可以退的。'); },
    save_pose(asked) { const r = app.body.save(asked); return r.ok ? did(r.text, r.data) : no(r.error); },
    get_course_pack({ pack, next = 0 }) { const r = app.packs.get(pack, next); return r ? did('', r) : { ok: false, why: 'arguments', error: `沒有「${pack}」這個課程包。不寫 pack 看有哪些。` }; },
    add_course_pack({ pack, part = 1, of = 1 }) { const r = app.packs.add(pack, part, of); return r.ok ? did(r.text, r.data) : { ok: false, why: 'arguments', error: r.error }; },
    async get_coach_file({ part }) { const r = await app.coachFile.get(part); return r ? did('', r) : { ok: false, why: 'arguments', error: '沒有這一段。' }; },
    async add_coach_file(asked) { const r = await app.coachFile.add(asked); return r.ok ? did(r.text) : { ok: false, why: 'arguments', error: r.error }; },
    async restore_coach({ to }) { const r = await app.coachFile.restore(to); return r.ok ? did(r.text) : no(r.error); },
    restore_course_pack({ pack }) { const r = app.packs.back(pack); return r ? did(r, { reloading: true }) : no(`「${pack}」沒有上一版可以退。`); },
    camera({ action }) {
      if (app.look.kitten()) return no('現在是近看貓的畫面，先離開貓再調鏡頭。');
      if (action === 'overview') {
        const town = app.town(); if (!town?.active() || app.levels()?.inLevel()) return no('俯瞰只在小鎮用。先用 go_to_town。');
        app.menu.close(); app.look.reset(); const r = town.api.call('camera', { action }); return r.ok ? did('好，俯瞰小鎮。', app.look.now()) : no(r.error);
      }
      if (action === 'reset') { app.look.reset(); return did('還原成 App 自己的鏡頭了。', app.look.now()); }
      return held(CAMERA[action]);
    },
    camera_to: ({ turn, up, distance }) => (app.look.kitten() ? no('現在是近看貓的畫面，先離開貓再調鏡頭。') : held({ turn, up, distance })),
    go_to_town() { const town = app.town(); if (!town) return no('小鎮還在準備，等一下再試。'); app.menu.close(); if (app.levels()?.inLevel()) return said(town.api.call('back_to_map')); /* in a show she is out of the hall too, and not in the town */ return did(town.active() ? '已經在小鎮了。' : town.api.call('set_play_mode', { on: true }).text || '好，到小鎮。'); },
    skip_show() { const said = show(parseShowPhrase('跳過').name); if (said) app.menu.close(); return said ? did(said) : no('現在沒有表演。'); },
  };
  const there = t => !(app.lacks?.() ?? []).includes(t.name); // what this app has no use for is not offered
  const here = t => { const said = tr(t.description); return app.words || said !== t.description ? { ...t, description: words(said) } : t; };
  const commands = {
    list: () => REMOTE_TOOLS.filter(there).map(here), groups: () => REMOTE_GROUPS.map(g => ({ ...g, name: tr(g.name), tools: g.tools.filter(there).map(here) })).filter(g => g.tools.length),
    /** who: which AI asks, as far as it can be told: wait_event remembers how far each has been given. */
    async call(name, args = {}, who = '') { return out(await commands.run(name, args, who), now(name), args); },
    async run(name, args = {}, who = '') {
      args = args_(name, args);
      const tool = TOOL.get(name = now(name)); if (!tool || !there(tool)) return { ok: false, why: 'unknown', error: `沒有「${name}」這個指令。用 list_commands 看現在有哪些。` };
      const wrong = wrongArguments(here(tool), args); if (wrong) return { ok: false, why: 'arguments', error: wrong };
      if (!app.ready() && !['get_state', 'is_speaking', 'list_lessons', 'how_to_play', 'list_commands', 'do_steps', 'get_talk', 'camera_off', 'set_sound', 'restart_sound', 'set_microphone'].includes(name)) return no('教練還在準備，等一下再試。');
      if (!LOOKS.has(name) && name !== 'do_steps' /* its steps say it themselves */) app.acted?.();
      try {
        if (!COACH.has(name)) return await does[name](args, who);
        const town = app.town(); if (!town) return no('小鎮還在準備，等一下再試。');
        if (!OF_LEVELS.has(name) && app.levels()?.inLevel()) return no('現在在一關裡面，這個指令是在小鎮用的。先用 back_to_map。');
        if (!OF_LEVELS.has(name) && !town.active()) return name === 'back_to_practice' ? did('已經在瑜伽館了。') : no('現在在瑜伽館，這個指令是在小鎮用的。先用 go_to_town。');
        app.menu.close(); const r = town.api.call(name, args);
        return r.ok ? did(r.text || describeTool({ name, arguments: args })) : no(r.error);
      } catch (error) { return { ok: false, why: 'failed', error: `沒做成：${String(error?.message || error).slice(0, 120)}` }; }
    },
  };
  return commands;
}
