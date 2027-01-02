# 專案文件索引

更新日期：2026-12-26。docs/ 裡每一份文件都列在這裡（#1668，`tests/docs.test.js` 會檢查）。現行行為以根目錄 README 與原始碼為準。文件只寫現在的做法，以前的寫在哪裡見 [RULES.md](RULES.md)「工作方式」第 18 條；整份不用了的在 [archive/](archive/)。

## 現在的系統

| 文件 | 查閱用途 |
| --- | --- |
| [使用與開發入口](../README.md) | 現行版本、操作、建置與發布 |
| [網頁程式的模組架構](MODULES.md) | 由上而下四層（接線、流程、教練、裝置）、裝置層的模組群（聲音輸出、麥克風、上下兩列、顯示、觸控、場景鏡頭、手機相機、顯示卡、AI、網路） |
| [功能總表](FEATURES.md) | 每一個功能一列：做什麼、程式在哪、各平台差在哪、哪份文件、哪些測試 |
| [規則一覽](RULES.md) | 「一件事一套邏輯」：每件事唯一的規則、寫在哪個檔案、哪個測試守住 |
| [每一段用多少顯示記憶體](MEMORY.md) | 瑜伽館、小鎮、開門、表演、上課各載入什麼、放掉什麼、幾 MB；iPhone 怎麼量 |
| [用語表](TERMS.md) | 畫面上的用語，一件事一個說法 |
| [多平台架構](ARCHITECTURE.md) | 網頁和四個 App 的語音、AI、3D 各由誰做，哪裡不一致，建議怎麼收斂 |
| [App 文件](APPS.md) | Android、Mac、Windows、iPhone 的打包、自我測試、上架與發布流程 |
| [四個平台一起送](STORE.md) | 送哪一版、每個平台還差什麼、13+ 的分級怎麼答、Mac 公證、Microsoft Store 的文字和表單 |
| [iPhone 上架 App Store](STORE_IOS.md) | 送審前的清單、商店文字與截圖、TestFlight |
| [Android 上架 Google Play](STORE_ANDROID.md) | Google Play 的品質清單、商店文字與截圖 |
| [App 建置與測試](BUILD-TEST.md) | 四個 App 在一台 Mac 上怎麼建置、測試，哪些步驟要人動手 |
| [Mac App](MAC_APP.md) | Mac 版做什麼、怎麼建置與測試 |
| [小鎮與關卡](PLAY_LEVELS.md) | 十四棟樓：一關一場表演、一堂課的流程、檔案怎麼分、場地和表演的合約、進門、授權 |
| [蓋一棟自己的樓，加一場表演](../src/buildings/README.md) | **從這裡開始**：clone 下來、打開 Claude Code、講幾句話；給 Claude 的做法、姿勢、規定、怎麼送 PR |
| [蓋一棟樓：進階參考](YOGA_CITY_BUILDING.md) | 積木底下的介面合約：關卡、樓、場地、表演；素材、口白、大小和檢查 |
| [語音操作](VOICE.md) | 固定說法、交給 AI 的句子、為什麼先問再做、教練聲音的回音 |
| [讓 AI 操作（REST 和 MCP）](REMOTE.md) | AI 模式三選一、同一個 Wi-Fi、雲端的 Claude 和 ChatGPT、網頁版的 WebMCP；打開前怎麼講明 |
| [語音 AI 實測](voice-ai-results.md) | 38 句測試句的最新結果（發布時更新） |
| [課程與動作](../src/courses/README.md) | 一個動作一個檔、一個課程一個檔；怎麼加新的 |
| [做一個自己的教練](../coaches/README.md) | 講幾句話讓 AI 做出教練 GLB：安裝、配方、檢查拍照、放進 App |
| [教練的 GLB 怎樣算合格](COACH_GLB_OK.md) | GLB OK：骨架、檔案大小、三角面數、六張檢查照 |
| [教練的身體和真人比](REAL_BODY.md) | 每個部位量到多少、真人建議值、差多少；新的 GLB 都要量 |
| [教練的臉型](COACH_FACE.md) | 照參考圖調輪廓 |
| [Luna 眼球和角膜原型](LUNA_OPAL.md) | 眼瞼取樣、分區反光與三視角檢查 |
| [真人照片 → GLB（實驗性）](PHOTO_COACH.md) | 本機從一張照片做教練 GLB |
| [GLB Release Flow](GLB_RELEASE_FLOW.md) | 所有內建教練的 GLB 前版測試重現、修補驗證、直接合併與上線確認 |
| [改 GLB 的流程](GLB_CHANGE.md) | 改教練模型的步驟、檢查、誰合併 |
| [新的 Luna 要過哪些檢查](GLB_TESTS.md) | 給 ChatGPT：跑哪個指令、每一項的及格數字、怎麼改檢查、過了怎麼合併 |
| [換教練 GLB](GLB_IMPORT.md) | 自備教練模型的交件與匯入規格 |
| [姿勢評估](POSE_EVALUATION.md) | 角度／課程目標與信心限制 |
| [教練姿勢檢查](POSE_REVIEW.md) | 每個姿勢五方向拍照、量角度、對照網路參考 |
| [Luna 正面照與教練的樣子](LUNA_FRONT_RENDER.md) | Blender Workbench Studio 算圖的程式、App 怎麼跟它一樣、比對指令 |
| [共用提示狀態](HINT_STATE.md) | 優先級、TTL、去重與語音分流 |
| [表演的聲音清單](SHOW_CHECKLIST.md) | 每場表演的音樂和口白要檢查的事（issue 218、227） |
| [跳舞](DANCE.md) | 十二支舞：照什麼道理編、舞步、音樂、程式、怎麼檢查、怎麼加 |
| [原創舞曲與 3D MV 製作流程](DANCE_MV.md) | 用 Gemini API（Lyria 4）創作中英文原創舞曲、量 BPM 與真唱字幕對時、多角色（Luna／大肥魚）唱歌對嘴與 1080×1920 3D MV、客製點歌流程與 8 首成品索引 |
| [延遲規格](LATENCY.md) | 從人動到數字更新要多快（issue 220） |
| [測試與驗收](TESTING.md) | 每次推送跑什麼、只能本機跑什麼、測試檔對照 |
| [閉環檢查](LOOP_QA.md) | 不用真人與相機：教練畫面交給 MediaPipe 判斷 |
| [排程與效能](PERFORMANCE.md) | 預設 FPS、自動降規、AI 期限與診斷欄位 |
| [CPU／GPU task 監測](TASK_PERFORMANCE.md) | loading 定義、基準與時間線 |
| [除錯指南](DEBUGGING.md) | 本機 ZIP、錯誤碼、日誌內容與公開資料界線 |
| [版本變更日誌](../CHANGELOG.md) | 逐版設計、修正與行為變化 |
| [問題處理日誌](logs/ISSUES.md) | 使用者症狀、證據、修正與尚未確認原因 |
| [驗證執行日誌](logs/VALIDATION.md) | 各版本實際檢查結果與限制 |
| [回報後端](../report-server/README.md) | Mac 上的回報主機：收回報、開 issue、對外網址 |
| [真實照片骨架測試](../tests/fixtures/README.md) | 測試照片、模型與重製方式 |
| [整個 project 的介紹簡報](slides/yoga-3d-city.pdf) | 82 頁 PDF：人看到的、怎麼運作、GLB 和姿勢、換 Luna 模型的檢查、分工和合作（2026-12-25；大部分照 0.20.42 寫，後兩項照 12 月 25 日寫） |
| [素材與授權](../THIRD_PARTY_ASSETS.md) | 角色、AI 模型與第三方資源來源 |

