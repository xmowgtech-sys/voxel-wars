import {
  computeSafeBotBridgeY,
  purchaseShopItem,
  purchaseTeamUpgrade,
  resolveBotSkillForDifficulty,
} from './bedwars';
import { VoxelWorld } from './maps';
import { isSolidBlock, PlayerPhysicsState, stepPlayerPhysics } from './physics';
import {
  ArmorTier,
  BlockType,
  BotDifficulty,
  BotSkillTier,
  CurrencyBag,
  InventorySlot,
  ItemId,
  SKIN_CATALOG,
  SkinId,
  TeamColor,
  TeamState,
  ToolTier,
} from './types';

export type BotRole = 'Defender' | 'Mid-Rusher' | 'Builder' | 'Bed-Breaker';

export const BOT_TACTICAL_ROLES: readonly BotRole[] = [
  'Defender',
  'Mid-Rusher',
  'Builder',
  'Bed-Breaker',
];

export type BotAIState =
  | 'WAIT_AT_GEN'
  | 'VISIT_SHOP'
  | 'VISIT_UPGRADE_NPC'
  | 'BUILD_BED_DEFENSE'
  | 'EXTEND_BASE'
  | 'PATROL_BASE'
  | 'DEFEND_BED'
  | 'COLLECT_DIAMONDS'
  | 'COLLECT_MID_EMERALDS'
  | 'BRIDGE'
  | 'ATTACK_PLAYER'
  | 'BREAK_BED'
  | 'RESPAWNING';

export interface BotActor {
  id: string;
  name: string;
  team: TeamColor;
  difficulty: BotSkillTier;
  skillLabel: 'Noob' | 'Casual' | 'Sweat';
  role: BotRole;
  currentObjective: string;
  brainSeed: number;
  personalLaneOffset: number;
  physics: PlayerPhysicsState;
  hp: number;
  maxHp: number;
  alive: boolean;
  respawnTimer: number;
  eliminated: boolean;
  armorTier: ArmorTier;
  pickaxeTier: ToolTier;
  axeTier: ToolTier;
  hasShears: boolean;
  bag: CurrencyBag;
  inventory: InventorySlot[];
  heldItem: ItemId | null;
  aiState: BotAIState;
  targetTeam: TeamColor | null;
  targetPos: [number, number, number] | null;
  attackCooldown: number;
  bridgeCooldown: number;
  defenseBuilt: boolean;
  defenseStep: number;
  baseExtended: boolean;
  extensionStep: number;
  patrolAngle: number;
  decisionTimer: number;
  stuckTimer: number;
  lastCheckX: number;
  lastCheckZ: number;
  midVisits: number;
  swingTimer: number;
  hitFlashTimer: number;
  strafeSign: number;
  strafeTimer: number;
  shopTimer: number;
  genIdleTimer: number;
  wTapPauseTimer?: number;
  skinId: SkinId;
  kills: number;
  lastAttackerId: string | null;
  lastAttackedTimer: number;
}

const BOT_NAMES = [
  'TechnoBlade_AI',
  'Gamerboy80_Bot',
  'Manhal_IQ_',
  'Wallibear_AI',
  'Purpled_Bot',
  'SammyGreen_AI',
  'Astelic_Bot',
  'Bombies_AI',
  'Luvonox_Bot',
  'Chazm_AI',
  'Dewier_Bot',
  'Kysiek_AI',
];

export function getRoleDefaultObjective(role: BotRole): string {
  switch (role) {
    case 'Defender':
      return 'Fortify Bed & Guard Base Perimeter';
    case 'Mid-Rusher':
      return 'Fast-Bridge to Mid Emerald Generators';
    case 'Builder':
      return 'Expand Base Courtyard & Secure Diamonds';
    case 'Bed-Breaker':
      return 'Breach Enemy Bed Defenses';
  }
}

export function getRoleForgeIronThreshold(
  role: BotRole,
  difficulty: BotDifficulty,
  defenseBuilt: boolean,
  baseExtended: boolean,
): number {
  switch (role) {
    case 'Mid-Rusher':
      // Mid-Rusher leaves the forge fast with 8 Iron (32 wool) to claim Mid first
      return 8;
    case 'Builder':
      // Builder gathers 12 Iron (48 wool) to expand the base courtyard & bridge to Diamonds
      return baseExtended ? 12 : 12;
    case 'Defender':
      // Defender gathers 16 Iron for multi-layer bed defense (Oak Planks / End Stone + Wool)
      return 16;
    case 'Bed-Breaker':
      // Bed-Breaker gathers 14-16 Iron for Wool + Pickaxe/Axe breaching kit
      return difficulty === 'easy' ? 12 : 14;
  }
}

/**
 * Creates a bot assigned to a specific tactical role ('Defender', 'Mid-Rusher', 'Builder', 'Bed-Breaker')
 * with role-specific initial flags and a personal generator/bridge lane offset so bots never copy identical logic.
 */
export function createBotActor(
  id: string,
  index: number,
  team: TeamColor,
  difficulty: BotDifficulty,
  spawnPos: [number, number, number],
  explicitRole?: BotRole,
): BotActor {
  const inventory: InventorySlot[] = Array.from({ length: 9 }, () => ({
    itemId: null,
    count: 0,
  }));
  inventory[0] = { itemId: 'wood_sword', count: 1 };

  const role: BotRole =
    explicitRole ?? BOT_TACTICAL_ROLES[index % BOT_TACTICAL_ROLES.length];
  const brainSeed = ((index * 73 + 19) % 97) / 97;
  const laneOffsets = [-1, 1, 0, -2, 2];
  const personalLaneOffset = laneOffsets[index % laneOffsets.length];

  const resolvedDifficulty: BotSkillTier = resolveBotSkillForDifficulty(
    difficulty,
    index,
  );
  const skillLabel: 'Noob' | 'Casual' | 'Sweat' =
    resolvedDifficulty === 'sweat'
      ? 'Sweat'
      : resolvedDifficulty === 'easy'
        ? 'Noob'
        : 'Casual';

  // Role-specific initialization:
  // - Only 'Defender' and 'Builder' prioritize base construction phases by default;
  // - 'Mid-Rusher' and 'Bed-Breaker' immediately pursue map control & bed-breaking after gearing up!
  const defenseBuilt = role === 'Mid-Rusher' || role === 'Bed-Breaker';
  const baseExtended = role !== 'Builder';

  return {
    id,
    name: `${BOT_NAMES[index % BOT_NAMES.length]}`,
    team,
    difficulty: resolvedDifficulty,
    skillLabel,
    role,
    currentObjective: getRoleDefaultObjective(role),
    brainSeed,
    personalLaneOffset,
    physics: {
      x: spawnPos[0],
      y: spawnPos[1],
      z: spawnPos[2],
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: 0,
      pitch: 0,
      onGround: true,
      coyoteTimer: 0.09,
      fallPeakY: spawnPos[1],
      isSprinting: false,
      isSneaking: false,
    },
    hp: 20,
    maxHp: 20,
    alive: true,
    respawnTimer: 0,
    eliminated: false,
    armorTier: 'leather',
    pickaxeTier: 0,
    axeTier: 0,
    hasShears: false,
    bag: { iron: 0, gold: 0, diamond: 0, emerald: 0 },
    inventory,
    heldItem: 'wood_sword',
    aiState: 'WAIT_AT_GEN',
    targetTeam: null,
    targetPos: null,
    attackCooldown: 0,
    bridgeCooldown: 0,
    defenseBuilt,
    defenseStep: 0,
    baseExtended,
    extensionStep: 0,
    patrolAngle: brainSeed * Math.PI * 2,
    decisionTimer: 0.35 + brainSeed * 0.9,
    stuckTimer: 0,
    lastCheckX: spawnPos[0],
    lastCheckZ: spawnPos[2],
    midVisits: 0,
    swingTimer: 0,
    hitFlashTimer: 0,
    strafeSign: index % 2 === 0 ? 1 : -1,
    strafeTimer: 0.25 + brainSeed * 0.4,
    shopTimer: 0,
    genIdleTimer: brainSeed * 4.0,
    wTapPauseTimer: 0,
    skinId: SKIN_CATALOG[index % SKIN_CATALOG.length].id,
    kills: 0,
    lastAttackerId: null,
    lastAttackedTimer: 0,
  };
}

