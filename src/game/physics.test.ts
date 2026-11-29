import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOT_TACTICAL_ROLES,
  createBotActor,
  evaluateBotRoleDecision,
  findExistingBridgeWaypoint,
  getBaseExtensionCandidates,
  getBedDefenseCandidates,
  getRoleForgeIronThreshold,
  stepBotAI,
} from './bots';
import { generateBedwarsMap, VoxelWorld } from './maps';
import {
  applyKnockbackImpulse,
  calculateFallDamage,
  computeKnockbackVector,
  computeProjectileKnockbackVector,
  consumeSprintHit,
  PlayerPhysicsState,
  raycastVoxel,
  resolveBlockPlacementTarget,
  stepPlayerPhysics,
  stepSpectatorFlightPhysics,
  VoxelLookup,
} from './physics';
import { BlockType, SKIN_CATALOG } from './types';

function makeFlatWorld(blocks: Record<string, BlockType>): VoxelLookup {
  return {
    getBlock(x: number, y: number, z: number): BlockType {
      return blocks[`${x},${y},${z}`] ?? BlockType.AIR;
    },
  };
}

test('player stands stably on blocks and sneak prevents falling off edges', () => {
  // Single 1x1x1 platform at (0, 10, 0)
  const world = makeFlatWorld({ '0,10,0': BlockType.WOOL });
  const player: PlayerPhysicsState = {
    x: 0.5,
    y: 11,
    z: 0.5,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    pitch: 0,
    onGround: true,
    coyoteTimer: 0.09,
    fallPeakY: 11,
    isSprinting: false,
    isSneaking: false,
  };

  // Walk forward while sneaking for 1 second -> must stay above y=11 (edge-clamped!)
  for (let i = 0; i < 60; i++) {
    stepPlayerPhysics(
      player,
      {
        forward: 1,
        strafe: 0,
        jumpPressed: false,
        sprintHeld: false,
        sneakHeld: true,
      },
      world,
      1 / 60,
    );
  }
  assert.equal(player.y, 11);
  assert.equal(player.onGround, true);

  // Release sneak and walk forward -> falls off edge toward void
  for (let i = 0; i < 60; i++) {
    stepPlayerPhysics(
      player,
      {
        forward: 1,
        strafe: 0,
        jumpPressed: false,
        sprintHeld: false,
        sneakHeld: false,
      },
      world,
      1 / 60,
    );
  }
  assert.ok(player.y < 10);
});

test('fall damage and void death trigger accurately', () => {
  assert.equal(calculateFallDamage(3), 0);
  assert.equal(calculateFallDamage(8), 5);

  const world = makeFlatWorld({ '0,0,0': BlockType.STONE });
  const player: PlayerPhysicsState = {
    x: 0.5,
    y: 11,
    z: 0.5,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    pitch: 0,
    onGround: false,
    coyoteTimer: 0,
    fallPeakY: 11,
    isSprinting: false,
    isSneaking: false,
  };

  let damage = 0;
  for (let i = 0; i < 120; i++) {
    const res = stepPlayerPhysics(
      player,
      {
        forward: 0,
        strafe: 0,
        jumpPressed: false,
        sprintHeld: false,
        sneakHeld: false,
      },
      world,
      1 / 60,
    );
    if (res.landed) {
      damage = res.fallDamage;
      break;
    }
  }
  assert.equal(player.y, 1);
  assert.equal(damage, 7);
});

test('DDA voxel raycaster hits block face and normal accurately', () => {
  const world = makeFlatWorld({ '0,10,-3': BlockType.WOOL });
  const hit = raycastVoxel(world, 0.5, 10.5, 0.5, 0, 0, -1, 5);
  assert.ok(hit !== null);
  assert.equal(hit.bx, 0);
  assert.equal(hit.by, 10);
  assert.equal(hit.bz, -3);
  assert.equal(hit.nx, 0);
  assert.equal(hit.ny, 0);
  assert.equal(hit.nz, 1);
});

