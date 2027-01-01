import { GUIDANCE_TIPS } from '../lesson/guidance.js?v=0.21.15';
import { inApp } from '../../devices/platform/index.js?v=0.21.15';
import { ALL_LESSONS, LESSONS, COURSE_DURATION, courseFrame } from '../lesson/course.js?v=0.21.15';

const phrases = {
  slow: ['慢一點','慢一点','放慢','放慢一點','放慢一点','速度調慢','速度调慢','調慢','调慢','慢點','慢点','速度慢一點','速度慢一点'],
  normal: ['正常速度','恢復正常','恢复正常','原速','一倍速','恢復速度','恢复速度','速度恢復正常','速度恢复正常','正常播放','速度正常'],
  repeat: ['再一次','再來一次','再来一次','重播','重做一次','重做','重來','重来','重來一次','重来一次','再重來一次','再重来一次','重新做一次','這個動作再做一次','这个动作再做一次','這個動作再來一次','这个动作再来一次','這個再做一次','这个再做一次','再教一次','示範一次','示范一次'],
  pause: ['暫停','暂停','先暫停','先暂停','停一下','等一下','先等等','停','停下來','停下来','停止','停一停','等','先等','等等','等一等','等我','先等一下','先停一下','我不想做了','不做了','我不想練了','不練了','我不做了','我不練了','快停','快停下來','快停下来','不要做了','我不要做了','不要練了','不要练了','我不要練了','我不要练了','不想做了','不想練了','不想练了','今天到這裡','今天到这里','今天就到這裡','今天就到这里','再見','再见','我離開一下','我离开一下','離開一下','离开一下','今天先到這裡','今天先到这里','先到這裡','先到这里','先這樣','先这样','下課','下课','下課了','下课了','我要下課','我要下课','結束','结束','結束課程','结束课程','結束上課','结束上课','掰掰','拜拜','我要走了','我先走了','我要出門了','我要出门了','有人來了','有人来了','有人來','有人来','電話響了','电话响了','給我一分鐘','给我一分钟','stop','pleasestop','stopplease','pause','wait'],
  resume: ['繼續','继续','繼續播放','继续播放','開始','开始','開始帶練','开始带练','準備好了','准备好了','我準備好了','我准备好了','start','go','continue','resume'],
  hello: ['你好','嗨','哈囉','哈啰','hello','hi'],
  current: ['這是什麼動作','这是什么动作','這個叫什麼','这个叫什么','這是哪個動作','这是哪个动作','做到哪了','做到哪裡了','做到哪里了','現在做什麼','现在做什么','現在是什麼動作','现在是什么动作','這個動作叫什麼','这个动作叫什么','今天怎麼練','今天怎么练','今天練什麼','今天练什么'],
  next: ['接下來做什麼','接下来做什么'], // asked, she says its name; 「下一個」 alone goes there (voice-controls.js)
  remaining: ['還要多久','还要多久','還要做多久','还要做多久','要做多久','還有多久','还有多久','剩多久','還剩多久','还剩多久','還有幾分鐘','还有几分钟','還剩幾分鐘','还剩几分钟','還要多久才結束','还要多久才结束','還有多久結束','还有多久结束','什麼時候結束','什么时候结束','剩多少時間','剩多少时间'],
  count: ['還剩幾個動作','还剩几个动作','還有幾個動作','还有几个动作','剩幾個動作','剩几个动作','還有幾個','还有几个','還剩幾個','还剩几个','第幾個了','第几个了','第幾個動作','第几个动作'],
  how: ['這動作怎麼做','这动作怎么做','這個動作怎麼做','这个动作怎么做','教我','教我做','我不會','我不会','我不會做','我不会做','怎麼做','怎么做','這個怎麼做','这个怎么做'],
  tips: ['要領','重點','說重點','说重点','關鍵要領','关键要领','動作要領','动作要领','動作重點','动作重点','關鍵詞','关键词'],
  breath: ['要吸氣還是吐氣','要吸气还是吐气','吸氣還是吐氣','吸气还是吐气','怎麼呼吸','怎么呼吸','要怎麼呼吸','要怎么呼吸','呼吸','怎麼換氣','怎么换气'],
  pose: ['我的姿勢如何','我的姿势如何','我做得對嗎','我這樣對嗎','我这样对吗','這樣對嗎','这样对吗','我的姿勢對嗎','我的姿势对吗','姿勢對嗎','姿势对吗','看得到我嗎','看得到我吗','你看得到我嗎','你看得到我吗','我做得对吗','我的動作對嗎','我的动作对吗','你有看到我嗎','你有看到我吗'],
};
/** 「好了」「休息夠了」: on with the lesson that waits; where none is on it is only talk (voice-panel.js). */
export const RESTED = /^我?(?:好了|可以了|不累了|休息(?:好|夠|够|完)了?)$/;
/** Pain, dizziness, a fall, now: the course stops, whichever words say it (each lesson: 「有疼痛就馬上停」). 「沒有很痛」 and 「現在好了」 are none.
 *  A question about one (「肩膀痛可以練什麼」「拉筋會痛嗎」) is for the coach; one on stopping or going on with it (「頭暈可以繼續嗎」) is of now. */