export interface BotStepCallbacks {
  onPlaceBlock: (
    x: number,
    y: number,
    z: number,
    block: BlockType,
    teamColor: TeamColor,
  ) => void;
  onBreakBlock: (x: number, y: number, z: number, breaker: BotActor) => void;
  onMeleeHitTarget: (
    attacker: BotActor,
    targetId: string,
    damage: number,
  ) => void;
  onVoidDeath: (bot: BotActor) => void;
}

export interface TargetEntitySnapshot {
  id: string;
  team: TeamColor;
  x: number;
  y: number;
  z: number;
  alive: boolean;
}

function getBestSwordItem(bot: BotActor): ItemId {
  if (bot.inventory.some((s) => s.itemId === 'diamond_sword')) return 'diamond_sword';
  if (bot.inventory.some((s) => s.itemId === 'iron_sword')) return 'iron_sword';
  if (bot.inventory.some((s) => s.itemId === 'stone_sword')) return 'stone_sword';
  return 'wood_sword';
}

function getWoolCount(bot: BotActor): number {
  return bot.inventory.reduce(
    (sum, s) => (s.itemId === 'wool' ? sum + s.count : sum),
    0,
  );
}

function getTotalPlaceableBlocks(bot: BotActor): number {
  return bot.inventory.reduce(
    (sum, s) =>
      s.itemId === 'wool' || s.itemId === 'end_stone' || s.itemId === 'oak_planks'
        ? sum + s.count
        : sum,
    0,
  );
}

function consumeOneBlockFromInventory(
  bot: BotActor,
  preferred: 'end_stone' | 'oak_planks' | 'wool' = 'wool',
): BlockType | null {
  const slot =
    bot.inventory.find((s) => s.itemId === preferred && s.count > 0) ||
    bot.inventory.find((s) => s.itemId === 'wool' && s.count > 0) ||
    bot.inventory.find(
      (s) =>
        (s.itemId === 'end_stone' || s.itemId === 'oak_planks') && s.count > 0,
    );
  if (!slot || !slot.itemId) return null;
  const placedType =
    slot.itemId === 'end_stone'
      ? BlockType.END_STONE
      : slot.itemId === 'oak_planks'
        ? BlockType.OAK_PLANKS
        : BlockType.WOOL;
  slot.count -= 1;
  if (slot.count <= 0) {
    slot.itemId = null;
    slot.count = 0;
  }
  return placedType;
}

/**
 * Generates the list of relative `(x, y, z)` coordinates around a team's bed for:
 * 1. Multi-layer Bed Defense (scaled by bot difficulty: Easy = 1-layer wool, Normal = 2-layer wood+wool, Sweat = 2-layer End Stone + Wood/Wool butterfly defense)
 * 2. Base Extensions (widening the front bed peninsula, building protective anti-fireball parapet walls, and extending the front launchpad toward Mid!)
 */
export function getBedDefenseCandidates(
  ownTeam: TeamState,
  difficulty: BotDifficulty,
): { x: number; y: number; z: number; pref: 'end_stone' | 'oak_planks' | 'wool' }[] {
  const [bx, by, bz] = ownTeam.bedPos;
  const [fx, fz] = ownTeam.bedFacing;
  const rx = -fz;
  const rz = fx;

  const layer1: { x: number; y: number; z: number; pref: 'end_stone' | 'oak_planks' | 'wool' }[] = [
    { x: bx - fx, y: by, z: bz - fz, pref: 'end_stone' },
    { x: bx + fx * 2, y: by, z: bz + fz * 2, pref: 'end_stone' },
    { x: bx + rx, y: by, z: bz + rz, pref: 'end_stone' },
    { x: bx - rx, y: by, z: bz - rz, pref: 'end_stone' },
    { x: bx + fx + rx, y: by, z: bz + fz + rz, pref: 'end_stone' },
    { x: bx + fx - rx, y: by, z: bz + fz - rz, pref: 'end_stone' },
    { x: bx, y: by + 1, z: bz, pref: 'end_stone' },
    { x: bx + fx, y: by + 1, z: bz + fz, pref: 'end_stone' },
  ];

  if (difficulty === 'easy') {
    return layer1.map((c) => ({ ...c, pref: 'wool' }));
  }

  // Second outer layer (Oak Planks / Wool Butterfly shell) for Normal & Sweat bots
  const layer2: { x: number; y: number; z: number; pref: 'end_stone' | 'oak_planks' | 'wool' }[] = [
    { x: bx - fx * 2, y: by, z: bz - fz * 2, pref: 'oak_planks' },
    { x: bx + fx * 3, y: by, z: bz + fz * 3, pref: 'oak_planks' },
    { x: bx + rx * 2, y: by, z: bz + rz * 2, pref: 'oak_planks' },
    { x: bx - rx * 2, y: by, z: bz - rz * 2, pref: 'oak_planks' },
    { x: bx + fx + rx * 2, y: by, z: bz + fz + rz * 2, pref: 'oak_planks' },
    { x: bx + fx - rx * 2, y: by, z: bz + fz - rz * 2, pref: 'oak_planks' },
    { x: bx, y: by + 2, z: bz, pref: 'wool' },
    { x: bx + fx, y: by + 2, z: bz + fz, pref: 'wool' },
  ];

  return [...layer1, ...layer2];
}

export function getBaseExtensionCandidates(
  ownTeam: TeamState,
): { x: number; y: number; z: number }[] {
  const [bx, by, bz] = ownTeam.bedPos;
  const [fx, fz] = ownTeam.bedFacing;
  const rx = -fz;
  const rz = fx;
  const floorY = by - 1;
  const wallY = by;

  const coords: { x: number; y: number; z: number }[] = [];
  // 1. Extend front rush launchpad deck toward Mid (+5 to +9 blocks ahead of bed)
  for (let d = 5; d <= 9; d++) {
    for (const w of [-2, -1, 0, 1, 2]) {
      coords.push({
        x: bx + fx * d + rx * w,
        y: floorY,
        z: bz + fz * d + rz * w,
      });
    }
  }
  // 2. Build protective anti-fireball side parapet walls flanking the bed courtyard
  for (const side of [-3, 3]) {
    for (let d = -1; d <= 3; d++) {
      coords.push({
        x: bx + fx * d + rx * side,
        y: floorY,
        z: bz + fz * d + rz * side,
      });
      coords.push({
        x: bx + fx * d + rx * side,
        y: wallY,
        z: bz + fz * d + rz * side,
      });
    }
  }
  return coords;
}

/**
 * Pure role-based tactical decision evaluator:
 * Given a geared bot (with blocks/equipment in inventory), selects the distinct AI state,
 * target coordinates, and human-readable objective dictated by the bot's assigned `role`.
 */