test('1.8.9 knockback scales with sprinting, KB stick, and block-hit reduction', () => {
  const normalKb = computeKnockbackVector({
    attackerX: 0,
    attackerZ: 0,
    victimX: 0,
    victimZ: 2,
    attackerSprinting: false,
    knockbackLevel: 0,
    victimBlocking: false,
  });
  const sprintKb = computeKnockbackVector({
    attackerX: 0,
    attackerZ: 0,
    victimX: 0,
    victimZ: 2,
    attackerSprinting: true,
    knockbackLevel: 0,
    victimBlocking: false,
  });
  const blockedKb = computeKnockbackVector({
    attackerX: 0,
    attackerZ: 0,
    victimX: 0,
    victimZ: 2,
    attackerSprinting: true,
    knockbackLevel: 0,
    victimBlocking: true,
  });
  assert.ok(sprintKb.kz > normalKb.kz);
  assert.ok(blockedKb.kz < sprintKb.kz);
});

test('1.8.9 W-tap mechanic resets sprintHitReady, slows attacker by 0.6x on hit, and boosts knockback', () => {
  // Build a long runway at y=10
  const blocks: Record<string, BlockType> = {};
  for (let z = -20; z <= 5; z++) {
    for (let x = -2; x <= 2; x++) {
      blocks[`${x},10,${z}`] = BlockType.STONE;
    }
  }
  const world = makeFlatWorld(blocks);
  const player: PlayerPhysicsState = {
    x: 0.5,
    y: 11,
    z: 0.5,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    pitch: 0,
    onGround: true,
    coyoteTimer: 0.09,
    fallPeakY: 11,
    isSprinting: false,
    isSneaking: false,
  };

  // 1. Start sprinting forward (W + Sprint) -> arms sprintHitReady = true
  for (let i = 0; i < 6; i++) {
    stepPlayerPhysics(
      player,
      {
        forward: 1,
        strafe: 0,
        jumpPressed: false,
        sprintHeld: true,
        sneakHeld: false,
      },
      world,
      1 / 60,
    );
  }
  assert.equal(player.isSprinting, true);
  assert.equal(player.sprintHitReady, true);

  // 2. First melee hit consumes sprintHitReady and slows attacker's horizontal speed by 0.6x
  const speedBeforeHit = Math.hypot(player.vx, player.vz);
  const hit1 = consumeSprintHit(player);
  const speedAfterHit = Math.hypot(player.vx, player.vz);
  assert.equal(hit1.sprintResetBonus, true);
  assert.equal(hit1.wTapHit, false);
  assert.equal(player.sprintHitReady, false);
  assert.ok(
    Math.abs(speedAfterHit - speedBeforeHit * 0.6) < 1e-6,
    `Expected 0.6x velocity slowdown on sprint hit (${speedBeforeHit} -> ${speedAfterHit})`,
  );

  // 3. Continuing to hold W without releasing keeps sprintHitReady = false -> subsequent hit has reduced knockback
  stepPlayerPhysics(
    player,
    {
      forward: 1,
      strafe: 0,
      jumpPressed: false,
      sprintHeld: true,
      sneakHeld: false,
    },
    world,
    1 / 60,
  );
  assert.equal(player.sprintHitReady, false);
  const hit2Unreset = consumeSprintHit(player);
  assert.equal(hit2Unreset.sprintResetBonus, false);

  // 4. Release W for 1 tick (W-tap release) -> opens W-tap window and clears sprint
  stepPlayerPhysics(
    player,
    {
      forward: 0,
      strafe: 0,
      jumpPressed: false,
      sprintHeld: true,
      sneakHeld: false,
    },
    world,
    1 / 60,
  );
  assert.equal(player.isSprinting, false);
  assert.ok((player.wTapWindowTimer ?? 0) > 0, 'W-tap window timer should be open after releasing W');

  // 5. Re-press W within the W-tap window -> triggers W-tap boost and re-arms sprintHitReady!
  stepPlayerPhysics(
    player,
    {
      forward: 1,
      strafe: 0,
      jumpPressed: false,
      sprintHeld: true,
      sneakHeld: false,
    },
    world,
    1 / 60,
  );
  assert.equal(player.isSprinting, true);
  assert.equal(player.sprintHitReady, true);
  assert.equal(player.lastWTapBoost, true);

  const hit3WTap = consumeSprintHit(player);
  assert.equal(hit3WTap.sprintResetBonus, true);
  assert.equal(hit3WTap.wTapHit, true);

  // Compare knockback vectors: W-tap hit > fresh sprint hit > unreset continuous-W hit
  const kbUnreset = computeKnockbackVector({
    attackerX: 0,
    attackerZ: 0,
    victimX: 0,
    victimZ: 2,
    attackerSprinting: true,
    sprintResetBonus: hit2Unreset.sprintResetBonus,
    wTapHit: hit2Unreset.wTapHit,
    knockbackLevel: 0,
    victimBlocking: false,
  });
  const kbFreshSprint = computeKnockbackVector({
    attackerX: 0,
    attackerZ: 0,
    victimX: 0,
    victimZ: 2,
    attackerSprinting: true,
    sprintResetBonus: true,
    wTapHit: false,
    knockbackLevel: 0,
    victimBlocking: false,
  });
  const kbWTap = computeKnockbackVector({
    attackerX: 0,
    attackerZ: 0,
    victimX: 0,
    victimZ: 2,
    attackerSprinting: true,
    sprintResetBonus: hit3WTap.sprintResetBonus,
    wTapHit: hit3WTap.wTapHit,
    knockbackLevel: 0,
    victimBlocking: false,
  });
  assert.ok(kbFreshSprint.kz > kbUnreset.kz, 'Fresh sprint hit should deal more KB than unreset continuous sprint');
  assert.ok(kbWTap.kz > kbFreshSprint.kz, 'Timed W-tap sprint reset should deal maximum combo KB');
});

