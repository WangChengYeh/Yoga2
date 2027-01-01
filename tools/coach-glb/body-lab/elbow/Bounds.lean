-- Arbitrary nonnegative rational depth d/s µm and two factors a/u, b/v
-- in [0,1]. No discretisation of the gain is required. This bounds the
-- correction before skinning, not the floating-point implementation.
theorem depthBound (d s a b u v : Nat)
    (hd : d ≤ 8500 * s) (ha : a ≤ u) (hb : b ≤ v) :
    d * a * b ≤ 8500 * (s * u * v) := by
  have h := Nat.mul_le_mul (Nat.mul_le_mul hd ha) hb
  simpa only [Nat.mul_assoc] using h

-- Squared components in an arbitrary orthonormal camera frame. Rotating
-- into that frame must preserve length. Dropping depth cannot enlarge it.
theorem orthoBound (horizontal vertical depth radius : Nat)
    (h : horizontal + vertical + depth ≤ radius) :
    horizontal + vertical ≤ radius :=
  Nat.le_trans (Nat.le_add_right _ _) h

-- Check an outward-rounded interval for one measured flexion bin.
-- Area ratios and normal cosines are in parts per million, lengths in µm.
def safeBin (frames lo hi cosine shift : Int) : Bool :=
  decide (0 < frames ∧ 500000 ≤ lo ∧ lo ≤ hi ∧ hi ≤ 2000000 ∧
    0 < cosine ∧ cosine ≤ 1000000 ∧ 0 ≤ shift ∧ shift ≤ 9000)
