import { getTeamsForMode, TEAM_META } from './bedwars';
import {
  BlockType,
  GameMode,
  MapId,
  PracticeMode,
  TeamColor,
  TeamState,
} from './types';

export interface VoxelCell {
  block: BlockType;
  teamColor?: TeamColor;
  playerPlaced: boolean;
}

export interface GeneratorPoint {
  id: string;
  type: 'diamond' | 'emerald';
  x: number;
  y: number;
  z: number;
}

export interface WorldMapData {
  mapId: MapId;
  practiceMode: PracticeMode;
  teams: Map<TeamColor, TeamState>;
  generators: GeneratorPoint[];
  blocks: Map<string, VoxelCell>;
  // Practice mode landmarks
  bridgeStartPos?: [number, number, number];
  bridgeFinishZ?: number;
  sandboxSpawnPos?: [number, number, number];
}

export function cellKey(x: number, y: number, z: number): string {
  return `${x},${y},${z}`;
}

export function parseCellKey(key: string): [number, number, number] {
  const parts = key.split(',');
  return [Number(parts[0]), Number(parts[1]), Number(parts[2])];
}

export class VoxelWorld {
  public blocks = new Map<string, VoxelCell>();
  public mapId: MapId;
  public practiceMode: PracticeMode;
  public teams = new Map<TeamColor, TeamState>();
  public generators: GeneratorPoint[] = [];
  public bridgeStartPos?: [number, number, number];
  public bridgeFinishZ?: number;
  public sandboxSpawnPos?: [number, number, number];

  constructor(data?: WorldMapData) {
    this.mapId = data?.mapId ?? 'lighthouse';
    this.practiceMode = data?.practiceMode ?? 'none';
    if (data) {
      this.blocks = data.blocks;
      this.teams = data.teams;
      this.generators = data.generators;
      this.bridgeStartPos = data.bridgeStartPos;
      this.bridgeFinishZ = data.bridgeFinishZ;
      this.sandboxSpawnPos = data.sandboxSpawnPos;
    }
  }

  getBlock(x: number, y: number, z: number): BlockType {
    const cell = this.blocks.get(cellKey(x, y, z));
    return cell ? cell.block : BlockType.AIR;
  }

  getCell(x: number, y: number, z: number): VoxelCell | undefined {
    return this.blocks.get(cellKey(x, y, z));
  }

  setBlock(
    x: number,
    y: number,
    z: number,
    block: BlockType,
    playerPlaced = false,
    teamColor?: TeamColor,
  ): void {
    const k = cellKey(x, y, z);
    if (block === BlockType.AIR) {
      this.blocks.delete(k);
    } else {
      this.blocks.set(k, { block, playerPlaced, teamColor });
    }
  }

  isBreakable(x: number, y: number, z: number): boolean {
    const cell = this.blocks.get(cellKey(x, y, z));
    if (!cell) return false;
    if (cell.block === BlockType.BED_FOOT || cell.block === BlockType.BED_HEAD) {
      return true;
    }
    return cell.playerPlaced;
  }
}

function setStatic(
  blocks: Map<string, VoxelCell>,
  x: number,
  y: number,
  z: number,
  block: BlockType,
  teamColor?: TeamColor,
) {
  const k = cellKey(Math.round(x), Math.round(y), Math.round(z));
  if (block === BlockType.AIR) {
    blocks.delete(k);
  } else {
    blocks.set(k, { block, playerPlaced: false, teamColor });
  }
}

function fillBox(
  blocks: Map<string, VoxelCell>,
  x1: number,
  y1: number,
  z1: number,
  x2: number,
  y2: number,
  z2: number,
  block: BlockType,
  teamColor?: TeamColor,
) {
  const minX = Math.min(x1, x2);
  const maxX = Math.max(x1, x2);
  const minY = Math.min(y1, y2);
  const maxY = Math.max(y1, y2);
  const minZ = Math.min(z1, z2);
  const maxZ = Math.max(z1, z2);
  for (let x = minX; x <= maxX; x++) {
    for (let y = minY; y <= maxY; y++) {
      for (let z = minZ; z <= maxZ; z++) {
        setStatic(blocks, x, y, z, block, teamColor);
      }
    }
  }
}

function buildVoxelOakTree(
  blocks: Map<string, VoxelCell>,
  tx: number,
  baseY: number,
  tz: number,
  trunkHeight = 5,
) {
  for (let y = 0; y < trunkHeight; y++) {
    setStatic(blocks, tx, baseY + y, tz, BlockType.OAK_LOG);
  }
  const crownBase = trunkHeight - 2;
  for (let dx = -2; dx <= 2; dx++) {
    for (let dz = -2; dz <= 2; dz++) {
      if (Math.abs(dx) === 2 && Math.abs(dz) === 2) continue;
      if (dx === 0 && dz === 0) continue;
      setStatic(blocks, tx + dx, baseY + crownBase, tz + dz, BlockType.LEAVES);
      setStatic(blocks, tx + dx, baseY + crownBase + 1, tz + dz, BlockType.LEAVES);
    }
  }
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      if (Math.abs(dx) === 1 && Math.abs(dz) === 1) continue;
      setStatic(blocks, tx + dx, baseY + crownBase + 2, tz + dz, BlockType.LEAVES);
    }
  }
}

function scatterFoliageOnTop(
  blocks: Map<string, VoxelCell>,
  cx: number,
  topY: number,
  cz: number,
  coords: [number, number, BlockType][],
) {
  for (const [dx, dz, plant] of coords) {
    const x = Math.round(cx + dx);
    const z = Math.round(cz + dz);
    const below = blocks.get(cellKey(x, topY, z));
    const above = blocks.get(cellKey(x, topY + 1, z));
    if (
      below &&
      (below.block === BlockType.GRASS || below.block === BlockType.DIRT) &&
      !above
    ) {
      setStatic(blocks, x, topY + 1, z, plant);
    }
  }
}