test('1.8.9 jump physics reaches ~1.252m apex and preserves takeoff momentum without mid-air U-turns', () => {
  const blocks: Record<string, BlockType> = {};
  for (let z = -30; z <= 10; z++) {
    for (let x = -4; x <= 4; x++) {
      blocks[`${x},10,${z}`] = BlockType.STONE;
    }
  }
  const world = makeFlatWorld(blocks);
  const player: PlayerPhysicsState = {
    x: 0.5,
    y: 11,
    z: 0.5,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0, // facing -Z
    pitch: 0,
    onGround: true,
    coyoteTimer: 0.09,
    fallPeakY: 11,
    isSprinting: false,
    isSneaking: false,
  };

  // Sprint forward on ground first, then jump
  for (let i = 0; i < 6; i++) {
    stepPlayerPhysics(
      player,
      {
        forward: 1,
        strafe: 0,
        jumpPressed: i === 5,
        sprintHeld: true,
        sneakHeld: false,
      },
      world,
      1 / 60,
    );
  }
  assert.equal(player.onGround, false);
  assert.ok(player.vz < -5.5, `Sprint-jump takeoff velocity should be negative Z, got ${player.vz}`);

  // Immediately try holding S (backward) mid-air -> player must NOT reverse direction mid-air!
  let peakY = player.y;
  for (let i = 0; i < 15; i++) {
    stepPlayerPhysics(
      player,
      {
        forward: -1, // trying to reverse mid-air
        strafe: 0,
        jumpPressed: false,
        sprintHeld: false,
        sneakHeld: false,
      },
      world,
      1 / 60,
    );
    if (player.y > peakY) peakY = player.y;
  }
  const jumpHeight = peakY - 11;
  assert.ok(
    jumpHeight >= 1.18 && jumpHeight <= 1.32,
    `1.8.9 jump height should be ~1.25 blocks, got ${jumpHeight.toFixed(3)}`,
  );
  assert.ok(
    player.vz < -1.0,
    `Mid-air player must preserve forward takeoff momentum instead of reversing in air, vz=${player.vz}`,
  );
});

