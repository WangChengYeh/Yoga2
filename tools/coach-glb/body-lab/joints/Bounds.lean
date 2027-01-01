-- Integer envelopes of the Three.js measurements. The maxima are computed
-- against the reviewed motion at each clip and the raw stress at each bend.
-- d = candidate - reference; a negative delta is an improvement.
def accepts (clips frames bends axes low high turned stretch rawLow rawHigh peak : Int) : Bool :=
  decide (clips = 51 ∧ frames = 74054 ∧ bends = 181 ∧ axes = 360 ∧
    low ≤ 5000 ∧ high ≤ 5000 ∧ turned ≤ 5000 ∧ stretch ≤ 400 ∧
    rawLow ≤ 5000 ∧ rawHigh ≤ 5000 ∧ 0 < peak ∧ peak ≤ 8000)

-- A delta bound on the maximum applies to any sample below that maximum.
theorem fromEnvelope (candidate reference maximum limit : Int)
    (sample : candidate - reference ≤ maximum) (bound : maximum ≤ limit) :
    candidate ≤ reference + limit := by omega
