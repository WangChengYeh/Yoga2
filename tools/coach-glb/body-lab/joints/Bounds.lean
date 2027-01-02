-- Integer envelopes of the Three.js measurements. The maxima are computed
-- against the reviewed motion at each clip and the raw stress at each bend.
-- d = candidate - reference; a negative delta is an improvement.
def accepts (clips frames bends axes low high turned stretch rawLow rawHigh peak : Int) : Bool :=
  decide (clips = 60 ∧ frames = 90338 ∧ bends = 181 ∧ axes = 360 ∧
    low ≤ 5000 ∧ high ≤ 5000 ∧ turned ≤ 5000 ∧ stretch ≤ 400 ∧
    rawLow ≤ 5000 ∧ rawHigh ≤ 5000 ∧ 0 < peak ∧ peak ≤ 8000)

-- A delta bound on the maximum applies to any sample below that maximum.
theorem fromEnvelope (candidate reference maximum limit : Int)
    (sample : candidate - reference ≤ maximum) (bound : maximum ≤ limit) :
    candidate ≤ reference + limit := by omega

-- Reviewed IDs and frame counts, independent of the release-time clip list.
def expectedClips : List (String × Nat) := [
  ("alternate", 781),
  ("arm-circles", 1321),
  ("arms", 900),
  ("cactus", 541),
  ("captain", 900),
  ("captain-alert", 2477),
  ("city-flow", 2407),
  ("club", 900),
  ("disco-flash", 2449),
  ("diva", 900),
  ("dunhuang", 900),
  ("dunhuang-lotus", 2464),
  ("forearm-turn", 1141),
  ("happy", 900),
  ("hiphop", 900),
  ("hit", 900),
  ("homerun", 900),
  ("ice-drop", 2479),
  ("kpop", 900),
  ("latin", 900),
  ("lunge", 1801),
  ("lyrical", 900),
  ("moonlight-blossom", 2468),
  ("neon-groove", 2652),
  ("neon-heartbeat", 2529),
  ("ocean-of-stars", 2473),
  ("open", 601),
  ("reach", 481),
  ("reach-behind", 1441),
  ("side", 1621),
  ("spin", 900),
  ("star", 601),
  ("street-crown", 2466),
  ("strikeout", 900),
  ("sugar-wink", 2408),
  ("sweet", 900),
  ("tropic-sway", 2509),
  ("waack", 900),
  ("wide-fold", 1141),
  ("y1-cat-cow", 2746),
  ("y1-child", 2341),
  ("y1-cobra", 1981),
  ("y1-deep-fold", 1141),
  ("y1-down-dog", 1891),
  ("y1-evening", 1741),
  ("y1-fold", 1261),
  ("y1-fold-flex", 1471),
  ("y1-morning-sun", 1366),
  ("y1-mountain", 1201),
  ("y1-power-squat", 961),
  ("y1-side-squat", 2791),
  ("y1-squat", 721),
  ("y1-squat-strength", 1711),
  ("y1-tree", 1951),
  ("y1-triangle", 2026),
  ("y1-twist", 1321),
  ("y1-twist-both", 1321),
  ("y1-twist-deep", 1426),
  ("y1-warrior-1", 1216),
  ("y1-warrior-2", 2101)
]