test('AI bots are assigned distinct tactical roles (Defender, Mid-Rusher, Builder, Bed-Breaker) and pursue role-specific objectives', () => {
  assert.deepEqual(BOT_TACTICAL_ROLES, ['Defender', 'Mid-Rusher', 'Builder', 'Bed-Breaker']);

  const mapData = generateBedwarsMap('lighthouse', 'solos');
  const world = new VoxelWorld(mapData);
  const redTeam = world.teams.get('red')!;

  const b0 = createBotActor('bot_0', 0, 'red', 'sweat', redTeam.spawnPos);
  const b1 = createBotActor('bot_1', 1, 'blue', 'sweat', redTeam.spawnPos);
  const b2 = createBotActor('bot_2', 2, 'green', 'sweat', redTeam.spawnPos);
  const b3 = createBotActor('bot_3', 3, 'yellow', 'sweat', redTeam.spawnPos);

  assert.equal(b0.role, 'Defender');
  assert.equal(b1.role, 'Mid-Rusher');
  assert.equal(b2.role, 'Builder');
  assert.equal(b3.role, 'Bed-Breaker');
  assert.notEqual(b0.brainSeed, b1.brainSeed);

  // Verify role-specific forge iron thresholds
  assert.equal(getRoleForgeIronThreshold('Mid-Rusher', 'normal', true, true), 8);
  assert.equal(getRoleForgeIronThreshold('Builder', 'normal', false, false), 12);
  assert.equal(getRoleForgeIronThreshold('Bed-Breaker', 'normal', true, true), 14);
  assert.equal(getRoleForgeIronThreshold('Defender', 'normal', false, true), 16);

  // Give all 4 role bots 32 wool in inventory and evaluate their tactical decisions under identical world state
  for (const bot of [b0, b1, b2, b3]) {
    bot.inventory[1] = { itemId: 'wool', count: 32 };
  }

  const decDefender = evaluateBotRoleDecision(b0, world, world.teams, []);
  const decMidRusher = evaluateBotRoleDecision(b1, world, world.teams, []);
  const decBuilder = evaluateBotRoleDecision(b2, world, world.teams, []);
  const decBedBreaker = evaluateBotRoleDecision(b3, world, world.teams, []);

  assert.equal(decDefender.aiState, 'BUILD_BED_DEFENSE', 'Defender must prioritize fortifying the team bed');
  assert.equal(decMidRusher.aiState, 'COLLECT_MID_EMERALDS', 'Mid-Rusher must fast-bridge to center Mid Emerald generators');
  assert.equal(decBuilder.aiState, 'EXTEND_BASE', 'Builder must expand the base courtyard and side parapet walls');
  assert.equal(decBedBreaker.aiState, 'BRIDGE', 'Bed-Breaker must immediately flank/bridge toward an enemy bed');

  const distinctStates = new Set([
    decDefender.aiState,
    decMidRusher.aiState,
    decBuilder.aiState,
    decBedBreaker.aiState,
  ]);
  assert.equal(distinctStates.size, 4, 'All 4 tactical roles must choose distinct AI states given identical world conditions');

  // Verify Defender switches to PATROL_BASE once bed defense is built, and DEFEND_BED when an intruder approaches
  b0.defenseBuilt = true;
  const decDefenderPatrol = evaluateBotRoleDecision(b0, world, world.teams, []);
  assert.equal(decDefenderPatrol.aiState, 'PATROL_BASE');

  const intruder = {
    id: 'enemy_1',
    team: 'blue' as const,
    x: redTeam.bedPos[0] + 4,
    y: redTeam.bedPos[1] + 1,
    z: redTeam.bedPos[2] + 4,
    alive: true,
  };
  const decDefenderIntercept = evaluateBotRoleDecision(b0, world, world.teams, [intruder]);
  assert.equal(decDefenderIntercept.aiState, 'DEFEND_BED', 'Defender must intercept enemies near the bed');

  // Verify Builder transitions from EXTEND_BASE -> BUILD_BED_DEFENSE -> COLLECT_DIAMONDS
  b2.baseExtended = true;
  b2.defenseBuilt = true;
  const decBuilderDia = evaluateBotRoleDecision(b2, world, world.teams, []);
  assert.equal(decBuilderDia.aiState, 'COLLECT_DIAMONDS', 'Builder must bridge to Diamond Generators after base construction');

  const defEasy = getBedDefenseCandidates(redTeam, 'easy');
  const defSweat = getBedDefenseCandidates(redTeam, 'sweat');
  assert.ok(defSweat.length > defEasy.length, 'Sweat AI builds multi-layer butterfly defense');

  const extCandidates = getBaseExtensionCandidates(redTeam);
  assert.ok(extCandidates.length >= 16, 'AI bots generate base platform extensions and side parapets');

  // Step Defender bot (b0) from forge -> shop -> bed defense placement
  b0.defenseBuilt = false;
  b0.inventory[1] = { itemId: null, count: 0 };
  b0.aiState = 'WAIT_AT_GEN';
  b0.bag.iron = 24;

  let placedBlocks = 0;
  let visitedShop = false;
  for (let i = 0; i < 360; i++) {
    stepBotAI(b0, 1 / 30, world, world.teams, [], {
      onPlaceBlock: (x, y, z, block, color) => {
        world.setBlock(x, y, z, block, true, color);
        placedBlocks += 1;
      },
      onBreakBlock: () => {},
      onMeleeHitTarget: () => {},
      onVoidDeath: () => {},
    });
    if ((b0.aiState as string) === 'VISIT_SHOP') visitedShop = true;
  }
  assert.equal(visitedShop, true, 'Bot must visit Shop NPC');
  assert.ok(placedBlocks >= 6, `Defender bot should place bed defense blocks, placed ${placedBlocks}`);
});

