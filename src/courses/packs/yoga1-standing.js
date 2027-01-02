// The built-in course pack (Yoga 1's standing flows). The page's 「下載範本」 saves it as a .json file
// that a coach can edit (by hand or with an AI) and upload back; README.md says what it holds.
export default {
  "說明": {
    "這是什麼": "Yoga2 的課程包。改這個檔（自己改或請 AI 改），再到瑜伽館的「課程包」上傳，教練就照著做。id 一樣的課程包會取代舊的；「還原」回到原本的。",
    "format": "不要改：yoga2-course-pack/1",
    "id": "課程包的 id：小寫英文、數字、-。上傳 id 一樣的會取代它。",
    "poses": "自己的姿勢，名字: { … }。角度都是「度」。左右都是練的人自己的；教練面對人、像照鏡子，會往她的另一邊做。from：從哪個姿勢開始改（不寫就是站好 stand）。fold 從髖部前彎 0–160（100 以內背打直，再多上身就往下垂，深度前彎；垂下的手會自己扶在小腿或大腿上，很深時手掌或指尖放到墊子上，膝蓋自動留一點彎）；twist 轉身 -70–70（正數往練的人自己的左邊）；knee 深蹲大腿 0–100、shin 小腿 0–60；lean 側彎 -35–35、tilt 從髖部往側邊倒 -80–80（三角式），正數都往練的人自己的右邊；feet 腳尖轉向 { left, right } -45–100（往外轉幾度，往內是負的）；legs 每條腿往外 0–35；arms 兩手從垂下抬起的角度 0–180（90 平舉、166 高舉過頭）；palms 手臂平舉時掌心轉向 -90–90（0 朝下，90 朝前）；chest 上背抬起胸口 0–20；forward 手往前多少 -1–3（0 在身體兩側，2.5 幾乎正前方）；forearm、forearmForward 前臂（不寫就跟手臂一樣，打直）；left、right 只改一邊 { arm, forearm, forward, forearmForward }；lunge 弓步 { front: left 或 right（前腳）, stride 0–60 度（兩腳前後或左右打開，越大前膝彎越深）, wide: true 是戰士二式（左右），false 是戰士一式（前後）, back 後膝往地面彎 0–90 度、後腳跟抬起（只有前後的弓步，例如弓箭步）}；sideSquat 側蹲（先用 legs 30–35 打開雙腳、feet 腳尖朝外）{ leg: left 或 right（彎的那隻腳）, down 0–45 度（20 是蹲一半、42 是蹲到底）, heel: true 是直腿腳跟著地、腳尖朝上，false 是兩腳平踩 }。超出範圍的數字會被拉回範圍內。behind 手到背後 { left, right }（1 從肩膀上方，-1 從下面）；raise 抬起一隻腳 { leg: left 或 right, thigh 大腿往前抬 0–110 度, knee 膝蓋彎 0–130 度 }，另一隻腳站穩；adjust 一個關節一個關節微調，照順序疊上去：[{ joint 哪個關節, toward 往哪邊, degrees 幾度 }]，joint 是 trunk 整個上身、waist 腰、chest 胸、neck、head，和 left_、right_ 加 collar、arm、elbow、wrist、fingers、hip、knee、ankle、toes；toward 是 forward、back、left、right、up、down、turn_left、turn_right，手指用 curl、open；floor 地板姿勢（手機放側面拍，教練轉向側面，相機從側面看）：{ trunk 骨盆到脖子、arch 背（正數胸口抬起像牛，負數拱背像貓）、head 脖子到頭、thigh 大腿、knees 膝蓋各往外開幾度（嬰兒式）、shin 小腿、foot 腳跟到腳尖、arm 上臂、forearm 前臂、hand 手腕到手指 }，都是在身體側面的角度：0 往前、90 往上、-90 往下、-180 往後（站好是 trunk 90、thigh -90、shin -90、foot 0、arm -90）；最低的部位會放到墊子上",
    "lessons": "動作。id、name（20 字內）、also（別的叫法，語音也聽得懂，最多 10 個，可不寫）、english、description、breath（呼吸，30 字內）、hold（建議保持幾秒）、muscle（主要訓練，30 字內）、caution（注意事項，80 字內，用「；」分句）、poseCue（整個動作的一句口令，40 字內）：都顯示在下方文字、tip（要領）、anyDepth（true：前彎到舒服的深度就好，比教練淺不扣分；不寫就是要到教練的深度）、steps、references（這個動作參考哪些，寫 references 裡的 key）、checks（照參考量教練的姿勢）。",
    "references": "這些動作參考的網頁、影片、文章或書：key: { title 標題, url（https:// 開頭）, kind（article 文章、video 影片、pdf、book 書、course 課程、teacher 老師）}。",
    "checks": "每個 check：measure 量什麼、min／max 範圍、say 參考怎麼說、ref 出自哪個 reference。教練停留時量，超出範圍表示我們的動作和參考不合。measure 可以用：kneeBend 膝蓋彎幾度、straightKnee 較直的膝蓋、hipBend 髖彎幾度、trunkForward 上身前傾（負的是後仰）、trunkSide 上身側傾、armRaise 手臂抬幾度（90 平舉）、armRaiseLow 較低的手臂、elbowBend 手肘彎、armGap 兩臂夾角、feetWidth 兩腳寬是肩寬幾倍、kneePastToe 膝蓋過腳尖幾公分、kneeInside 膝蓋比腳踝靠內幾公分、pelvisTurn 骨盆轉幾度、twist 胸口比骨盆多轉幾度。",
    "steps": "每一步：state 是 SETUP（準備）、MOVEMENT（進入動作）、HOLD（停留）、TRANSITION（回到站姿）其中一個；seconds 1–120；pose 是姿勢名字、{ … }、或 [先, 再] 兩個；show 畫面上的字（120 字內）；say 唸出來的短句（20 字內，不寫就唸 show，太長會被拒）。教練在這一步裡慢慢到那個姿勢。",
    "courses": "課程：id、name（不能和別的課程同名，語音要分得出來）、lessons 列出動作的 id，照順序做。",
    "可以用的姿勢名字": "stand（站好）和這個檔 poses 裡的。",
    "相機": "相機照著每一步的姿勢自動判斷，不用另外寫：手臂高度和手肘、側彎、雙腳打開，以及前彎（fold）、深蹲（knee）、轉身（twist）、弓步前膝（lunge）。只會提醒「還不夠」，不會叫人做得更深。"
  },
  "format": "yoga2-course-pack/1",
  "id": "y1",
  "name": "瑜伽一 站姿與地板課程",
  "about": "從瑜伽一（github.com/WangChengYeh/Yoga）搬來的站姿動作。",
  "poses": {
    "tall": {
      "arms": 11.5,
      "forward": -0.05
    },
    "arms-wide": {
      "arms": 90
    },
    "reach-up": {
      "arms": 166,
      "forward": 0
    },
    "fold-half": {
      "fold": 112,
      "arms": 5,
      "forward": 0.2
    },
    "fold-deep": {
      "fold": 145,
      "arms": 10,
      "forward": 0.7
    },
    "arms-ahead": {
      "arms": 88,
      "forward": 9,
      "palms": 90
    },
    "twist-left": {
      "twist": 45.8,
      "arms": 88,
      "forward": 9,
      "palms": 90
    },
    "twist-right": {
      "from": "twist-left",
      "twist": -45.8
    },
    "squat": {
      "legs": 10,
      "knee": 80,
      "shin": 30,
      "fold": 32,
      "arms": 85,
      "forward": 9,
      "feet": {
        "left": 16,
        "right": 16
      }
    },
    "warrior-1": {
      "arms": 166.2,
      "lunge": {
        "front": "right",
        "stride": 47,
        "wide": false
      },
      "feet": {
        "left": 45
      }
    },
    "warrior-1-left": {
      "arms": 166.2,
      "lunge": {
        "front": "left",
        "stride": 47,
        "wide": false
      },
      "feet": {
        "right": 45
      }
    },
    "warrior-2": {
      "arms": 90,
      "lunge": {
        "front": "right",
        "stride": 51,
        "wide": true
      },
      "feet": {
        "right": 90,
        "left": -15
      }
    },
    "warrior-2-left": {
      "arms": 90,
      "lunge": {
        "front": "left",
        "stride": 51,
        "wide": true
      },
      "feet": {
        "left": 90,
        "right": -15
      }
    },
    "tree-left-chest": {
      "tree": "left",
      "palms": -35,
      "left": {
        "arm": 11,
        "forearm": 256,
        "forward": 0.4,
        "forearmForward": 0.5
      },
      "right": {
        "arm": 11,
        "forearm": 256,
        "forward": 0.4,
        "forearmForward": 0.5
      },
      "adjust": [
        {
          "joint": "left_wrist",
          "toward": "up",
          "degrees": 85
        },
        {
          "joint": "right_wrist",
          "toward": "up",
          "degrees": 85
        }
      ]
    },
    "tree-right-chest": {
      "tree": "right",
      "palms": -35,
      "left": {
        "arm": 11,
        "forearm": 256,
        "forward": 0.4,
        "forearmForward": 0.5
      },
      "right": {
        "arm": 11,
        "forearm": 256,
        "forward": 0.4,
        "forearmForward": 0.5
      },
      "adjust": [
        {
          "joint": "left_wrist",
          "toward": "up",
          "degrees": 85
        },
        {
          "joint": "right_wrist",
          "toward": "up",
          "degrees": 85
        }
      ]
    },
    "tree-left": {
      "tree": "left",
      "arms": 170
    },
    "tree-right": {
      "tree": "right",
      "arms": 170
    },
    "triangle-right": {
      "legs": 30,
      "tilt": 70,
      "left": {
        "arm": 110
      },
      "right": {
        "arm": 70
      },
      "feet": {
        "right": 90,
        "left": -15
      }
    },
    "triangle-left": {
      "legs": 30,
      "tilt": -70,
      "left": {
        "arm": 70
      },
      "right": {
        "arm": 110
      },
      "feet": {
        "left": 90,
        "right": -15
      }
    },
    "table": {
      "floor": {
        "trunk": 8,
        "head": 0,
        "thigh": -90,
        "shin": -180,
        "foot": -180,
        "arm": -90,
        "forearm": -90,
        "hand": 0
      }
    },
    "cow": {
      "floor": {
        "trunk": 8,
        "arch": 30,
        "head": 35,
        "thigh": -90,
        "shin": -180,
        "foot": -180,
        "arm": -90,
        "forearm": -90,
        "hand": 0
      }
    },
    "cat": {
      "floor": {
        "trunk": 14,
        "arch": -65,
        "head": -70,
        "thigh": -90,
        "shin": -180,
        "foot": -180,
        "arm": -90,
        "forearm": -90,
        "hand": 0
      }
    },
    "child": {
      "floor": {
        "trunk": 5,
        "head": -45,
        "thigh": -15,
        "knees": 30,
        "shin": -180,
        "foot": -180,
        "arm": -25,
        "forearm": -8,
        "hand": -3
      }
    },
    "prone": {
      "floor": {
        "trunk": 8,
        "head": -48,
        "thigh": -169,
        "shin": -178,
        "foot": -180,
        "arm": -175,
        "forearm": -31,
        "hand": -5
      }
    },
    "cobra-low": {
      "floor": {
        "trunk": 27,
        "arch": 6,
        "head": 40,
        "thigh": -170,
        "shin": -178,
        "foot": -180,
        "arm": -150,
        "forearm": -45,
        "hand": 0
      }
    },
    "cobra": {
      "floor": {
        "trunk": 50,
        "arch": 34,
        "head": 58,
        "thigh": -174,
        "shin": -178,
        "foot": -180,
        "arm": -94,
        "forearm": -80,
        "hand": 0
      }
    },
    "down-dog": {
      "floor": {
        "trunk": -45,
        "head": -60,
        "thigh": -120,
        "shin": -120,
        "foot": 0,
        "arm": -45,
        "forearm": -45,
        "hand": 0
      }
    },
    "triangle-ready-right": {
      "legs": 30,
      "arms": 90,
      "feet": {
        "right": 90,
        "left": -15
      }
    },
    "triangle-ready-left": {
      "legs": 30,
      "arms": 90,
      "feet": {
        "left": 90,
        "right": -15
      }
    },
    "warrior-1-ready": {
      "lunge": {
        "front": "right",
        "stride": 28,
        "wide": false
      },
      "feet": {
        "left": 45
      }
    },
    "warrior-1-ready-left": {
      "lunge": {
        "front": "left",
        "stride": 28,
        "wide": false
      },
      "feet": {
        "right": 45
      }
    },
    "warrior-2-ready": {
      "arms": 38,
      "legs": 35,
      "feet": {
        "right": 90,
        "left": -15
      }
    },
    "warrior-2-ready-left": {
      "arms": 38,
      "legs": 35,
      "feet": {
        "left": 90,
        "right": -15
      }
    },
    "warrior-1-reach": {
      "from": "warrior-1-ready",
      "arms": 166.2
    },
    "warrior-1-reach-left": {
      "from": "warrior-1-ready-left",
      "arms": 166.2
    },
    "squat-ready": {
      "legs": 10,
      "feet": {
        "left": 16,
        "right": 16
      }
    },
    "side-squat-ready": {
      "legs": 33,
      "feet": {
        "left": 35,
        "right": 35
      },
      "palms": -35,
      "left": {
        "arm": 11,
        "forearm": 256,
        "forward": 0.4,
        "forearmForward": 0.5
      },
      "right": {
        "arm": 11,
        "forearm": 256,
        "forward": 0.4,
        "forearmForward": 0.5
      },
      "adjust": [
        {
          "joint": "left_wrist",
          "toward": "up",
          "degrees": 85
        },
        {
          "joint": "right_wrist",
          "toward": "up",
          "degrees": 85
        }
      ]
    },
    "side-squat-half": {
      "from": "side-squat-ready",
      "sideSquat": {
        "leg": "right",
        "down": 20,
        "heel": false
      }
    },
    "side-squat": {
      "from": "side-squat-ready",
      "sideSquat": {
        "leg": "right",
        "down": 42,
        "heel": true
      }
    },
    "side-squat-half-left": {
      "from": "side-squat-ready",
      "sideSquat": {
        "leg": "left",
        "down": 20,
        "heel": false
      }
    },
    "side-squat-left": {
      "from": "side-squat-ready",
      "sideSquat": {
        "leg": "left",
        "down": 42,
        "heel": true
      }
    }
  },
  "references": {
    "cc-mountain": {
      "title": "Cleveland Clinic：Mountain Pose",
      "url": "https://health.clevelandclinic.org/mountain-pose",
      "kind": "article"
    },
    "pdf-training": {
      "title": "運動訓練重點整理（人提供的 PDF）",
      "url": "https://github.com/WangChengYeh/Yoga2/blob/main/docs/references/exercise-analysis.pdf",
      "kind": "pdf"
    },
    "yj-upward-salute": {
      "title": "Yoga Journal：Upward Salute",
      "url": "https://www.yogajournal.com/poses/upward-salute/",
      "kind": "article"
    },
    "yj-forward-bend": {
      "title": "Yoga Journal：Standing Forward Bend",
      "url": "https://www.yogajournal.com/poses/standing-forward-bend-2",
      "kind": "article"
    },
    "yi-forward-bend": {
      "title": "Yoga International：Standing Forward Bend",
      "url": "https://yogainternational.com/article/view/standing-forward-bend",
      "kind": "article"
    },
    "aol-standing-twist": {
      "title": "Art of Living：Standing Spinal Twist (Katichakrasana)",
      "url": "https://www.artofliving.org/yoga/yoga-poses/standing-spinal-twist",
      "kind": "article"
    },
    "cc-squat": {
      "title": "Cleveland Clinic：Proper squat form",
      "url": "https://health.clevelandclinic.org/proper-squat-form",
      "kind": "article"
    },
    "sweat-squat": {
      "title": "Sweat：How to do a squat properly",
      "url": "https://sweat.com/blogs/fitness/squats",
      "kind": "article"
    },
    "liforme-warrior-1": {
      "title": "Liforme：How to Do Warrior I",
      "url": "https://liforme.com/blogs/blog/how-to-do-warrior-one",
      "kind": "article"
    },
    "yi-warrior-1": {
      "title": "Yoga International：Five Things You Might Not Know About Warrior I",
      "url": "https://yogainternational.com/article/view/five-things-you-might-not-know-about-warrior-i",
      "kind": "article"
    },
    "yi-warrior-2": {
      "title": "Yoga International：The Five Most Common Alignment Mistakes in Warrior II",
      "url": "https://yogainternational.com/article/view/the-five-most-common-alignment-mistakes-in-warrior-ii",
      "kind": "article"
    },
    "yj-tree": {
      "title": "Yoga Journal：Tree Pose (Vrksasana)",
      "url": "https://www.yogajournal.com/poses/tree-pose/",
      "kind": "article"
    },
    "yi-triangle": {
      "title": "Yoga International：Trikonasana Tricks: 7 Tips for Refining Your Triangle Pose",
      "url": "https://yogainternational.com/article/view/trikonasana-tricks-7-tips-for-refining-your-triangle-pose/",
      "kind": "article"
    },
    "yj-cat-cow": {
      "title": "Yoga Journal：Cow Pose (Bitilasana)",
      "url": "https://www.yogajournal.com/poses/cow-pose/",
      "kind": "article"
    },
    "yj-child": {
      "title": "Yoga Journal：Child's Pose (Balasana)",
      "url": "https://www.yogajournal.com/poses/child-s-pose/",
      "kind": "article"
    },
    "yj-cobra": {
      "title": "Yoga Journal：Cobra Pose (Bhujangasana)",
      "url": "https://www.yogajournal.com/poses/cobra-pose-2/",
      "kind": "article"
    },
    "yj-down-dog": {
      "title": "Yoga Journal：Downward-Facing Dog (Adho Mukha Svanasana)",
      "url": "https://www.yogajournal.com/poses/downward-facing-dog/",
      "kind": "article"
    },
    "ros-bones": {
      "title": "Royal Osteoporosis Society：Exercise safely for bones",
      "url": "https://www.theros.org.uk/information-and-support/exercise/how-to-exercise-safely-for-bones/",
      "kind": "article"
    },
    "yi-hypertension": {
      "title": "Yoga International：5 Poses to Reduce Hypertension",
      "url": "https://yogainternational.com/article/view/5-poses-to-reduce-hypertension",
      "kind": "article"
    },
    "yb-cobra": {
      "title": "Yoga Basics：Cobra Pose",
      "url": "https://www.yogabasics.com/asana/cobra/",
      "kind": "article"
    },
    "webmd-cobra": {
      "title": "WebMD：How to Do Cobra Pose",
      "url": "https://www.webmd.com/fitness-exercise/how-to-do-cobra-pose",
      "kind": "article"
    },
    "pe-warrior-1": {
      "title": "PharmEasy：Virabhadrasana",
      "url": "https://pharmeasy.in/blog/health-fitness-benefits-of-virabhadrasana-and-how-to-do-it/",
      "kind": "article"
    },
    "grimaldi-hip": {
      "title": "Dr Alison Grimaldi：3 Yoga Poses to Modify for Hip Pain",
      "url": "https://dralisongrimaldi.com/blog/3-yoga-poses-to-modify-for-hip-pain/",
      "kind": "article"
    },
    "yj-cat": {
      "title": "Yoga Journal：Cat Pose (Marjaryasana)",
      "url": "https://www.yogajournal.com/poses/cat-pose/",
      "kind": "article"
    },
    "cd-arm-circles": {
      "title": "ColumbiaDoctors：Arm Circles",
      "url": "https://www.columbiadoctors.org/health-library/multimedia/arm-circles/",
      "kind": "article"
    },
    "yuo-forward-bend": {
      "title": "YogaUOnline：Standing Forward Bend",
      "url": "https://yogauonline.com/yoga-poses/standing-forward-bend/",
      "kind": "article"
    },
    "pt-twist": {
      "title": "Peloton：Yoga Twists",
      "url": "https://www.onepeloton.com/blog/yoga-twists",
      "kind": "article"
    },
    "weil-warrior-1": {
      "title": "Dr. Weil：Warrior I Pose",
      "url": "https://www.drweil.com/health-wellness/balanced-living/exercise-fitness/warrior-i-pose/",
      "kind": "article"
    },
    "weil-warrior-2": {
      "title": "Dr. Weil：Warrior II Pose",
      "url": "https://www.drweil.com/?p=101440",
      "kind": "article"
    },
    "weil-tree": {
      "title": "Dr. Weil：Tree Pose",
      "url": "https://www.drweil.com/health-wellness/balanced-living/exercise-fitness/tree-pose/",
      "kind": "article"
    },
    "yu-tree": {
      "title": "YogaUOnline: Tree Pose",
      "url": "https://yogauonline.com/yoga-poses/tree-pose/",
      "kind": "article"
    },
    "aol-triangle": {
      "title": "Art of Living：Triangle Pose (Trikonasana)",
      "url": "https://www.artofliving.org/us-en/blog/yoga/poses/triangle-pose",
      "kind": "article"
    },
    "yuo-triangle": {
      "title": "YogaUOnline：Triangle Pose",
      "url": "https://yogauonline.com/yoga-poses/triangle-pose/",
      "kind": "article"
    },
    "ijoy-triangle": {
      "title": "International Journal of Yoga 2018：三角式停住時哪些肌肉用力（一個人，多數是模擬）",
      "url": "https://pmc.ncbi.nlm.nih.gov/articles/PMC6134746",
      "kind": "article"
    },
    "hlbc-cat-cow": {
      "title": "HealthLinkBC：Yoga: Cat-Cow Pose",
      "url": "https://www.healthlinkbc.ca/healthwise/yoga-cat-cow-pose",
      "kind": "article"
    },
    "cc-down-dog": {
      "title": "Cleveland Clinic：Downward Dog (Adho Mukha Svanasana)",
      "url": "https://health.clevelandclinic.org/downward-dog-adho-mukha-svanasana",
      "kind": "article"
    },
    "ace-side-lunge": {
      "title": "ACE：Side Lunge",
      "url": "https://www.acefitness.org/resources/everyone/exercise-library/50/side-lunge/",
      "kind": "article"
    },
    "liforme-side-lunge": {
      "title": "Liforme：Side Lunge Pose (Skandasana)",
      "url": "https://liforme.com/blogs/blog/side-lunge-pose-skandasana",
      "kind": "article"
    },
    "gaia-side-lunge": {
      "title": "Gaia：Skandasana, Side Lunge Pose",
      "url": "https://gaia.com/article/ardha-malasana-half-squat-pose",
      "kind": "article"
    }
  },
  "lessons": [
    {
      "id": "mountain",
      "name": "山式暖身",
      "english": "Mountain warm-up",
      "description": "山式的變化：站穩，雙手平舉，把脊椎往上延伸，肩膀放鬆。",
      "breath": "鼻吸鼻吐，每次呼吸 4 秒",
      "hold": 30,
      "muscle": "全身姿勢肌群、核心、足弓",
      "caution": "雙腳平均承重，膝蓋不鎖死；肩膀下沉遠離耳朵，頭頂向上延伸。",
      "poseCue": "站直、肩膀下沉、雙手平舉到肩高。",
      "tip": "重量平均放在雙腳，肩膀往下放鬆，膝蓋保持微微彈性，慢慢吸氣吐氣。有疼痛就馬上停。",
      "from": "01_mountain_warmup.flow.json",
      "photo": {
        "image": "https://cdn.yogajournal.com/wp-content/uploads/2021/10/YJ_Mountain-Pose_Andrew-Clark_2400x1350.png",
        "page": "https://www.yogajournal.com/poses/mountain-pose/",
        "drive": "https://drive.google.com/file/d/191XRfJBk90mrXxxSVVbxWlGj6hF7Qg-b/view",
        "file": "yj-mountain.png",
        "view": "front",
        "checked": "2026-12-21",
        "result": {
          "hands": "停留雙手平舉、手心朝下，是這一課的變化（照片是垂放）",
          "feet": "雙腳平行朝前、腳掌貼地",
          "arms": "停留平舉到肩高（這一課的變化）；上下動作時垂在身側",
          "legs": "兩腿伸直、膝蓋朝前",
          "trunk": "直立、骨盆正",
          "head": "正視前方，沒有變形"
        }
      },
      "steps": [
        {
          "state": "SETUP",
          "seconds": 3,
          "pose": "stand",
          "show": "雙腳穩穩踩地，站到墊子的中央。",
          "say": "山式暖身，雙腳踩穩。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 4,
          "pose": "arms-wide",
          "show": "吸氣，雙手從身體兩側平舉，把脊椎慢慢往上延伸，肩膀放鬆。",
          "say": "吸氣，雙手平舉。"
        },
        {
          "state": "HOLD",
          "seconds": 30,
          "pose": "arms-wide",
          "show": "保持平舉，感覺頭頂往上，腳掌穩定往下。",
          "say": "頭頂往上，腳掌往下。"
        },
        {
          "state": "TRANSITION",
          "seconds": 3,
          "pose": "stand",
          "show": "吐氣，雙手慢慢放下，準備進入下一個動作。",
          "say": "吐氣，雙手放下。"
        }
      ],
      "references": [
        "cc-mountain",
        "cd-arm-circles"
      ],
      "checks": [
        {
          "measure": "feetWidth",
          "min": 0.5,
          "max": 1.3,
          "say": "雙腳約與髖同寬",
          "ref": "cc-mountain"
        },
        {
          "measure": "trunkForward",
          "min": -5,
          "max": 5,
          "say": "上身直立，不往前倒也不拱腰後仰",
          "ref": "cc-mountain"
        },
        {
          "measure": "armRaise",
          "min": 70,
          "max": 110,
          "say": "手臂平舉到肩膀高度",
          "ref": "cd-arm-circles"
        }
      ]
    },
    {
      "id": "morning-sun",
      "name": "晨光山式",
      "english": "Morning sun",
      "description": "早晨的山式，雙手上舉過頭，脊椎向上、胸口打開。",
      "breath": "吸氣雙手上舉，吐氣慢慢放下；鼻吸鼻吐，每次呼吸 4 秒",
      "hold": 30,
      "muscle": "全身姿勢肌群、核心、足弓",
      "caution": "肩頸傷、高血壓：手放胸前，不要舉過頭；雙腳平均承重，膝蓋不鎖死；肩膀下沉遠離耳朵，頭頂向上延伸。",
      "poseCue": "雙手上舉、手心相對、肩膀下沉。",
      "tip": "雙手往上舉時肩膀放鬆往下，不要聳肩；脊椎向上、胸口打開。肩、頸有傷，不要舉過頭；頭暈就把手放下。有疼痛就馬上停。",
      "from": "11_morning_sun.flow.json",
      "photo": {
        "image": "https://cdn.yogajournal.com/wp-content/uploads/2008/02/Upward-Salute_Andrew-Clark.jpg",
        "page": "https://www.yogajournal.com/poses/upward-salute/",
        "drive": "https://drive.google.com/file/d/1mf-qVXyL-BYr-qoSE58ldvfkYIDx30Ag/view",
        "file": "yj-upward-salute.jpg",
        "view": "front45",
        "checked": "2026-12-24",
        "result": {
          "hands": "手心相對、手指朝上",
          "feet": "雙腳平行朝前、貼地",
          "arms": "雙臂伸直上舉、在耳朵旁",
          "legs": "兩腿伸直",
          "trunk": "直立、不後仰",
          "head": "正視前方，沒有變形"
        }
      },
      "steps": [
        {
          "state": "SETUP",
          "seconds": 3,
          "pose": "stand",
          "show": "站到墊子中央，雙腳穩穩踩地，讓早晨的呼吸慢慢展開。",
          "say": "晨光山式；肩頸傷、高血壓手放胸前。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 4,
          "pose": "reach-up",
          "show": "吸氣，雙手從兩側往上舉過頭，脊椎向上延伸，胸口打開。",
          "say": "吸氣，雙手上舉。"
        },
        {
          "state": "HOLD",
          "seconds": 30,
          "pose": "reach-up",
          "show": "保持雙手上舉，肩膀遠離耳朵，肋骨不往前推，呼吸穩定。",
          "say": "保持山式，穩定呼吸。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 4,
          "pose": "arms-wide",
          "show": "吐氣，雙手從兩側慢慢放到肩高，肩頸放鬆，脊椎持續向上拉長。",
          "say": "吐氣，雙手放到肩高。"
        },
        {
          "state": "TRANSITION",
          "seconds": 3,
          "pose": "stand",
          "show": "雙手放回身體兩側，站穩，自然呼吸。",
          "say": "雙手放下，準備銜接。"
        }
      ],
      "references": [
        "yj-upward-salute",
        "cc-mountain",
        "yi-hypertension"
      ],
      "checks": [
        {
          "measure": "armRaise",
          "min": 150,
          "say": "雙手舉過頭",
          "ref": "yj-upward-salute"
        },
        {
          "measure": "trunkForward",
          "min": -5,
          "max": 5,
          "say": "上身直立，不往前倒也不拱腰後仰",
          "ref": "yj-upward-salute"
        },
        {
          "measure": "feetWidth",
          "min": 0.5,
          "max": 1.3,
          "say": "雙腳約與髖同寬",
          "ref": "cc-mountain"
        }
      ]
    },
    {
      "id": "fold",
      "name": "站姿前彎",
      "english": "Standing forward fold",
      "anyDepth": true,
      "description": "從髖部慢慢前彎，背保持長，再慢慢起身。",
      "breath": "吐氣從髖部往前彎，吸氣慢慢起身",
      "hold": 16,
      "muscle": "腿後肌群、下背、小腿",
      "caution": "從髖部折疊、背保持長，膝蓋可微彎不鎖死；不硬壓深度，起身要慢；高血壓、頭暈或青光眼不要久停低頭；骨質疏鬆、椎間盤或腿後肌傷先諮詢。",
      "tip": "雙腳與髖同寬，膝蓋放鬆不鎖死。先不要低頭壓下去，胸口打開，讓背變長。背打直，再從髖部往前。大腿後側很緊時，膝蓋微彎，讓背先拉長。不需要再壓更深，先穩住呼吸，讓背和大腿慢慢放鬆。如果感覺拉扯太強，身體退回一點，保持安全伸展。不要突然抬頭或快速起身，慢慢回來。有疼痛就馬上停。",
      "from": "02_forward_fold_main.flow.json",
      "photo": {
        "image": "https://cdn.yogajournal.com/wp-content/uploads/2022/05/forward-bend-andrew-clark.jpg",
        "page": "https://www.yogajournal.com/poses/standing-half-forward-bend/",
        "drive": "https://drive.google.com/file/d/1T4aAKa1ANspRVpcyoyx2v_czIO9sn_za/view",
        "file": "yj-half-forward-bend.jpg",
        "view": "side",
        "checked": "2026-12-24",
        "result": {
          "hands": "手掌扶在小腿上",
          "feet": "雙腳平行朝前、貼地",
          "arms": "手臂往下、手肘微彎",
          "legs": "膝蓋微彎不鎖死、髖部略往後",
          "trunk": "從髖部折到比水平再低一點，背拉長",
          "head": "頭頸放鬆往下，沒有變形"
        }
      },
      "steps": [
        {
          "state": "SETUP",
          "seconds": 4,
          "pose": "stand",
          "show": "站穩，雙腳與髖同寬，膝蓋放鬆、不要鎖死。",
          "say": "雙腳與髖同寬；高血壓、青光眼別久停。"
        },
        {
          "state": "SETUP",
          "seconds": 3,
          "pose": "tall",
          "show": "吸氣，把背拉長，胸口打開。",
          "say": "吸氣，把背拉長。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 5,
          "pose": "fold-half",
          "show": "吐氣，從髖部慢慢往前傾，不是用脖子或上背硬壓。",
          "say": "吐氣，從髖部前傾。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 5,
          "pose": "fold-half",
          "show": "膝蓋不鎖死，緊的話可以微彎；舒服就好，雙手扶在小腿或大腿上。",
          "say": "膝蓋可微彎，舒服就好。"
        },
        {
          "state": "HOLD",
          "seconds": 8,
          "pose": "fold-half",
          "show": "停在這裡，肩膀放鬆，呼吸保持穩定，不要憋氣。",
          "say": "停在這裡，不要憋氣。"
        },
        {
          "state": "HOLD",
          "seconds": 8,
          "pose": "fold-half",
          "show": "再維持一下。吸氣感覺背拉長，吐氣讓身體自然沉一點點。",
          "say": "吸氣背長，吐氣放鬆。"
        },
        {
          "state": "TRANSITION",
          "seconds": 5,
          "pose": "stand",
          "show": "準備回來。吸氣，膝蓋微彎、雙手扶大腿，背打直從髖部起身。",
          "say": "背打直，從髖部起身。"
        },
        {
          "state": "TRANSITION",
          "seconds": 3,
          "pose": "stand",
          "show": "回到中間，肩膀放鬆，感覺大腿後側和背部的伸展。",
          "say": "回到中間，肩膀放鬆。"
        }
      ],
      "references": [
        "yj-forward-bend",
        "yi-forward-bend",
        "yuo-forward-bend",
        "pdf-training"
      ],
      "checks": [
        {
          "measure": "hipBend",
          "min": 85,
          "say": "從髖關節往前彎，不只是彎背",
          "ref": "pdf-training"
        },
        {
          "measure": "kneeBend",
          "max": 25,
          "say": "膝蓋可以微彎，不鎖死也不深蹲",
          "ref": "yi-forward-bend"
        },
        {
          "measure": "feetWidth",
          "min": 0.5,
          "max": 1.3,
          "say": "雙腳與髖同寬",
          "ref": "yj-forward-bend"
        }
      ]
    },
    {
      "id": "fold-flex",
      "name": "前彎柔軟度",
      "english": "Forward fold for flexibility",
      "anyDepth": true,
      "description": "背部平直地從髖部折疊，停留讓大腿後側伸展。",
      "breath": "吐氣往前彎，吸氣拉長背",
      "hold": 20,
      "muscle": "腿後肌群、下背、小腿",
      "caution": "從髖部折疊、背保持長，膝蓋可微彎不鎖死；不硬壓深度，起身要慢；高血壓、頭暈或青光眼不要久停低頭；骨質疏鬆、椎間盤或腿後肌傷先諮詢。",
      "tip": "先把重心放到腳掌中央，膝蓋微微放鬆，不要鎖死。先打開胸口，再把背拉長。不要聳肩。把腰背打直，再從髖部前傾，不要用背往下彎。膝蓋可以微彎；拉伸要在大腿後側中段，不在膝蓋後方，也不在坐骨旁邊。感覺太緊就退回一點，保持呼吸平穩，讓身體自然放鬆。不需要追求深度，維持呼吸比壓更深重要。不要突然直起來，膝蓋微彎、背打直，慢慢從髖部起身。有疼痛就馬上停。",
      "from": "06_forward_fold_flexibility.flow.json",
      "photo": {
        "image": "https://cdn.yogajournal.com/wp-content/uploads/2021/11/Standing-Forward-Bend_Andrew-Clark_1.jpg",
        "page": "https://www.yogajournal.com/poses/standing-forward-bend/",
        "drive": "https://drive.google.com/file/d/1TmMoQDkSfKZhfMKrYzcjGGIFgKW4kgRV/view",
        "file": "yj-standing-forward-bend.jpg",
        "view": "side",
        "checked": "2026-12-24",
        "result": {
          "hands": "手掌或指尖放在墊子上、在腳的兩旁",
          "feet": "雙腳平行朝前、貼地",
          "arms": "手臂垂向地板",
          "legs": "膝蓋微彎不鎖死、髖部在腳上方",
          "trunk": "上身往下垂、靠向腿",
          "head": "頭頂朝下、在小腿前面，沒有變形"
        }
      },
      "steps": [
        {
          "state": "SETUP",
          "seconds": 5,
          "pose": "stand",
          "show": "站直，雙腳與髖同寬，膝蓋放鬆、不要鎖死，感覺腳掌穩穩踩地。",
          "say": "雙腳與髖同寬；高血壓、青光眼別久停。"
        },
        {
          "state": "SETUP",
          "seconds": 4,
          "pose": "tall",
          "show": "吸氣，把脊椎往上拉長，胸口打開，肩膀放鬆往下沉。",
          "say": "吸氣，脊椎拉長。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 6,
          "pose": "fold-half",
          "show": "吐氣，從髖部開始折疊，保持背部平直，雙手輕輕往下延伸。",
          "say": "吐氣，從髖部折疊。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 5,
          "pose": "fold-deep",
          "show": "繼續前傾，手掌或指尖放到墊子上，或扶在腿上，大腿後側有拉伸感就好。",
          "say": "繼續前傾，手往下。"
        },
        {
          "state": "HOLD",
          "seconds": 10,
          "pose": "fold-deep",
          "show": "停在這裡。完全放鬆頭頸，讓上半身的重量自然往下，不要用力壓。",
          "say": "停住，頭頸放鬆。"
        },
        {
          "state": "HOLD",
          "seconds": 10,
          "pose": "fold-deep",
          "show": "吐氣放鬆，不用壓。讓身體慢慢放鬆，拉伸在大腿後側；下背緊就多彎膝蓋。",
          "say": "吐氣放鬆，不用壓。"
        },
        {
          "state": "TRANSITION",
          "seconds": 5,
          "pose": "stand",
          "show": "準備起身。吸氣，膝蓋微彎、雙手扶大腿，背打直從髖部慢慢起身。",
          "say": "吸氣，背打直起身。"
        },
        {
          "state": "TRANSITION",
          "seconds": 4,
          "pose": "stand",
          "show": "回到站姿，感覺大腿後側和背部的放鬆感。深呼吸兩口，感受剛才的效果。",
          "say": "回到站姿，深呼吸。"
        }
      ],
      "references": [
        "yj-forward-bend",
        "yi-forward-bend",
        "yuo-forward-bend",
        "pdf-training"
      ],
      "checks": [
        {
          "measure": "hipBend",
          "min": 80,
          "say": "從髖關節往前彎，不只是彎背",
          "ref": "pdf-training"
        },
        {
          "measure": "kneeBend",
          "max": 25,
          "say": "膝蓋可以微彎，不鎖死也不深蹲",
          "ref": "yi-forward-bend"
        },
        {
          "measure": "feetWidth",
          "min": 0.5,
          "max": 1.3,
          "say": "雙腳與髖同寬",
          "ref": "yj-forward-bend"
        }
      ]
    },
    {
      "id": "evening",
      "name": "晚間放鬆前彎",
      "english": "Evening cool-down fold",
      "anyDepth": true,
      "description": "很慢的前彎，讓身體放鬆下來。",
      "breath": "吐氣往前彎放鬆，吸氣慢慢起身",
      "hold": 24,
      "muscle": "腿後肌群、下背、小腿",
      "caution": "從髖部折疊、背保持長，膝蓋可微彎不鎖死；不硬壓深度，起身要慢；高血壓、頭暈或青光眼不要久停低頭；骨質疏鬆、椎間盤或腿後肌傷先諮詢。",
      "tip": "把注意力帶到呼吸上，讓身體慢慢靜下來。不用硬撐背，讓呼吸自然帶動脊椎延伸。放慢速度，這不是測試你的柔軟度，是讓身體放鬆。不需要到最深的地方，找到今天舒服的範圍就停下來。如果覺得太緊，稍微彎一下膝蓋，讓背部放鬆比較重要。呼吸是你的工具，吸氣空間延伸，吐氣重量釋放。不要快速起身，頭暈是起太快造成的，慢慢來。有疼痛就馬上停。",
      "from": "10_evening_cooldown.flow.json",
      "photo": {
        "image": "https://cdn.yogajournal.com/wp-content/uploads/2021/11/Standing-Forward-Bend_Andrew-Clark_1.jpg",
        "page": "https://www.yogajournal.com/poses/standing-forward-bend/",
        "drive": "https://drive.google.com/file/d/1TmMoQDkSfKZhfMKrYzcjGGIFgKW4kgRV/view",
        "file": "yj-standing-forward-bend.jpg",
        "view": "side",
        "checked": "2026-12-24",
        "result": {
          "hands": "手掌或指尖放在墊子上、在腳的兩旁",
          "feet": "雙腳平行朝前、貼地",
          "arms": "手臂垂向地板",
          "legs": "膝蓋微彎不鎖死、髖部在腳上方",
          "trunk": "上身往下垂、靠向腿",
          "head": "頭頂朝下、在小腿前面，沒有變形"
        }
      },
      "steps": [
        {
          "state": "SETUP",
          "seconds": 5,
          "pose": "stand",
          "show": "站穩，閉上眼睛感受一下身體的狀態。深吸一口氣，吐氣，讓肩膀完全放下來。",
          "say": "肩膀放下來；高血壓、青光眼別久停。"
        },
        {
          "state": "SETUP",
          "seconds": 5,
          "pose": "tall",
          "show": "吸氣，背拉長，讓身體準備好往前折疊。肩膀自然放鬆，不要刻意用力。",
          "say": "吸氣，背拉長。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 7,
          "pose": "fold-half",
          "show": "吐氣，非常緩慢地從髖部往前傾，讓上半身的重量自然帶著你下去，不需要用力。",
          "say": "吐氣，非常慢地前傾。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 5,
          "pose": "fold-deep",
          "show": "讓身體慢慢沉下去到舒適的位置，雙手輕輕擺動或扶在腿上都可以。",
          "say": "沉到舒服的位置。"
        },
        {
          "state": "HOLD",
          "seconds": 12,
          "pose": "fold-deep",
          "show": "完全放鬆在這裡。讓頭、頸、肩膀都沉下去，感受一整天的疲勞慢慢釋放。",
          "say": "頭頸肩都放鬆。"
        },
        {
          "state": "HOLD",
          "seconds": 12,
          "pose": "fold-deep",
          "show": "繼續放鬆。每次吐氣讓身體更柔軟一些，不用追求，就讓地心引力帶著你。",
          "say": "吐氣，讓身體更柔軟。"
        },
        {
          "state": "TRANSITION",
          "seconds": 6,
          "pose": "stand",
          "show": "非常慢地起身：膝蓋微彎、雙手扶大腿，背打直從髖部起身，最後才抬頭。",
          "say": "非常慢地起身。"
        },
        {
          "state": "TRANSITION",
          "seconds": 6,
          "pose": "stand",
          "show": "回到站姿，閉上眼睛感受身體現在的狀態。全身是否比剛才輕了一點點？",
          "say": "回到站姿，感受身體。"
        }
      ],
      "references": [
        "yj-forward-bend",
        "yi-forward-bend",
        "yuo-forward-bend",
        "pdf-training"
      ],
      "checks": [
        {
          "measure": "hipBend",
          "min": 80,
          "say": "從髖關節往前彎，不只是彎背",
          "ref": "pdf-training"
        },
        {
          "measure": "kneeBend",
          "max": 25,
          "say": "膝蓋可以微彎，不鎖死也不深蹲",
          "ref": "yi-forward-bend"
        },
        {
          "measure": "feetWidth",
          "min": 0.5,
          "max": 1.3,
          "say": "雙腳與髖同寬",
          "ref": "yj-forward-bend"
        }
      ]
    },
    {
      "id": "deep-fold",
      "name": "深度前彎",
      "english": "Deep forward fold",
      "description": "從髖部前折，停在舒服的深度，再慢慢起身。",
      "breath": "吐氣從髖部往前彎，吸氣拉長背",
      "anyDepth": true,
      "hold": 15,
      "muscle": "腿後肌群、下背、小腿",
      "caution": "從髖部折疊、背保持長，膝蓋可微彎不鎖死；不硬壓深度，起身要慢；高血壓、頭暈或青光眼不要久停低頭；骨質疏鬆、椎間盤或腿後肌傷先諮詢。",
      "tip": "從髖部前折，停在舒服的深度；下背拱起或拉到坐骨旁邊，就彎膝蓋；起身要慢。有疼痛就馬上停。",
      "from": "12_deep_fold_practice.flow.json",
      "photo": {
        "image": "https://cdn.yogajournal.com/wp-content/uploads/2021/11/Standing-Forward-Bend_Andrew-Clark_1.jpg",
        "page": "https://www.yogajournal.com/poses/standing-forward-bend/",
        "drive": "https://drive.google.com/file/d/1TmMoQDkSfKZhfMKrYzcjGGIFgKW4kgRV/view",
        "file": "yj-standing-forward-bend.jpg",
        "view": "side",
        "checked": "2026-12-24",
        "result": {
          "hands": "手掌或指尖放在墊子上、在腳的兩旁",
          "feet": "雙腳平行朝前、貼地",
          "arms": "手臂垂向地板",
          "legs": "膝蓋微彎不鎖死、髖部在腳上方",
          "trunk": "上身往下垂、靠向腿",
          "head": "頭頂朝下、在小腿前面，沒有變形"
        }
      },
      "steps": [
        {
          "state": "SETUP",
          "seconds": 3,
          "pose": "stand",
          "show": "站穩，雙腳與髖同寬，先把重心平均放在雙腳。",
          "say": "雙腳與髖同寬；高血壓、青光眼別久停。"
        },
        {
          "state": "SETUP",
          "seconds": 3,
          "pose": "tall",
          "show": "吸氣拉長脊椎，維持胸口開展，準備從髖部折疊。",
          "say": "吸氣，拉長脊椎。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 4,
          "pose": "fold-half",
          "show": "吐氣，從髖部前折，保持背部延伸，不急著下壓。",
          "say": "吐氣，從髖部前折。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 4,
          "pose": "fold-deep",
          "show": "慢慢往下，大腿後側有拉伸感就好，呼吸保持穩定。",
          "say": "慢慢往下，穩定呼吸。"
        },
        {
          "state": "HOLD",
          "seconds": 15,
          "pose": "fold-deep",
          "show": "停在今天舒服的深度，重心在腳掌中央，頭頸放鬆，慢慢呼吸。",
          "say": "停住，頭頸放鬆。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 4,
          "pose": "stand",
          "show": "吸氣，膝蓋微彎、雙手扶大腿，背打直從髖部慢慢回到站姿，避免快速起身。",
          "say": "吸氣，背打直起身。"
        },
        {
          "state": "TRANSITION",
          "seconds": 3,
          "pose": "stand",
          "show": "回到站姿，站直，感受背後和大腿後側的伸展。",
          "say": "回到站姿，站直。"
        }
      ],
      "references": [
        "yj-forward-bend",
        "yi-forward-bend",
        "yuo-forward-bend",
        "pdf-training"
      ],
      "checks": [
        {
          "measure": "hipBend",
          "min": 80,
          "say": "從髖關節往前彎，不只是彎背",
          "ref": "pdf-training"
        },
        {
          "measure": "trunkForward",
          "min": 135,
          "say": "上身往下垂，靠向腿。",
          "ref": "pdf-training"
        },
        {
          "measure": "kneeBend",
          "max": 25,
          "say": "膝蓋可以微彎，不鎖死也不深蹲",
          "ref": "yi-forward-bend"
        },
        {
          "measure": "feetWidth",
          "min": 0.5,
          "max": 1.3,
          "say": "雙腳與髖同寬",
          "ref": "yj-forward-bend"
        }
      ]
    },
    {
      "id": "twist",
      "name": "站姿扭轉",
      "english": "Standing twist",
      "description": "從脊椎帶動，慢慢扭轉再回到中間。",
      "breath": "吸氣拉長背，吐氣轉身",
      "hold": 8,
      "muscle": "腹斜肌、背部深層肌、胸椎活動度",
      "caution": "先往上延伸再轉，從胸口轉不是從腰硬扭；骨盆朝前、雙腳踩穩，轉到舒服的幅度；先諮詢醫師：孕期、骨質疏鬆；先諮詢：腰椎或椎間盤有傷、腹部剛動過手術；左右各做一次。",
      "tip": "從脊椎帶動，慢慢扭轉再回到中間。有疼痛就馬上停。",
      "from": "03_twist_cooldown.flow.json",
      "photo": {
        "image": "https://d5sbbf6usl3xq.cloudfront.net/standing_spinal_twist_pose_i_yoga.png",
        "page": "https://www.tummee.com/yoga-poses/standing-spinal-twist-pose-i",
        "drive": "https://drive.google.com/file/d/1lxjkbaNzxMHhXU9NzfQqG-3Vn1574z8g/view",
        "file": "tummee-standing-spinal-twist.png",
        "view": "front",
        "checked": "2026-12-21",
        "result": {
          "hands": "手心朝下、兩手同寬",
          "feet": "雙腳平行朝前、貼地",
          "arms": "雙臂伸直往前、肩高，隨胸口轉",
          "legs": "兩腿伸直、骨盆朝前",
          "trunk": "上身轉約 45°",
          "head": "跟著胸口轉，沒有變形"
        }
      },
      "steps": [
        {
          "state": "SETUP",
          "seconds": 4,
          "pose": "stand",
          "show": "站穩，身體回到正中間。",
          "say": "回到正中間；懷孕、骨質疏鬆先問醫師。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 6,
          "pose": [
            "arms-ahead",
            "twist-right"
          ],
          "show": "吸氣，雙手往前平舉、脊椎拉長；吐氣，慢慢往右轉。",
          "say": "雙手往前平舉，吐氣往右轉。"
        },
        {
          "state": "HOLD",
          "seconds": 8,
          "pose": "twist-right",
          "show": "停在舒服的幅度，不轉到底；頭跟著胸口，膝蓋不鎖死，保持呼吸。",
          "say": "維持扭轉，保持呼吸。"
        },
        {
          "state": "TRANSITION",
          "seconds": 4,
          "pose": "stand",
          "show": "吸氣，慢慢回到中間。",
          "say": "慢慢回到中間。"
        },
        {
          "state": "SETUP",
          "seconds": 3,
          "pose": "stand",
          "show": "站穩，身體回到正中間。",
          "say": "站穩，回到正中間。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 6,
          "pose": [
            "arms-ahead",
            "twist-left"
          ],
          "show": "換另一邊：吸氣，雙手往前平舉、脊椎拉長；吐氣，慢慢往左轉。",
          "say": "換邊，雙手平舉，吐氣往左轉。"
        },
        {
          "state": "HOLD",
          "seconds": 8,
          "pose": "twist-left",
          "show": "停在舒服的幅度，不轉到底；頭跟著胸口，膝蓋不鎖死，保持呼吸。",
          "say": "維持扭轉，保持呼吸。"
        },
        {
          "state": "TRANSITION",
          "seconds": 4,
          "pose": "stand",
          "show": "吸氣，慢慢回到中間。",
          "say": "慢慢回到中間。"
        }
      ],
      "references": [
        "aol-standing-twist",
        "pt-twist"
      ],
      "checks": [
        {
          "measure": "pelvisTurn",
          "max": 10,
          "say": "骨盆保持朝前",
          "ref": "pt-twist"
        },
        {
          "measure": "twist",
          "min": 30,
          "say": "從脊椎中段轉身",
          "ref": "pt-twist"
        },
        {
          "measure": "trunkForward",
          "min": -5,
          "max": 10,
          "say": "脊椎拉長，不往前駝",
          "ref": "pt-twist"
        }
      ]
    },
    {
      "id": "twist-both",
      "name": "左右扭轉",
      "english": "Twist both sides",
      "description": "先向右、再向左扭轉，力量來自核心。",
      "breath": "吸氣拉長背，吐氣轉身",
      "hold": 8,
      "muscle": "腹斜肌、背部深層肌、胸椎活動度",
      "caution": "先往上延伸再轉，從胸口轉不是從腰硬扭；骨盆朝前、雙腳踩穩，轉到舒服的幅度；先諮詢醫師：孕期、骨質疏鬆；先諮詢：腰椎或椎間盤有傷、腹部剛動過手術。",
      "tip": "先讓身體完全回到正中，確認兩邊肩膀一樣高。從胸口轉，骨盆朝前，不是用肩膀硬拉。如果背部彎了，先把脊椎拉直，再保持扭轉。不要快速轉回來，慢慢讓扭轉消退。讓身體完全放鬆回到中心。換到左邊，力量同樣來自核心不是肩膀。保持脊椎直立，不要讓腰往前彎。慢慢轉回，不要急。有疼痛就馬上停。",
      "from": "07_twist_bilateral.flow.json",
      "photo": {
        "image": "https://d5sbbf6usl3xq.cloudfront.net/standing_spinal_twist_pose_i_yoga.png",
        "page": "https://www.tummee.com/yoga-poses/standing-spinal-twist-pose-i",
        "drive": "https://drive.google.com/file/d/1lxjkbaNzxMHhXU9NzfQqG-3Vn1574z8g/view",
        "file": "tummee-standing-spinal-twist.png",
        "view": "front",
        "checked": "2026-12-21",
        "result": {
          "hands": "手心朝下、兩手同寬",
          "feet": "雙腳平行朝前、貼地",
          "arms": "雙臂伸直往前、肩高，隨胸口轉",
          "legs": "兩腿伸直、骨盆朝前",
          "trunk": "上身轉約 45°",
          "head": "跟著胸口轉，沒有變形"
        }
      },
      "steps": [
        {
          "state": "SETUP",
          "seconds": 4,
          "pose": "stand",
          "show": "站穩，脊椎回到正中，肩膀放鬆，準備開始側邊扭轉。",
          "say": "脊椎回正中；懷孕、骨質疏鬆先問醫師。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 6,
          "pose": [
            "arms-ahead",
            "twist-right"
          ],
          "show": "吸氣，雙手往前平舉，脊椎往上拉長。吐氣，從胸口往右轉，骨盆朝前。",
          "say": "雙手往前平舉，吐氣往右轉。"
        },
        {
          "state": "HOLD",
          "seconds": 8,
          "pose": "twist-right",
          "show": "維持向右扭轉，吸氣脊椎往上長，吐氣放鬆，不用轉到底。",
          "say": "維持右轉，保持呼吸。"
        },
        {
          "state": "TRANSITION",
          "seconds": 4,
          "pose": "stand",
          "show": "慢慢把身體帶回正中間，背站直，放鬆一下。",
          "say": "慢慢回到正中間。"
        },
        {
          "state": "SETUP",
          "seconds": 3,
          "pose": "stand",
          "show": "回到正中間，感受一下兩邊的差異，準備換左邊。",
          "say": "回正中，準備換左邊。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 6,
          "pose": [
            "arms-ahead",
            "twist-left"
          ],
          "show": "吸氣，雙手往前平舉，脊椎往上拉長。吐氣，從胸口往左轉，骨盆朝前。",
          "say": "雙手往前平舉，吐氣往左轉。"
        },
        {
          "state": "HOLD",
          "seconds": 8,
          "pose": "twist-left",
          "show": "維持向左扭轉，呼吸均勻，感受脊椎的旋轉。",
          "say": "維持左轉，呼吸均勻。"
        },
        {
          "state": "TRANSITION",
          "seconds": 4,
          "pose": "stand",
          "show": "慢慢回到正中。全身放鬆，感受脊椎兩側都得到了伸展。",
          "say": "慢慢回正，全身放鬆。"
        }
      ],
      "references": [
        "aol-standing-twist",
        "pt-twist"
      ],
      "checks": [
        {
          "measure": "pelvisTurn",
          "max": 10,
          "say": "骨盆保持朝前",
          "ref": "pt-twist"
        },
        {
          "measure": "twist",
          "min": 30,
          "say": "從脊椎中段轉身",
          "ref": "pt-twist"
        },
        {
          "measure": "trunkForward",
          "min": -5,
          "max": 10,
          "say": "脊椎拉長，不往前駝",
          "ref": "pt-twist"
        }
      ]
    },
    {
      "id": "twist-deep",
      "name": "進階左右扭轉",
      "english": "Twist both sides, deeper",
      "description": "先向左、再向右扭轉，停留更久，旋轉集中在胸椎。",
      "breath": "吸氣拉長背，吐氣轉身，不轉到底",
      "hold": 12,
      "muscle": "腹斜肌、背部深層肌、胸椎活動度",
      "caution": "先往上延伸再轉，從胸口轉不是從腰硬扭；骨盆朝前、雙腳踩穩，轉到舒服的幅度；先諮詢醫師：孕期、骨質疏鬆；先諮詢：腰椎或椎間盤有傷、腹部剛動過手術。",
      "tip": "先向左、再向右扭轉，停留更久，旋轉集中在胸椎。有疼痛就馬上停。",
      "from": "13_bilateral_twist_advanced.flow.json",
      "photo": {
        "image": "https://d5sbbf6usl3xq.cloudfront.net/standing_spinal_twist_pose_i_yoga.png",
        "page": "https://www.tummee.com/yoga-poses/standing-spinal-twist-pose-i",
        "drive": "https://drive.google.com/file/d/1lxjkbaNzxMHhXU9NzfQqG-3Vn1574z8g/view",
        "file": "tummee-standing-spinal-twist.png",
        "view": "front",
        "checked": "2026-12-21",
        "result": {
          "hands": "手心朝下、兩手同寬",
          "feet": "雙腳平行朝前、貼地",
          "arms": "雙臂伸直往前、肩高，隨胸口轉",
          "legs": "兩腿伸直、骨盆朝前",
          "trunk": "上身轉約 45°",
          "head": "跟著胸口轉，沒有變形"
        }
      },
      "steps": [
        {
          "state": "SETUP",
          "seconds": 3,
          "pose": "stand",
          "show": "雙腳踩穩，身體回到正中間，背站直。",
          "say": "背站直；懷孕、骨質疏鬆先問醫師。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 6,
          "pose": [
            "arms-ahead",
            "twist-left"
          ],
          "show": "吸氣，雙手往前平舉；吐氣，從胸口向左轉，雙手跟著轉。",
          "say": "雙手往前平舉，吐氣向左轉。"
        },
        {
          "state": "HOLD",
          "seconds": 12,
          "pose": "twist-left",
          "show": "維持左側扭轉，吸氣延伸、吐氣放鬆，不轉到底，肩頸放鬆。",
          "say": "維持左轉，肩頸放鬆。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 4,
          "pose": "stand",
          "show": "慢慢回到正中間，背站直。",
          "say": "慢慢回到正中間。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 6,
          "pose": [
            "arms-ahead",
            "twist-right"
          ],
          "show": "再吸氣，雙手往前平舉；吐氣，從胸口向右轉，雙手跟著轉。",
          "say": "雙手往前平舉，吐氣向右轉。"
        },
        {
          "state": "HOLD",
          "seconds": 12,
          "pose": "twist-right",
          "show": "維持右側扭轉，呼吸均勻，從胸口轉，腰不用力。",
          "say": "維持右轉，呼吸均勻。"
        },
        {
          "state": "TRANSITION",
          "seconds": 3,
          "pose": "stand",
          "show": "控制速度回正，左右兩邊都轉過了，放鬆一下。",
          "say": "控制速度回正。"
        }
      ],
      "references": [
        "aol-standing-twist",
        "pt-twist"
      ],
      "checks": [
        {
          "measure": "pelvisTurn",
          "max": 10,
          "say": "骨盆保持朝前",
          "ref": "pt-twist"
        },
        {
          "measure": "twist",
          "min": 30,
          "say": "從脊椎中段轉身",
          "ref": "pt-twist"
        },
        {
          "measure": "trunkForward",
          "min": -5,
          "max": 10,
          "say": "脊椎拉長，不往前駝",
          "ref": "pt-twist"
        }
      ]
    },
    {
      "id": "squat",
      "name": "深蹲",
      "english": "Squat",
      "description": "站穩，慢慢下蹲，停留，再站起來。",
      "breath": "吸氣往下蹲，吐氣站起來",
      "hold": 8,
      "muscle": "股四頭肌、臀肌、核心",
      "caution": "膝蓋朝腳尖方向、不內扣，重量在腳跟和腳掌中央；背打直、胸口打開，蹲到舒服的深度；膝蓋痛就減少深度；停留時不要憋氣；高血壓先諮詢專業人員。",
      "tip": "站穩，慢慢下蹲，停留，再站起來。有疼痛就馬上停。",
      "from": "04_squat.flow.json",
      "photo": {
        "image": "https://assets.clevelandclinic.org/transform/LargeFeatureImage/48d7c368-cfa9-4f7b-9957-ce8a2db90403/couple-exercise-body-squat-1295425345",
        "page": "https://health.clevelandclinic.org/proper-squat-form",
        "drive": "https://drive.google.com/file/d/1e16RxC1HdYwzfRRD1BA0Td9MO2xxIvQS/view",
        "file": "cc-squat.jpg",
        "view": "front45",
        "checked": "2026-12-24",
        "result": {
          "hands": "手心朝下、和肩同寬",
          "feet": "雙腳略寬於髖、腳尖微朝外約 16°、腳跟貼地",
          "arms": "雙臂伸直往前、肩高",
          "legs": "大腿接近水平、膝蓋朝腳尖方向",
          "trunk": "前傾約 30°、背直",
          "head": "看前方、脖子拉長，沒有變形"
        }
      },
      "steps": [
        {
          "state": "SETUP",
          "seconds": 4,
          "pose": "squat-ready",
          "show": "雙腳與肩同寬，腳尖微微朝外，重量平均在腳跟和腳掌。",
          "say": "站穩，雙腳與肩同寬。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 5,
          "pose": "squat",
          "show": "吸氣，雙手往前平舉，臀部往後坐；膝蓋朝腳尖方向，胸口打開。",
          "say": "慢慢下蹲。"
        },
        {
          "state": "HOLD",
          "seconds": 8,
          "pose": "squat",
          "show": "停在這裡，腳跟踩穩，背打直，保持呼吸、不要憋氣。",
          "say": "維持深蹲。"
        },
        {
          "state": "TRANSITION",
          "seconds": 4,
          "pose": "squat-ready",
          "show": "吐氣，腳掌推地，臀部和胸口一起往上，慢慢站起來。",
          "say": "慢慢站起來。"
        },
        {
          "state": "TRANSITION",
          "seconds": 3,
          "pose": "stand",
          "show": "站直了再把雙腳收回來，站穩，放鬆呼吸。",
          "say": "雙腳收回，站穩。"
        }
      ],
      "references": [
        "pdf-training",
        "cc-squat",
        "sweat-squat"
      ],
      "checks": [
        {
          "measure": "kneeInside",
          "max": 4,
          "say": "膝蓋順腳尖方向、不內夾",
          "ref": "pdf-training"
        },
        {
          "measure": "kneeBend",
          "min": 70,
          "max": 120,
          "say": "大腿接近和地面平行",
          "ref": "sweat-squat"
        },
        {
          "measure": "trunkForward",
          "min": 10,
          "max": 45,
          "say": "臀往後坐，胸口抬起，背打直",
          "ref": "cc-squat"
        },
        {
          "measure": "feetWidth",
          "min": 0.9,
          "max": 1.6,
          "say": "雙腳約與肩同寬",
          "ref": "cc-squat"
        }
      ]
    },
    {
      "id": "squat-strength",
      "name": "深蹲肌力",
      "english": "Squat for strength",
      "description": "兩次深蹲：臀部往後坐，膝蓋對齊腳尖，背部打直。",
      "breath": "吸氣往下蹲，吐氣站起來",
      "hold": 28,
      "muscle": "股四頭肌、臀肌、核心",
      "caution": "膝蓋朝腳尖方向、不內扣，重量在腳跟和腳掌中央；背打直、胸口打開，蹲到舒服的深度；膝蓋痛就減少深度；停留時不要憋氣；高血壓先諮詢專業人員。",
      "tip": "雙腳再打開一點，讓膝蓋對齊腳尖的方向。膝蓋不要往內夾，讓膝蓋對齊腳趾方向。如果膝蓋往內塌，把膝蓋往外推，和腳趾同方向。上半身不要往前倒太多，保持胸口朝前。起身時不要讓膝蓋往內夾，用臀部力量帶動起身。站穩，讓腿部放鬆一下。下蹲時背部保持平直，不要讓腰往前彎。如果腳跟抬起，代表需要更開的腳距或腳跟後面墊高一點。有疼痛就馬上停。",
      "from": "08_squat_strength.flow.json",
      "photo": {
        "image": "https://assets.clevelandclinic.org/transform/LargeFeatureImage/48d7c368-cfa9-4f7b-9957-ce8a2db90403/couple-exercise-body-squat-1295425345",
        "page": "https://health.clevelandclinic.org/proper-squat-form",
        "drive": "https://drive.google.com/file/d/1e16RxC1HdYwzfRRD1BA0Td9MO2xxIvQS/view",
        "file": "cc-squat.jpg",
        "view": "front45",
        "checked": "2026-12-24",
        "result": {
          "hands": "手心朝下、和肩同寬",
          "feet": "雙腳略寬於髖、腳尖微朝外約 16°、腳跟貼地",
          "arms": "雙臂伸直往前、肩高",
          "legs": "大腿接近水平、膝蓋朝腳尖方向",
          "trunk": "前傾約 30°、背直",
          "head": "看前方、脖子拉長，沒有變形"
        }
      },
      "steps": [
        {
          "state": "SETUP",
          "seconds": 5,
          "pose": "squat-ready",
          "show": "站穩，雙腳打開略比肩寬，腳尖稍微朝外，核心收緊，背部打直。",
          "say": "雙腳略比肩寬，背打直。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 5,
          "pose": "squat",
          "show": "吸氣，臀部往後坐，膝蓋朝腳尖方向推，上半身略往前傾保持平衡。",
          "say": "吸氣，臀部往後坐。"
        },
        {
          "state": "HOLD",
          "seconds": 10,
          "pose": "squat",
          "show": "維持深蹲，感覺大腿前側和臀部的用力。呼吸平穩，核心收緊，不要坐垮。",
          "say": "維持深蹲，核心收緊。"
        },
        {
          "state": "HOLD",
          "seconds": 8,
          "pose": "squat",
          "show": "再撐一下，保持呼吸、不要憋氣；撐不住就站高一點。",
          "say": "再撐一下，深呼吸。"
        },
        {
          "state": "TRANSITION",
          "seconds": 4,
          "pose": "squat-ready",
          "show": "吐氣，用大腿和臀部的力量把身體推回站立，膝蓋不鎖死。",
          "say": "吐氣，推回站立。"
        },
        {
          "state": "SETUP",
          "seconds": 3,
          "pose": "squat-ready",
          "show": "站回來，感受大腿和臀部的疲勞感。這是進步的訊號。深呼吸一口。",
          "say": "站回來，深呼吸一口。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 5,
          "pose": "squat",
          "show": "再來一次。吸氣，臀部後坐，控制好速度，慢慢下蹲。",
          "say": "再來一次，慢慢下蹲。"
        },
        {
          "state": "HOLD",
          "seconds": 10,
          "pose": "squat",
          "show": "再次維持深蹲。和剛才一樣深就好；腳跟離地或腰拱起，就站高一點。",
          "say": "再次維持，背打直。"
        },
        {
          "state": "TRANSITION",
          "seconds": 4,
          "pose": "squat-ready",
          "show": "最後一次起身，吐氣，用力把身體推回站立。",
          "say": "最後一次起身。"
        },
        {
          "state": "TRANSITION",
          "seconds": 3,
          "pose": "stand",
          "show": "站直了再把雙腳收回來，站穩，放鬆呼吸。",
          "say": "雙腳收回，站穩。"
        }
      ],
      "references": [
        "pdf-training",
        "cc-squat",
        "sweat-squat"
      ],
      "checks": [
        {
          "measure": "kneeInside",
          "max": 4,
          "say": "膝蓋順腳尖方向、不內夾",
          "ref": "pdf-training"
        },
        {
          "measure": "kneeBend",
          "min": 70,
          "max": 120,
          "say": "大腿接近和地面平行",
          "ref": "sweat-squat"
        },
        {
          "measure": "trunkForward",
          "min": 10,
          "max": 45,
          "say": "臀往後坐，胸口抬起，背打直",
          "ref": "cc-squat"
        },
        {
          "measure": "feetWidth",
          "min": 0.9,
          "max": 1.6,
          "say": "雙腳約與肩同寬",
          "ref": "cc-squat"
        }
      ]
    },
    {
      "id": "power-squat",
      "name": "力量深蹲",
      "english": "Power squat",
      "description": "控制下降、停留、推地起身，再下降一次。",
      "breath": "吸氣往下蹲，吐氣站起來，不要憋氣",
      "hold": 10,
      "muscle": "股四頭肌、臀肌、核心",
      "caution": "膝蓋朝腳尖方向、不內扣，重量在腳跟和腳掌中央；背打直、胸口打開，蹲到舒服的深度；膝蓋痛就減少深度；停留時不要憋氣；高血壓先諮詢專業人員。",
      "tip": "控制下降、停留、推地起身，再下降一次。有疼痛就馬上停。",
      "from": "14_power_squat.flow.json",
      "photo": {
        "image": "https://assets.clevelandclinic.org/transform/LargeFeatureImage/48d7c368-cfa9-4f7b-9957-ce8a2db90403/couple-exercise-body-squat-1295425345",
        "page": "https://health.clevelandclinic.org/proper-squat-form",
        "drive": "https://drive.google.com/file/d/1e16RxC1HdYwzfRRD1BA0Td9MO2xxIvQS/view",
        "file": "cc-squat.jpg",
        "view": "front45",
        "checked": "2026-12-24",
        "result": {
          "hands": "手心朝下、和肩同寬",
          "feet": "雙腳略寬於髖、腳尖微朝外約 16°、腳跟貼地",
          "arms": "雙臂伸直往前、肩高",
          "legs": "大腿接近水平、膝蓋朝腳尖方向",
          "trunk": "前傾約 30°、背直",
          "head": "看前方、脖子拉長，沒有變形"
        }
      },
      "steps": [
        {
          "state": "SETUP",
          "seconds": 3,
          "pose": "squat-ready",
          "show": "站穩，雙腳比髖部寬一點，肚子收緊，準備往下蹲。",
          "say": "站穩，核心收緊。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 4,
          "pose": "squat",
          "show": "吸氣臀部向後坐，控制下降速度，膝蓋對齊腳尖方向。",
          "say": "吸氣，臀部向後坐。"
        },
        {
          "state": "HOLD",
          "seconds": 10,
          "pose": "squat",
          "show": "維持深蹲位置，穩定呼吸，感受大腿與臀部持續出力。",
          "say": "維持深蹲，穩定呼吸。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 4,
          "pose": "squat-ready",
          "show": "吐氣，雙腳推地站起來，上半身保持穩定。",
          "say": "吐氣，推地起身。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 4,
          "pose": "squat",
          "show": "第二次：吸氣，臀部向後坐，用 4 秒慢慢蹲下，膝蓋對齊腳尖。",
          "say": "吸氣，慢慢蹲下。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 4,
          "pose": "squat-ready",
          "show": "吐氣推地，用 4 秒慢慢站起來。",
          "say": "吐氣，慢慢站起來。"
        },
        {
          "state": "TRANSITION",
          "seconds": 3,
          "pose": "stand",
          "show": "站直了再把雙腳收回來，站穩，放鬆呼吸。",
          "say": "雙腳收回，站穩。"
        }
      ],
      "references": [
        "pdf-training",
        "cc-squat",
        "sweat-squat"
      ],
      "checks": [
        {
          "measure": "kneeInside",
          "max": 4,
          "say": "膝蓋順腳尖方向、不內夾",
          "ref": "pdf-training"
        },
        {
          "measure": "kneeBend",
          "min": 70,
          "max": 120,
          "say": "大腿接近和地面平行",
          "ref": "sweat-squat"
        },
        {
          "measure": "trunkForward",
          "min": 10,
          "max": 45,
          "say": "臀往後坐，胸口抬起，背打直",
          "ref": "cc-squat"
        },
        {
          "measure": "feetWidth",
          "min": 0.9,
          "max": 1.6,
          "say": "雙腳約與肩同寬",
          "ref": "cc-squat"
        }
      ]
    },
    {
      "id": "side-squat",
      "name": "側蹲式",
      "also": [
        "側蹲",
        "侧蹲",
        "侧蹲式",
        "側弓步",
        "侧弓步",
        "L蹲",
        "L 蹲"
      ],
      "english": "Side Squat (Skandasana)",
      "description": "雙腳大大打開，一腳蹲下，另一腳往旁邊打直，左右各做一次。",
      "breath": "吸氣拉長背，吐氣往下蹲",
      "hold": 24,
      "muscle": "股四頭肌、臀肌、大腿內側",
      "caution": "膝蓋或骨盆不穩先諮詢；膝蓋對著腳尖、不內扣；會痛就減少深度，停在一半就好；腳跟會離地，下面墊捲起的毯子。",
      "tip": "雙腳大大打開，臀部往後坐，重量放在彎腿的腳跟；另一腳用力打直。蹲一半就有效果，不用勉強蹲到底。有疼痛就馬上停。",
      "photo": {
        "image": "https://www.gaia.com/wp-content/uploads/Skandasana-StephSchwartz.jpg",
        "page": "https://gaia.com/article/ardha-malasana-half-squat-pose",
        "drive": "https://drive.google.com/file/d/1Wes6mY9gzEbOyxOFubkVIYRFHf9fv_nH/view",
        "file": "gaia-side-lunge.jpg",
        "view": "front",
        "checked": "2027-01-02",
        "result": {
          "hands": "雙手合十在胸前、指尖朝上",
          "feet": "彎腿的腳平踩、腳尖斜朝外 35°；直腿腳跟著地、腳尖朝上",
          "arms": "手肘彎、往兩側，高度在胸口",
          "legs": "彎腿蹲到底（約 140°）、膝蓋對腳尖；直腿打直往旁邊",
          "trunk": "髖往後坐、上身前傾約 32°、背直",
          "head": "看前方（照片往下看）、脖子拉長，沒有變形"
        }
      },
      "steps": [
        {
          "state": "SETUP",
          "seconds": 5,
          "pose": "side-squat-ready",
          "show": "雙腳大大打開，腳尖斜朝外，雙手合十；膝蓋或骨盆不穩先諮詢。",
          "say": "膝蓋不穩先諮詢；雙腳打開。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 5,
          "pose": "side-squat-half",
          "show": "彎右膝，臀部往後坐，重量移到右腳；左腿打直，兩腳都踩地。",
          "say": "彎右膝，臀部往後坐。"
        },
        {
          "state": "HOLD",
          "seconds": 12,
          "pose": "side-squat-half",
          "show": "先停在一半：右膝對著腳尖，腳跟踩穩；左腿打直。覺得夠了，就停在這裡。",
          "say": "右膝對腳尖，左腿打直。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 6,
          "pose": "side-squat",
          "show": "可以的話再往下蹲，右腳跟踩住；左腳換成腳跟著地，腳尖朝上。",
          "say": "可以的話，再往下蹲。"
        },
        {
          "state": "HOLD",
          "seconds": 12,
          "pose": "side-squat",
          "show": "重量在右腳跟，左腿打直、腳尖朝上，胸口抬起。會痛就站高一點。",
          "say": "胸口抬起，保持呼吸。"
        },
        {
          "state": "TRANSITION",
          "seconds": 5,
          "pose": "side-squat-ready",
          "show": "右腳推地，慢慢站起來，左腳掌放平。",
          "say": "右腳推地，慢慢站起來。"
        },
        {
          "state": "SETUP",
          "seconds": 4,
          "pose": "side-squat-ready",
          "show": "站穩，雙腳不動，重量回到兩腳中間，準備換邊。",
          "say": "站穩，準備換邊。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 5,
          "pose": "side-squat-half-left",
          "show": "彎左膝，臀部往後坐，重量移到左腳；右腿打直，兩腳都踩地。",
          "say": "彎左膝，臀部往後坐。"
        },
        {
          "state": "HOLD",
          "seconds": 12,
          "pose": "side-squat-half-left",
          "show": "先停在一半：左膝對著腳尖，腳跟踩穩；右腿打直。覺得夠了，就停在這裡。",
          "say": "左膝對腳尖，右腿打直。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 6,
          "pose": "side-squat-left",
          "show": "可以的話再往下蹲，左腳跟踩住；右腳換成腳跟著地，腳尖朝上。",
          "say": "可以的話，再往下蹲。"
        },
        {
          "state": "HOLD",
          "seconds": 12,
          "pose": "side-squat-left",
          "show": "重量在左腳跟，右腿打直、腳尖朝上，胸口抬起。會痛就站高一點。",
          "say": "胸口抬起，保持呼吸。"
        },
        {
          "state": "TRANSITION",
          "seconds": 5,
          "pose": "side-squat-ready",
          "show": "左腳推地，慢慢站起來，右腳掌放平。",
          "say": "左腳推地，慢慢站起來。"
        },
        {
          "state": "TRANSITION",
          "seconds": 4,
          "pose": "stand",
          "show": "雙手放下，雙腳收回來站好，放鬆呼吸。",
          "say": "雙腳收回，站好。"
        }
      ],
      "references": [
        "ace-side-lunge",
        "liforme-side-lunge",
        "gaia-side-lunge"
      ],
      "checks": [
        {
          "measure": "straightKnee",
          "max": 8,
          "say": "另一條腿打直",
          "ref": "ace-side-lunge"
        },
        {
          "measure": "kneeInside",
          "max": 4,
          "say": "膝蓋對準第二腳趾，不往內倒",
          "ref": "ace-side-lunge"
        },
        {
          "measure": "feetWidth",
          "min": 2.5,
          "say": "雙腳大大打開",
          "ref": "liforme-side-lunge"
        },
        {
          "measure": "trunkForward",
          "min": 5,
          "max": 35,
          "say": "臀部往後坐，不要往前倒",
          "ref": "liforme-side-lunge"
        },
        {
          "measure": "kneePastToe",
          "max": 7,
          "hold": 1,
          "say": "蹲一半時小腿接近垂直",
          "ref": "ace-side-lunge"
        },
        {
          "measure": "kneePastToe",
          "max": 7,
          "hold": 3,
          "say": "蹲一半時小腿接近垂直",
          "ref": "ace-side-lunge"
        },
        {
          "measure": "kneeBend",
          "min": 80,
          "max": 105,
          "hold": 1,
          "say": "蹲一半：大腿接近水平",
          "ref": "ace-side-lunge"
        },
        {
          "measure": "kneeBend",
          "min": 80,
          "max": 105,
          "hold": 3,
          "say": "蹲一半：大腿接近水平",
          "ref": "ace-side-lunge"
        },
        {
          "measure": "kneeBend",
          "min": 130,
          "hold": 2,
          "say": "蹲到底",
          "ref": "liforme-side-lunge"
        },
        {
          "measure": "kneeBend",
          "min": 130,
          "hold": 4,
          "say": "蹲到底",
          "ref": "liforme-side-lunge"
        }
      ]
    },
    {
      "id": "warrior-1",
      "name": "戰士一式",
      "english": "Warrior I",
      "description": "雙腳前後站，前膝彎曲，雙手向上延伸。",
      "breath": "吸氣雙手往上延伸，吐氣沉髖",
      "hold": 8,
      "muscle": "股四頭肌、臀肌、髖屈肌、肩臂",
      "caution": "高血壓雙手不要高舉，放胸前；膝蓋或下背痛先諮詢，前膝少彎；前膝在腳踝正上方、對齊第二腳趾；後腳踩穩、腳尖斜朝外；骨盆盡量朝前，不硬轉；肩膀放鬆。",
      "tip": "前膝對齊腳尖方向，後腳腳跟踩穩地面。避免聳肩與腰椎過度壓迫，核心微收。前膝不要內夾，後腿膝蓋保持伸直。重心平均回到雙腳，放鬆肩頸。有疼痛就馬上停。",
      "from": "16_warrior_1.flow.json",
      "photo": {
        "image": "https://cdn.yogajournal.com/wp-content/uploads/2021/10/Warrior-1-Pose_Andrew-Clark_2400x1350.jpeg",
        "page": "https://www.yogajournal.com/poses/warrior-i-pose/",
        "drive": "https://drive.google.com/file/d/1oe-CGZfcgjCZfTHL66iwAKILEsBnr72o/view",
        "file": "yj-warrior-1.jpeg",
        "view": "side",
        "checked": "2026-12-24",
        "result": {
          "hands": "手心相對、手指朝上",
          "feet": "前腳朝前，後腳尖朝外約 45°、腳跟貼地",
          "arms": "雙臂上舉",
          "legs": "前膝彎在腳踝上方（約 72°）、後腿伸直",
          "trunk": "直立、胸口朝前",
          "head": "正視前方，沒有變形"
        }
      },
      "steps": [
        {
          "state": "SETUP",
          "seconds": 3,
          "pose": "warrior-1-ready",
          "show": "右腳往前一大步，兩腳左右留一個髖寬才站得穩；左腳尖斜朝外約 45 度。",
          "say": "右腳往前；高血壓手放胸前。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 6,
          "pose": [
            "warrior-1-reach",
            "warrior-1"
          ],
          "show": "吸氣時雙手向上延伸，吐氣彎曲前膝，進入戰士一式。",
          "say": "雙手上舉，彎曲前膝。"
        },
        {
          "state": "HOLD",
          "seconds": 8,
          "pose": "warrior-1",
          "show": "胸口提起，後腳外側踩穩，尾骨往下拉長、不擠下背，穩定呼吸。",
          "say": "胸口提起，穩定呼吸。"
        },
        {
          "state": "TRANSITION",
          "seconds": 3,
          "pose": "stand",
          "show": "吸氣伸直前膝，手臂放下，回到站姿。",
          "say": "伸直前膝，手臂放下。"
        },
        {
          "state": "SETUP",
          "seconds": 3,
          "pose": "warrior-1-ready-left",
          "show": "換左腳往前一大步，兩腳左右留一個髖寬；右腳尖斜朝外約 45 度。",
          "say": "換左腳往前。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 6,
          "pose": [
            "warrior-1-reach-left",
            "warrior-1-left"
          ],
          "show": "換另一邊：吸氣時雙手向上延伸，吐氣彎曲前膝，進入戰士一式。",
          "say": "換另一邊，雙手上舉，彎曲前膝。"
        },
        {
          "state": "HOLD",
          "seconds": 8,
          "pose": "warrior-1-left",
          "show": "胸口提起，後腳外側踩穩，尾骨往下拉長、不擠下背，穩定呼吸。",
          "say": "胸口提起，穩定呼吸。"
        },
        {
          "state": "TRANSITION",
          "seconds": 3,
          "pose": "stand",
          "show": "吸氣伸直前膝，手臂放下，回到站姿。",
          "say": "伸直前膝，手臂放下。"
        }
      ],
      "references": [
        "pe-warrior-1",
        "yi-hypertension",
        "liforme-warrior-1",
        "yi-warrior-1",
        "weil-warrior-1",
        "pdf-training"
      ],
      "checks": [
        {
          "measure": "kneePastToe",
          "max": 3,
          "say": "前膝在腳踝上方，不超過腳尖",
          "ref": "liforme-warrior-1"
        },
        {
          "measure": "kneeBend",
          "min": 65,
          "say": "前膝彎曲（參考接近 90 度，初學可淺一點）",
          "ref": "liforme-warrior-1"
        },
        {
          "measure": "straightKnee",
          "max": 15,
          "say": "後腿伸直",
          "ref": "liforme-warrior-1"
        },
        {
          "measure": "pelvisTurn",
          "max": 15,
          "say": "骨盆朝前，後腳那側可以稍微打開",
          "ref": "yi-warrior-1"
        },
        {
          "measure": "trunkForward",
          "min": -5,
          "max": 10,
          "say": "軀幹直立",
          "ref": "pdf-training"
        }
      ]
    },
    {
      "id": "warrior-2",
      "name": "戰士二式",
      "english": "Warrior II",
      "description": "雙腳打開一大步，前膝彎曲，雙手平舉成一直線。",
      "breath": "吸氣延展脊柱，吐氣沉髖",
      "hold": 25,
      "muscle": "股四頭肌、臀肌、肩臂耐力",
      "caution": "高血壓、暈眩先諮詢，不要久停；髖痛就蹲淺、停短一點；前膝對齊第二腳趾、不內扣；骨盆不必硬轉正；後腳踩穩，軀幹直立不前傾；脖子不舒服就看前方。",
      "poseCue": "雙臂水平打開，前膝彎曲對齊腳尖。",
      "tip": "雙腳外側壓穩地板，骨盆不要前後傾斜過大。前膝保持在腳踝上方，不要超過腳尖。肩膀遠離耳朵，後腿持續踩穩。回正時保持核心穩定，避免身體晃動。有疼痛就馬上停。",
      "from": "17_warrior_2.flow.json",
      "photo": {
        "image": "https://cdn.yogajournal.com/wp-content/uploads/2021/12/Warrior-2-Pose_Andrew-Clark_2400x1350.jpeg",
        "page": "https://www.yogajournal.com/poses/warrior-ii-pose/",
        "drive": "https://drive.google.com/file/d/1djcbgcsHm48sAMVrd5u4K1V3SGgfxI4R/view",
        "file": "yj-warrior-2.jpeg",
        "view": "front",
        "checked": "2026-12-24",
        "result": {
          "hands": "手心朝下",
          "feet": "前腳尖朝側邊 90°、後腳略內轉",
          "arms": "雙臂平舉到肩高、往兩側",
          "legs": "前膝彎在腳踝上方（約 77°）、大腿接近水平；後腿伸直",
          "trunk": "直立、在兩腳中間",
          "head": "轉向前手，沒有變形"
        }
      },
      "steps": [
        {
          "state": "SETUP",
          "seconds": 3,
          "pose": "warrior-2-ready",
          "show": "雙腳打開一大步，腳踝到手腕下方；右腳尖轉向右邊，左腳尖微微內轉。",
          "say": "雙腳打開一大步。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 4,
          "pose": "warrior-2",
          "show": "彎曲前面的右膝至小腿垂直地面，雙手平舉展開成一直線。",
          "say": "彎右膝，雙手平舉。"
        },
        {
          "state": "HOLD",
          "seconds": 25,
          "pose": "warrior-2",
          "show": "眼睛看向前手指尖，身體留在兩腿中間，後腳跟踩穩，持續穩定呼吸。",
          "say": "看向前手，胸口打開。"
        },
        {
          "state": "TRANSITION",
          "seconds": 3,
          "pose": "stand",
          "show": "吸氣伸直前膝，雙手放下，回到站姿準備換邊。",
          "say": "伸直前膝，雙手放下。"
        },
        {
          "state": "SETUP",
          "seconds": 3,
          "pose": "warrior-2-ready-left",
          "show": "雙腳打開一大步，腳踝到手腕下方；左腳尖轉向左邊，右腳尖微微內轉。",
          "say": "雙腳打開一大步。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 4,
          "pose": "warrior-2-left",
          "show": "換另一邊：彎曲前面的左膝至小腿垂直地面，雙手平舉展開成一直線。",
          "say": "換另一邊，彎左膝，雙手平舉。"
        },
        {
          "state": "HOLD",
          "seconds": 25,
          "pose": "warrior-2-left",
          "show": "眼睛看向前手指尖，身體留在兩腿中間，後腳跟踩穩，持續穩定呼吸。",
          "say": "看向前手，胸口打開。"
        },
        {
          "state": "TRANSITION",
          "seconds": 3,
          "pose": "stand",
          "show": "吸氣伸直前膝，雙手放下，回到站姿。",
          "say": "伸直前膝，雙手放下。"
        }
      ],
      "references": [
        "grimaldi-hip",
        "yi-warrior-2",
        "weil-warrior-2"
      ],
      "checks": [
        {
          "measure": "kneePastToe",
          "max": 3,
          "say": "前膝在腳踝上方，不超過腳尖",
          "ref": "yi-warrior-2"
        },
        {
          "measure": "kneeInside",
          "max": 4,
          "say": "前膝對著腳尖，不往內倒",
          "ref": "yi-warrior-2"
        },
        {
          "measure": "kneeBend",
          "min": 70,
          "say": "前膝彎曲（參考大腿接近水平，初學可淺一點）",
          "ref": "yi-warrior-2"
        },
        {
          "measure": "armRaise",
          "min": 80,
          "max": 100,
          "say": "手臂和地面平行",
          "ref": "yi-warrior-2"
        },
        {
          "measure": "trunkForward",
          "min": -5,
          "max": 5,
          "say": "上身直立，不往前倒也不拱腰後仰",
          "ref": "yi-warrior-2"
        },
        {
          "measure": "trunkSide",
          "max": 5,
          "say": "肩膀在髖部正上方",
          "ref": "yi-warrior-2"
        }
      ]
    },
    {
      "id": "tree",
      "name": "樹式",
      "english": "Tree Pose",
      "description": "單腳站穩，另一腳腳掌貼在站立腿大腿內側。雙手先放胸前，站穩了可以往上延伸。",
      "breath": "穩定呼吸，視線固定一點",
      "hold": 20,
      "muscle": "單腳平衡、臀中肌、核心",
      "caution": "腳掌貼大腿內側或小腿，避開膝蓋關節；膝蓋朝外但不硬往後壓，骨盆朝前不歪；高血壓雙手不要高舉，放胸前；站不穩先扶牆，左右各做一次。",
      "poseCue": "單腳站穩，雙手放胸前；可以的話往上延伸，手心相對。",
      "tip": "腳掌貼大腿內側或小腿內側，不要壓在膝蓋上。站立腳往下踩穩，身體往上延伸。站不穩就扶牆，或把腳放低到小腿。有疼痛就馬上停。",
      "photo": {
        "image": "https://cdn.yogajournal.com/wp-content/uploads/2022/01/Tree-Pose_Alt-1_2400x1350_Andrew-Clark.jpeg",
        "page": "https://www.yogajournal.com/poses/tree-pose-2/",
        "drive": "https://drive.google.com/file/d/1rjhI39V8KVQa10yeC4umquQg6vSn3Fnm/view",
        "file": "yj-tree.jpeg",
        "view": "front",
        "checked": "2026-12-21",
        "result": {
          "hands": "雙手上舉、手心相對",
          "feet": "抬起的腳底貼站立腿大腿內側、腳尖朝下",
          "arms": "雙臂伸直上舉",
          "legs": "站立腿伸直；抬起的膝蓋朝側邊",
          "trunk": "直立、骨盆水平",
          "head": "正視前方，沒有變形"
        }
      },
      "steps": [
        {
          "state": "SETUP",
          "seconds": 3,
          "pose": "stand",
          "show": "雙腳併攏站穩，重心移到右腳。",
          "say": "站穩，重心放右腳。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 4,
          "pose": "tree-left-chest",
          "show": "左腳掌貼在右大腿內側，膝蓋朝外，雙手放胸前。",
          "say": "左腳貼右大腿，雙手放胸前。"
        },
        {
          "state": "HOLD",
          "seconds": 10,
          "pose": "tree-left-chest",
          "show": "先停在這裡站穩：右腳往下踩，眼睛看前方一點。",
          "say": "踩穩，慢慢呼吸。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 4,
          "pose": "tree-left",
          "show": "站穩了，可以的話雙手往上舉；留在胸前也一樣算對。",
          "say": "可以的話，雙手往上舉。"
        },
        {
          "state": "HOLD",
          "seconds": 10,
          "pose": "tree-left",
          "show": "右腳往下踩，頭頂往上延伸。手放胸前或往上都好。",
          "say": "胸前、往上都好。"
        },
        {
          "state": "TRANSITION",
          "seconds": 3,
          "pose": "stand",
          "show": "雙手放下，左腳回到地面。",
          "say": "雙手放下，左腳回來。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 4,
          "pose": "tree-right-chest",
          "show": "換邊：右腳掌貼在左大腿內側，雙手先放胸前。",
          "say": "換邊，雙手先放胸前。"
        },
        {
          "state": "HOLD",
          "seconds": 10,
          "pose": "tree-right-chest",
          "show": "左腳往下踩，站立腿的髖不往外頂，保持呼吸。",
          "say": "踩穩，保持呼吸。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 4,
          "pose": "tree-right",
          "show": "站穩了，可以的話雙手往上舉；留在胸前也一樣算對。",
          "say": "可以的話，雙手往上舉。"
        },
        {
          "state": "HOLD",
          "seconds": 10,
          "pose": "tree-right",
          "show": "左腳往下踩，頭頂往上延伸。手放胸前或往上都好。",
          "say": "胸前、往上都好。"
        },
        {
          "state": "TRANSITION",
          "seconds": 3,
          "pose": "stand",
          "show": "雙手放下，右腳回到地面。",
          "say": "雙手放下，回到站姿。"
        }
      ],
      "references": [
        "yj-tree",
        "weil-tree",
        "yu-tree"
      ],
      "checks": [
        {
          "measure": "armRaise",
          "min": 160,
          "hold": 2,
          "say": "雙手往上延伸",
          "ref": "yj-tree"
        },
        {
          "measure": "straightKnee",
          "max": 10,
          "say": "站立腿打直踩穩",
          "ref": "yj-tree"
        },
        {
          "measure": "kneeBend",
          "min": 90,
          "say": "抬起的腳膝蓋彎曲，腳掌貼大腿內側",
          "ref": "yj-tree"
        }
      ]
    },
    {
      "id": "triangle",
      "name": "三角式",
      "english": "Triangle Pose",
      "description": "雙腳大開，雙腿打直，身體從髖部往側邊延伸，雙手上下一直線。",
      "breath": "吸氣拉長兩側腰，吐氣從髖往側邊延伸",
      "hold": 25,
      "muscle": "側腰和核心、肩膀手臂、臀中肌和大腿、頸部",
      "caution": "雙腿伸直但不鎖膝；手輕放小腿或磚塊，不硬壓；背不拱、臀部不往後推，胸口朝前；脖子不舒服就看前方，不抬頭；高血壓看地板、上手不舉高，頭暈就停。",
      "poseCue": "雙腿打直，身體向側邊延展，上下手成一直線。",
      "tip": "雙腿打直但膝蓋不鎖死。身體往側邊延伸，不往前倒，胸口朝前打開。下面的手放小腿或磚上，不要壓膝蓋。有疼痛就馬上停。",
      "photo": {
        "image": "https://cdn.yogajournal.com/wp-content/uploads/2022/03/Extended-Triangle-Pose_Andrew-Clark.jpg",
        "page": "https://www.yogajournal.com/poses/extended-triangle-pose/",
        "drive": "https://drive.google.com/file/d/161hvVhjITF_HY2QSGbOfJiXm7bDbj1_J/view",
        "file": "yj-triangle.jpg",
        "view": "front",
        "checked": "2026-12-24",
        "result": {
          "hands": "下手扶在小腿上、上手手指朝上",
          "feet": "前腳尖朝側邊 90°、後腳略內轉",
          "arms": "上下一直線、上手垂直",
          "legs": "兩腿伸直",
          "trunk": "骨盆跟著往前腳倒，腰兩側都拉長、胸口朝前",
          "head": "轉向前方或上手，沒有變形"
        }
      },
      "steps": [
        {
          "state": "SETUP",
          "seconds": 3,
          "pose": "triangle-ready-right",
          "show": "雙腳打開一大步，右腳尖轉向右，左腳尖微微內轉，雙手平舉。",
          "say": "雙腳打開，雙手平舉。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 4,
          "pose": "triangle-right",
          "show": "吐氣，從髖部往右延伸，右手往下、左手往上成一直線。",
          "say": "往右延伸，雙手上下一直線。"
        },
        {
          "state": "HOLD",
          "seconds": 25,
          "pose": "triangle-right",
          "show": "背拉長不拱起，胸口朝前打開，雙腿打直，保持呼吸。",
          "say": "背拉長，胸口打開。"
        },
        {
          "state": "TRANSITION",
          "seconds": 3,
          "pose": "triangle-ready-left",
          "show": "吸氣回到中間，左腳尖轉向左，右腳尖微微內轉，雙手平舉。",
          "say": "回到中間，左腳尖轉向左。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 4,
          "pose": "triangle-left",
          "show": "換邊：吐氣，從髖部往左延伸，左手往下、右手往上。",
          "say": "換邊，往左延伸。"
        },
        {
          "state": "HOLD",
          "seconds": 25,
          "pose": "triangle-left",
          "show": "上手有力往上伸，兩肩上下對齊，下手輕放，脖子拉長。",
          "say": "上手往上伸，下手輕放。"
        },
        {
          "state": "TRANSITION",
          "seconds": 3,
          "pose": "stand",
          "show": "吸氣回到中間，雙手放下。",
          "say": "回到站姿。"
        }
      ],
      "references": [
        "yi-triangle",
        "aol-triangle",
        "yuo-triangle",
        "ijoy-triangle"
      ],
      "checks": [
        {
          "measure": "trunkSide",
          "min": 50,
          "say": "身體從髖部往側邊延伸",
          "ref": "yi-triangle"
        },
        {
          "measure": "kneeBend",
          "max": 10,
          "say": "雙腿打直",
          "ref": "yi-triangle"
        },
        {
          "measure": "armGap",
          "min": 155,
          "say": "雙手上下成一直線",
          "ref": "yi-triangle"
        },
        {
          "measure": "feetWidth",
          "min": 2.5,
          "say": "雙腳打開一大步",
          "ref": "yi-triangle"
        }
      ]
    },
    {
      "id": "cat-cow",
      "name": "貓牛式",
      "english": "Cat-Cow",
      "description": "雙手雙膝跪地成桌子，吸氣抬頭塌腰（牛），吐氣拱背、頭自然垂下（貓）。",
      "breath": "吸氣凹背抬頭，吐氣拱背低頭",
      "hold": 40,
      "muscle": "脊柱活動度、核心、肩胛穩定",
      "caution": "手腕在肩膀正下方、膝蓋在髖正下方；動作放慢跟呼吸走，腰不舒服縮小幅度；脖子有傷，頭跟背成一直線；骨質疏鬆、椎間盤突出，先諮詢專業人員。",
      "poseCue": "四足跪姿，吸氣凹背、吐氣拱背，慢慢交替。",
      "tip": "手在肩膀正下方，膝蓋在髖部正下方。動作跟著呼吸慢慢做，不要用力甩。手腕或膝蓋不舒服就墊毛巾。有疼痛就馬上停。",
      "photo": {
        "image": "https://cdn.yogajournal.com/wp-content/uploads/2022/01/Cow-Pose_Andrew-Clark_2400x1350-e1710374292371.jpg",
        "page": "https://www.yogajournal.com/poses/cow-pose/",
        "drive": "https://drive.google.com/file/d/1P_vxE2Gbk7wpYCxamXn5r0jct8A6TUIp/view",
        "file": "yj-cow.jpg",
        "view": "side",
        "checked": "2026-12-24",
        "result": {
          "hands": "手掌貼地在肩下、手指朝前",
          "feet": "腳背貼地",
          "arms": "手臂垂直",
          "legs": "膝蓋在髖下、小腿貼地",
          "trunk": "牛：塌腰抬胸；貓：背往上拱成圓",
          "head": "牛抬頭、貓低頭，沒有變形"
        }
      },
      "steps": [
        {
          "state": "SETUP",
          "seconds": 12,
          "pose": "stand",
          "show": "手機放到墊子側面，要拍得到頭和腳；放好了，慢慢走回墊子上。",
          "say": "手機放到墊子側面。"
        },
        {
          "state": "SETUP",
          "seconds": 6,
          "pose": "table",
          "show": "雙手雙膝跪地，手在肩膀下、膝蓋在髖部下。",
          "say": "雙手雙膝跪地。"
        },
        {
          "state": "SETUP",
          "seconds": 4,
          "pose": "table",
          "show": "跪好，深呼吸一次。骨質疏鬆、椎間盤突出，先諮詢專業人員。",
          "say": "跪好；骨鬆、椎間盤傷先諮詢。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 3,
          "pose": "cow",
          "show": "吸氣，腹部往下、胸口和頭往上（牛式）。",
          "say": "吸氣，抬胸抬頭。"
        },
        {
          "state": "HOLD",
          "seconds": 5,
          "pose": "cow",
          "show": "胸口往前打開，肩膀遠離耳朵，腰不用力壓。",
          "say": "胸口打開。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 3,
          "pose": "cat",
          "show": "吐氣，背往上拱，頭自然垂下，下巴不貼胸（貓式）。",
          "say": "吐氣拱背，頭自然垂下。"
        },
        {
          "state": "HOLD",
          "seconds": 5,
          "pose": "cat",
          "show": "手推地，尾骨往內捲，背像拱起的貓。",
          "say": "肚子往內收。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 2,
          "pose": "cow",
          "show": "吸氣，腹部往下、胸口和頭往上（牛式）。",
          "say": "吸氣，抬胸抬頭。"
        },
        {
          "state": "HOLD",
          "seconds": 5,
          "pose": "cow",
          "show": "胸口往前打開，肩膀遠離耳朵，腰不用力壓。",
          "say": "胸口打開。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 2,
          "pose": "cat",
          "show": "吐氣，背往上拱，頭自然垂下，下巴不貼胸（貓式）。",
          "say": "吐氣拱背，頭自然垂下。"
        },
        {
          "state": "HOLD",
          "seconds": 5,
          "pose": "cat",
          "show": "手推地，尾骨往內捲，背像拱起的貓。",
          "say": "肚子往內收。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 2,
          "pose": "cow",
          "show": "吸氣，腹部往下、胸口和頭往上（牛式）。",
          "say": "吸氣，抬胸抬頭。"
        },
        {
          "state": "HOLD",
          "seconds": 5,
          "pose": "cow",
          "show": "胸口往前打開，肩膀遠離耳朵，腰不用力壓。",
          "say": "胸口打開。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 2,
          "pose": "cat",
          "show": "吐氣，背往上拱，頭自然垂下，下巴不貼胸（貓式）。",
          "say": "吐氣拱背，頭自然垂下。"
        },
        {
          "state": "HOLD",
          "seconds": 5,
          "pose": "cat",
          "show": "手推地，尾骨往內捲，背像拱起的貓。",
          "say": "肚子往內收。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 2,
          "pose": "cow",
          "show": "吸氣，腹部往下、胸口和頭往上（牛式）。",
          "say": "吸氣，抬胸抬頭。"
        },
        {
          "state": "HOLD",
          "seconds": 5,
          "pose": "cow",
          "show": "胸口往前打開，肩膀遠離耳朵，腰不用力壓。",
          "say": "胸口打開。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 2,
          "pose": "cat",
          "show": "吐氣，背往上拱，頭自然垂下，下巴不貼胸（貓式）。",
          "say": "吐氣拱背，頭自然垂下。"
        },
        {
          "state": "HOLD",
          "seconds": 5,
          "pose": "cat",
          "show": "手推地，尾骨往內捲，背像拱起的貓。",
          "say": "肚子往內收。"
        },
        {
          "state": "TRANSITION",
          "seconds": 3,
          "pose": "table",
          "show": "回到桌子姿勢。",
          "say": "回到中間。"
        },
        {
          "state": "TRANSITION",
          "seconds": 4,
          "pose": "stand",
          "show": "慢慢起身，回到站姿。",
          "say": "慢慢起身。"
        }
      ],
      "references": [
        "yj-cat-cow",
        "yj-cat",
        "ros-bones",
        "hlbc-cat-cow"
      ],
      "checks": [
        {
          "measure": "kneeBend",
          "min": 80,
          "max": 100,
          "say": "膝蓋在髖部正下方，大腿垂直地面。",
          "ref": "yj-cat-cow"
        },
        {
          "measure": "trunkForward",
          "min": 60,
          "max": 100,
          "say": "背大約和地面平行。",
          "ref": "yj-cat-cow"
        }
      ]
    },
    {
      "id": "child",
      "name": "嬰兒式",
      "english": "Child's Pose",
      "description": "跪坐在腳跟上，上身往前趴，額頭靠地，雙手往前伸。",
      "breath": "深呼吸，吐氣時全身放鬆下沉",
      "hold": 45,
      "muscle": "背部放鬆、髖部開展、肩背伸展",
      "caution": "額頭可墊毛巾；膝蓋不舒服，大腿和小腿之間墊毛巾；孕期、膝傷、骨質疏鬆、椎間盤突出，先諮詢專業人員。",
      "poseCue": "臀部坐向腳跟，雙手往前伸長，額頭放鬆。",
      "tip": "膝蓋可以打開到墊子寬。臀部往腳跟坐，額頭放鬆靠地。膝蓋不舒服，在膝蓋下或大腿和小腿之間墊毛巾。有疼痛就馬上停。",
      "photo": {
        "image": "https://cdn.yogajournal.com/wp-content/uploads/2021/10/Childs-Pose_Andrew-Clark_1.jpg",
        "page": "https://www.yogajournal.com/poses/child-s-pose/",
        "drive": "https://drive.google.com/file/d/1VeNy0AbtI8lndq_ijStvtCQVpYC67San/view",
        "file": "yj-child.jpg",
        "view": "side",
        "checked": "2026-12-21",
        "result": {
          "hands": "手掌貼地、往前伸、手心朝下",
          "feet": "腳背貼地",
          "arms": "往前伸直",
          "legs": "膝蓋全彎、臀部回到腳跟上",
          "trunk": "貼向大腿",
          "head": "額頭貼地，沒有變形"
        }
      },
      "steps": [
        {
          "state": "SETUP",
          "seconds": 12,
          "pose": "stand",
          "show": "手機放到墊子側面，要拍得到頭和腳；放好了，慢慢走回墊子上。",
          "say": "手機放到墊子側面。"
        },
        {
          "state": "SETUP",
          "seconds": 6,
          "pose": "table",
          "show": "雙手雙膝跪地。",
          "say": "雙手雙膝跪地。"
        },
        {
          "state": "SETUP",
          "seconds": 4,
          "pose": "table",
          "show": "跪好，深呼吸一次。懷孕、膝蓋有傷，先諮詢專業人員。",
          "say": "跪好；懷孕、膝蓋有傷先諮詢。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 4,
          "pose": "child",
          "show": "吐氣，臀部往後坐到腳跟，上身往前趴，雙手往前伸。",
          "say": "臀部往後坐，上身往前趴。"
        },
        {
          "state": "HOLD",
          "seconds": 45,
          "pose": "child",
          "show": "額頭靠地，肩膀放鬆，慢慢呼吸。",
          "say": "額頭靠地，慢慢呼吸。"
        },
        {
          "state": "TRANSITION",
          "seconds": 3,
          "pose": "table",
          "show": "吸氣，雙手推地，回到雙手雙膝跪地。",
          "say": "慢慢回來。"
        },
        {
          "state": "TRANSITION",
          "seconds": 4,
          "pose": "stand",
          "show": "慢慢起身，回到站姿。",
          "say": "慢慢起身。"
        }
      ],
      "references": [
        "yj-child",
        "ros-bones"
      ],
      "checks": [
        {
          "measure": "kneeBend",
          "min": 130,
          "say": "臀部往後坐向腳跟。",
          "ref": "yj-child"
        },
        {
          "measure": "hipBend",
          "min": 130,
          "say": "上身往前趴到大腿上。",
          "ref": "yj-child"
        }
      ]
    },
    {
      "id": "cobra",
      "name": "眼鏡蛇式",
      "english": "Cobra Pose",
      "description": "趴在地上，雙手放胸口旁，用背的力量把胸口抬離墊子一點，骨盆留在地上；腰舒服的話，再抬高一點。",
      "breath": "吸氣抬胸，吐氣放鬆肩膀",
      "hold": 20,
      "muscle": "背部伸肌、臀肌、胸口開展",
      "caution": "孕期不要趴著做；先諮詢：腹部剛動過手術、背或手腕有傷；手肘微彎不鎖死，恥骨貼地；腰有壓迫感就降低高度，下巴微收。",
      "poseCue": "手掌在胸口旁，先抬低的；腰舒服，再高一點。",
      "tip": "骨盆和腿貼地，用背的力量抬胸，手只輕輕推。肩膀往下遠離耳朵，手肘靠身體。低的就算做對；腰舒服才再高一點，不舒服就回到低的。有疼痛就馬上停。",
      "photo": {
        "image": "https://cdn.yogajournal.com/wp-content/uploads/2007/08/Cobra-Pose_Andrew-Clark.gif",
        "page": "https://www.yogajournal.com/poses/cobra-pose-2/",
        "drive": "https://drive.google.com/file/d/1Btw9udwkNcwHdpyNm4Hh84V5uhQAJdWq/view",
        "file": "yj-cobra.gif",
        "view": "side",
        "checked": "2026-12-24",
        "result": {
          "hands": "手掌在肩膀下、手指朝前",
          "feet": "腳背貼地",
          "arms": "手肘彎約 30°、往後貼身",
          "legs": "兩腿貼地",
          "trunk": "胸口抬起、恥骨和大腿貼地",
          "head": "往前看、頸部延伸，沒有變形"
        }
      },
      "steps": [
        {
          "state": "SETUP",
          "seconds": 12,
          "pose": "stand",
          "show": "手機放到墊子側面，要拍得到頭和腳；放好了，慢慢走回墊子上。",
          "say": "手機放到墊子側面。"
        },
        {
          "state": "SETUP",
          "seconds": 6,
          "pose": "table",
          "show": "雙手雙膝跪地。",
          "say": "雙手雙膝跪地。"
        },
        {
          "state": "SETUP",
          "seconds": 4,
          "pose": "table",
          "show": "跪好，深呼吸一次。懷孕不要趴著做，這個動作先跳過。",
          "say": "懷孕不要趴著，先跳過。"
        },
        {
          "state": "SETUP",
          "seconds": 4,
          "pose": "prone",
          "show": "趴在墊子上，雙手放胸口兩旁。",
          "say": "趴在墊子上。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 5,
          "pose": "cobra-low",
          "show": "吸氣，用背的力量把胸口抬離墊子一點；手只輕輕推，手肘彎著、靠身體。",
          "say": "先抬低的，胸口離地一點。"
        },
        {
          "state": "HOLD",
          "seconds": 10,
          "pose": "cobra-low",
          "show": "停在這裡就很好：恥骨貼地，肩膀往下放，脖子拉長不仰頭。",
          "say": "停在這裡就很好，慢慢呼吸。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 5,
          "pose": "cobra",
          "show": "腰舒服的話，可以再高一點；不舒服就留在低的，一樣算對。",
          "say": "腰舒服的話，可以再高一點。"
        },
        {
          "state": "HOLD",
          "seconds": 10,
          "pose": "cobra",
          "show": "高的、低的都可以：恥骨貼地，肩膀往下放，手肘微彎靠身體。",
          "say": "高的低的都好，手肘微彎。"
        },
        {
          "state": "TRANSITION",
          "seconds": 3,
          "pose": "prone",
          "show": "吐氣，慢慢放下胸口。",
          "say": "慢慢放下。"
        },
        {
          "state": "TRANSITION",
          "seconds": 3,
          "pose": "table",
          "show": "雙手推地，膝蓋跪起來。",
          "say": "跪起來。"
        },
        {
          "state": "TRANSITION",
          "seconds": 4,
          "pose": "stand",
          "show": "慢慢起身，回到站姿。",
          "say": "慢慢起身。"
        }
      ],
      "references": [
        "yb-cobra",
        "webmd-cobra",
        "yj-cobra"
      ],
      "checks": [
        {
          "measure": "trunkForward",
          "max": 75,
          "say": "胸口往上抬離地面。",
          "ref": "yj-cobra"
        },
        {
          "measure": "straightKnee",
          "max": 15,
          "say": "雙腿伸直貼地。",
          "ref": "yj-cobra"
        },
        {
          "measure": "elbowBend",
          "min": 90,
          "max": 130,
          "say": "低的：手肘彎很多，靠身體，手只輕推。",
          "ref": "yb-cobra",
          "hold": 1
        },
        {
          "measure": "elbowBend",
          "min": 15,
          "max": 75,
          "say": "高的：手肘留著彎，不要鎖死。",
          "ref": "yj-cobra",
          "hold": 2
        }
      ]
    },
    {
      "id": "down-dog",
      "name": "下犬式",
      "english": "Downward-Facing Dog",
      "description": "雙手雙腳撐地，臀部往上推，身體成倒 V。",
      "breath": "吐氣時臀部往後往上推",
      "hold": 30,
      "muscle": "肩背、腿後肌群、小腿",
      "caution": "手掌平均壓地、手指張開；背打直優先於腿伸直，膝蓋可微彎，腳跟不必落地；手腕不舒服，掌根下墊捲起的毛巾；頭低於心臟，高血壓、青光眼或頭暈不要做或縮短停留。",
      "poseCue": "臀部往天花板推，手腳拉長成倒 V。",
      "tip": "雙手推地，把臀部往上往後送。膝蓋可以微彎，讓背先拉長。腳跟往地板方向，不用一定碰到。有疼痛就馬上停。",
      "photo": {
        "image": "https://cdn.yogajournal.com/wp-content/uploads/2021/11/Downward-Facing-Dog-Pose_Andrew-Clark_2400x1350.jpeg",
        "page": "https://www.yogajournal.com/poses/downward-facing-dog/",
        "drive": "https://drive.google.com/file/d/1aFfo-fkP6OzVHWx32E1b4jeAlXCN9L8u/view",
        "file": "yj-down-dog.jpeg",
        "view": "side",
        "checked": "2026-12-21",
        "result": {
          "hands": "手掌貼地、手指朝前",
          "feet": "腳跟往地板、腳掌朝前",
          "arms": "手臂伸直、和背一直線",
          "legs": "兩腿接近伸直",
          "trunk": "倒 V、臀部最高",
          "head": "頭在兩臂之間，沒有變形"
        }
      },
      "steps": [
        {
          "state": "SETUP",
          "seconds": 12,
          "pose": "stand",
          "show": "手機放到墊子側面，要拍得到頭和腳；放好了，慢慢走回墊子上。",
          "say": "手機放到墊子側面。"
        },
        {
          "state": "SETUP",
          "seconds": 6,
          "pose": "table",
          "show": "雙手雙膝跪地，手指張開、中指朝前。",
          "say": "雙手雙膝跪地。"
        },
        {
          "state": "SETUP",
          "seconds": 4,
          "pose": "table",
          "show": "跪好，深呼吸一次。高血壓、青光眼或頭暈，先不要做。",
          "say": "跪好；高血壓、青光眼先不要做。"
        },
        {
          "state": "MOVEMENT",
          "seconds": 4,
          "pose": "down-dog",
          "show": "吐氣，腳趾踩地，膝蓋離地，臀部往上推成倒 V。",
          "say": "臀部往上推，成倒 V。"
        },
        {
          "state": "HOLD",
          "seconds": 30,
          "pose": "down-dog",
          "show": "背拉長，肩膀遠離耳朵，頭放鬆；背拱起就彎膝蓋。",
          "say": "雙手推地，背拉長。"
        },
        {
          "state": "TRANSITION",
          "seconds": 3,
          "pose": "table",
          "show": "膝蓋放回地面。",
          "say": "膝蓋放下。"
        },
        {
          "state": "TRANSITION",
          "seconds": 4,
          "pose": "stand",
          "show": "慢慢起身，回到站姿。",
          "say": "慢慢起身。"
        }
      ],
      "references": [
        "yj-down-dog",
        "cc-down-dog"
      ],
      "checks": [
        {
          "measure": "hipBend",
          "min": 70,
          "max": 120,
          "say": "臀部往上推，身體成倒 V。",
          "ref": "yj-down-dog"
        },
        {
          "measure": "trunkForward",
          "min": 110,
          "max": 160,
          "say": "雙手推地，上身往下往後延伸。",
          "ref": "yj-down-dog"
        },
        {
          "measure": "straightKnee",
          "max": 25,
          "say": "腿盡量伸直，膝蓋可以微彎。",
          "ref": "yj-down-dog"
        }
      ]
    }
  ],
  "courses": [
    {
      "id": "mountain",
      "name": "山式課程",
      "lessons": [
        "mountain",
        "morning-sun"
      ]
    },
    {
      "id": "fold",
      "name": "前彎課程",
      "lessons": [
        "fold",
        "fold-flex",
        "evening",
        "deep-fold"
      ]
    },
    {
      "id": "twist",
      "name": "扭轉課程",
      "lessons": [
        "twist",
        "twist-both",
        "twist-deep"
      ]
    },
    {
      "id": "squat",
      "name": "深蹲課程",
      "lessons": [
        "squat",
        "squat-strength",
        "power-squat",
        "side-squat"
      ]
    },
    {
      "id": "warrior",
      "name": "戰士課程",
      "lessons": [
        "warrior-1",
        "warrior-2"
      ]
    },
    {
      "id": "balance",
      "name": "平衡與側伸課程",
      "lessons": [
        "tree",
        "triangle"
      ]
    },
    {
      "id": "floor",
      "name": "地板課程",
      "lessons": [
        "cat-cow",
        "child",
        "cobra",
        "down-dog"
      ]
    }
  ]
};
