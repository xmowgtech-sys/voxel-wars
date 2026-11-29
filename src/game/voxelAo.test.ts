import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeVertexAo,
  getFaceVertexAoOffsets,
  shouldFlipAoQuad,
} from './voxelAo';

test('computeVertexAo matches Minecraft 4-level smooth lighting occlusion', () => {
  assert.equal(computeVertexAo(false, false, false), 1.0);
  assert.equal(computeVertexAo(true, false, false), 0.855);
  assert.equal(computeVertexAo(false, true, false), 0.855);
  assert.equal(computeVertexAo(false, false, true), 0.855);
  assert.equal(computeVertexAo(true, false, true), 0.71);
  assert.equal(computeVertexAo(false, true, true), 0.71);
  // Both sides solid forces deepest crevice occlusion regardless of corner
  assert.equal(computeVertexAo(true, true, false), 0.56);
  assert.equal(computeVertexAo(true, true, true), 0.56);
});

test('shouldFlipAoQuad eliminates diagonal AO anisotropy', () => {
  assert.equal(shouldFlipAoQuad(0.56, 1.0, 1.0, 1.0), true);
  assert.equal(shouldFlipAoQuad(1.0, 0.56, 1.0, 1.0), false);
  assert.equal(shouldFlipAoQuad(1.0, 1.0, 1.0, 1.0), false);
});

test('getFaceVertexAoOffsets produces correct tangent-plane offsets on all 6 faces', () => {
  const topCorner = getFaceVertexAoOffsets([0, 1, 0], [1, 1, 0]);
  assert.deepEqual(topCorner.side1, [1, 1, 0]);
  assert.deepEqual(topCorner.side2, [0, 1, -1]);
  assert.deepEqual(topCorner.corner, [1, 1, -1]);

  const eastCorner = getFaceVertexAoOffsets([1, 0, 0], [1, 0, 1]);
  assert.deepEqual(eastCorner.side1, [1, -1, 0]);
  assert.deepEqual(eastCorner.side2, [1, 0, 1]);
  assert.deepEqual(eastCorner.corner, [1, -1, 1]);

  const northCorner = getFaceVertexAoOffsets([0, 0, -1], [0, 1, 0]);
  assert.deepEqual(northCorner.side1, [-1, 0, -1]);
  assert.deepEqual(northCorner.side2, [0, 1, -1]);
  assert.deepEqual(northCorner.corner, [-1, 1, -1]);
});