function buildLanternPost(
  blocks: Map<string, VoxelCell>,
  lx: number,
  baseY: number,
  lz: number,
  height = 3,
) {
  for (let y = 0; y < height; y++) {
    setStatic(blocks, lx, baseY + y, lz, BlockType.OAK_LOG);
  }
  setStatic(blocks, lx, baseY + height, lz, BlockType.GLOWSTONE);
  setStatic(blocks, lx, baseY + height + 1, lz, BlockType.STONE_BRICKS);
}

/**
 * Builds an authentic Hypixel Bedwars floating island with:
 * - Top surface (grass/sandstone/quartz) with optional team border trim
 * - Dirt/prismarine middle strata (1-2 blocks)
 * - Deep tapered rocky stone stalactite underside (7-10 blocks deep)
 */
function buildSculptedIslandBase(
  blocks: Map<string, VoxelCell>,
  cx: number,
  topY: number,
  cz: number,
  radius: number,
  topBlock: BlockType,
  subBlock: BlockType,
  trimBlock?: BlockType,
  teamColor?: TeamColor,
) {
  const r2 = radius * radius;
  for (let dx = -radius; dx <= radius; dx++) {
    for (let dz = -radius; dz <= radius; dz++) {
      const dist2 = dx * dx + dz * dz;
      if (dist2 > r2 + 0.65) continue;
      const edgeDist = radius - Math.sqrt(dist2);
      const noise = ((Math.abs(dx * 7 + dz * 13) % 3) - 1) * 0.5;
      const depth = Math.max(1, Math.round(1.6 + edgeDist * 1.45 + noise));
      for (let dy = 0; dy < depth; dy++) {
        const y = topY - dy;
        let b =
          dy === 0
            ? topBlock
            : dy <= 2 && topBlock === BlockType.GRASS
              ? BlockType.DIRT
              : subBlock;
        let cellTeam: TeamColor | undefined = undefined;
        if (dy === 0 && trimBlock && edgeDist < 1.2) {
          b = trimBlock;
          if (b === BlockType.WOOL || b === BlockType.TERRACOTTA) {
            cellTeam = teamColor;
          }
        }
        setStatic(blocks, cx + dx, y, cz + dz, b, cellTeam);
      }
    }
  }
}

/**
 * Builds a full-scale Hypixel Bedwars Team Base Island (~15x21 blocks):
 * - Rear enclosed Generator Chamber (forgePos at cx - fx * 5.0)
 * - Interior Left & Right Merchant Alcoves for Item Shop NPC & Team Upgrades NPC
 * - Wide central spawn courtyard
 * - Front Bed Platform (bedPos at cx + fx * 3.5, > 8 blocks away from Shop/Upgrade NPCs!)
 * - Front rush staircase / launchpad toward Diamond & Mid islands
 */