const PAIN = '(?:痛|疼|暈|晕|不舒服|不[太大]舒服|(?<!是)不是[很太]舒服|想吐(?![氣气])|抽筋|腿[軟软]|抽到|拉傷|拉伤|扭到|閃到|闪到|拉到筋|撞到|扭傷|扭伤|受傷|受伤|[跌摔滑絆绊]倒|[手腳脚腿].{0,2}麻(?![煩烦])|天旋地[轉转]|胸悶|胸闷|喘不[過过上][氣气來来]?|(?:不能|[沒没][有辦办]*法?|[無无]法|不太能)(?:呼吸|喘[氣气])|[氣气]喘(?:[發发]作|犯|來了|来了)|[喘換换]不[過过上][氣气]|[跌摔滑](?:了|一|了一)[跤交]|[筋骨].{0,4}[斷断]|[脫脱]臼|(?:膝蓋|膝盖|腰|背|脖子|肩膀|[手腳脚腿髖髋]).{0,2}卡住|ithurts|dizzy|helpme(?!(?:to)?(?:choose|pick|find|decide|stretch|relax|understand|learn|practi|build|make|start|getstarted|sleep|warm|with))|can.?tbreathe|呼吸(?:困難|困难|不[過过到][來来]?)|吸不到(?:空)?[氣气]|(?<![黃黄])昏[倒了眩昏過过厥迷]|[頭头].{0,2}昏|胸口?.{0,2}[悶闷緊紧]|[難难]受(?!力)|救命|救我)';
const NONE = new RegExp(`(?:不[会會是太算怕再很]?|不怎[麼么]|不那[麼么]|[沒没]有?|[沒没][那什][麼么])(?:很|再|有|會|会|受|那麼|那么|特別|特别|覺得|觉得|感覺|感觉|感到|[頭头腰背腿腳脚手肩頸颈]|膝蓋|膝盖|哪[裡里])*${PAIN}|${PAIN}.{0,2}(?:好了|好多了|好很多|好一點|好一点|不見了|不见了|消失|過了|过了)|痛快|疼[愛爱]|[暈晕][車车]|可能`, 'g');
const HURT = new RegExp(PAIN), BETTER = /(?:現在|现在|已經|已经).{0,2}(?:好了|好多了|[沒没]事|不[痛疼暈晕])/;
const NOW = /停|等一?下|等我|休息|慢|[沒没][辦办]法|不能|不行|不想|不要|[練练做]到|怎[麼么][辦办]|繼續|继续|重[來来]|跳過|跳过|[換换]|[還还](?:可以|能)|(?:這樣|这样|這裡|这里).{0,3}[痛疼暈晕]/;
const ABOUT = /[練练做](?:[什哪]|瑜)|(?:[^好很點点太真超][痛疼]|[時时]候?)(?:要|該|该|應該|应该)?怎[麼么][練练]|什[麼么](?:課|课|動作|动作)|哪[些個个]|適合|适合|幫助|帮助|改善|舒緩|舒缓|預防|预防|避免|的(?:動作|动作|課|课|人)|[痛疼暈晕][嗎吗]$/;
const FELT = new RegExp(`[好很點点太真超][痛疼暈晕]|不[太大]?舒服|${PAIN}了`), ASKS = /[嗎吗哪]|什麼|什么|為何|为何|可以|能|好不好|會不會|会不会|正常|瑜[伽珈]/;
/** 瑜伽 is written 瑜珈 as often by whoever writes down what was heard: one of them, once, before anything is compared (issue 2637).
 *  A short word said alone may be written as a name that sounds like it: 「暫停」 was 「鄭婷」 on a Pixel 7. Only when it is all that was said: 「鄭婷來了」 is talk. */
export const asWritten = (text) => String(text ?? '').replace(/瑜珈/g, '瑜伽').replace(/^\s*[鄭郑]婷\s*[。.！!]?\s*$/, '暫停');
/** Words that sound unwell and are no clear pain, or 「不行」 with nothing else said: the course waits and she asks; it does not go on by itself 13 s later. */
// The last ones are what people in Taiwan say in the middle of an exercise, heard in eight videos (issue 2612): 「我要裂掉了」「不太好呼吸」「沒辦法繼續了」「手快不行了」.
const UNWELL = /^(?:我|哦|喔|噢|啊|欸|真的|快|已經|已经|覺得|觉得|感覺|感觉)*(?:不行|[撐撑頂顶熬]不(?:住|下去?|了)|受不了|(?:不要){2,})+(?:了|啦|啊)*$|不對勁|不对劲|(?:我|[頭头腰背膝腳脚腿手脖頸颈肩胸肚]).{0,3}怪怪|反胃|[噁恶惡]心(?!的)|眼前.{0,4}黑|[要快]死|(?:[要快]|快要)吐(?![氣气])|心[臟脏悸]|心跳.{0,2}[快亂乱]|站不[住穩稳]|站不起|爬不起|^(?:我|真的|現在|现在|突然)*起不[來来]|^(?:我|真的|現在|现在|突然)*(?:全身|整[個个]人|身[體体]|[雙双]?[腿腳脚手]|脖子|腰|背)?(?:都|完全)?[動动]不了|扶我|[沒没]力|[發发]抖|冷汗|[發发]黑|[好很太]喘|喘{2,}|喘死|流血|[叫打].{0,2}(?:救[護护]|119|一一九)|[叫找](?:個|个)?[醫医]生|[來来]人(?:啊|呀|哪|喔)*$|[幫帮]{2}我|^(?:快|拜託|拜托|有人|[誰谁]|可以|能)+[來来]?[幫帮]我(?:一下)?(?:啊|啦|吧)*$|需要(?:[幫帮][忙助]|有人[幫帮])|^(?:我|真的|突然|現在|现在|眼睛)*看不(?:[見见到]了|[見见到][東东]西)(?:了|啦|啊)*$|裂掉|用[斷断][了啦掉]|破皮|(?:不能|[沒没]有?[辦办]法)(?:[講讲][話话]|[說说][話话]|[繼继][續续])|不太好呼吸|呼吸.{0,2}不[順顺]|[沒没]有?[辦办]法(?:蹲|[撐撑]|站|[舉举]|做|[維维]持).{0,2}(?:太久|太多|下去)|^(?:老[師师]|教[練练])*我死了|感[覺觉]不到(?:我|自己)?的?(?:手(?![機机])|[腳脚腿])|(?<!有)[沒没]有力|(?:我|手(?![機机])|[腿腳脚腰背]).{0,2}快不行了/;
/** Of the phone and the picture, not of a body: 「鏡頭怪怪的」, 「畫面發抖」, 「螢幕發黑」. */
const OF_PICTURE = /(?:[鏡镜][頭头]|[頭头][髮发]|[畫画]面|[螢萤屏]幕|影像|相[機机])(?:(?![我眼頭头]).){0,3}(?:怪怪|[發发][抖黑])的?/g;
/** 「地震了」「失火了」: she stops, and says why. */
const DANGER = /^(?:有|好像|外面|家[裡里]|[發发]生|大|我們|我们|[這这]|[裡里])*(?:地震|失火|[著着起]火|火[災灾警])(?:了|啦|啊|耶)*$/;
export const DANGER_SAYS = '先停下來，注意安全。準備好再叫我繼續。';
export const UNWELL_SAYS = '先停一下。你不舒服嗎？不舒服就不要再練，找人幫忙；沒事的話，說「沒事」。';
export const UNWELL_YES = '那就不要再練了。先坐下來休息，找人陪你；還是不舒服就看醫生，很不舒服馬上打 119。', UNWELL_NO = '沒事就好。';
/** What was answered to 「你不舒服嗎？」 (issue 2639): 'yes', 'no', or null: something else. */
export const howTheyAre = (text) => { const said = onceOf(text).replace(/(?:啦|喔|哦|啊|呀|耶|吧|了)+$/, '');
  return /^(?:我|嗯|應該|应该|現在|现在|已經|已经|真的|都)*(?:[沒没](?:有|事|關係|关系|問題|问题|有不舒服|不舒服|怎樣|怎样)?|不(?:會|会|痛|暈|晕|是)|還好|还好|很好|好多|好|ok|可以|不用擔心|不用担心)$/.test(said) ? 'no' : /^(?:我|嗯|對|对|真的|覺得|觉得)*(?:有|對|对|是|是的|有[點点一]?[點点]?|有一[點点]|很?不舒服|很|會|会|嗯|yes)(?:不舒服|難受|难受|怪怪的)?$/.test(said) ? 'yes' : null; };