export function evaluateBotRoleDecision(
  bot: BotActor,
  world: VoxelWorld,
  teams: Map<TeamColor, TeamState>,
  entities: TargetEntitySnapshot[],
): {
  aiState: BotAIState;
  targetPos: [number, number, number] | null;
  targetTeam: TeamColor | null;
  objective: string;
} {
  const ownTeam = teams.get(bot.team);
  if (!ownTeam) {
    return {
      aiState: 'PATROL_BASE',
      targetPos: null,
      targetTeam: null,
      objective: 'Patrolling Arena',
    };
  }

  const totalBlocks = getTotalPlaceableBlocks(bot);
  const woolCount = getWoolCount(bot);

  // Helper to locate nearest Diamond Generator
  const findNearestDiamondGen = () => {
    let best = world.generators.find((g) => g.type === 'diamond') ?? null;
    let bestDist = Infinity;
    for (const g of world.generators) {
      if (g.type !== 'diamond') continue;
      const d = Math.hypot(g.x - bot.physics.x, g.z - bot.physics.z);
      if (d < bestDist) {
        bestDist = d;
        best = g;
      }
    }
    return best;
  };

  // Helper to locate preferred Mid Emerald Generator
  const findMidEmeraldGen = () => {
    const emGens = world.generators.filter((g) => g.type === 'emerald');
    if (emGens.length === 0) return { x: 0.5, y: 13, z: 0.5 };
    const idx = Math.floor((bot.brainSeed * 10 + bot.midVisits) % emGens.length);
    return emGens[idx];
  };

  // Helper to locate target enemy bed based on role (nearest for Bed-Breaker, flank/weakest for others)
  const selectEnemyBedTarget = (preferFlank: boolean): TeamState | null => {
    const aliveEnemyTeams: TeamState[] = [];
    teams.forEach((t) => {
      if (t.color !== bot.team && t.bedAlive) {
        aliveEnemyTeams.push(t);
      }
    });
    aliveEnemyTeams.sort((a, b) => {
      const da = Math.hypot(a.bedPos[0] - bot.physics.x, a.bedPos[2] - bot.physics.z);
      const db = Math.hypot(b.bedPos[0] - bot.physics.x, b.bedPos[2] - bot.physics.z);
      return da - db;
    });
    if (aliveEnemyTeams.length === 0) return null;
    const pickIdx = preferFlank && aliveEnemyTeams.length > 1 ? 1 : 0;
    return aliveEnemyTeams[pickIdx];
  };

  // ROLE 1: DEFENDER — Fortifies bed defense, guards base perimeter, and unlocks Base Traps / Heal Pool
  if (bot.role === 'Defender' && ownTeam.bedAlive) {
    for (const ent of entities) {
      if (!ent.alive || ent.team === bot.team) continue;
      const dBed = Math.hypot(ent.x - ownTeam.bedPos[0], ent.z - ownTeam.bedPos[2]);
      if (dBed < 26) {
        return {
          aiState: 'DEFEND_BED',
          targetPos: [ent.x, ent.y, ent.z],
          targetTeam: ent.team,
          objective: `Defender: Intercepting ${ent.team.toUpperCase()} Intruder!`,
        };
      }
    }
    if (!bot.defenseBuilt && totalBlocks >= 4) {
      return {
        aiState: 'BUILD_BED_DEFENSE',
        targetPos: [
          ownTeam.bedPos[0] + 0.5,
          ownTeam.bedPos[1],
          ownTeam.bedPos[2] + 0.5,
        ],
        targetTeam: null,
        objective: 'Defender: Fortifying Multi-Layer Bed Defense',
      };
    }
    if (bot.bag.diamond >= 1 && (ownTeam.upgrades.healPool === 0 || ownTeam.upgrades.traps.length === 0)) {
      return {
        aiState: 'VISIT_UPGRADE_NPC',
        targetPos: ownTeam.upgradePos,
        targetTeam: null,
        objective: 'Defender: Unlocking Base Trap & Heal Pool',
      };
    }
    // Patrol base perimeter or make a short foray to nearest Diamond island if base is safe
    const nearestDia = findNearestDiamondGen();
    if (
      nearestDia &&
      bot.bag.diamond < 2 &&
      woolCount >= 16 &&
      ownTeam.upgrades.protection < 2 &&
      Math.sin(bot.patrolAngle) < -0.45
    ) {
      return {
        aiState: 'COLLECT_DIAMONDS',
        targetPos: [nearestDia.x, nearestDia.y, nearestDia.z],
        targetTeam: null,
        objective: 'Defender: Fetching Diamonds for Team Protection',
      };
    }
    return {
      aiState: 'PATROL_BASE',
      targetPos: [
        ownTeam.bedPos[0] + ownTeam.bedFacing[0] * 2,
        ownTeam.bedPos[1],
        ownTeam.bedPos[2] + ownTeam.bedFacing[1] * 2,
      ],
      targetTeam: null,
      objective: 'Defender: Guarding Bed & Base Perimeter',
    };
  }

  // ROLE 2: BUILDER — Expands base platform & anti-fireball walls, reinforces bed, and secures Diamond Generators
  if (bot.role === 'Builder' && ownTeam.bedAlive) {
    if (!bot.baseExtended && totalBlocks >= 6) {
      return {
        aiState: 'EXTEND_BASE',
        targetPos: [
          ownTeam.bedPos[0] + ownTeam.bedFacing[0] * 5 + 0.5,
          ownTeam.bedPos[1],
          ownTeam.bedPos[2] + ownTeam.bedFacing[1] * 5 + 0.5,
        ],
        targetTeam: null,
        objective: 'Builder: Extending Base Launchpad & Parapet Walls',
      };
    }
    if (!bot.defenseBuilt && totalBlocks >= 6) {
      return {
        aiState: 'BUILD_BED_DEFENSE',
        targetPos: [
          ownTeam.bedPos[0] + 0.5,
          ownTeam.bedPos[1],
          ownTeam.bedPos[2] + 0.5,
        ],
        targetTeam: null,
        objective: 'Builder: Reinforcing Bed Shell',
      };
    }
    const nearestDia = findNearestDiamondGen();
    if (nearestDia && bot.bag.diamond < 4 && woolCount >= 8) {
      return {
        aiState: 'COLLECT_DIAMONDS',
        targetPos: [nearestDia.x, nearestDia.y, nearestDia.z],
        targetTeam: null,
        objective: 'Builder: Bridging to Diamond Generator Island',
      };
    }
  }

  // ROLE 3: MID-RUSHER — Fast-bridges to Center Mid Island for Emeralds, then hunts high-value targets
  if (bot.role === 'Mid-Rusher') {
    if (bot.bag.emerald < 4 && woolCount >= 8 && bot.armorTier !== 'diamond') {
      const midEm = findMidEmeraldGen();
      return {
        aiState: 'COLLECT_MID_EMERALDS',
        targetPos: [midEm.x, midEm.y, midEm.z],
        targetTeam: null,
        objective: 'Mid-Rusher: Controlling Mid Emerald Generators',
      };
    }
    const enemyBed = selectEnemyBedTarget(false);
    if (enemyBed) {
      const bedDist = Math.hypot(
        enemyBed.bedPos[0] - bot.physics.x,
        enemyBed.bedPos[2] - bot.physics.z,
      );
      return {
        aiState: bedDist < 4.8 ? 'BREAK_BED' : 'BRIDGE',
        targetPos: [
          enemyBed.bedPos[0] + 0.5,
          enemyBed.bedPos[1],
          enemyBed.bedPos[2] + 0.5,
        ],
        targetTeam: enemyBed.color,
        objective: `Mid-Rusher: Assaulting ${enemyBed.name} Base from Mid`,
      };
    }
  }

  // ROLE 4: BED-BREAKER (and fallback when own bed is broken or all upgrades complete) — Aggressive Enemy Bed Rush
  const targetBed = selectEnemyBedTarget(bot.role === 'Bed-Breaker');
  if (targetBed) {
    const bedDist = Math.hypot(
      targetBed.bedPos[0] - bot.physics.x,
      targetBed.bedPos[2] - bot.physics.z,
    );
    return {
      aiState: bedDist < 4.8 ? 'BREAK_BED' : 'BRIDGE',
      targetPos: [
        targetBed.bedPos[0] + 0.5,
        targetBed.bedPos[1],
        targetBed.bedPos[2] + 0.5,
      ],
      targetTeam: targetBed.color,
      objective: `${bot.role}: Rushing ${targetBed.name} Bed`,
    };
  }

  // If all enemy beds are destroyed, hunt the nearest surviving enemy player
  let nearestEnemy: TargetEntitySnapshot | null = null;
  let nearestDist = Infinity;
  for (const ent of entities) {
    if (!ent.alive || ent.team === bot.team) continue;
    const d = Math.hypot(ent.x - bot.physics.x, ent.z - bot.physics.z);
    if (d < nearestDist) {
      nearestDist = d;
      nearestEnemy = ent;
    }
  }
  if (nearestEnemy) {
    return {
      aiState: 'ATTACK_PLAYER',
      targetPos: [nearestEnemy.x, nearestEnemy.y, nearestEnemy.z],
      targetTeam: nearestEnemy.team,
      objective: `${bot.role}: Hunting Final Kills`,
    };
  }

  return {
    aiState: 'PATROL_BASE',
    targetPos: [ownTeam.spawnPos[0], ownTeam.spawnPos[1], ownTeam.spawnPos[2]],
    targetTeam: null,
    objective: `${bot.role}: Holding Island`,
  };
}