function buildTeamIsland(
  blocks: Map<string, VoxelCell>,
  cx: number,
  topY: number,
  cz: number,
  dirX: number, // unit direction toward mid (0,0)
  dirZ: number,
  color: TeamColor,
  mapId: MapId,
): TeamState {
  const topBlock =
    mapId === 'void_temple'
      ? BlockType.QUARTZ
      : mapId === 'speedway'
        ? BlockType.SANDSTONE
        : BlockType.GRASS;
  const subBlock =
    mapId === 'void_temple' ? BlockType.PRISMARINE : BlockType.STONE;

  // Cardinal unit facing toward mid
  const absX = Math.abs(dirX);
  const absZ = Math.abs(dirZ);
  let fx = 0;
  let fz = 0;
  if (absX >= absZ) {
    fx = dirX >= 0 ? 1 : -1;
  } else {
    fz = dirZ >= 0 ? 1 : -1;
  }
  // Right vector perpendicular to (fx, fz)
  const rx = -fz;
  const rz = fx;

  // 1. Central Island Courtyard (radius 8)
  buildSculptedIslandBase(
    blocks,
    cx,
    topY,
    cz,
    10,
    topBlock,
    subBlock,
    BlockType.WOOL,
    color,
  );

  // 2. Front Bed Courtyard & Rush Peninsula (extends +14 blocks forward toward Mid)
  buildSculptedIslandBase(
    blocks,
    cx + fx * 5,
    topY,
    cz + fz * 5,
    8,
    topBlock,
    subBlock,
    BlockType.WOOL,
    color,
  );
  // Front rush launchpad tongue toward Mid
  for (let d = 8; d <= 14; d++) {
    for (let w = -3; w <= 3; w++) {
      setStatic(
        blocks,
        cx + fx * d + rx * w,
        topY,
        cz + fz * d + rz * w,
        Math.abs(w) === 3 || d === 14 ? BlockType.WOOL : BlockType.STONE,
        Math.abs(w) === 3 || d === 14 ? color : undefined,
      );
      setStatic(
        blocks,
        cx + fx * d + rx * w,
        topY - 1,
        cz + fz * d + rz * w,
        subBlock,
      );
    }
  }

  // Side rush launchpads (Left & Right of courtyard toward Diamond Generators & side-rush bases)
  for (const sideSign of [-1, 1]) {
    for (let s = 8; s <= 12; s++) {
      for (let d = -2; d <= 2; d++) {
        setStatic(
          blocks,
          cx + fx * d + rx * sideSign * s,
          topY,
          cz + fz * d + rz * sideSign * s,
          Math.abs(d) === 2 || s === 12 ? BlockType.WOOL : BlockType.STONE,
          Math.abs(d) === 2 || s === 12 ? color : undefined,
        );
        setStatic(
          blocks,
          cx + fx * d + rx * sideSign * s,
          topY - 1,
          cz + fz * d + rz * sideSign * s,
          subBlock,
        );
      }
    }
  }

  // 3. Rear Fortress Foundation (extends -9 blocks behind center)
  buildSculptedIslandBase(
    blocks,
    cx - fx * 4,
    topY,
    cz - fz * 4,
    8,
    BlockType.STONE,
    subBlock,
  );

  // Wide stone & quartz walkway from Rear Generator Pit through Respawn Point out to Front Bed Platform
  for (let d = -6; d <= 6; d++) {
    for (let w = -2; w <= 2; w++) {
      setStatic(
        blocks,
        cx + fx * d + rx * w,
        topY,
        cz + fz * d + rz * w,
        Math.abs(w) <= 1 ? BlockType.STONE : BlockType.OAK_PLANKS,
      );
    }
  }

  // Dedicated Respawn Point Pad at d = -3, w = 0 (Quartz with Gold center beacon)
  for (let rdx = -1; rdx <= 1; rdx++) {
    for (let rdz = -1; rdz <= 1; rdz++) {
      setStatic(
        blocks,
        cx - fx * 3 + fx * rdx + rx * rdz,
        topY,
        cz - fz * 3 + fz * rdx + rz * rdz,
        rdx === 0 && rdz === 0 ? BlockType.QUARTZ : BlockType.STONE,
      );
    }
  }

  // 4. Open-Front Hypixel Base Pavilion (from d = -2 to d = -7, width w = -5..5)
  // Rear wall (d = -7)
  for (let w = -5; w <= 5; w++) {
    const wx = cx - fx * 7 + rx * w;
    const wz = cz - fz * 7 + rz * w;
    for (let h = 1; h <= 5; h++) {
      const mat =
        h === 5
          ? BlockType.WOOL
          : Math.abs(w) === 5 || Math.abs(w) === 2
            ? BlockType.OAK_LOG
            : h >= 2 && h <= 3 && Math.abs(w) <= 1
              ? BlockType.GLASS
              : BlockType.STONE;
      setStatic(
        blocks,
        wx,
        topY + h,
        wz,
        mat,
        mat === BlockType.WOOL ? color : undefined,
      );
    }
  }

  // Left & Right Fortress Walls (w = -5 and w = +5, d = -2..-7)
  for (let d = 2; d <= 7; d++) {
    for (const side of [-5, 5]) {
      const sx = cx - fx * d + rx * side;
      const sz = cz - fz * d + rz * side;
      for (let h = 1; h <= 5; h++) {
        const mat =
          d === 2 || d === 7 || d === 4
            ? BlockType.OAK_LOG
            : h === 5
              ? BlockType.WOOL
              : h === 3 && (d === 3 || d === 5)
                ? BlockType.GLASS
                : BlockType.OAK_PLANKS;
        setStatic(
          blocks,
          sx,
          topY + h,
          sz,
          mat,
          mat === BlockType.WOOL ? color : undefined,
        );
      }
    }
  }

  // Wide-Open Front Pavilion Archway (d = -2: completely open from w = -4..4 up to h = 4 so ITEM SHOP & UPGRADES NPCs are 100% visible & accessible!)
  for (let w = -5; w <= 5; w++) {
    const ax = cx - fx * 2 + rx * w;
    const az = cz - fz * 2 + rz * w;
    for (let h = 1; h <= 5; h++) {
      if (Math.abs(w) <= 4 && h <= 4) continue; // Wide 9-block open pavilion entrance!
      const mat =
        Math.abs(w) === 5
          ? BlockType.OAK_LOG
          : BlockType.WOOL;
      setStatic(
        blocks,
        ax,
        topY + h,
        az,
        mat,
        mat === BlockType.WOOL ? color : undefined,
      );
    }
  }

  // Stepped Timber & Team-Wool Pitched Fortress Roof
  for (let d = 2; d <= 7; d++) {
    for (let w = -5; w <= 5; w++) {
      const isEdge = Math.abs(w) === 5 || d === 2 || d === 7;
      setStatic(
        blocks,
        cx - fx * d + rx * w,
        topY + 6,
        cz - fz * d + rz * w,
        isEdge ? BlockType.WOOL : BlockType.OAK_PLANKS,
        isEdge ? color : undefined,
      );
    }
  }
  for (let d = 3; d <= 6; d++) {
    for (let w = -3; w <= 3; w++) {
      setStatic(
        blocks,
        cx - fx * d + rx * w,
        topY + 7,
        cz - fz * d + rz * w,
        BlockType.WOOL,
        color,
      );
    }
  }

  // 5. Rear Base Forge Pit (at d = -5 inside the back of the pavilion)
  const forgeX = cx - fx * 5;
  const forgeZ = cz - fz * 5;
  for (let fdx = -1; fdx <= 1; fdx++) {
    for (let fdz = -1; fdz <= 1; fdz++) {
      setStatic(
        blocks,
        forgeX + fx * fdx + rx * fdz,
        topY,
        forgeZ + fz * fdx + rz * fdz,
        fdx === 0 && fdz === 0 ? BlockType.GOLD_BLOCK : BlockType.IRON_BLOCK,
      );
    }
  }

  // Floor Pedestals under Item Shop NPC (left, Gold block) and Team Upgrades NPC (right, Diamond block)
  setStatic(
    blocks,
    cx - fx * 3 - rx * 3,
    topY,
    cz - fz * 3 - rz * 3,
    BlockType.GOLD_BLOCK,
  );
  setStatic(
    blocks,
    cx - fx * 3 + rx * 3,
    topY,
    cz - fz * 3 + rz * 3,
    BlockType.DIAMOND_BLOCK,
  );

  // Team Chest (left side near Item Shop & Forge) + Private Ender Chest (right side near Team Upgrades)
  const chestX = cx - fx * 1 - rx * 4;
  const chestZ = cz - fz * 1 - rz * 4;
  const enderChestX = cx - fx * 1 + rx * 4;
  const enderChestZ = cz - fz * 1 + rz * 4;
  setStatic(blocks, chestX, topY, chestZ, BlockType.STONE_BRICKS);
  setStatic(blocks, chestX, topY + 1, chestZ, BlockType.CHEST, color);
  setStatic(blocks, enderChestX, topY, enderChestZ, BlockType.STONE_BRICKS);
  setStatic(blocks, enderChestX, topY + 1, enderChestZ, BlockType.ENDER_CHEST, color);

  // Exterior Side Stone-Brick Staircase climbing onto the Pavilion Roof Lookout Terrace (left flank w = -6)
  for (let step = 0; step < 6; step++) {
    const sx = cx - fx * (1 + step) - rx * 6;
    const sz = cz - fz * (1 + step) - rz * 6;
    setStatic(blocks, sx, topY, sz, BlockType.COBBLESTONE);
    setStatic(blocks, sx, topY - 1, sz, subBlock);
    for (let h = 1; h <= step + 1; h++) {
      setStatic(
        blocks,
        sx,
        topY + h,
        sz,
        h === step + 1 ? BlockType.STONE_BRICKS : BlockType.COBBLESTONE,
      );
    }
  }
  // Glowstone lanterns on the front pavilion archway pillars
  setStatic(blocks, cx - fx * 2 - rx * 5, topY + 4, cz - fz * 2 - rz * 5, BlockType.GLOWSTONE);
  setStatic(blocks, cx - fx * 2 + rx * 5, topY + 4, cz - fz * 2 + rz * 5, BlockType.GLOWSTONE);
  // Decorative flowerbeds, shrubs, and oak trees around the base courtyard
  if (mapId !== 'void_temple') {
    buildVoxelOakTree(
      blocks,
      cx + fx * 1 + rx * 7,
      topY + 1,
      cz + fz * 1 + rz * 7,
      5,
    );
    // Low leafy hedge shrubs on front flanks
    setStatic(blocks, cx + fx * 6 - rx * 4, topY + 1, cz + fz * 6 - rz * 4, BlockType.LEAVES);
    setStatic(blocks, cx + fx * 6 + rx * 4, topY + 1, cz + fz * 6 + rz * 4, BlockType.LEAVES);
    scatterFoliageOnTop(blocks, cx, topY, cz, [
      [fx * 1 + rx * 4, fz * 1 + rz * 4, BlockType.POPPY],
      [fx * 2 + rx * 4, fz * 2 + rz * 4, BlockType.TALL_GRASS],
      [fx * 4 + rx * 4, fz * 4 + rz * 4, BlockType.DANDELION],
      [fx * 1 - rx * 4, fz * 1 - rz * 4, BlockType.DANDELION],
      [fx * 3 - rx * 5, fz * 3 - rz * 5, BlockType.POPPY],
      [fx * 4 - rx * 4, fz * 4 - rz * 4, BlockType.TALL_GRASS],
      [fx * 6 - rx * 3, fz * 6 - rz * 3, BlockType.TALL_GRASS],
      [fx * 6 + rx * 3, fz * 6 + rz * 3, BlockType.POPPY],
    ]);
  } else {
    buildLanternPost(blocks, cx + fx * 5 - rx * 4, topY + 1, cz + fz * 5 - rz * 4, 3);
    buildLanternPost(blocks, cx + fx * 5 + rx * 4, topY + 1, cz + fz * 5 + rz * 4, 3);
  }

  // 6. Front Team Bed on an Oak Plank & Stone-Brick Courtyard Carpet (at d = +3.5, well separated from Shop/Upgrade NPCs!)
  const bedFootX = cx + fx * 3;
  const bedFootZ = cz + fz * 3;
  const bedHeadX = bedFootX + fx;
  const bedHeadZ = bedFootZ + fz;
  for (let bdx = -1; bdx <= 2; bdx++) {
    for (let bdz = -2; bdz <= 2; bdz++) {
      setStatic(
        blocks,
        bedFootX + fx * bdx + rx * bdz,
        topY,
        bedFootZ + fz * bdx + rz * bdz,
        Math.abs(bdz) === 2 ? BlockType.STONE_BRICKS : BlockType.OAK_PLANKS,
      );
    }
  }
  setStatic(blocks, bedFootX, topY + 1, bedFootZ, BlockType.BED_FOOT, color);
  setStatic(blocks, bedHeadX, topY + 1, bedHeadZ, BlockType.BED_HEAD, color);

  // 7. Item Shop (Left) & Team Upgrades (Right) NPCs inside the open pavilion flanks
  const shopPos: [number, number, number] = [
    cx - fx * 3 - rx * 3 + 0.5,
    topY + 1,
    cz - fz * 3 - rz * 3 + 0.5,
  ];
  const upgradePos: [number, number, number] = [
    cx - fx * 3 + rx * 3 + 0.5,
    topY + 1,
    cz - fz * 3 + rz * 3 + 0.5,
  ];

  // 8. Respawn Point cleanly on the Quartz Respawn Pad at d = -3 (between Rear Forge at d = -5 and Courtyard)
  const spawnPos: [number, number, number] = [
    cx - fx * 3 + 0.5,
    topY + 1,
    cz - fz * 3 + 0.5,
  ];

  return {
    color,
    name: TEAM_META[color].name,
    hex: TEAM_META[color].hex,
    bedAlive: true,
    eliminated: false,
    bedPos: [bedFootX, topY + 1, bedFootZ],
    bedFacing: [fx, fz],
    spawnPos,
    forgePos: [forgeX + 0.5, topY + 1, forgeZ + 0.5],
    shopPos,
    upgradePos,
    chestPos: [chestX, topY + 1, chestZ],
    enderChestPos: [enderChestX, topY + 1, enderChestZ],
    upgrades: {
      sharpness: 0,
      protection: 0,
      haste: 0,
      forge: 0,
      healPool: 0,
      traps: [],
    },
    aliveCount: 0,
    totalCount: 0,
  };
}