export const unwell = (text) => { const said = plainOf(text).replace(CALLS_HER, '').replace(OF_PICTURE, ''); return UNWELL.test(said) && !/累死|^(?!我).*[嗎吗]$|哪|怎[麼么]|什[麼么]|會不會|会不会|[為为]何|不會|不会/.test(said); };
export const HURT_SAYS = '先停下來。還是不舒服就不要再練，找人幫忙或看醫生。';
export const hurts = (text) => {
  const said = plainOf(text).replace(/不知道?(?:[為为]什[麼么]|怎[麼么](?:了|回事|搞的)?)/g, '').replace(NONE, ''); return HURT.test(said) && !BETTER.test(plainOf(text)) && (NOW.test(said) || !ABOUT.test(said) && (FELT.test(said) || !ASKS.test(said)));
};
/** What she says to words that stop her for the person's sake; null: another stop, or none. */
export const carefulSays = (text) => (hurts(text) ? HURT_SAYS : unwell(text) ? UNWELL_SAYS : DANGER.test(plainOf(text).replace(CALLED, '')) ? DANGER_SAYS : null);
/** 「老師，」「Luna，」「天啊，」 before what is meant (issue 2612). 「教練動不了」 is about her: there only where the person's own words follow. */
const CRY_FIRST = '天[啊哪呀吶]|[媽妈我]的?[呀媽妈][呀啊]?|[唉哎][唷呦喲哟呀]', CALLED = new RegExp(`^(?:老師|老师|教練|教练|luna|露娜|${CRY_FIRST})+(?=.)(?!的)`), CALLS_HER = new RegExp(`^(?:(?:老師|老师|教練|教练|luna|露娜)+(?=[我快幫帮救真]|不行|[撐撑受看])|(?:${CRY_FIRST})+(?=.))+`);
/** 「沒事沒事」「沒事，謝謝」「還好還好」: the one word it is. */
const onceOf = (text) => plainOf(text).replace(CALLED, '').replace(/(?:謝謝你?|谢谢你?)$/, '').replace(/^(.{1,5}?)\1+(?=(?:啦|喔|哦|啊|了)*$)/u, '$1');
const plainOf = (text) => String(text || '').normalize('NFKC').toLowerCase().replace(/[\s，。！？、,.!?：:；;]/g, '');
/** 「趕快停」「我要停下來」「暫停課程」「不能繼續了」「不要做了」: stop, whichever way it is urged. */
const STOP = /^(?:我|真的|拜託|拜托|求你|[趕赶][快緊紧]|快[點点]?|[馬马]上|立刻|要|想)*[暫暂]?停(?:下[來来]?|止|掉|住)?(?:[一二兩两三四五六七八九十半\d]+[個个]?(?:分[鐘钟]?|秒[鐘钟]?|小[時时]))?(?:上[課课]|[課课]程|[練练][習习]|帶[練练])?(?:了|啦|啊|吧)*$|^(?:我們|我们|我|真的|已經|已经)*(?:(?:不想|不能|不要|[沒没][辦办]法|[無无]法)再?(?:[繼继][續续](?:[練练做]|下去)?|[練练做]下去)|不(?:能|要)再?[練练做])(?:了|啦|啊)*$/;
/** 「不要休息」「不用休息了」: no rest, on with it. 「不要暫停」「取消暫停」: the same (issue 2638). */
const NO_PAUSE = /^(?:我們|我们|我|先|請|请)*(?:不(?:要|用|想)?|別|别|取消)再?[暫暂]停(?:了|啦)?$/;
const NO_REST = /^(?:我們|我们|我|先|[還还])*(?<!要)(?:不(?:[要用想必]|需要)?|別|别)再?休息(?:了|啦)?$/;
/** 「我膝蓋…」「我的腰…」: of a part of their own body. */
const OWN_BODY = /^我(?:的|現在|现在|覺得|觉得|[這这那][個个邊边]|左|右|[兩两雙双])*(?:[頭头](?![髮发])|心[跳臟脏]|[腰背肩胸肚胃腿腳脚]|膝[蓋盖]|脖子|[頸颈]|手[臂肘腕]?(?![機机錶表邊边])|眼睛|[關关][節节]|[髖髋臀])(?!.*(?:[好到高直穩稳對对]了|多[高直寬宽遠远大]|可以了)$)/;
/** Not understood, and there is a word of harm in it, or 「停」: a lesson waits for the person and does not go on by itself (voice-panel.js runRules).
 *  A question (「這個動作會不會受傷」) is answered as ever; 「不要停」「別停」「不會受傷」, and 「停久一點」 of a hold, are no stop. */