test('resolveBlockPlacementTarget supports speed-bridging and prevents double-placement on top face', () => {
  // Single support block at (0, 10, 0) and newly placed bridge block at (0, 10, -1)
  const world = makeFlatWorld({
    '0,10,0': BlockType.WOOL,
    '0,10,-1': BlockType.WOOL,
  });

  // Player overhanging the -Z edge of (0, 10, 0) while speed-bridging backward
  const player: PlayerPhysicsState = {
    x: 0.5,
    y: 11,
    z: 0.04,
    vx: 0,
    vy: 0,
    vz: -2.0,
    yaw: Math.PI, // facing +Z
    pitch: -1.15,
    onGround: true,
    coyoteTimer: 0.09,
    fallPeakY: 11,
    isSprinting: false,
    isSneaking: true,
  };

  const eyeX = player.x;
  const eyeY = player.y + 1.54;
  const eyeZ = player.z;

  // Aim at the top center of the newly placed block (0, 10, -1) at (0.5, 11.0, -0.5)
  // Previously this would stack a second block at (0, 11, -1) in front of the player!
  // Now resolveBlockPlacementTarget prevents top-face stacking at foot level while speed-bridging.
  const dxTop = 0;
  const dyTop = 11.0 - eyeY;
  const dzTop = -0.5 - eyeZ;
  const lenTop = Math.hypot(dxTop, dyTop, dzTop);

  const antiDoubleTarget = resolveBlockPlacementTarget(
    world,
    player,
    eyeX,
    eyeY,
    eyeZ,
    dxTop / lenTop,
    dyTop / lenTop,
    dzTop / lenTop,
    4.8,
  );
  if (antiDoubleTarget) {
    assert.notEqual(
      antiDoubleTarget.py,
      11,
      'Speed-bridging must never double-place a block at py=11 on top of the bridge',
    );
  }
});

test('mid-air movement allows W forward propulsion while A, D, and S have zero effect in mid-air', () => {
  const world = makeFlatWorld({ '0,0,0': BlockType.STONE });

  // 1. Holding A, D, or S while airborne from rest must produce ZERO horizontal velocity
  for (const [label, forward, strafe] of [
    ['A (left)', 0, -1],
    ['D (right)', 0, 1],
    ['S (backward)', -1, 0],
  ] as const) {
    const airPlayer: PlayerPhysicsState = {
      x: 0.5,
      y: 25,
      z: 0.5,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: 0,
      pitch: 0,
      onGround: false,
      coyoteTimer: 0,
      fallPeakY: 25,
      isSprinting: false,
      isSneaking: false,
    };
    stepPlayerPhysics(
      airPlayer,
      {
        forward,
        strafe,
        jumpPressed: false,
        sprintHeld: false,
        sneakHeld: false,
      },
      world,
      1 / 60,
    );
    assert.equal(
      airPlayer.vx,
      0,
      `Key ${label} must not accelerate X in mid-air`,
    );
    assert.equal(
      airPlayer.vz,
      0,
      `Key ${label} must not accelerate Z in mid-air`,
    );
  }

  // 2. Holding W (forward: 1) while airborne MUST propel the player forward along -Z
  const forwardAirPlayer: PlayerPhysicsState = {
    x: 0.5,
    y: 25,
    z: 0.5,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0, // facing -Z
    pitch: 0,
    onGround: false,
    coyoteTimer: 0,
    fallPeakY: 25,
    isSprinting: false,
    isSneaking: false,
  };
  for (let i = 0; i < 10; i++) {
    stepPlayerPhysics(
      forwardAirPlayer,
      {
        forward: 1,
        strafe: 0,
        jumpPressed: false,
        sprintHeld: true,
        sneakHeld: false,
      },
      world,
      1 / 60,
    );
  }
  assert.ok(
    forwardAirPlayer.vz < -2.5,
    `Holding W in mid-air must propel player forward along -Z, got vz=${forwardAirPlayer.vz}`,
  );
  assert.ok(forwardAirPlayer.z < 0.25, 'Player Z should advance forward in mid-air when holding W');
});