export function stepBotAI(
  bot: BotActor,
  dt: number,
  world: VoxelWorld,
  teams: Map<TeamColor, TeamState>,
  entities: TargetEntitySnapshot[],
  callbacks: BotStepCallbacks,
) {
  if (bot.eliminated) return;

  if (bot.hitFlashTimer > 0) bot.hitFlashTimer = Math.max(0, bot.hitFlashTimer - dt);
  if (bot.swingTimer > 0) bot.swingTimer = Math.max(0, bot.swingTimer - dt);
  if (bot.attackCooldown > 0) bot.attackCooldown = Math.max(0, bot.attackCooldown - dt);
  if (bot.bridgeCooldown > 0) bot.bridgeCooldown = Math.max(0, bot.bridgeCooldown - dt);
  if (bot.lastAttackedTimer > 0) {
    bot.lastAttackedTimer = Math.max(0, bot.lastAttackedTimer - dt);
    if (bot.lastAttackedTimer <= 0) bot.lastAttackerId = null;
  }

  if (!bot.alive) {
    bot.respawnTimer -= dt;
    bot.currentObjective = `Respawning (${Math.ceil(Math.max(0, bot.respawnTimer))}s)`;
    if (bot.respawnTimer <= 0) {
      const teamState = teams.get(bot.team);
      if (teamState && teamState.bedAlive) {
        bot.alive = true;
        bot.hp = bot.maxHp;
        bot.physics.x = teamState.spawnPos[0] + bot.personalLaneOffset * 0.45;
        bot.physics.y = teamState.spawnPos[1];
        bot.physics.z = teamState.spawnPos[2];
        bot.physics.vx = 0;
        bot.physics.vy = 0;
        bot.physics.vz = 0;
        bot.physics.fallPeakY = teamState.spawnPos[1];
        bot.inventory = bot.inventory.map((slot) => {
          if (
            slot.itemId === 'pickaxe' ||
            slot.itemId === 'axe' ||
            slot.itemId === 'shears'
          ) {
            return slot;
          }
          return { itemId: null, count: 0 };
        });
        bot.inventory[0] = { itemId: 'wood_sword', count: 1 };
        bot.bag = { iron: 0, gold: 0, diamond: 0, emerald: 0 };
        bot.heldItem = 'wood_sword';
        bot.aiState = 'WAIT_AT_GEN';
        bot.currentObjective = getRoleDefaultObjective(bot.role);
        bot.stuckTimer = 0;
      } else {
        bot.eliminated = true;
      }
    }
    return;
  }

  const ownTeam = teams.get(bot.team);
  if (!ownTeam) return;

  // 1. Auto-heal with Golden Apple if low HP
  if (bot.hp <= (bot.difficulty === 'sweat' ? 13 : 10)) {
    const gappleSlot = bot.inventory.find((s) => s.itemId === 'gapple' && s.count > 0);
    if (gappleSlot) {
      bot.heldItem = 'gapple';
      bot.hp = Math.min(bot.maxHp, bot.hp + 8);
      gappleSlot.count -= 1;
      if (gappleSlot.count <= 0) {
        gappleSlot.itemId = null;
        gappleSlot.count = 0;
      }
    }
  }

  // 2. Generator Income when inside the Forge Pit (each bot stands at its own personal offset inside the 3x3 pit!)
  const distToForge = Math.hypot(
    bot.physics.x - ownTeam.forgePos[0],
    bot.physics.z - ownTeam.forgePos[2],
  );
  if (distToForge < 2.6) {
    const rate =
      bot.difficulty === 'sweat' ? 3.2 : bot.difficulty === 'normal' ? 2.4 : 1.7;
    bot.bag.iron += dt * rate;
    bot.bag.gold += dt * rate * 0.35;
  }

  // Passive Diamond / Emerald collection when standing on a Diamond or Emerald Generator island
  for (const gen of world.generators) {
    const dGen = Math.hypot(bot.physics.x - gen.x, bot.physics.z - gen.z);
    if (dGen < 2.8) {
      if (gen.type === 'diamond') {
        bot.bag.diamond += dt * (bot.difficulty === 'sweat' ? 0.55 : 0.4);
      } else {
        bot.bag.emerald += dt * (bot.difficulty === 'sweat' ? 0.45 : 0.3);
      }
    }
  }

  // 3. Threat & Enemy Detection (Role-Sensitive Base Protection + Local PvP)
  let threatNearBed: TargetEntitySnapshot | null = null;
  let threatDistToBed = Infinity;
  let nearestEnemy: TargetEntitySnapshot | null = null;
  let nearestEnemyDist = Infinity;

  for (const ent of entities) {
    if (!ent.alive || ent.team === bot.team) continue;
    const dSelf = Math.hypot(ent.x - bot.physics.x, ent.z - bot.physics.z);
    if (dSelf < nearestEnemyDist) {
      nearestEnemyDist = dSelf;
      nearestEnemy = ent;
    }
    const dBed = Math.hypot(ent.x - ownTeam.bedPos[0], ent.z - ownTeam.bedPos[2]);
    // Defenders have a 26m base radar; Builders 18m; Rushers/Bed-Breakers 13m
    const alertRadius =
      bot.role === 'Defender' ? 26 : bot.role === 'Builder' ? 18 : 13;
    if (ownTeam.bedAlive && dBed < alertRadius && dBed < threatDistToBed) {
      threatDistToBed = dBed;
      threatNearBed = ent;
    }
  }

  const woolCount = getWoolCount(bot);
  const totalBlocks = getTotalPlaceableBlocks(bot);
  const distToOwnSpawn = Math.hypot(
    bot.physics.x - ownTeam.spawnPos[0],
    bot.physics.z - ownTeam.spawnPos[2],
  );
  const isAtOwnBase = distToOwnSpawn < 20;

  // 4. Role-Specific State Selection
  bot.decisionTimer -= dt;
  const ironTargetForShop = getRoleForgeIronThreshold(
    bot.role,
    bot.difficulty,
    bot.defenseBuilt,
    bot.baseExtended,
  );

  if (threatNearBed && (isAtOwnBase || bot.role === 'Defender')) {
    bot.aiState = 'DEFEND_BED';
    bot.targetPos = [threatNearBed.x, threatNearBed.y, threatNearBed.z];
    bot.currentObjective = `${bot.role}: Intercepting Base Intruder!`;
  } else if (nearestEnemy && nearestEnemyDist < (bot.difficulty === 'sweat' ? 11.5 : 9.0)) {
    bot.aiState = 'ATTACK_PLAYER';
    bot.targetPos = [nearestEnemy.x, nearestEnemy.y, nearestEnemy.z];
    bot.currentObjective = `${bot.role}: Engaging Enemy in PvP`;
  } else if (bot.aiState === 'VISIT_SHOP') {
    bot.targetPos = ownTeam.shopPos;
  } else if (bot.aiState === 'VISIT_UPGRADE_NPC') {
    bot.targetPos = ownTeam.upgradePos;
  } else if (
    isAtOwnBase &&
    ((bot.bag.diamond >= 4 && ownTeam.upgrades.sharpness === 0) ||
      (bot.bag.diamond >= 2 && ownTeam.upgrades.protection === 0) ||
      (bot.role === 'Defender' && bot.bag.diamond >= 1 && ownTeam.upgrades.healPool === 0))
  ) {
    bot.aiState = 'VISIT_UPGRADE_NPC';
    bot.shopTimer = 0.45;
    bot.targetPos = ownTeam.upgradePos;
    bot.currentObjective = `${bot.role}: Purchasing Team Upgrades`;
  } else if (
    bot.role === 'Defender' &&
    ownTeam.bedAlive &&
    !bot.defenseBuilt &&
    totalBlocks >= 4 &&
    isAtOwnBase
  ) {
    bot.aiState = 'BUILD_BED_DEFENSE';
    bot.targetPos = [
      ownTeam.bedPos[0] + 0.5,
      ownTeam.bedPos[1],
      ownTeam.bedPos[2] + 0.5,
    ];
    bot.currentObjective = 'Defender: Fortifying Multi-Layer Bed Defense';
  } else if (
    bot.role === 'Builder' &&
    ownTeam.bedAlive &&
    !bot.baseExtended &&
    totalBlocks >= 6 &&
    isAtOwnBase
  ) {
    bot.aiState = 'EXTEND_BASE';
    bot.targetPos = [
      ownTeam.bedPos[0] + ownTeam.bedFacing[0] * 4 + 0.5,
      ownTeam.bedPos[1],
      ownTeam.bedPos[2] + ownTeam.bedFacing[1] * 4 + 0.5,
    ];
    bot.currentObjective = 'Builder: Extending Base Launchpad & Parapets';
  } else if (
    isAtOwnBase &&
    (woolCount < 16 || bot.bag.gold >= 7 || bot.bag.emerald >= 4) &&
    (bot.bag.iron >= ironTargetForShop || bot.bag.gold >= 4 || bot.bag.emerald >= 4)
  ) {
    bot.aiState = 'VISIT_SHOP';
    bot.shopTimer = bot.difficulty === 'sweat' ? 0.35 : 0.55;
    bot.targetPos = ownTeam.shopPos;
    bot.currentObjective = `${bot.role}: Buying Role Loadout at Shop NPC`;
  } else if (
    woolCount < 8 &&
    bot.aiState !== 'BREAK_BED' &&
    bot.aiState !== 'PATROL_BASE'
  ) {
    bot.aiState = 'WAIT_AT_GEN';
    bot.targetPos = ownTeam.forgePos;
    bot.currentObjective = `${bot.role}: Gathering Forge Resources`;
  } else if (bot.decisionTimer <= 0 || bot.aiState === 'WAIT_AT_GEN') {
    bot.decisionTimer = 2.0 + bot.brainSeed * 1.4;
    const decision = evaluateBotRoleDecision(bot, world, teams, entities);
    bot.aiState = decision.aiState;
    bot.targetPos = decision.targetPos;
    bot.targetTeam = decision.targetTeam;
    bot.currentObjective = decision.objective;
  }

  // 5. Execute Current AI State
  let forward = 0;
  let strafe = 0;
  let jumpPressed = false;
  let sneakHeld = false;
  let sprintHeld = false;
  bot.physics.pitch = 0;

  const [bfx, bfz] = ownTeam.bedFacing;
  const brx = -bfz;
  const brz = bfx;

  if (bot.aiState === 'WAIT_AT_GEN') {
    bot.heldItem = getBestSwordItem(bot);
    const targetForgeX = ownTeam.forgePos[0] + brx * (bot.personalLaneOffset * 0.55);
    const targetForgeZ = ownTeam.forgePos[2] + brz * (bot.personalLaneOffset * 0.55);
    const dx = targetForgeX - bot.physics.x;
    const dz = targetForgeZ - bot.physics.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.95) {
      bot.physics.yaw = Math.atan2(-dx, -dz);
      forward = 1;
      sprintHeld = true;
    } else {
      const outDx = ownTeam.bedPos[0] - bot.physics.x;
      const outDz = ownTeam.bedPos[2] - bot.physics.z;
      bot.physics.yaw =
        Math.atan2(-outDx, -outDz) + Math.sin(bot.genIdleTimer * 2.2) * 0.25;
      bot.genIdleTimer += dt;
      strafe = Math.sin(bot.genIdleTimer * 3.5) * 0.35;
      sneakHeld = Math.sin(bot.genIdleTimer * 5.5) > 0.45;
    }
  } else if (bot.aiState === 'VISIT_UPGRADE_NPC') {
    const dx = ownTeam.upgradePos[0] - bot.physics.x;
    const dz = ownTeam.upgradePos[2] - bot.physics.z;
    const dist = Math.hypot(dx, dz);
    bot.physics.yaw = Math.atan2(-dx, -dz);
    if (dist > 2.2) {
      forward = 1;
      sprintHeld = true;
    } else {
      bot.physics.pitch = -0.1;
      bot.shopTimer -= dt;
      if (bot.shopTimer <= 0) {
        if (bot.bag.diamond >= 4 && ownTeam.upgrades.sharpness === 0) {
          purchaseTeamUpgrade(bot.bag, ownTeam.upgrades, 'sharpness');
        }
        if (bot.bag.diamond >= 2 && ownTeam.upgrades.protection < 4) {
          purchaseTeamUpgrade(bot.bag, ownTeam.upgrades, 'protection');
        }
        if (bot.bag.diamond >= 1 && ownTeam.upgrades.healPool === 0) {
          purchaseTeamUpgrade(bot.bag, ownTeam.upgrades, 'heal_pool');
        }
        if (bot.bag.diamond >= 1 && ownTeam.upgrades.traps.length === 0) {
          purchaseTeamUpgrade(bot.bag, ownTeam.upgrades, 'trap_alarm');
        }
        bot.aiState = 'VISIT_SHOP';
        bot.shopTimer = 0.35;
      }
    }
  } else if (bot.aiState === 'VISIT_SHOP') {
    const dx = ownTeam.shopPos[0] - bot.physics.x;
    const dz = ownTeam.shopPos[2] - bot.physics.z;
    const dist = Math.hypot(dx, dz);
    bot.physics.yaw = Math.atan2(-dx, -dz);
    if (dist > 2.2) {
      forward = 1;
      sprintHeld = true;
    } else {
      bot.physics.pitch = -0.12;
      bot.shopTimer -= dt;
      if (bot.shopTimer <= 0) {
        // Role-specific Shop Purchasing Logic!
        // 1. Defender buys End Stone / Oak Planks first for bed fortification
        if (bot.role === 'Defender') {
          if (
            bot.bag.iron >= 24 &&
            !bot.inventory.some((s) => s.itemId === 'end_stone')
          ) {
            purchaseShopItem(bot, 'end_stone');
          }
          if (
            bot.bag.gold >= 4 &&
            !bot.inventory.some((s) => s.itemId === 'oak_planks')
          ) {
            purchaseShopItem(bot, 'oak_planks');
          }
        }

        // 2. Bed-Breaker buys breaching tools (Pickaxe, Axe, Shears) early
        if (bot.role === 'Bed-Breaker') {
          if (bot.pickaxeTier === 0 && bot.bag.iron >= 10) {
            purchaseShopItem(bot, 'pickaxe');
          }
          if (bot.axeTier === 0 && bot.bag.iron >= 10) {
            purchaseShopItem(bot, 'axe');
          }
          if (!bot.hasShears && bot.bag.iron >= 20) {
            purchaseShopItem(bot, 'shears');
          }
        }

        // 3. Builder buys extra Wool & Oak Planks for courtyard expansion
        if (bot.role === 'Builder' && bot.bag.gold >= 4) {
          purchaseShopItem(bot, 'oak_planks');
        }

        // 4. All roles stock up on Wool up to 64
        let curWool = getWoolCount(bot);
        while (curWool < 64 && bot.bag.iron >= 4) {
          const res = purchaseShopItem(bot, 'wool');
          if (!res.ok) break;
          curWool = getWoolCount(bot);
        }

        // 5. Upgrade Sword (Diamond -> Iron -> Stone)
        if (
          bot.bag.emerald >= 4 &&
          !bot.inventory.some((s) => s.itemId === 'diamond_sword')
        ) {
          purchaseShopItem(bot, 'diamond_sword');
        } else if (
          bot.bag.gold >= 7 &&
          !bot.inventory.some(
            (s) => s.itemId === 'iron_sword' || s.itemId === 'diamond_sword',
          )
        ) {
          purchaseShopItem(bot, 'iron_sword');
        } else if (
          bot.bag.iron >= 10 &&
          !bot.inventory.some(
            (s) =>
              s.itemId === 'stone_sword' ||
              s.itemId === 'iron_sword' ||
              s.itemId === 'diamond_sword',
          )
        ) {
          purchaseShopItem(bot, 'stone_sword');
        }

        // 6. Upgrade Permanent Armor (Diamond -> Iron -> Chainmail)
        if (bot.bag.emerald >= 6 && bot.armorTier !== 'diamond') {
          purchaseShopItem(bot, 'diamond_armor');
        } else if (
          bot.bag.gold >= 12 &&
          (bot.armorTier === 'leather' || bot.armorTier === 'chainmail')
        ) {
          purchaseShopItem(bot, 'iron_armor');
        } else if (bot.bag.iron >= 40 && bot.armorTier === 'leather') {
          purchaseShopItem(bot, 'chainmail_armor');
        }

        // 7. Golden Apples & Secondary Tools
        if (bot.bag.gold >= 3 && !bot.inventory.some((s) => s.itemId === 'gapple')) {
          purchaseShopItem(bot, 'gapple');
        }
        if (bot.pickaxeTier === 0 && bot.bag.iron >= 10 && curWool >= 32) {
          purchaseShopItem(bot, 'pickaxe');
        }

        // Role-based immediate post-shop dispatch
        const nextDecision = evaluateBotRoleDecision(bot, world, teams, entities);
        bot.aiState = nextDecision.aiState;
        bot.targetPos = nextDecision.targetPos;
        bot.targetTeam = nextDecision.targetTeam;
        bot.currentObjective = nextDecision.objective;
        bot.decisionTimer = 2.4;
      }
    }
  } else if (bot.aiState === 'BUILD_BED_DEFENSE' && ownTeam.bedAlive) {
    const [bx, , bz] = ownTeam.bedPos;
    const bDist = Math.hypot(
      bx + 0.5 - bot.physics.x,
      bz + 0.5 - bot.physics.z,
    );
    bot.physics.yaw = Math.atan2(
      -(bx + 0.5 - bot.physics.x),
      -(bz + 0.5 - bot.physics.z),
    );
    bot.physics.pitch = -0.45;
    bot.heldItem = bot.inventory.some((s) => s.itemId === 'end_stone')
      ? 'end_stone'
      : bot.inventory.some((s) => s.itemId === 'oak_planks')
        ? 'oak_planks'
        : 'wool';

    if (bDist > 3.5) {
      forward = 1;
      sprintHeld = true;
    } else if (bDist < 1.7) {
      forward = -1;
    } else if (bot.bridgeCooldown <= 0) {
      const candidates = getBedDefenseCandidates(ownTeam, bot.difficulty);
      let placedOne = false;
      for (const cand of candidates) {
        if (world.getBlock(cand.x, cand.y, cand.z) === BlockType.AIR) {
          const mat = consumeOneBlockFromInventory(bot, cand.pref);
          if (!mat) {
            bot.aiState = 'WAIT_AT_GEN';
            break;
          }
          callbacks.onPlaceBlock(cand.x, cand.y, cand.z, mat, bot.team);
          bot.bridgeCooldown =
            bot.difficulty === 'sweat'
              ? 0.16
              : bot.difficulty === 'normal'
                ? 0.22
                : 0.28;
          bot.swingTimer = 0.18;
          placedOne = true;
          break;
        }
      }
      if (!placedOne && bot.aiState === 'BUILD_BED_DEFENSE') {
        bot.defenseBuilt = true;
        const nextDecision = evaluateBotRoleDecision(bot, world, teams, entities);
        bot.aiState = nextDecision.aiState;
        bot.targetPos = nextDecision.targetPos;
        bot.targetTeam = nextDecision.targetTeam;
        bot.currentObjective = nextDecision.objective;
      }
    }
  } else if (bot.aiState === 'EXTEND_BASE' && ownTeam.bedAlive) {
    const candidates = getBaseExtensionCandidates(ownTeam);
    let nextBlock: { x: number; y: number; z: number } | null = null;
    for (let i = bot.extensionStep; i < candidates.length; i++) {
      const c = candidates[i];
      if (world.getBlock(c.x, c.y, c.z) === BlockType.AIR) {
        nextBlock = c;
        bot.extensionStep = i;
        break;
      }
    }
    if (!nextBlock) {
      bot.baseExtended = true;
      const nextDecision = evaluateBotRoleDecision(bot, world, teams, entities);
      bot.aiState = nextDecision.aiState;
      bot.targetPos = nextDecision.targetPos;
      bot.targetTeam = nextDecision.targetTeam;
      bot.currentObjective = nextDecision.objective;
    } else {
      bot.heldItem = 'wool';
      const dx = nextBlock.x + 0.5 - bot.physics.x;
      const dz = nextBlock.z + 0.5 - bot.physics.z;
      const dist = Math.hypot(dx, dz);
      bot.physics.yaw = Math.atan2(-dx, -dz);
      bot.physics.pitch = -0.52;
      if (dist > 3.6) {
        forward = 1;
        sprintHeld = false;
      } else if (dist < 1.3) {
        forward = -1;
      } else if (bot.bridgeCooldown <= 0) {
        const mat = consumeOneBlockFromInventory(bot, 'wool');
        if (!mat) {
          bot.baseExtended = true;
          bot.aiState = 'WAIT_AT_GEN';
        } else {
          callbacks.onPlaceBlock(nextBlock.x, nextBlock.y, nextBlock.z, mat, bot.team);
          bot.bridgeCooldown = bot.difficulty === 'sweat' ? 0.16 : 0.22;
          bot.swingTimer = 0.18;
          bot.extensionStep += 1;
        }
      }
    }
  } else if (bot.aiState === 'PATROL_BASE') {
    bot.heldItem = getBestSwordItem(bot);
    bot.patrolAngle += dt * 1.1;
    const patrolX =
      ownTeam.bedPos[0] + bfx * 2 + Math.cos(bot.patrolAngle) * 4.5;
    const patrolZ =
      ownTeam.bedPos[2] + bfz * 2 + Math.sin(bot.patrolAngle) * 4.5;
    const dx = patrolX - bot.physics.x;
    const dz = patrolZ - bot.physics.z;
    const dist = Math.hypot(dx, dz);
    bot.physics.yaw = Math.atan2(-dx, -dz);
    if (dist > 1.2) {
      forward = 1;
      sprintHeld = true;
    }
    if (bot.decisionTimer <= 0) {
      const nextDecision = evaluateBotRoleDecision(bot, world, teams, entities);
      bot.aiState = nextDecision.aiState;
      bot.targetPos = nextDecision.targetPos;
      bot.targetTeam = nextDecision.targetTeam;
      bot.currentObjective = nextDecision.objective;
      bot.decisionTimer = 3.0;
    }
  } else if (
    bot.aiState === 'COLLECT_MID_EMERALDS' ||
    bot.aiState === 'COLLECT_DIAMONDS'
  ) {
    const target = bot.targetPos ?? [0.5, 13, 0.5];
    const distToGoal = Math.hypot(
      target[0] - bot.physics.x,
      target[2] - bot.physics.z,
    );

    if (distToGoal < 2.3) {
      bot.heldItem = getBestSwordItem(bot);
      bot.genIdleTimer += dt;
      bot.physics.yaw += dt * 1.8;
      strafe = Math.sin(bot.genIdleTimer * 3.0) * 0.6;
      const enoughCollected =
        bot.aiState === 'COLLECT_MID_EMERALDS'
          ? bot.bag.emerald >= 4 || bot.genIdleTimer > 8.0
          : bot.bag.diamond >= 4 || bot.genIdleTimer > 7.0;
      if (enoughCollected) {
        bot.midVisits += 1;
        bot.genIdleTimer = 0;
        if (bot.bag.diamond >= 2 || bot.bag.emerald >= 4) {
          bot.targetPos = ownTeam.shopPos;
          bot.aiState = 'BRIDGE';
          bot.currentObjective = `${bot.role}: Returning Resources to Base`;
        } else {
          bot.decisionTimer = 0;
        }
      }
    } else {
      let wpX = target[0];
      let wpZ = target[2];
      if (distToOwnSpawn < 13.5) {
        wpX = ownTeam.bedPos[0] + bfx * 10;
        wpZ = ownTeam.bedPos[2] + bfz * 10;
      }
      const res = executeBridgeOrRunToward(bot, world, wpX, wpZ, callbacks);
      forward = res.forward;
      strafe = res.strafe;
      jumpPressed = res.jumpPressed;
      sneakHeld = res.sneakHeld;
      sprintHeld = res.sprintHeld;
    }
  } else if (bot.targetPos) {
    if (bot.aiState === 'ATTACK_PLAYER' || bot.aiState === 'DEFEND_BED') {
      const target = threatNearBed || nearestEnemy;
      bot.heldItem = getBestSwordItem(bot);
      if (target) {
        const tdx = target.x - bot.physics.x;
        const tdz = target.z - bot.physics.z;
        const tDist = Math.hypot(tdx, tdz);
        bot.physics.yaw = Math.atan2(-tdx, -tdz);
        bot.physics.pitch = Math.atan2(
          target.y - bot.physics.y,
          Math.max(0.5, tDist),
        );

        if ((bot.wTapPauseTimer ?? 0) > 0) {
          bot.wTapPauseTimer = Math.max(0, (bot.wTapPauseTimer ?? 0) - dt);
          forward = bot.difficulty === 'sweat' && tDist < 2.2 ? -0.5 : 0;
          sprintHeld = false;
        } else {
          forward = tDist > 1.75 ? 1 : 0;
          sprintHeld = tDist > 1.9;
        }

        bot.strafeTimer -= dt;
        if (bot.strafeTimer <= 0) {
          bot.strafeTimer =
            bot.difficulty === 'sweat'
              ? 0.22 + Math.random() * 0.28
              : 0.38 + Math.random() * 0.4;
          bot.strafeSign *= -1;
        }
        if (bot.difficulty !== 'easy' && tDist < 5.2) {
          strafe =
            bot.strafeSign * (bot.difficulty === 'sweat' ? 0.95 : 0.78);
        }

        const lookX = -Math.sin(bot.physics.yaw);
        const lookZ = -Math.cos(bot.physics.yaw);
        const feetY = Math.floor(bot.physics.y);
        const checkX = Math.floor(bot.physics.x + lookX * 1.5);
        const checkZ = Math.floor(bot.physics.z + lookZ * 1.5);
        const safeGroundAhead =
          world.getBlock(checkX, feetY - 1, checkZ) !== BlockType.AIR ||
          world.getBlock(checkX, feetY - 2, checkZ) !== BlockType.AIR;

        if (bot.physics.onGround && safeGroundAhead) {
          if (tDist > 2.6 && forward > 0) {
            jumpPressed = true;
          } else if (
            tDist <= 3.4 &&
            bot.difficulty !== 'easy' &&
            Math.random() < (bot.difficulty === 'sweat' ? 0.42 : 0.22)
          ) {
            jumpPressed = true;
          }
        }

        const reach =
          bot.difficulty === 'sweat'
            ? 3.05
            : bot.difficulty === 'normal'
              ? 2.9
              : 2.65;
        const cd =
          bot.difficulty === 'sweat'
            ? 0.25
            : bot.difficulty === 'normal'
              ? 0.40
              : 0.65;
        if (
          tDist <= reach &&
          Math.abs(target.y - bot.physics.y) < 2.5 &&
          bot.attackCooldown <= 0
        ) {
          bot.attackCooldown = cd;
          bot.swingTimer = 0.20;
          if (bot.difficulty !== 'easy') {
            bot.wTapPauseTimer = bot.difficulty === 'sweat' ? 0.07 : 0.055;
          }
          const sword = getBestSwordItem(bot);
          const sharpBonus = (ownTeam.upgrades.sharpness ?? 0) * 1.5;
          const baseDmg =
            sword === 'diamond_sword'
              ? 7
              : sword === 'iron_sword'
                ? 6
                : sword === 'stone_sword'
                  ? 5
                  : 4;
          callbacks.onMeleeHitTarget(bot, target.id, baseDmg + sharpBonus);
        }
      }
    } else if (bot.aiState === 'BREAK_BED' && bot.targetTeam) {
      const t = teams.get(bot.targetTeam);
      if (t && t.bedAlive) {
        const [bx, by, bz] = t.bedPos;
        const bDist = Math.hypot(
          bx + 0.5 - bot.physics.x,
          bz + 0.5 - bot.physics.z,
        );
        bot.physics.yaw = Math.atan2(
          -(bx + 0.5 - bot.physics.x),
          -(bz + 0.5 - bot.physics.z),
        );
        forward = bDist > 2.0 ? 1 : 0;
        sprintHeld = bDist > 2.5;
        bot.physics.pitch = -0.35;
        const cover = world.getBlock(bx, by + 1, bz);
        if (cover === BlockType.END_STONE && bot.pickaxeTier > 0) {
          bot.heldItem = 'pickaxe';
        } else if (cover === BlockType.OAK_PLANKS && bot.axeTier > 0) {
          bot.heldItem = 'axe';
        } else if (cover === BlockType.WOOL && bot.hasShears) {
          bot.heldItem = 'shears';
        } else {
          bot.heldItem = getBestSwordItem(bot);
        }

        if (bDist < 3.8 && bot.attackCooldown <= 0) {
          bot.attackCooldown = bot.difficulty === 'sweat' ? 0.26 : 0.42;
          bot.swingTimer = 0.20;
          if (cover !== BlockType.AIR && world.isBreakable(bx, by + 1, bz)) {
            callbacks.onBreakBlock(bx, by + 1, bz, bot);
          } else {
            callbacks.onBreakBlock(bx, by, bz, bot);
          }
        }
      } else {
        bot.decisionTimer = 0;
      }
    } else {
      let wpX = bot.targetPos[0];
      let wpZ = bot.targetPos[2];
      const goalDist = Math.hypot(wpX - bot.physics.x, wpZ - bot.physics.z);
      const distToMid = Math.hypot(bot.physics.x, bot.physics.z);

      if (distToOwnSpawn < 13.5 && goalDist > 22) {
        // Align to main front island launchpad so bots share and reuse the team's bridge
        wpX = ownTeam.bedPos[0] + bfx * 10;
        wpZ = ownTeam.bedPos[2] + bfz * 10;
      } else if (goalDist > 56 && distToMid > 24) {
        wpX = 0;
        wpZ = 0;
      }

      const res = executeBridgeOrRunToward(bot, world, wpX, wpZ, callbacks);
      forward = res.forward;
      strafe = res.strafe;
      jumpPressed = res.jumpPressed;
      sneakHeld = res.sneakHeld;
      sprintHeld = res.sprintHeld;
    }
  }

  // 6. Anti-Stuck Watchdog
  if (forward !== 0 && bot.aiState !== 'WAIT_AT_GEN') {
    bot.stuckTimer += dt;
    if (bot.stuckTimer >= 1.25) {
      const moved = Math.hypot(
        bot.physics.x - bot.lastCheckX,
        bot.physics.z - bot.lastCheckZ,
      );
      bot.lastCheckX = bot.physics.x;
      bot.lastCheckZ = bot.physics.z;
      bot.stuckTimer = 0;

      if (moved < 0.45) {
        jumpPressed = true;
        sneakHeld = false;
        strafe = bot.strafeSign;
        bot.strafeSign *= -1;
        const lookX = -Math.sin(bot.physics.yaw);
        const lookZ = -Math.cos(bot.physics.yaw);
        const bx = Math.floor(bot.physics.x + lookX * 0.9);
        const by = Math.floor(bot.physics.y);
        const bz = Math.floor(bot.physics.z + lookZ * 0.9);
        if (
          world.isBreakable(bx, by, bz) &&
          world.getBlock(bx, by, bz) !== BlockType.BED_FOOT &&
          world.getBlock(bx, by, bz) !== BlockType.BED_HEAD
        ) {
          callbacks.onBreakBlock(bx, by, bz, bot);
        } else if (world.isBreakable(bx, by + 1, bz)) {
          callbacks.onBreakBlock(bx, by + 1, bz, bot);
        }
      }
    }
  } else {
    bot.stuckTimer = 0;
    bot.lastCheckX = bot.physics.x;
    bot.lastCheckZ = bot.physics.z;
  }

  const res = stepPlayerPhysics(
    bot.physics,
    {
      forward,
      strafe,
      jumpPressed,
      sprintHeld,
      sneakHeld,
    },
    world,
    dt,
  );

  if (res.voidDeath) {
    callbacks.onVoidDeath(bot);
  }
}

