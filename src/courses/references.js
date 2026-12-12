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
  "peloton-twists": {
    "title": "Peloton：Yoga twists",
    "url": "https://www.onepeloton.com/blog/yoga-twists",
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
  }
});

const LESSONS = {
  "reach": {
    "references": [
      "yj-upward-salute",
      "yuo-upward-salute",
      "cc-mountain"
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
      "ey-side-bend",
      "yj-upward-salute"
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
        "say": "骨盆不動、胸口朝前",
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
        "min": -5,
        "say": "不要拱下背撐開胸口",
        "ref": "ace-chest-stretch"
      }
    ]
  },
  "cactus": {
    "references": [
      "cs-goalpost"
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
      "cc-mountain"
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
        "min": 1.5,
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
  }
};

// The fields a lesson adds: references (the entries themselves) and checks.
export function sourced(id) {
  const own = LESSONS[id];
  if (!own) throw new Error(`No references for lesson ${id}`);
  return { references: own.references.map((key) => ({ key, ...REFERENCES[key] })), checks: own.checks };
}