test('AI bot brain findExistingBridgeWaypoint reuses already-built bridges instead of building parallel bridges', () => {
  // Island at z=0..2, existing wool bridge built at x=2, z=-1..-6 leading toward target at (0, 11, -15)
  const blocks: Record<string, BlockType> = {};
  for (let x = -3; x <= 3; x++) {
    for (let z = 0; z <= 2; z++) {
      blocks[`${x},10,${z}`] = BlockType.STONE;
      blocks[`${x},9,${z}`] = BlockType.DIRT;
    }
  }
  for (let z = -1; z >= -6; z--) {
    blocks[`2,10,${z}`] = BlockType.WOOL;
  }
  const world = makeFlatWorld(blocks);

  // Bot at (0.5, 11, 0.5) aiming toward (0.5, 11, -15) where x=0 has void at z=-1, but x=2 has an existing bridge!
  const wp = findExistingBridgeWaypoint(world, 0.5, 11, 0.5, 0.5, -15);
  assert.ok(wp !== null, 'Bot brain must detect existing laterally offset bridge');
  assert.equal(wp[0], 2.5, 'Waypoint X should steer onto the existing bridge at x=2.5');
  assert.ok(wp[1] < 0.5, 'Waypoint Z should advance along the existing bridge toward target');
});

test('SKIN_CATALOG includes Classic Steve plus 5 distinct Minecraft PvP skins', () => {
  assert.ok(SKIN_CATALOG.length >= 6);
  assert.equal(SKIN_CATALOG[0].id, 'steve');
  assert.equal(SKIN_CATALOG[0].name, 'Classic Steve');
  const ids = new Set(SKIN_CATALOG.map((s) => s.id));
  assert.ok(ids.has('steve'));
  assert.ok(ids.has('alex'));
  assert.ok(ids.has('techno'));
  assert.ok(ids.has('sweat_hoodie'));
  assert.ok(ids.has('diamond_knight'));
  assert.ok(ids.has('enderman'));
});

test('stepSpectatorFlightPhysics flies freely through the map with WASD, Space ascend, Shift descend, and Sprint boost', () => {
  const spectator: PlayerPhysicsState = {
    x: 0,
    y: 20,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0, // facing -Z
    pitch: 0,
    onGround: false,
    coyoteTimer: 0,
    fallPeakY: 20,
    isSprinting: false,
    isSneaking: false,
  };

  // Fly forward (-Z) + ascend (+Y) for 0.5s
  for (let i = 0; i < 30; i++) {
    stepSpectatorFlightPhysics(
      spectator,
      {
        forward: 1,
        strafe: 0,
        ascend: true,
        descend: false,
        boost: false,
      },
      1 / 60,
    );
  }
  const normalDistanceZ = -spectator.z;
  assert.ok(normalDistanceZ > 4.5, `Spectator should fly forward along -Z, z=${spectator.z}`);
  assert.ok(spectator.y > 24.5, `Spectator should ascend with Space, y=${spectator.y}`);

  // Test Sprint boost flies faster than normal speed, and Shift descends
  const boosted: PlayerPhysicsState = {
    ...spectator,
    x: 0,
    y: 20,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
  };
  for (let i = 0; i < 30; i++) {
    stepSpectatorFlightPhysics(
      boosted,
      {
        forward: 1,
        strafe: 0,
        ascend: false,
        descend: true,
        boost: true,
      },
      1 / 60,
    );
  }
  const boostedDistanceZ = -boosted.z;
  assert.ok(boostedDistanceZ > normalDistanceZ * 1.5, 'Sprint-flying should move significantly faster than normal flight');
  assert.ok(boosted.y < 15.5, `Spectator should descend with Shift, y=${boosted.y}`);
});

