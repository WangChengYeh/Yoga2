// 2026-12-22 「換髮型和配色」「都可以、cosplay 換這個」: Luna comes in lavender and charcoal with dark brown hair; the sage set and
// her old coral and lemon are in the Cosplay 館.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { OUTFITS } from '../src/outfits/index.js';

test('the sage set and the old coral and lemon can be worn in the Cosplay 館', () => {
  for (const [id, kind] of [['sage-top', 'top'], ['sage-shorts', 'bottom'], ['coral-top', 'top'], ['lemon-shorts', 'bottom']]) {
    const g = OUTFITS.find(o => o.id === id); assert.ok(g, id); assert.equal(g.kind, kind);
    const data = readFileSync(new URL(`../public/outfits/${id}.webp`, import.meta.url));
    assert.equal(data.length, g.bytes); assert.equal(createHash('sha256').update(data).digest('hex').slice(0, 12), g.sha);
  }
});

test("Luna's file is the recoloured one, built by recolour.py", () => {
  const src = JSON.parse(readFileSync(new URL('../public/models/luna-source.json', import.meta.url), 'utf8'));
  assert.match(src.build, /recolour\.py .*--top '#c7b6e8' --shorts '#3a3a48' --hair '#3b2a22'/);
  const glb = readFileSync(new URL('../public/models/luna-v2.glb', import.meta.url));
  assert.equal(createHash('sha256').update(glb).digest('hex'), src.output_sha256);
});