## 歷史（archive/）

只供查歷史，不是現在的做法：
[DUAL_AVATAR](archive/DUAL_AVATAR.md)、[PERSONAL_AVATAR](archive/PERSONAL_AVATAR.md)、[RETARGETING](archive/RETARGETING.md)、[PRODUCT_ROADMAP](archive/PRODUCT_ROADMAP.md)、[IMPROVEMENT_PLAN](archive/IMPROVEMENT_PLAN.md)、[3D_Yoga_Web_Plan](archive/3D_Yoga_Web_Plan.md)、[TESTING-history](archive/TESTING-history.md)、[PLAY_LEVELS-plan](archive/PLAY_LEVELS-plan.md)、[development-notes](archive/development-notes.md)、[LiteRT-LM 在 Mac／Pixel 4 的實測](archive/LiteRT-Mac-Test.md)、[AI 輔助的照片 → GLB](archive/PHOTO_FLOW_AI.md)、[訓練 PDF 對照](archive/PDF_COMPARE.md)、[自動取景](archive/AUTO_FRAMING.md)、[記憶體診斷](archive/MEMORY_DIAGNOSTICS.md)、[TEST-PLAN](archive/TEST-PLAN.md)（測試計畫，issue 338）。

## 日誌維護方式

- 功能與行為變更寫入 CHANGELOG；問題調查寫入 ISSUES；實際執行結果寫入 VALIDATION，三份不互相複製整段敘述。
- 記錄日期、版本、症狀或指令、可觀察證據與結論；沒有證據時寫「待確認」。
- 不提交原始執行 log、權杖、私鑰、個人帳號或完整問答。