export const alarming = (text) => {
  const whole = plainOf(text).replace(CALLED, ''); if (/[嗎吗哪幾几]|什[麼么]|怎[麼么]|多久|好不好|[會会]不[會会]/.test(whole)) return false;
  const said = whole.replace(NONE, '').replace(/(?:不[要用會会]?|別|别)(?:[暫暂])?[停倒]|停[電电水]|多停|停(?:留)?(?:[好太很更]|[這这那][麼么])?久|[停]留|倒(?:[數数立]|.{0,2}[水茶])|停車|停车|吐[氣气納纳]|不[會会][傷伤撞]?|不[痛疼]+/g, '');
  return (/[痛疼傷伤倒撞暈晕吐救停]/.test(said) || OWN_BODY.test(said)) && !ABOUT.test(said);
};
/** 「休息好了繼續」「沒事了，繼續」「我回來了，繼續」: what was waited for is over, so on. */
const GO_ON = /(?:好了|[沒没]事了?|回[來来]了?|[完夠够]了?|不[痛疼暈晕累喘]了|不[用要]?休息了?|ok)(?:我們|我们|我|那|就|可以|再)*(?:(?:繼續|继续|開始|开始)(?:[練练]習|[练練]习|上[課课]|[帶带]?[練练](?:瑜[伽珈])?|做)?|上[課课]|[練练][習习]|[練练]瑜[伽珈])(?:吧|囉|啰|啦|喔|了)?$/;
// Said on leaving, what is still to come: 「我去上廁所，回來繼續」「等我一下，好了繼續」: she waits.
const LATER = /去(?![完过過])|等|先|再(?:繼續|继续|開始|开始)(?!吧)|(?:[完夠够來来]|[^了]好)再(?:繼續|继续|開始|开始)|[暂暫]停(?!好了|完了)|(?<!不)累了|接.{0,2}[電电][話话]|按[門门][鈴铃]/;
// How people say one of the words above: 「我要暫停」「Luna，等一下喔」「慢一點啦」.
const BEFORE = /^(?:luna|露娜|欸|誒|诶|那|好|先|我要|我想)+(?=.)/, AFTER = /(?:喔|哦|啦|囉|啰|嘍|耶|啊|呀|吧|好了)+$/, PLAIN = ['pause', 'resume', 'slow', 'normal', 'repeat'];
/** 「等一下，我還沒準備好」「等我把手機放好」「先不要開始」: she waits. Asked, or said of later (「等一下要去哪」), it is none. */
const HOLD_ON = /^(?:欸|誒|诶|啊|喂|先|再)*(?:等一?下下?|等等|等一等|等我一下|停一?下|暫停一?下?|暂停一?下?|[等停]{2,})(?:$|我(?![們们])|讓我|让我|先|[還还][沒没]|再(?:開始|开始|繼續|继续|[練练做])|有人|(?:有|手機|手机)?[電电][話话]|手機|手机|[門门][鈴铃])|^(?:先|再)?等我(?:一下)?先?(?:[弄站拿調调鋪铺擦喝喘把接換换想回]|[準准][備备])|^(?:先)?[讓让]我先?(?:[準准][備备]|站好|[擦弄])|^(?:你|[請请])*[先還还](?:不要|[別别])(?:開始|开始|繼續|继续)/;
/** 「外送來了等一下」「小孩在哭，等我一下」: why first, and then the word. */
const WAIT_LAST = /(?<![要用會会能別别])等我?一下(?:喔|哦|啦|啊)?$/;
const NOT_READY = /^(?:我|我們|我们|先|別|别|急)*(?:都|也)?[還还][沒没]有?(?:[準准][備备](?:好(?!了)|$|[先再等])|[弄站鋪铺擺摆架換换穿]?好(?![好轉转了]))/, ASKED = /[嗎吗哪誰谁呢]|[什怎][麼么]|多久|多少|[幾几]|[會会]不[會会]|要不要|[為为]何/;
const LOOSE = [
  ['normal', /恢復正常|恢复正常|正常速度|速度正常|原本的速度|原速/],
  // 「這速度我有點吃不消」: the web AI made her faster (the voice AI test, 2026-12-14).
  ['slow', /太快|跟不上|吃不消|受不了|慢慢來|慢慢来|慢一些|慢點|慢点|放慢|[減减]慢|^再慢$|^(?:luna|露娜|那|先|請|请|麻煩|麻烦|可不可以|能不能|可以|能|你|我要|我想要?|想要?|稍微|再|更|都|動作|动作|速度|節奏|节奏|帶|带|做|教|播|放|說話?|说话?|講話?|讲话?|用|看)*(?:慢一[點点]{1,2}|慢動作|慢动作)(?:好不好)?[吧喔哦啦嘛]?$/],
  ['resume', RESTED], // before 「休息」: rested, so on with it
  ['tips', /注意(?:些)?(?:什麼|什么|哪些)(?:事|地方)?$|(?:什麼|什么|哪些)(?:地方)?(?:要|該|该|需要|得)注意的?$|^(?:這個動作的?|这个动作的?)?注意事[項项](?:是什麼|是什么)?$/],
  // 「好累喔，陪我聊聊天」: talk, not a stop.
  ['pause', /休息|喝水|喝口水|停一下.*聊|(?:好累|(?<!不)累了)(?!.*(?:聊|[說说講讲]{1,2}[話话]|[談谈]心|陪我))|等我一下|等等我|等我.{1,3}(?:秒|分)|累死|接(?:個|个)?電話|接(?:個|个)?电话|按門鈴|按门铃|[上去]個?(?:廁所|厕所|洗手間|洗手间|化妝室)|尿尿/],
  ['repeat', /^(?:我要|我想|想|要|那)?(?:再[來来做玩練练]一[次遍]|再一遍)(?:吧|好了)?$|沒看清楚|没看清楚|沒看懂|没看懂|再示範|再示范|再看一次|再做一遍/],
  // 「好了我們繼續吧」 went to the AI, which asked back (Android test, issue 376); not 「不要繼續」.
  ['next', /下一[個个](?:動作|动作)?(?:是|叫|要|做|會|会){0,3}(?:什麼|什么|啥|哪一?[個个]?)(?:動作|动作)?$/],
  ['resume', /^(?:好了?|好啦|ok|那)?(?:我們|我们|我)?(?:要|可以)?(?:繼續|继续|開始|开始)(?:練習|练习|上課|上课|帶練|带练|(?:練|练)?瑜伽|練|练|做)?(?:吧|囉|啰|嘍|了)?$/],
];
/** 「我這樣做對嗎」「這樣對不對」「我這個動作對嗎」「我哪裡做錯了」「我做錯了嗎」: how the person looks now, as most people ask it. Not 「你做得好嗎」 nor 「做好了嗎」 (of a house, of her). */
const POSED = '(?:luna|露娜|你看|幫我看|帮我看|看一?下?|我|現在|现在|剛剛|刚刚|剛才|刚才|的|這個|这个|這|这|姿勢|姿势|動作|动作|這樣|这样|是不是|有沒有|有没有|有|做|站|蹲|得|是)*';
const ASKS_POSE = new RegExp(`^(?=.*(?:這樣|这样|做|站|蹲|姿勢|姿势|動作|动作|不對|不对|錯|错))${POSED}(?:(?:對|对|正確|正确|標準|标准)的?了?(?:嗎|吗)|(?:對不|对不)(?:對|对)|(?<=有[沒没]有做)(?:對|对)|(?<=這樣[做站蹲]?|这样[做站蹲]?|得|姿勢|姿势|動作的|动作的)(?:(?:可以了?|好|ok|行)(?:嗎|吗)|怎麼樣|怎么样)|哪[裡里](?:做|站|蹲)?得?(?:錯|错|不對|不对|不好)了?|(?<=不是做?|[沒没]有做?)(?:錯|错)了?(?:嗎|吗)?|(?<=[我做站蹲])(?:錯|错)了?(?:嗎|吗))$`);
const ASKING = /^(?:問|问|那|欸|誒|诶|嗯)+(?=.)/, ASKED_SO = /(?:啊|呀|呢)$/;
/** A request with the polite words around it taken off: 「可以暫停一下嗎」「能不能回地圖」「我們去健身房吧」「截圖喔」 → 「暫停」「回地圖」「去健身房」「截圖」. '' where nothing is left or it asks whether it has begun. */
export function requestOf(text) {
  const said = plainOf(text); if (/了[嗎吗]$/.test(said)) return '';
  // Said twice in one breath (「慢一點慢一點」「繼續繼續」) or shouted (「停停停」): the one word it is, in the town and in a show too.
  return said.replace(/^(.{1,6}?)\1+$/u, '$1').replace(/^(?:luna|露娜|教練|教练|老師|老师|欸|那|請|请|麻煩|麻烦|你|幫我|帮我|可不可以|能不能|可以|能|我們|我们|我想要|我想|我要)+/, '').replace(/(?:一下|好不好|好嗎|好吗|可以嗎|可以吗|嗎|吗|吧|喔|哦|啦|囉|啰|謝謝你?|谢谢你?)+$/, '');
}
/** 「可以停一下嗎？我要吃藥」 (issue 2886): a plain ask to stop, and why, in another sentence, or in the same breath when it is written down without a mark. */
const PLEASE = '(?:luna|露娜|老師|老师|教練|教练|那|先|請|请|麻煩|麻烦|你|我們|我们|可不可以|能不能|可以|可否|能|幫我|帮我)*', HALT = '(?:[暫暂]停(?:一?下下?|一[會会][兒儿]?)?|停一?下下?|停一[會会][兒儿]?|等一下下?)';
const STOPS_FOR = new RegExp(`^${PLEASE}${HALT}(?:好[嗎吗]|好不好|可以[嗎吗]|[嗎吗吧喔哦])*$`), STOPS_THEN = new RegExp(`^${PLEASE}${HALT}(?:好[嗎吗]|可以[嗎吗]|[嗎吗吧])*(?:因[為为]|我(?:要|得|去|想|先|吃|有|的?[藥药])|有人|[電电][話话])`);
/** Off for a moment for something of their own (ChengYeh, 2026-12-27): 「我去喝個水」「讓我擦擦汗」「我去開門」「出去一下馬上回來」. By how it is made, not sentence by sentence: the person, wish or leave asked, an errand, and at most
 *  when they are back. What is asked about it (「練完要喝多少水」) has other words there and is none; nor is what somebody else does, or what is the app's (「我去換教練」). */
