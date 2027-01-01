// Run from the repository root. Outputs a self-contained Lean 4 file.
import { sample, gap } from './sample.mjs';
const frame = await sample();
console.log(`-- Projected J4 right elbow in micrometres, Street Crown.
-- Compare perpendicular distances to the chord without floating point or roots.
def inside (x y i j u v limit : Int) : Bool :=
  let dx := u - x
  let dy := v - y
  let area := (i-x)*dy - (j-y)*dx
  let len2 := dx*dx + dy*dy
  decide (15000 * 15000 < len2 ∧ 0 ≤ limit ∧ area*area ≤ limit*limit*len2)

-- Original at 80.4 s, main 10be5a495. A 2 mm check must reject it.
theorem oldRidge : inside (-144756) 1160930 (-133780) 1159147 (-119671) 1167107 2000 = false := by decide
`);
for (let tick = 802; tick <= 811; tick++) {
  const points = frame(tick / 10);
  const pass = gap(points) <= 2000;
  const args = points.flat().map(n => n < 0 ? '(' + n + ')' : String(n));
  console.log('theorem jsAgrees' + tick + ' : inside ' + args.join(' ') + ' 2000 = ' + pass + ' := by decide');
  console.log('theorem frame' + tick + ' : inside ' + args.join(' ') + ' 2000 = true := by decide');
}