function buildMidStructure(blocks: Map<string, VoxelCell>, mapId: MapId) {
  const midY = 12;
  if (mapId === 'lighthouse') {
    // Huge 55x55 Hypixel Lighthouse Mid Island with multi-tier stone-brick terraces, stairs, trees & flower meadows
    buildSculptedIslandBase(
      blocks,
      0,
      midY,
      0,
      27,
      BlockType.GRASS,
      BlockType.STONE,
      BlockType.STONE_BRICKS,
    );
    // Raised central cobblestone & stone-brick plaza (radius 13)
    buildSculptedIslandBase(
      blocks,
      0,
      midY + 1,
      0,
      13,
      BlockType.STONE_BRICKS,
      BlockType.COBBLESTONE,
      BlockType.OAK_PLANKS,
    );
    // Wide Stone-Brick & Cobblestone walkways + stepped stairs radiating to the 4 cardinal bridge points
    for (let i = -26; i <= 26; i++) {
      for (let w = -2; w <= 2; w++) {
        const b = Math.abs(w) === 2 ? BlockType.STONE_BRICKS : BlockType.COBBLESTONE;
        setStatic(blocks, i, midY, w, b);
        setStatic(blocks, w, midY, i, b);
      }
    }
    // Stepped staircases climbing smoothly up to the Mid Plaza at all 4 cardinal directions
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      for (let w = -2; w <= 2; w++) {
        const sx = dx * 13 + (dz !== 0 ? w : 0);
        const sz = dz * 13 + (dx !== 0 ? w : 0);
        setStatic(blocks, sx, midY + 1, sz, BlockType.OAK_PLANKS);
      }
      buildLanternPost(blocks, dx * 15 + (dz !== 0 ? 3 : 0), midY + 1, dz * 15 + (dx !== 0 ? 3 : 0), 3);
      buildLanternPost(blocks, dx * 15 - (dz !== 0 ? 3 : 0), midY + 1, dz * 15 - (dx !== 0 ? 3 : 0), 3);
    }

    // Iconic 22-block tall Red & White Striped Lighthouse Tower with Glowstone Beacon
    for (let y = 2; y <= 19; y++) {
      const isRedStripe = Math.floor((y - 2) / 3) % 2 === 0;
      const mat = isRedStripe ? BlockType.WOOL : BlockType.QUARTZ;
      const r = y < 8 ? 3 : 2;
      for (let dx = -r; dx <= r; dx++) {
        for (let dz = -r; dz <= r; dz++) {
          const dist2 = dx * dx + dz * dz;
          if (dist2 > r * r + 0.5 || (dist2 < (r - 1) * (r - 1) && y < 18)) {
            continue;
          }
          setStatic(
            blocks,
            dx,
            midY + y,
            dz,
            mat,
            isRedStripe ? 'red' : undefined,
          );
        }
      }
    }
    fillBox(blocks, -3, midY + 20, -3, 3, midY + 20, 3, BlockType.STONE_BRICKS);
    fillBox(blocks, -2, midY + 21, -2, 2, midY + 22, 2, BlockType.GLOWSTONE);
    fillBox(blocks, -3, midY + 23, -3, 3, midY + 23, 3, BlockType.WOOL, 'red');
    fillBox(blocks, -1, midY + 24, -1, 1, midY + 24, 1, BlockType.WOOL, 'red');

    // Clear 4 cardinal doorways through Lighthouse base
    for (const [dx, dz] of [
      [0, 3], [0, -3], [3, 0], [-3, 0],
      [0, 2], [0, -2], [2, 0], [-2, 0],
    ]) {
      setStatic(blocks, dx, midY + 2, dz, BlockType.AIR);
      setStatic(blocks, dx, midY + 3, dz, BlockType.AIR);
      setStatic(blocks, dx, midY + 4, dz, BlockType.AIR);
    }

    // 6 Varied Oak Trees + Vibrant Flower Meadows around the Mid Island Ring
    buildVoxelOakTree(blocks, -19, midY + 1, 7, 5);
    buildVoxelOakTree(blocks, 19, midY + 1, -7, 6);
    buildVoxelOakTree(blocks, 7, midY + 1, 19, 5);
    buildVoxelOakTree(blocks, -7, midY + 1, -19, 6);
    buildVoxelOakTree(blocks, -20, midY + 1, -10, 4);
    buildVoxelOakTree(blocks, 20, midY + 1, 10, 4);

    // Rich Hypixel-style meadows of Poppies, Dandelions, and Tall Grass
    const meadow: [number, number, BlockType][] = [];
    for (let x = -23; x <= 23; x += 2) {
      for (let z = -23; z <= 23; z += 2) {
        const r = Math.hypot(x, z);
        if (r < 14.5 || r > 24.5) continue;
        if (Math.abs(x) <= 3 || Math.abs(z) <= 3) continue;
        const hash = Math.abs((x * 31 + z * 17) % 11);
        if (hash === 0 || hash === 1) meadow.push([x, z, BlockType.POPPY]);
        else if (hash === 2 || hash === 3) meadow.push([x, z, BlockType.DANDELION]);
        else if (hash <= 7) meadow.push([x, z, BlockType.TALL_GRASS]);
      }
    }
    scatterFoliageOnTop(blocks, 0, midY, 0, meadow);
  } else if (mapId === 'airshow') {
    buildSculptedIslandBase(
      blocks,
      0,
      midY,
      0,
      27,
      BlockType.GRASS,
      BlockType.DIRT,
      BlockType.OAK_PLANKS,
    );
    for (let i = -25; i <= 25; i++) {
      for (let w = -2; w <= 2; w++) {
        setStatic(blocks, i, midY, w, BlockType.OAK_PLANKS);
        setStatic(blocks, w, midY, i, BlockType.OAK_PLANKS);
      }
    }
    // Central grand hangar pavilion with staircases & lanterns
    fillBox(blocks, -5, midY + 1, -5, 5, midY + 1, 5, BlockType.STONE_BRICKS);
    for (const [px, pz] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) {
      for (let h = 2; h <= 6; h++) setStatic(blocks, px, midY + h, pz, BlockType.OAK_LOG);
      setStatic(blocks, px, midY + 7, pz, BlockType.GLOWSTONE);
    }
    buildVoxelOakTree(blocks, -18, midY + 1, 9, 5);
    buildVoxelOakTree(blocks, 18, midY + 1, -9, 5);
    buildVoxelOakTree(blocks, 9, midY + 1, 18, 5);
    buildVoxelOakTree(blocks, -9, midY + 1, -18, 5);
    scatterFoliageOnTop(blocks, 0, midY, 0, [
      [-10, 12, BlockType.POPPY], [-12, 10, BlockType.DANDELION], [-14, 14, BlockType.TALL_GRASS],
      [10, -12, BlockType.POPPY], [12, -10, BlockType.DANDELION], [14, -14, BlockType.TALL_GRASS],
      [12, 10, BlockType.POPPY], [15, 8, BlockType.TALL_GRASS], [-12, -10, BlockType.DANDELION],
      [-15, -8, BlockType.TALL_GRASS], [-16, 5, BlockType.POPPY], [16, -5, BlockType.DANDELION],
    ]);
    const balloons: [number, number, number, TeamColor][] = [
      [0, midY + 15, 0, 'red'],
      [-23, midY + 12, -23, 'aqua'],
      [23, midY + 12, 23, 'yellow'],
      [-23, midY + 12, 23, 'pink'],
      [23, midY + 12, -23, 'green'],
    ];
    for (const [bx, by, bz, col] of balloons) {
      fillBox(blocks, bx - 1, by, bz - 1, bx + 1, by, bz + 1, BlockType.OAK_PLANKS);
      fillBox(blocks, bx - 2, by + 4, bz - 2, bx + 2, by + 7, bz + 2, BlockType.WOOL, col);
      fillBox(blocks, bx - 1, by + 8, bz - 1, bx + 1, by + 8, bz + 1, BlockType.WOOL, 'white');
      setStatic(blocks, bx - 1, by + 1, bz - 1, BlockType.OAK_LOG);
      setStatic(blocks, bx + 1, by + 1, bz + 1, BlockType.OAK_LOG);
      setStatic(blocks, bx - 1, by + 2, bz - 1, BlockType.OAK_LOG);
      setStatic(blocks, bx + 1, by + 2, bz + 1, BlockType.OAK_LOG);
    }
  } else if (mapId === 'speedway') {
    buildSculptedIslandBase(
      blocks,
      0,
      midY,
      0,
      27,
      BlockType.STONE_BRICKS,
      BlockType.COBBLESTONE,
      BlockType.QUARTZ,
    );
    // Lush infield grass garden strips with flowers & lanterns
    for (let x = -14; x <= 14; x++) {
      for (let z = -14; z <= 14; z++) {
        if (Math.abs(x) > 8 && Math.abs(z) > 8) {
          setStatic(blocks, x, midY, z, BlockType.GRASS);
        }
      }
    }
    scatterFoliageOnTop(blocks, 0, midY, 0, [
      [11, 11, BlockType.POPPY], [12, 10, BlockType.DANDELION], [10, 13, BlockType.TALL_GRASS],
      [-11, -11, BlockType.POPPY], [-12, -10, BlockType.DANDELION], [-10, -13, BlockType.TALL_GRASS],
      [11, -11, BlockType.DANDELION], [-11, 11, BlockType.POPPY],
    ]);
    for (let i = -20; i <= 20; i++) {
      const check: TeamColor = Math.abs(i) % 2 === 0 ? 'red' : 'white';
      setStatic(blocks, i, midY, -20, BlockType.WOOL, check);
      setStatic(blocks, i, midY, 20, BlockType.WOOL, check);
      setStatic(blocks, -20, midY, i, BlockType.WOOL, check);
      setStatic(blocks, 20, midY, i, BlockType.WOOL, check);
    }
    for (let y = 1; y <= 7; y++) {
      setStatic(blocks, -7, midY + y, -7, BlockType.OAK_LOG);
      setStatic(blocks, 7, midY + y, -7, BlockType.OAK_LOG);
      setStatic(blocks, -7, midY + y, 7, BlockType.OAK_LOG);
      setStatic(blocks, 7, midY + y, 7, BlockType.OAK_LOG);
    }
    fillBox(blocks, -7, midY + 8, -7, 7, midY + 8, 7, BlockType.SANDSTONE);
    setStatic(blocks, -7, midY + 9, -7, BlockType.GLOWSTONE);
    setStatic(blocks, 7, midY + 9, -7, BlockType.GLOWSTONE);
    setStatic(blocks, -7, midY + 9, 7, BlockType.GLOWSTONE);
    setStatic(blocks, 7, midY + 9, 7, BlockType.GLOWSTONE);
  } else {
    buildSculptedIslandBase(
      blocks,
      0,
      midY,
      0,
      27,
      BlockType.QUARTZ,
      BlockType.PRISMARINE,
      BlockType.OBSIDIAN,
    );
    buildSculptedIslandBase(
      blocks,
      0,
      midY + 3,
      0,
      13,
      BlockType.QUARTZ,
      BlockType.PRISMARINE,
    );
    // Wide 3-block Grand Temple Staircases on all 4 sides
    for (let s = 0; s < 3; s++) {
      for (let w = -1; w <= 1; w++) {
        setStatic(blocks, 13 + s, midY + 3 - s, w, BlockType.STONE_BRICKS);
        setStatic(blocks, -13 - s, midY + 3 - s, w, BlockType.STONE_BRICKS);
        setStatic(blocks, w, midY + 3 - s, 13 + s, BlockType.STONE_BRICKS);
        setStatic(blocks, w, midY + 3 - s, -13 - s, BlockType.STONE_BRICKS);
      }
    }
    for (let y = 4; y <= 10; y++) {
      setStatic(blocks, -4, midY + y, -4, BlockType.OAK_LOG);
      setStatic(blocks, 4, midY + y, -4, BlockType.OAK_LOG);
      setStatic(blocks, -4, midY + y, 4, BlockType.OAK_LOG);
      setStatic(blocks, 4, midY + y, 4, BlockType.OAK_LOG);
    }
    fillBox(blocks, -5, midY + 11, -5, 5, midY + 11, 5, BlockType.PRISMARINE);
    fillBox(blocks, -3, midY + 12, -3, 3, midY + 12, 3, BlockType.GLOWSTONE);
    buildLanternPost(blocks, -18, midY + 1, -18, 3);
    buildLanternPost(blocks, 18, midY + 1, -18, 3);
    buildLanternPost(blocks, -18, midY + 1, 18, 3);
    buildLanternPost(blocks, 18, midY + 1, 18, 3);
  }
}