const BIT = '(?:[一幾几两兩]?(?:[個个口點点杯些把趟條条]|下|會兒|会儿)){0,2}', TAIL = '(?:一下下?|了|[喔哦啊啦吧囉啰耶呀嗎吗]|好[嗎吗]|好不好|可以[嗎吗]|可不可以|行[嗎吗]|先|[謝谢][謝谢]你?|老[師师]|教[練练]|(?:你|[請请])?(?:等|停|[暫暂]停|休息).{0,6}|(?:[馬马]上|等等|等下|等一下|很快|待[會会]|一下|就|再|然[後后]|之?[後后])*(?:回[來来]?|[繼继][續续]|[開开]始|[練练做]).{0,6})*';
const OWN = '(?:[我先想要得讓让去來来能那]|我[們们]|需要|必[須须]|可以|可不可以|能不能|可否|不好意思|抱歉|[趕赶]快|[馬马]上|[現现]在|突然|[起出回上下][去來来]|跑|走|快速|[順顺]便|中途|口?渴了?|好渴|等等|等一下)*';
const CARE = `喝${BIT}(?:[溫温冰熱热冷開开]?水|茶|咖啡|[飲饮]料|果汁|牛奶|[湯汤]|[東东]西)|[補补]充?${BIT}水分?|[裝装倒]${BIT}水|[擦抹拭]{1,2}${BIT}(?:[我身臉脸頭头]上?的?)?(?:汗水?|[臉脸手腳脚]|身[體体]|[額额][頭头]|脖子|眼[鏡镜])|洗${BIT}(?:手|[臉脸]|[澡])|(?:上|用|跑|借)${BIT}(?:[廁厕]所|洗手[間间])|(?:小便|大便|方便)一下|(?:[離离][開开走]?|走[開开]|出去|失陪)(?:一?下下?|一[會会][兒儿]?|[幾几\\d一二三五]+(?:分[鐘钟]?|秒))`;
const GOES_TO = `去(?:(?:[拿取接倒裝装洗擦穿脱脫搬收抱哄餵喂丟丢吃喝尿]|[開开][門门窗燈灯冷電电]|[關关][門门窗燈灯火瓦冷電电]|[換换](?=.{0,3}(?:[衣褲裤襪袜]|尿布))|[顧顾看](?=.{0,2}(?:小孩|孩子|[寶宝][寶宝]|火|爐|炉)))[^，]{0,5}?|[^，看玩逛練练做學学跳試试找上]{1,3}(?:[個个]|一下|一趟)[^，]{0,4}?)`;
const OFF_FOR = new RegExp(`^(?:[^你妳您他她它牠不昨]{0,8}我)?${OWN}(?:${CARE}|${GOES_TO})${TAIL}$`), BACK_SOON = /^(?:[^你妳您他她它牠昨]{0,10})(?:[馬马]上|很快|等等|等下|待[會会]|一下下?|分[鐘钟]?|秒[鐘钟]?)(?:[後后])?(?:就|再)?回[來来](?:喔|哦|啦|啊|吧|[繼继][續续])?$/;
const NOT_OFF = /什[麼么]|怎[麼么]|哪|[誰谁]|多[少久]|[幾几]點|几点|[為为]何|[該该]不|要不要|[剛刚昨完過过]|的[時时]候|[課课]|教[練练].|[動动]作|瑜伽|相[機机]|[鏡镜][頭头]|音[樂乐]|[聲声]音|字幕|地[圖图]|[貓猫狗]|[寵宠]物|[館馆]|小[鎮镇]|第.{1,3}[關关個个]/;
export const offFor = (text) => String(text ?? '').normalize('NFKC').split(/[，,。.！!？?；;、\s]+/).concat(String(text ?? '')).some(part => { const said = plainOf(asWritten(part)).replace(CALLED, ''); return said.length > 1 && said.length <= 30 && !NOT_OFF.test(said) && (OFF_FOR.test(said) || BACK_SOON.test(said)); });
/** exact: the whole sentence is the command, not a word of it in a sentence about something else (a room that takes a description). */
export function classifyUtterance(text, { exact = false } = {}) {
  let normalized = plainOf(text);
  if (normalized.length > 80) return 'unknown';
  normalized = normalized.replace(/^(?:教練|教练|老師|老师)/, '').replace(/^(?:請你|请你|麻煩你|麻烦你|請|请|幫我|帮我|可以(?!了$))/, '');
  // Shouted over and over (「停停停」「暫停暫停」): the one word it is.
  const cry = /^(.{1,4}?)\1+(?:了|啦|啊)*$/u.exec(normalized)?.[1]; if (!exact && (phrases.pause.includes(cry) || /^停+下[來来]$|^等{2,}一下$/.test(normalized))) return 'pause';
  const whole = normalized;
  if (NO_PAUSE.test(whole)) return 'resume';
  if (!exact && whole.length <= 20 && (NOT_READY.test(whole) || HOLD_ON.test(whole) || WAIT_LAST.test(whole)) && !ASKED.test(whole) && !/太快|太慢/.test(whole)) return 'pause';
  for (const [intent, values] of Object.entries(phrases)) if (values.includes(normalized)) return intent;
  if (!/^(?:好|可以|開始|开始)了[嗎吗]$/.test(normalized)) normalized = normalized.replace(/(?:一下|好嗎|好吗|可以嗎|可以吗|嗎|吗)$/, '');
  for (const [intent, values] of Object.entries(phrases)) if (values.includes(normalized)) return intent;
  const bare = exact ? '' : whole.replace(BEFORE, '').replace(AFTER, ''), plain = bare && bare !== whole && PLAIN.find(intent => phrases[intent].includes(bare)); if (plain) return plain;
  // 「今天不想做了」「我今天先這樣」: today's lesson, not this movement.
  const today = exact ? '' : whole.replace(/^[那我]*(?:今天|現在|现在|真的)[我就]*/, '').replace(AFTER, ''); if (today && today !== whole && phrases.pause.includes(today)) return 'pause';
  // Everyday ways of saying the same thing, anywhere in a short sentence.
  if (normalized.length <= 20 && hurts(text) && (!exact || new RegExp(`${PAIN}了?$`).test(normalized))) return 'pause';
  if (!exact && carefulSays(text)) return 'pause'; // in a long sentence too
  if (!exact && STOP.test(whole)) return 'pause';
  if (!exact && offFor(text)) return 'pause';
  if (!exact && NO_REST.test(whole)) return 'resume';
  if (!exact && normalized.length <= 20 && GO_ON.test(normalized) && !/什麼時候|什么时候|幾點|几点/.test(normalized)) return LATER.test(normalized) ? 'pause' : 'resume';
  if (!exact && normalized.length <= 20) for (const [intent, pattern] of LOOSE) if (pattern.test(normalized)) return intent;
  if (!exact && ASKS_POSE.test(whole.replace(ASKING, '').replace(ASKED_SO, ''))) return 'pose';
  if (!exact && String(text).split(/[，,。.？?！!；;、\s]+/).some((part, i, all) => STOPS_FOR.test(plainOf(part)) || i === all.length - 1 && STOPS_THEN.test(whole))) return 'pause';
  return 'unknown';
}

