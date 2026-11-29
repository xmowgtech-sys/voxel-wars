/**
 * Pure Minecraft 1.8.9 Per-Vertex Smooth Lighting (Ambient Occlusion) helpers.
 *
 * Each vertex of an exposed voxel face checks 3 neighboring voxels lying in the
 * adjacent plane offset by the face normal: side1, side2, and diagonal corner.
 * If both sides are solid, the vertex receives maximum crevice darkening.
 * Quad diagonals are flipped based on AO symmetry to prevent anisotropic artifacts.
 */

export type Vec3Tuple = readonly [number, number, number];

export interface AoNeighborOffsets {
  side1: [number, number, number];
  side2: [number, number, number];
  corner: [number, number, number];
}

/**
 * Computes the exact Minecraft-style Ambient Occlusion light factor in [0.56, 1.0]
 * for a single vertex of an exposed block face.
 */
export function computeVertexAo(
  side1Solid: boolean,
  side2Solid: boolean,
  cornerSolid: boolean,
): number {
  if (side1Solid && side2Solid) {
    return 0.56;
  }
  const occluders =
    (side1Solid ? 1 : 0) + (side2Solid ? 1 : 0) + (cornerSolid ? 1 : 0);
  return Number((1.0 - occluders * 0.145).toFixed(4));
}

/**
 * Returns true when the quad's triangle split should be flipped from (0,1,2 / 0,2,3)
 * to (1,2,3 / 1,3,0) so interpolated AO gradients stay symmetric across corners.
 */
export function shouldFlipAoQuad(
  ao0: number,
  ao1: number,
  ao2: number,
  ao3: number,
): boolean {
  return ao0 + ao2 < ao1 + ao3;
}

/**
 * Given a unit-cube face normal `dir` (one component ±1, two components 0)
 * and a vertex corner `corner` (each component 0 or 1), returns the 3 integer
 * voxel neighbor offsets `(side1, side2, corner)` in the face's adjacent plane.
 */
export function getFaceVertexAoOffsets(
  dir: Vec3Tuple,
  corner: Vec3Tuple,
): AoNeighborOffsets {
  const [nx, ny, nz] = dir;
  const s = (c: number) => (c > 0 ? 1 : -1);

  if (nx !== 0) {
    const sy = s(corner[1]);
    const sz = s(corner[2]);
    return {
      side1: [nx, sy, 0],
      side2: [nx, 0, sz],
      corner: [nx, sy, sz],
    };
  }
  if (ny !== 0) {
    const sx = s(corner[0]);
    const sz = s(corner[2]);
    return {
      side1: [sx, ny, 0],
      side2: [0, ny, sz],
      corner: [sx, ny, sz],
    };
  }
  const sx = s(corner[0]);
  const sy = s(corner[1]);
  return {
    side1: [sx, 0, nz],
    side2: [0, sy, nz],
    corner: [sx, sy, nz],
  };
}