test('1.8.9 velocity-based knockback pushes players and bots based on sword and projectile direction even while holding W', () => {
  // 1. Attacker look yaw & velocity steer sword knockback direction, and victim's existing velocity is halved
  const kbAngledLeft = computeKnockbackVector({
    attackerX: 0,
    attackerZ: 0,
    victimX: 0,
    victimZ: -2,
    attackerYaw: 0.65, // aiming diagonally toward -X, -Z
    attackerVx: -3.2,
    attackerVz: -4.5,
    victimVx: 2.0,
    victimVy: 0,
    victimVz: 4.0, // victim was running toward attacker (+Z)
    victimOnGround: true,
    attackerSprinting: true,
    sprintResetBonus: true,
    wTapHit: true,
    knockbackLevel: 0,
    victimBlocking: false,
  });
  assert.ok(kbAngledLeft.kx < -1.5, `Angled attacker yaw & velocity should push victim toward -X, got kx=${kbAngledLeft.kx}`);
  assert.ok(kbAngledLeft.kz < -4.5, `Sword hit must overcome incoming +Z velocity and push victim backward along -Z, got kz=${kbAngledLeft.kz}`);
  assert.ok(kbAngledLeft.ky >= 4.5, `Ground sword hit should apply 1.8.9 vertical lift, got ky=${kbAngledLeft.ky}`);

  // 2. Projectile knockback pushes target along the projectile's flight velocity vector and scales with Punch level
  const arrowKbNormal = computeProjectileKnockbackVector({
    projectileVx: 18,
    projectileVy: -2,
    projectileVz: -12,
    punchLevel: 0,
    victimVx: -4.0,
    victimVz: 2.0,
    victimOnGround: true,
  });
  const arrowKbPunch = computeProjectileKnockbackVector({
    projectileVx: 18,
    projectileVy: -2,
    projectileVz: -12,
    punchLevel: 1,
    victimVx: -4.0,
    victimVz: 2.0,
    victimOnGround: true,
  });
  assert.ok(arrowKbNormal.kx > 3.5, `Arrow moving +X should push target toward +X, got kx=${arrowKbNormal.kx}`);
  assert.ok(arrowKbNormal.kz < -2.0, `Arrow moving -Z should push target toward -Z, got kz=${arrowKbNormal.kz}`);
  assert.ok(arrowKbPunch.kx > arrowKbNormal.kx, 'Punch enchantment must increase horizontal projectile knockback');

  // 3. applyKnockbackImpulse detaches onGround and preserves knockback arc across physics ticks even if victim holds W
  const blocks: Record<string, BlockType> = {};
  for (let x = -15; x <= 15; x++) {
    for (let z = -15; z <= 15; z++) {
      blocks[`${x},10,${z}`] = BlockType.STONE;
    }
  }
  const world = makeFlatWorld(blocks);
  const victim: PlayerPhysicsState = {
    x: 0.5,
    y: 11,
    z: 0.5,
    vx: 0,
    vy: 0,
    vz: 4.5, // charging toward attacker at +Z
    yaw: Math.PI, // facing +Z
    pitch: 0,
    onGround: true,
    coyoteTimer: 0.09,
    fallPeakY: 11,
    isSprinting: true,
    isSneaking: false,
  };

  applyKnockbackImpulse(victim, kbAngledLeft, 0.34);
  assert.equal(victim.onGround, false, 'applyKnockbackImpulse must detach victim from ground');
  assert.ok((victim.knockbackTimer ?? 0) >= 0.3, 'knockbackTimer must be armed');

  for (let i = 0; i < 15; i++) {
    stepPlayerPhysics(
      victim,
      {
        forward: 1, // victim still holding W toward +Z!
        strafe: 0,
        jumpPressed: false,
        sprintHeld: true,
        sneakHeld: false,
      },
      world,
      1 / 60,
    );
  }
  assert.ok(victim.z < -0.6, `Victim must be physically pushed back along -Z despite holding W, z=${victim.z}`);
  assert.ok(victim.x < 0.1, `Victim must be pushed laterally along -X from angled hit, x=${victim.x}`);
});



