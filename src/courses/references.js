// Where each built-in lesson's teaching comes from, and what can be measured to check it (the person,
// 2026-12-12: 「每一個動作，我們引用的來源是哪一個網站，或者是影片，或者是什麼的文章，我們都需要把它列成
// reference…根據這些 reference 去 check 我們的知識有沒有正確」). Course packs carry the same in their JSON
// (references, and references / checks on each lesson); src/courses/README.md says how.
// A check: measure (a name in src/pose-measure.js MEASURES), min and/or max, say (what the
// reference says, in words), ref (the reference it comes from). tests/pose-references.test.js poses
// the coach at every hold and fails when a check does not hold.
export const REFERENCES = Object.freeze({
  "pdf-training": {
    "title": "運動訓練重點整理（人提供的 PDF）",
    "url": "https://github.com/WangChengYeh/Yoga2/blob/main/docs/references/exercise-analysis.pdf",
    "kind": "pdf"
  },
  "sp-arm-abductors": {
    "title": "StatPearls：Arm Abductor Muscles",
    "url": "https://www.ncbi.nlm.nih.gov/books/NBK537148/",
    "kind": "article"
  },
  "ey-upward-salute": {
    "title": "Everyday Yoga：How to Do Upward Salute",
    "url": "https://www.everydayyoga.com/blogs/guides/how-to-do-upward-salute-in-yoga",
    "kind": "article"
  },
  "yb-crescent-moon": {
    "title": "Yoga Basics：Crescent Moon Pose",
    "url": "https://www.yogabasics.com/asana/crescent-moon/",
    "kind": "article"
  },
  "yi-hypertension": {
    "title": "Yoga International：5 Poses to Reduce Hypertension",
    "url": "https://yogainternational.com/article/view/5-poses-to-reduce-hypertension",
    "kind": "article"
  },
  "hh-side-bend": {
    "title": "Hinge Health：Standing Side Bend",
    "url": "https://www.hingehealth.com/resources/articles/side-bend",
    "kind": "article"
  },
  "aaos-shoulder": {
    "title": "AAOS：Rotator Cuff and Shoulder Conditioning Program",
    "url": "https://www.orthoinfo.org/en/recovery/rotator-cuff-and-shoulder-conditioning-program/",
    "kind": "article"
  },
  "gw-cactus": {
    "title": "George Watts：Standing Cactus Arms",
    "url": "https://georgewatts.org/lesson-planner/?p=65446",
    "kind": "article"
  },
  "yj-upward-salute": {
    "title": "Yoga Journal：Upward Salute",
    "url": "https://www.yogajournal.com/poses/upward-salute/",
    "kind": "article"
  },
  "yuo-upward-salute": {
    "title": "YogaUOnline：5 Common Misalignments in Urdhva Hastasana",
    "url": "https://yogauonline.com/?p=11881",
    "kind": "article"
  },
  "cc-mountain": {
    "title": "Cleveland Clinic：Mountain Pose",
    "url": "https://health.clevelandclinic.org/mountain-pose",
    "kind": "article"
  },
  "ey-side-bend": {
    "title": "Everyday Yoga：How to Do Upward Salute Side Bend",
    "url": "https://www.everydayyoga.com/blogs/guides/how-to-do-upward-salute-side-bend-in-yoga",
    "kind": "article"
  },
  "ace-chest-stretch": {
    "title": "ACE：Standing Chest Stretch",
    "url": "https://www.acefitness.org/resources/everyone/exercise-library/209/standing-chest-stretch/",
    "kind": "article"
  },
  "cs-goalpost": {
    "title": "CommonSpirit：Goalpost stretch",
    "url": "https://www.commonspirit.org/conditions-treatments/goalpost-stretch",
    "kind": "article"
  },
  "ob-glenohumeral": {
    "title": "Orthobullets：Glenohumeral Joint, Biomechanics（手往旁邊抬高時，上臂要往外轉）",
    "url": "https://www.orthobullets.com/shoulder-and-elbow/3032/glenohumeral-joint-anatomy-stabilizer-and-biomechanics",
    "kind": "article"
  },
  "uw-humeroscapular": {
    "title": "UW Orthopaedics：Humeroscapular Positions and Motion",
    "url": "https://orthop.washington.edu/patient-care/articles/shoulder/humeroscapular-positions-and-motion.html",
    "kind": "article"
  },
  "wl-star": {
    "title": "WorkoutLabs：Five Pointed Star (Utthita Tadasana)",
    "url": "https://workoutlabs.com/yoga-poses-guide/five-pointed-star-utthita-tadasana",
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
  "cs-arm-circles": {
    "title": "CommonSpirit：Arm circles",
    "url": "https://www.commonspirit.org/conditions-treatments/arm-circles",
    "kind": "article"
  },
  "umm-external-rotation": {
    "title": "UMM Health：Standing External Rotation (Strength)",
    "url": "https://www.ummhealth.org/health-library/standing-external-rotation-strength",
    "kind": "article"
  },
  "liforme-low-lunge": {
    "title": "Liforme：How to do Low Crescent Lunge Pose",
    "url": "https://liforme.com/blogs/blog/low-crescent-lunge-pose",
    "kind": "article"
  },
  "ncsu-standing": {
    "title": "NC State Yoga：Standing poses",
    "url": "https://yoga.chass.ncsu.edu/asana/standing-poses/",
    "kind": "article"
  },
  "yj-cow-face": {
    "title": "Yoga Journal：Cow Face Pose",
    "url": "https://www.yogajournal.com/poses/cow-face-pose/",
    "kind": "article"
  },
  "liforme-wide-fold": {
    "title": "Liforme：Wide-Legged Standing Forward Bend",
    "url": "https://liforme.com/blogs/blog/wide-legged-standing-forward-bend-prasarita-padottanasana",
    "kind": "article"
  },
  "weil-wide-fold": {
    "title": "Dr. Weil：Wide-Legged Forward Bend",
    "url": "https://www.drweil.com/?p=101441",
    "kind": "article"
  },
  "kp-rotator-cuff": {
    "title": "Kaiser Permanente：Rotator Cuff Exercises",
    "url": "https://healthy.kaiserpermanente.org/health-wellness/health-encyclopedia/he.Rotator-Cuff-Exercises.ad1509",
    "kind": "article"
  },
  "yb-side-bend": {
    "title": "Yoga Basics：Crescent Moon Pose",
    "url": "https://www.yogabasics.com/asana/crescent-moon/",
    "kind": "article"
  },
  "yuo-wide-fold": {
    "title": "YogaUOnline：Wide-Legged Standing Forward Bend Pose",
    "url": "https://yogauonline.com/yoga-poses/wide-legged-standing-forward-bend-pose/",
    "kind": "article"
  }
});

const LESSONS = {
  "reach": {
    "references": [
      "yj-upward-salute",
      "yuo-upward-salute",
      "cc-mountain",
      "ob-glenohumeral",
      "uw-humeroscapular",
      "sp-arm-abductors",
      "ey-upward-salute"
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
        "ref": "yuo-upward-salute"
      },
      {
        "measure": "trunkSide",
        "max": 5,
        "say": "身體不歪",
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
  "side": {
    "references": [
      "yb-crescent-moon",
      "ey-side-bend",
      "yj-upward-salute",
      "yb-side-bend",
      "ob-glenohumeral",
      "uw-humeroscapular",
      "hh-side-bend"
    ],
    "checks": [
      {
        "measure": "trunkSide",
        "min": 10,
        "max": 30,
        "say": "從側腰往旁邊彎",
        "ref": "ey-side-bend"
      },
      {
        "measure": "armGap",
        "max": 30,
        "say": "雙手在頭上，不張成大 V",
        "ref": "ey-side-bend"
      },
      {
        "measure": "pelvisTurn",
        "max": 10,
        "say": "胸口朝前，骨盆不轉",
        "ref": "ey-side-bend"
      },
      {
        "measure": "trunkForward",
        "min": -5,
        "max": 5,
        "say": "直接往旁邊，不往前也不往後",
        "ref": "ey-side-bend"
      }
    ]
  },
  "open": {
    "references": [
      "ace-chest-stretch"
    ],
    "checks": [
      {
        "measure": "armRaise",
        "min": 70,
        "max": 110,
        "say": "手臂在肩膀高度",
        "ref": "ace-chest-stretch"
      },
      {
        "measure": "trunkForward",
        "min": -8,
        "say": "不要拱下背撐開胸口",
        "ref": "ace-chest-stretch"
      }
    ]
  },
  "cactus": {
    "references": [
      "cs-goalpost",
      "ob-glenohumeral",
      "uw-humeroscapular",
      "aaos-shoulder",
      "gw-cactus"
    ],
    "checks": [
      {
        "measure": "armRaise",
        "min": 70,
        "max": 110,
        "say": "上臂平舉到肩膀高度",
        "ref": "cs-goalpost"
      },
      {
        "measure": "elbowBend",
        "min": 70,
        "max": 110,
        "say": "手肘彎成 L（約 90 度）",
        "ref": "cs-goalpost"
      }
    ]
  },
  "alternate": {
    "references": [
      "yj-upward-salute",
      "cc-mountain",
      "ob-glenohumeral",
      "uw-humeroscapular",
      "sp-arm-abductors",
      "ey-upward-salute"
    ],
    "checks": [
      {
        "measure": "armRaise",
        "min": 150,
        "say": "雙手舉過頭",
        "ref": "yj-upward-salute"
      },
      {
        "measure": "armRaiseLow",
        "max": 25,
        "say": "另一手放在身側",
        "ref": "cc-mountain"
      },
      {
        "measure": "trunkSide",
        "max": 5,
        "say": "身體不歪",
        "ref": "yj-upward-salute"
      }
    ]
  },
  "star": {
    "references": [
      "wl-star"
    ],
    "checks": [
      {
        "measure": "feetWidth",
        "min": 2.2,
        "say": "雙腳打開",
        "ref": "wl-star"
      },
      {
        "measure": "armRaise",
        "min": 80,
        "say": "手臂向兩側展開",
        "ref": "wl-star"
      },
      {
        "measure": "trunkSide",
        "max": 5,
        "say": "身體直立",
        "ref": "wl-star"
      },
      {
        "measure": "kneeBend",
        "max": 20,
        "say": "雙腿伸直",
        "ref": "wl-star"
      }
    ]
  },
  "arm-circles": {
    "references": [
      "pdf-training",
      "cs-arm-circles"
    ],
    "checks": [
      {
        "measure": "armRaise",
        "min": 60,
        "max": 125,
        "say": "手臂在肩膀高度附近畫圈",
        "ref": "cs-arm-circles"
      },
      {
        "measure": "trunkForward",
        "min": -5,
        "max": 5,
        "say": "只有手臂動，身體站穩",
        "ref": "pdf-training"
      },
      {
        "measure": "trunkSide",
        "max": 5,
        "say": "身體不歪",
        "ref": "pdf-training"
      }
    ]
  },
  "forearm-turn": {
    "references": [
      "pdf-training",
      "umm-external-rotation"
    ],
    "checks": [
      {
        "measure": "armRaise",
        "max": 30,
        "say": "手肘固定在身側",
        "ref": "pdf-training"
      },
      {
        "measure": "elbowBend",
        "min": 70,
        "max": 110,
        "say": "手肘彎 90 度",
        "ref": "umm-external-rotation"
      }
    ]
  },
  "lunge": {
    "references": [
      "pdf-training",
      "liforme-low-lunge",
      "ncsu-standing"
    ],
    "checks": [
      {
        "measure": "kneePastToe",
        "max": 5,
        "say": "前膝不超過腳尖太多",
        "ref": "pdf-training"
      },
      {
        "measure": "kneeBend",
        "min": 70,
        "max": 110,
        "say": "前膝彎到約 90 度、在腳踝上方",
        "ref": "ncsu-standing"
      },
      {
        "measure": "straightKnee",
        "min": 60,
        "say": "後膝往地面彎",
        "ref": "pdf-training"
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
  "reach-behind": {
    "references": [
      "yi-hypertension",
      "pdf-training",
      "yj-cow-face",
      "kp-rotator-cuff"
    ],
    "checks": [
      {
        "measure": "armRaise",
        "min": 125,
        "say": "一手從上",
        "ref": "pdf-training"
      },
      {
        "measure": "armRaiseLow",
        "max": 45,
        "say": "一手從下",
        "ref": "pdf-training"
      },
      {
        "measure": "elbowBend",
        "min": 90,
        "say": "手肘彎、手到背後",
        "ref": "yj-cow-face"
      },
      {
        "measure": "trunkSide",
        "max": 6,
        "say": "身體站直",
        "ref": "yj-cow-face"
      }
    ]
  },
  "wide-fold": {
    "references": [
      "pdf-training",
      "liforme-wide-fold",
      "yuo-wide-fold",
      "weil-wide-fold"
    ],
    "checks": [
      {
        "measure": "feetWidth",
        "min": 2.2,
        "say": "雙腳打開",
        "ref": "liforme-wide-fold"
      },
      {
        "measure": "hipBend",
        "min": 75,
        "say": "從髖關節前傾",
        "ref": "pdf-training"
      },
      {
        "measure": "kneeBend",
        "max": 25,
        "say": "腿伸直",
        "ref": "yuo-wide-fold"
      },
      {
        "measure": "trunkForward",
        "min": 65,
        "max": 100,
        "say": "背打直往前傾，不用摸到地",
        "ref": "liforme-wide-fold"
      }
    ]
  }
};

// The fields a lesson adds: references (the entries themselves) and checks.
export function sourced(id) {
  const own = LESSONS[id];
  if (!own) throw new Error(`No references for lesson ${id}`);
  return { references: own.references.map((key) => ({ key, ...REFERENCES[key] })), checks: own.checks };
}