/**
 * AI Brain Bridge Scanner:
 * Scans ahead and laterally (-6..+6 blocks) for an already-built bridge or walkable path
 * advancing toward `(targetX, targetZ)`. If an existing bridge is found, returns the next
 * waypoint `[wx, wz]` on that bridge so bots walk across existing bridges instead of
 * randomly placing blocks or building redundant parallel bridges.
 */
export function findExistingBridgeWaypoint(
  world: Pick<VoxelWorld, 'getBlock'>,
  startX: number,
  startY: number,
  startZ: number,
  targetX: number,
  targetZ: number,
): [number, number] | null {
  const dx = targetX - startX;
  const dz = targetZ - startZ;
  const distToTarget = Math.hypot(dx, dz);
  if (distToTarget < 1.5) return null;

  const ux = dx / distToTarget;
  const uz = dz / distToTarget;
  const px = -uz;
  const pz = ux;
  const supportY = Math.max(11, Math.min(14, Math.floor(startY - 0.05)));

  const isWalkableAt = (bx: number, bz: number): boolean => {
    for (const dy of [0, 1, -1]) {
      const yFloor = supportY + dy;
      if (yFloor > 14 || yFloor < 10) continue;
      const floor = world.getBlock(bx, yFloor, bz);
      const feet = world.getBlock(bx, yFloor + 1, bz);
      const head = world.getBlock(bx, yFloor + 2, bz);
      if (
        isSolidBlock(floor) &&
        !isSolidBlock(feet) &&
        !isSolidBlock(head)
      ) {
        return true;
      }
    }
    return false;
  };

  // Search forward 1.2m to 4.5m and laterally -6m to +6m for existing bridge tiles
  let bestWaypoint: [number, number] | null = null;
  let bestScore = Infinity;

  for (const fwdDist of [1.2, 2.2, 3.2]) {
    for (let lat = -6; lat <= 6; lat++) {
      const candX = Math.floor(startX + ux * fwdDist + px * lat);
      const candZ = Math.floor(startZ + uz * fwdDist + pz * lat);
      if (!isWalkableAt(candX, candZ)) continue;

      const wx = candX + 0.5;
      const wz = candZ + 0.5;
      const newDistToTarget = Math.hypot(targetX - wx, targetZ - wz);
      // Must genuinely advance toward the destination
      if (newDistToTarget >= distToTarget - 0.35) continue;

      // Also verify there is a connected step from startX, startZ toward candX, candZ
      const midX = Math.floor((startX + wx) * 0.5);
      const midZ = Math.floor((startZ + wz) * 0.5);
      if (!isWalkableAt(midX, midZ)) continue;

      const block = world.getBlock(candX, supportY, candZ);
      const isBridgeBlock =
        block === BlockType.WOOL ||
        block === BlockType.OAK_PLANKS ||
        block === BlockType.END_STONE ||
        block === BlockType.TERRACOTTA;

      const lateralCost = Math.abs(lat) * 0.9 - (isBridgeBlock ? 0.65 : 0);
      const score = newDistToTarget + lateralCost;
      if (score < bestScore) {
        bestScore = score;
        bestWaypoint = [wx, wz];
      }
    }
    if (bestWaypoint) return bestWaypoint;
  }

  return null;
}