/** 「好」「OK」「我回來了」 to a lesson that stands still: on with it (issue 2640). While it plays they are only talk. */
const BACK = /^(?:我|嗯|那)*(?:好|好的|好喔|好啊|好吧|ok|okay|可以|來吧|来吧|走吧|回來了|回来了|回來|回来|恢復|恢复|恢復上課|恢复上课|播放|[喝吃弄用]完(?:水|了|水了|飯了|饭了)?)$/;
/** 「沒事了」「不痛了」「好多了」 after a stop: well again, so on with what stood still, a lesson or a show, also when her question was a while ago. */
const WELL = /^(?:我|嗯|那|現在|现在|已經|已经|真的|都|[頭头腰背腿腳脚手]|膝[蓋盖]|肩[膀頸颈]|脖子)*(?:[沒没]事|不(?:[痛疼暈晕]|[會会][痛疼暈晕]|不舒服)了|好[多很]了|好很多了?)(?:了|啦|喔|啊)*$/;
export const wellAgain = (text) => WELL.test(onceOf(text));
const NAMED = /^(?:(?:老師|老师|教練|教练)+(?!好$)|(?:luna|露娜)+)(?=.)/; // 「老師好」 is a greeting
/** Any of them: 「好」「我回來了」「沒事了」, her name before them or not. */
export const backAgain = (text) => BACK.test(plainOf(text).replace(NAMED, '')) || wellAgain(text);
/** 「我懷孕了」「高血壓可以做嗎」「誰不能做」: she names some of these aloud herself before a move (issue 2613). */
const CONDITIONS = [/懷孕|怀孕|孕婦|孕妇|孕期|有身孕/, /高血壓|高血压|血壓高|血压高/, /青光眼/, /骨質疏鬆|骨质疏松|骨鬆|骨松/, /椎間盤|椎间盘/], PLACES = [/膝/, /腰/, /背/, /肩/, /頸|颈|脖子/, /手腕/, /腳踝|脚踝/, /髖|髋/], CONDITION = new RegExp(`${CONDITIONS.map(c => c.source).join('|')}|(?:${PLACES.map(c => c.source).join('|')})[^，。]{0,3}(?:不太?好(?!看|意思)|有舊?傷|有旧?伤|受過傷|受过伤|開過刀|开过刀|動過手術|动过手术)|(?:誰|谁|[什哪][麼么些]人|哪些人)(?:不[能要可適适]|要小心|別|别)`);
const HURTS_WHO = /高血壓|青光眼|孕期|懷孕|骨質疏鬆|骨鬆|椎間盤|傷|痛|暈|諮詢|不舒服|壓迫/;
/** Where a lesson's words name the place another way: 「我腰不好」, 「下背或椎間盤有傷」. */
const ALSO = [[/腰/, /腰|背.{0,6}傷|下背|椎間盤/], [/背/, /背.{0,6}傷|下背|腰|椎間盤/], [/手腕/, /手腕|掌根/], [/頸|颈|脖子/, /頸|脖子/]];
/** The pieces of a lesson's caution that say whom it may hurt: about what was named, or else all of them. */
function whoOf(lesson, text = '') { const all = String(lesson.caution || '').split(/[；。]/).map(s => s.trim()).filter(s => HURTS_WHO.test(s)), named = [...CONDITIONS, ...PLACES].filter(c => c.test(text)).map(c => ALSO.find(([said]) => said.source === c.source)?.[1] || c); return named.length ? all.filter(s => named.some(c => c.test(s))) : all; }
/** 「要注意什麼」 names the conditions too, in the caution's own words, and the sore knee or back where there is room. */
const careOf = (lesson) => { const all = whoOf(lesson), must = new Set(all.filter(s => CONDITIONS.some(c => c.test(s)))); let long = [...must].join('').length; for (const s of all) if (!must.has(s) && long + s.length <= 50) { must.add(s); long += s.length; } const who = all.filter(s => must.has(s)); return who.length ? `要小心：${who.join('；')}。` : ''; };
/** The movement a question names (「懷孕可以做三角式嗎」), by its longest name; none: undefined. */
const lessonNamed = (text) => Object.values(ALL_LESSONS).filter(l => GUIDANCE_TIPS[l.id] && [l.name, ...(l.also || [])].some(n => String(text).includes(n))).sort((a, b) => b.name.length - a.name.length)[0];
/** The tip as it is said: whole sentences up to about 110 characters with the caution before it (25 seconds), and the last one, 「有疼痛就馬上停」. Its own cues say the rest in time. */
function tipOf(lesson, care = '') {
  const all = GUIDANCE_TIPS[lesson.id].match(/[^。]+。?/g) || [], end = all.length > 1 ? all.pop() : '', most = Math.max(60, 110 - care.length) - end.length; let out = '';
  for (const s of all) { if (out && out.length + s.length > most) break; out += s; }
  return care + out + end;
}
/** What she says where the 3D could not be loaded. */
export const notLoaded = () => `3D 教練沒有載入成功，請${inApp() ? '關掉 App 再重新打開' : '重新整理頁面'}。`;
const ALL_DONE = '這堂課的動作都做完了，先休息一下。';
export function respondToUtterance(text, { state, pose = null, now = 0 }) {
  const heard = classifyUtterance(text), frame = courseFrame(state.time), asked = (heard === 'unknown' || heard === 'tips') && !frame.complete && CONDITION.test(plainOf(text)) && !/跳過|跳过|不想做|停(?![留多])|休息|(?:沒有?|没有?)(?:懷孕|怀孕|高血|青光|骨|椎)/.test(plainOf(text)) && !/[練练做](?:[什哪]|瑜)/.test(plainOf(text)) ? 'caution' : heard, intent = asked === 'unknown' && !state.playing && state.time > 0 && !frame.complete && backAgain(text) ? 'resume' : asked;
  const reply = (message, action = null) => ({ intent, reply: message, action });
  // It did not load: 「請稍候」 has no end then, and what she knew of a movement was of another one than the person chose.
  if (state.failed && ['slow','normal','repeat','pause','resume','breath','how','tips','current','next','remaining','count','pose'].includes(intent)) return reply(notLoaded());
  if (['slow','normal','repeat','pause','resume'].includes(intent) && !state.ready) return reply(`教練還沒載入完成，請稍候；也可以${inApp() ? '關掉 App 再重新打開' : '重新整理頁面'}。`);
  if (intent === 'hello') return reply('嗨，我在這裡。今天想輕鬆伸展，還是先聊聊怎麼練？準備好可以說開始。');
  // One step slower each time: 1.5× → 1× → 慢 2× (0.5) → 慢 4× (0.25).
  const slower = state.speed > 1 ? 1 : state.speed > .5 ? .5 : .25;
  if (intent === 'slow') {
    const speed = slower, said = { 1: '一倍速', .5: '慢動作兩倍，零點五倍速', .25: '慢動作四倍，零點二五倍速' };
    return state.speed <= .25 ? reply('目前已是最慢的慢動作四倍。') : reply(`好，已調整為${said[speed]}。`, { type:'speed', speed });
  }
  if (intent === 'normal') return state.speed === 1 ? reply('現在就是正常速度。') : reply('好，恢復一倍速。', { type:'speed', speed: 1 });
  if (intent === 'pause') return reply(carefulSays(text) ?? (state.playing ? '好，我等你。準備好再叫我繼續。' : '好，不急，我等你。準備好再叫我繼續。'), { type:'pause', by:'voice-intent' }); // standing still already (the menu, a kitten) too: it is not to go on by itself after
  if (intent === 'resume') {
    if (frame.complete) return /開始|开始/.test(text) ? reply('好，從第一個動作重新帶練。', { type:'repeat' }) : reply('這段課程已完成。想重新練習，可以說再一次。');
    return state.playing ? reply('已經在帶練中，跟著教練慢慢來。') : reply('好，繼續帶練。', { type:'play' });
  }
  if (intent === 'repeat') return reply(frame.complete ? '好，從第一個動作重新帶練。' : `好，再做一次${frame.lesson.name}。`, { type:'repeat' });
  if (intent === 'current') return reply(frame.complete ? ALL_DONE : `現在是${frame.lesson.name}。${frame.label}。`);
  if (intent === 'next') return reply(frame.complete ? ALL_DONE : frame.index < LESSONS.length - 1 ? `下一個動作是${LESSONS[frame.index + 1].name}。` : '這是最後一個動作，結束後就完成課程。');
  if (intent === 'remaining') {
    const seconds = Math.max(0, Math.ceil(COURSE_DURATION - state.time));
    return reply(`課程內容還剩${Math.floor(seconds / 60) ? `${Math.floor(seconds / 60)}分` : ''}${seconds % 60}秒，目前是${state.speed}倍速。`);
  }
  if (intent === 'count') return reply(frame.complete ? ALL_DONE : `這是第${frame.index + 1}個動作，總共${LESSONS.length}個。`);
  if (intent === 'breath') return reply(frame.complete ? ALL_DONE : `${frame.lesson.name}。${frame.lesson.breath || '自然呼吸，不要憋氣'}。`);
  if (intent === 'tips') { const named = lessonNamed(text); if (named) return reply(`${named.name}。${tipOf(named, careOf(named))}`); }
  if (intent === 'how'||intent === 'tips') return reply(frame.complete?'課程已完成，先放鬆休息；想再練習可以按重播。':`${frame.lesson.name}。${tipOf(frame.lesson, intent === 'tips' ? careOf(frame.lesson) : '')}`);
  if (intent === 'caution') { const about = lessonNamed(text) || frame.lesson, who = whoOf(about, String(text)); return reply(`${about.name}：${who.length ? `${who.join('；')}。` : '這個動作沒有特別寫到。'}有這種情況，練之前先問醫師${about.id === frame.lesson.id ? '；不做這個動作，可以說「跳過」' : ''}。`, /慢[一1]?[點点些]/.test(text) && !/[嗎吗?？]/.test(text) && state.speed > .25 ? { type: 'speed', speed: slower } : null); } // 「我膝蓋不好，慢一點」: slower too
  if (intent === 'pose') {
    if (!pose?.active) return reply('相機還沒開啟，暫時看不到你的動作。可以按開啟相機，或直接跟著示範。');
    if (frame.complete) return reply(/做完：/.test(pose.message) ? `${pose.message.split('　')[0]}。` : ALL_DONE);
    const fresh = Number.isFinite(pose.updatedAt) && now - pose.updatedAt <= 2500 && now >= pose.updatedAt;
    if (fresh && pose.valid && pose.say) return reply(`${pose.say}。`); // short, and which way, as she corrects by herself
    if (fresh && !pose.valid && pose.kind === 'setup' && /步|看不到|面向手機/.test(pose.message)) return reply(pose.message);
    if (fresh && !pose.valid && pose.inFrame) return reply('看得到你，全身都在畫面裡。停留的時候我再幫你看。');
    if (!pose.valid || !Number.isFinite(pose.updatedAt) || now - pose.updatedAt > 2500 || now < pose.updatedAt) return reply('目前還沒有穩定的姿勢觀察，請讓全身完整入鏡。我無法保證姿勢正確。');
    return reply(`${pose.message}這只是鏡頭中的有限觀察，不代表整個動作正確。`);
  }
  return reply('我沒聽懂這句。可以說慢一點、再一次、暫停、繼續，或問現在做什麼、還有多久；說「你會什麼」可以聽全部語音指令。');
}