/**
 * Builds a sculpted, creative Hypixel-style Emerald Generator Shrine on Mid with stone-brick plinth,
 * corner columns, and warm glowstone canopy lantern.
 */
function buildEmeraldShrine(
  blocks: Map<string, VoxelCell>,
  ex: number,
  gy: number,
  ez: number,
) {
  for (let dx = -2; dx <= 2; dx++) {
    for (let dz = -2; dz <= 2; dz++) {
      const isCorner = Math.abs(dx) === 2 && Math.abs(dz) === 2;
      setStatic(
        blocks,
        ex + dx,
        gy - 1,
        ez + dz,
        dx === 0 && dz === 0
          ? BlockType.EMERALD_BLOCK
          : isCorner
            ? BlockType.COBBLESTONE
            : BlockType.STONE_BRICKS,
      );
    }
  }
  // 4 slender corner shrine columns + floating glowstone canopy
  for (const [px, pz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) {
    setStatic(blocks, ex + px, gy, ez + pz, BlockType.STONE_BRICKS);
    setStatic(blocks, ex + px, gy + 1, ez + pz, BlockType.OAK_LOG);
    setStatic(blocks, ex + px, gy + 2, ez + pz, BlockType.OAK_LOG);
    setStatic(blocks, ex + px, gy + 3, ez + pz, BlockType.STONE_BRICKS);
  }
  for (let dx = -2; dx <= 2; dx++) {
    setStatic(blocks, ex + dx, gy + 4, ez - 2, BlockType.OAK_PLANKS);
    setStatic(blocks, ex + dx, gy + 4, ez + 2, BlockType.OAK_PLANKS);
    setStatic(blocks, ex - 2, gy + 4, ez + dx, BlockType.OAK_PLANKS);
    setStatic(blocks, ex + 2, gy + 4, ez + dx, BlockType.OAK_PLANKS);
  }
  setStatic(blocks, ex, gy + 4, ez, BlockType.GLOWSTONE);
}

/**
 * Builds a creative, richly detailed Hypixel-style Diamond Generator Island (NOT a flat bare square!):
 * - Lush sculpted floating island (radius 10) with cobblestone rock underside
 * - Raised stepped Stone-Brick Diamond Shrine platform with 4-way stairs
 * - Carved arched pavilion pillars with Glowstone lanterns overhead
 * - Side Oak Tree, leafy hedges, Poppies, Dandelions, and Tall Grass flowerbeds!
 */
function buildCreativeDiamondIsland(
  blocks: Map<string, VoxelCell>,
  dx: number,
  dz: number,
  mapId: MapId,
) {
  const baseTop = 12;
  const topBlock =
    mapId === 'void_temple'
      ? BlockType.QUARTZ
      : mapId === 'speedway'
        ? BlockType.SANDSTONE
        : BlockType.GRASS;
  const subBlock =
    mapId === 'void_temple' ? BlockType.PRISMARINE : BlockType.COBBLESTONE;

  // 1. Lush sculpted island base (21x21)
  buildSculptedIslandBase(
    blocks,
    dx,
    baseTop,
    dz,
    10,
    topBlock,
    subBlock,
    BlockType.STONE_BRICKS,
  );

  // 2. Stepped Stone-Brick Shrine Plinth (5x5 raised 1 block with 4-way entrance steps)
  for (let sx = -2; sx <= 2; sx++) {
    for (let sz = -2; sz <= 2; sz++) {
      setStatic(
        blocks,
        dx + sx,
        baseTop + 1,
        dz + sz,
        sx === 0 && sz === 0
          ? BlockType.DIAMOND_BLOCK
          : Math.abs(sx) === 2 || Math.abs(sz) === 2
            ? BlockType.STONE_BRICKS
            : BlockType.QUARTZ,
      );
    }
  }
  // 4-way approach walkways leading cleanly up to the shrine
  for (const [ax, az] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    for (let d = 3; d <= 8; d++) {
      for (let w = -1; w <= 1; w++) {
        const px = dx + ax * d + (az !== 0 ? w : 0);
        const pz = dz + az * d + (ax !== 0 ? w : 0);
        setStatic(
          blocks,
          px,
          baseTop,
          pz,
          w === 0 ? BlockType.COBBLESTONE : BlockType.STONE_BRICKS,
        );
      }
    }
  }

  // 3. Sculpted Corner Shrine Columns + Arched Stone-Brick & Glowstone Gazebo Roof
  for (const [px, pz] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) {
    setStatic(blocks, dx + px, baseTop + 1, dz + pz, BlockType.COBBLESTONE);
    setStatic(blocks, dx + px, baseTop + 2, dz + pz, BlockType.OAK_LOG);
    setStatic(blocks, dx + px, baseTop + 3, dz + pz, BlockType.OAK_LOG);
    setStatic(blocks, dx + px, baseTop + 4, dz + pz, BlockType.STONE_BRICKS);
    setStatic(blocks, dx + px, baseTop + 5, dz + pz, BlockType.GLOWSTONE);
  }
  // Cross-beams forming an airy open skylight archway above the Diamond Generator
  for (let i = -3; i <= 3; i++) {
    setStatic(blocks, dx + i, baseTop + 5, dz - 3, BlockType.OAK_PLANKS);
    setStatic(blocks, dx + i, baseTop + 5, dz + 3, BlockType.OAK_PLANKS);
    setStatic(blocks, dx - 3, baseTop + 5, dz + i, BlockType.OAK_PLANKS);
    setStatic(blocks, dx + 3, baseTop + 5, dz + i, BlockType.OAK_PLANKS);
  }
  for (let i = -2; i <= 2; i++) {
    setStatic(blocks, dx + i, baseTop + 6, dz - 2, BlockType.STONE_BRICKS);
    setStatic(blocks, dx + i, baseTop + 6, dz + 2, BlockType.STONE_BRICKS);
    setStatic(blocks, dx - 2, baseTop + 6, dz + i, BlockType.STONE_BRICKS);
    setStatic(blocks, dx + 2, baseTop + 6, dz + i, BlockType.STONE_BRICKS);
  }

  // 4. Creative Flora: Mini Oak Tree, Corner Leaf Shrubs & Flower Garden
  if (mapId !== 'void_temple') {
    buildVoxelOakTree(blocks, dx + 6, baseTop + 1, dz - 5, 4);
    setStatic(blocks, dx - 6, baseTop + 1, dz + 5, BlockType.LEAVES);
    setStatic(blocks, dx - 6, baseTop + 2, dz + 5, BlockType.LEAVES);
    setStatic(blocks, dx - 5, baseTop + 1, dz + 6, BlockType.LEAVES);
    setStatic(blocks, dx + 5, baseTop + 1, dz + 6, BlockType.LEAVES);
    scatterFoliageOnTop(blocks, dx, baseTop, dz, [
      [-5, -5, BlockType.POPPY],
      [-6, -4, BlockType.DANDELION],
      [-4, -6, BlockType.TALL_GRASS],
      [-5, -3, BlockType.TALL_GRASS],
      [5, 4, BlockType.POPPY],
      [4, 5, BlockType.DANDELION],
      [6, 3, BlockType.TALL_GRASS],
      [-4, 5, BlockType.DANDELION],
      [4, -5, BlockType.POPPY],
      [3, -6, BlockType.TALL_GRASS],
      [-7, 2, BlockType.POPPY],
      [7, -2, BlockType.DANDELION],
    ]);
  } else {
    buildLanternPost(blocks, dx + 6, baseTop + 1, dz - 5, 3);
    buildLanternPost(blocks, dx - 6, baseTop + 1, dz + 5, 3);
  }
}

export function generateBedwarsMap(
  mapId: MapId,
  mode: GameMode,
): WorldMapData {
  const blocks = new Map<string, VoxelCell>();
  const teams = new Map<TeamColor, TeamState>();
  const generators: GeneratorPoint[] = [];

  buildMidStructure(blocks, mapId);

  // 4 Sculpted Emerald Generators on Mid (in covered diagonal shrines with glowstone canopies)
  const emY = mapId === 'void_temple' ? 16 : 13;
  const emCoords: [number, number][] =
    mapId === 'void_temple'
      ? [
          [0, -7],
          [0, 7],
          [-17, 0],
          [17, 0],
        ]
      : [
          [-14, -14],
          [14, 14],
          [-14, 14],
          [14, -14],
        ];
  emCoords.forEach(([ex, ez], idx) => {
    const gy = mapId === 'void_temple' && Math.abs(ex) > 8 ? 13 : emY;
    buildEmeraldShrine(blocks, ex, gy, ez);
    generators.push({
      id: `em_${idx}`,
      type: 'emerald',
      x: ex + 0.5,
      y: gy,
      z: ez + 0.5,
    });
  });

  // 4 Expansive Creative Diamond Generator Shrines at distance 54 from Mid
  const diaDist = 54;
  const diaPositions: [number, number][] = [
    [0, -diaDist],
    [diaDist, 0],
    [0, diaDist],
    [-diaDist, 0],
  ];
  diaPositions.forEach(([dx, dz], idx) => {
    buildCreativeDiamondIsland(blocks, dx, dz, mapId);
    generators.push({
      id: `dia_${idx}`,
      type: 'diamond',
      x: dx + 0.5,
      y: 14,
      z: dz + 0.5,
    });
  });

  // Expansive Hypixel-Scale Team Base Islands (ring at radius 82-86 from Mid)
  const teamColors = getTeamsForMode(mode);
  const baseRadius = mode === '4v4v4v4' ? 82 : 86;
  const baseElevation = mapId === 'lighthouse' ? 13 : 12;

  teamColors.forEach((color, idx) => {
    const angle = (idx / teamColors.length) * Math.PI * 2 + Math.PI / 8;
    const cx = Math.round(Math.cos(angle) * baseRadius);
    const cz = Math.round(Math.sin(angle) * baseRadius);
    const dirX = -Math.cos(angle);
    const dirZ = -Math.sin(angle);
    const teamState = buildTeamIsland(
      blocks,
      cx,
      baseElevation,
      cz,
      dirX,
      dirZ,
      color,
      mapId,
    );
    teams.set(color, teamState);
  });

  return {
    mapId,
    practiceMode: 'none',
    teams,
    generators,
    blocks,
  };
}

export function generatePracticeMap(practiceMode: 'bridging' | 'sandbox'): WorldMapData {
  const blocks = new Map<string, VoxelCell>();
  const teams = new Map<TeamColor, TeamState>();
  const generators: GeneratorPoint[] = [];

  if (practiceMode === 'bridging') {
    buildSculptedIslandBase(blocks, 0, 12, 2, 5, BlockType.QUARTZ, BlockType.STONE, BlockType.EMERALD_BLOCK);
    buildSculptedIslandBase(blocks, 0, 12, -38, 5, BlockType.GOLD_BLOCK, BlockType.STONE, BlockType.DIAMOND_BLOCK);
    for (let y = 1; y <= 4; y++) {
      setStatic(blocks, -3, 12 + y, -38, BlockType.OAK_LOG);
      setStatic(blocks, 3, 12 + y, -38, BlockType.OAK_LOG);
    }
    fillBox(blocks, -3, 17, -38, 3, 17, -38, BlockType.WOOL, 'aqua');

    return {
      mapId: 'lighthouse',
      practiceMode: 'bridging',
      teams,
      generators,
      blocks,
      bridgeStartPos: [0.5, 13, 2.5],
      bridgeFinishZ: -34.5,
    };
  }

  // Fireball / TNT Jump Sandbox
  buildSculptedIslandBase(blocks, 0, 12, 0, 9, BlockType.STONE, BlockType.STONE, BlockType.IRON_BLOCK);
  buildSculptedIslandBase(blocks, 0, 18, -24, 6, BlockType.GOLD_BLOCK, BlockType.STONE, BlockType.WOOL, 'yellow');
  buildSculptedIslandBase(blocks, 22, 15, 0, 5, BlockType.DIAMOND_BLOCK, BlockType.STONE);
  fillBox(blocks, -2, 13, -5, 2, 15, -5, BlockType.GLASS);

  return {
    mapId: 'speedway',
    practiceMode: 'sandbox',
    teams,
    generators,
    blocks,
    sandboxSpawnPos: [0.5, 13, 3.5],
  };
}