function executeBridgeOrRunToward(
  bot: BotActor,
  world: VoxelWorld,
  targetX: number,
  targetZ: number,
  callbacks: BotStepCallbacks,
): {
  forward: number;
  strafe: number;
  jumpPressed: boolean;
  sneakHeld: boolean;
  sprintHeld: boolean;
} {
  let forward = 0;
  const strafe = 0;
  let jumpPressed = false;
  let sneakHeld = false;
  let sprintHeld = false;

  const rawSupportY = Math.max(1, Math.floor(bot.physics.y - 0.05));
  const safeBridgeY = computeSafeBotBridgeY(
    bot.physics.y,
    !bot.physics.onGround,
    12,
  );
  const supportY = safeBridgeY ?? Math.min(13, rawSupportY);
  const feetY = rawSupportY + 1;
  const curX = Math.floor(bot.physics.x);
  const curZ = Math.floor(bot.physics.z);

  // 1. Smart AI Brain: Check if an existing bridge or walkable path leads toward (targetX, targetZ)
  const existingBridgeWp = findExistingBridgeWaypoint(
    world,
    bot.physics.x,
    bot.physics.y,
    bot.physics.z,
    targetX,
    targetZ,
  );

  const steerX = existingBridgeWp ? existingBridgeWp[0] : targetX;
  const steerZ = existingBridgeWp ? existingBridgeWp[1] : targetZ;

  const dx = steerX - bot.physics.x;
  const dz = steerZ - bot.physics.z;
  const dist = Math.hypot(targetX - bot.physics.x, targetZ - bot.physics.z);
  bot.physics.yaw = Math.atan2(-dx, -dz);

  if (dist > 0.9) {
    forward = 1;
    sprintHeld = true;
  }

  const lookX = -Math.sin(bot.physics.yaw);
  const lookZ = -Math.cos(bot.physics.yaw);
  const aheadX = Math.floor(bot.physics.x + lookX * 0.82);
  const aheadZ = Math.floor(bot.physics.z + lookZ * 0.82);
  const farAheadX = Math.floor(bot.physics.x + lookX * 1.9);
  const farAheadZ = Math.floor(bot.physics.z + lookZ * 1.9);

  const underCurrent = world.getBlock(curX, rawSupportY, curZ);
  const belowAhead = world.getBlock(aheadX, supportY, aheadZ);
  const twoBelowAhead = world.getBlock(aheadX, supportY - 1, aheadZ);

  // Check if ground ahead has a dangerous >2-block drop (prevents bots leaping off roofs/ledges into fall damage)
  const hasSafeLandingAhead =
    isSolidBlock(world.getBlock(farAheadX, rawSupportY, farAheadZ)) ||
    isSolidBlock(world.getBlock(farAheadX, rawSupportY - 1, farAheadZ));

  // Only step up 1-block solid stairs/curbs when below ceiling cap (y <= 14.5) so bots NEVER climb walls/trees too high!
  const stepBlock = world.getBlock(aheadX, feetY, aheadZ);
  const aboveStep = world.getBlock(aheadX, feetY + 1, aheadZ);
  if (
    bot.physics.onGround &&
    bot.physics.y <= 14.5 &&
    isSolidBlock(stepBlock) &&
    !isSolidBlock(aboveStep) &&
    isSolidBlock(underCurrent)
  ) {
    jumpPressed = true;
    sprintHeld = false;
  }

  // If bot ever ended up elevated (> y 15.2), walk cautiously without jumping or placing sky-blocks
  if (bot.physics.y > 15.2) {
    sprintHeld = false;
    jumpPressed = false;
    if (!isSolidBlock(world.getBlock(aheadX, rawSupportY, aheadZ)) &&
        !isSolidBlock(world.getBlock(aheadX, rawSupportY - 1, aheadZ)) &&
        !isSolidBlock(world.getBlock(aheadX, rawSupportY - 2, aheadZ))) {
      // Dangerous drop > 2 blocks ahead — sneak & steer sideways toward safe stairs
      sneakHeld = true;
      forward = 0.4;
    }
  }

  // True void gap check: ONLY build a flat deck-level bridge if there is open void ahead,
  // no existing walkable bridge waypoint, and bot is NOT airborne above deck height!
  const isTrueVoidAhead =
    !existingBridgeWp &&
    safeBridgeY !== null &&
    bot.physics.y <= 14.5 &&
    (!isSolidBlock(underCurrent) ||
      (!isSolidBlock(belowAhead) && !isSolidBlock(twoBelowAhead)));

  if (isTrueVoidAhead && safeBridgeY !== null) {
    bot.heldItem = 'wool';
    bot.physics.pitch = -1.12;
    sprintHeld = false;
    sneakHeld = true;
    jumpPressed = false;

    const placeX = !isSolidBlock(underCurrent) ? curX : aheadX;
    const placeZ = !isSolidBlock(underCurrent) ? curZ : aheadZ;

    if (
      !isSolidBlock(world.getBlock(placeX, safeBridgeY, placeZ)) &&
      !isSolidBlock(world.getBlock(placeX, safeBridgeY - 1, placeZ)) &&
      bot.bridgeCooldown <= 0
    ) {
      const mat = consumeOneBlockFromInventory(bot, 'wool');
      if (mat) {
        bot.bridgeCooldown =
          bot.difficulty === 'sweat'
            ? 0.14
            : bot.difficulty === 'normal'
              ? 0.22
              : 0.34;
        bot.swingTimer = 0.16;
        callbacks.onPlaceBlock(placeX, safeBridgeY, placeZ, mat, bot.team);
      } else {
        bot.aiState = 'WAIT_AT_GEN';
        forward = -1;
        sneakHeld = false;
        return { forward, strafe, jumpPressed, sneakHeld, sprintHeld };
      }
    }

    if (!isSolidBlock(world.getBlock(aheadX, safeBridgeY, aheadZ))) {
      forward = 0;
    } else if (dist > 0.6) {
      forward = 1;
    }
  } else {
    // Running on solid ground or existing bridge — keep sword ready & sprint safely!
    bot.heldItem = getBestSwordItem(bot);
    bot.physics.pitch = 0;
    if (
      bot.physics.onGround &&
      bot.physics.y <= 14.2 &&
      hasSafeLandingAhead &&
      forward > 0 &&
      dist > 6.5 &&
      !existingBridgeWp
    ) {
      const sprintJumpChance =
        bot.difficulty === 'sweat'
          ? 0.28
          : bot.difficulty === 'normal'
            ? 0.14
            : 0.04;
      if (Math.random() < sprintJumpChance) {
        jumpPressed = true;
      }
    }
  }

  return { forward, strafe, jumpPressed, sneakHeld, sprintHeld };
}
