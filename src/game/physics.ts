import { BlockType } from './types';

export interface VoxelLookup {
  getBlock(x: number, y: number, z: number): BlockType;
}

export interface PlayerPhysicsState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  onGround: boolean;
  coyoteTimer: number;
  fallPeakY: number;
  isSprinting: boolean;
  isSneaking: boolean;
  sprintHitReady?: boolean;
  wTapWindowTimer?: number;
  lastWTapBoost?: boolean;
  knockbackTimer?: number;
}

export const PLAYER_HALF_WIDTH = 0.3; // 0.6m total width (MC 1.8.9 exact)
export const PLAYER_HEIGHT = 1.8; // 1.8m height (MC 1.8.9 exact)
export const PLAYER_EYE_HEIGHT = 1.62; // Standing eye height (MC 1.8.9 exact)
export const PLAYER_SNEAK_EYE_HEIGHT = 1.54; // 1.8.9 sneak eye height (1.62 - 0.08)

// Minecraft 1.8.9 exact combat & reach constants
export const MELEE_REACH = 3.0; // Survival attack reach from eye position
export const BLOCK_REACH = 4.5; // Survival block placement/mining reach
export const MELEE_HITBOX_EXPANSION = 0.1; // 1.8.9 getCollisionBorderSize() = 0.1F

export const GRAVITY = 27.6; // Exact 1.8.9 0.08 b/t^2 * 0.98 vertical drag -> 1.252m jump peak & 0.60s hang time
export const JUMP_VELOCITY = 8.48; // Exact 1.8.9 0.42 blocks/tick initial impulse -> 1.2522m peak jump height
export const WALK_SPEED = 4.317; // 1.8.9 walking speed (m/s)
export const SPRINT_SPEED = 5.612; // 1.8.9 sprinting speed (+30% modifier)
export const SNEAK_SPEED = 1.295; // 1.8.9 sneaking speed (0.3x walk)

export function isPlantBlock(block: BlockType): boolean {
  return (
    block === BlockType.POPPY ||
    block === BlockType.DANDELION ||
    block === BlockType.TALL_GRASS
  );
}

export function isSolidBlock(block: BlockType): boolean {
  return block !== BlockType.AIR && !isPlantBlock(block);
}

export function isClimbableBlock(block: BlockType): boolean {
  return block === BlockType.LADDER;
}

export function aabbIntersectsSolid(
  world: VoxelLookup,
  x: number,
  y: number,
  z: number,
  halfWidth = PLAYER_HALF_WIDTH,
  height = PLAYER_HEIGHT,
): boolean {
  const minX = Math.floor(x - halfWidth);
  const maxX = Math.floor(x + halfWidth - 1e-6);
  const minY = Math.floor(y);
  const maxY = Math.floor(y + height - 1e-6);
  const minZ = Math.floor(z - halfWidth);
  const maxZ = Math.floor(z + halfWidth - 1e-6);

  for (let bx = minX; bx <= maxX; bx++) {
    for (let by = minY; by <= maxY; by++) {
      for (let bz = minZ; bz <= maxZ; bz++) {
        const b = world.getBlock(bx, by, bz);
        if (isSolidBlock(b) && b !== BlockType.LADDER) {
          return true;
        }
      }
    }
  }
  return false;
}

export function isStandingOnLadder(
  world: VoxelLookup,
  x: number,
  y: number,
  z: number,
): boolean {
  const bx = Math.floor(x);
  const bz = Math.floor(z);
  const by0 = Math.floor(y + 0.1);
  const by1 = Math.floor(y + 1.0);
  return (
    isClimbableBlock(world.getBlock(bx, by0, bz)) ||
    isClimbableBlock(world.getBlock(bx, by1, bz))
  );
}

export function calculateFallDamage(fallDistance: number): number {
  if (fallDistance <= 3.3) return 0;
  return Math.max(0, Math.floor(fallDistance - 3));
}

export interface MoveInput {
  forward: number; // -1..1
  strafe: number; // -1..1
  jumpPressed: boolean;
  sprintHeld: boolean;
  sneakHeld: boolean;
  speedMultiplier?: number;
  jumpMultiplier?: number;
}

export interface MoveResult {
  fallDamage: number;
  voidDeath: boolean;
  landed: boolean;
  jumped: boolean;
}

/**
 * Pure Minecraft 1.8.9 AABB swept movement with:
 * - Authentic 1.8.9 W-Tap (Sprint-Reset) detection: releasing W (`forward <= 0.1`) opens a
 *   0.45s W-tap window and resets `sprintHitReady = true` when W is pressed again, restoring
 *   full first-hit sprint knockback and snappy re-acceleration!
 * - True 1.8.9 Airborne Momentum (`0.91` per-tick air drag + `jumpMovementFactor` air acceleration)
 *   so sprint-jump horizontal takeoff boost (`+0.2F` blocks/tick) is preserved through the jump arc
 *   instead of being damped back down to ground sprint speed!
 * - 1.8.9 incremental Sneak Edge-Clamping (allowing player center to overhang the block
 *   edge by up to 0.25m so the side face of the block underneath is visible for speed-bridging)
 * - Coyote-time jump window (0.09s)
 * - Ladder climbing (0.15 blocks/tick ascend, shift-hold at 0, capped descend)
 * - Fall damage & void death (Y < 0)
 */
export function stepPlayerPhysics(
  state: PlayerPhysicsState,
  input: MoveInput,
  world: VoxelLookup,
  rawDt: number,
): MoveResult {
  const dt = Math.min(rawDt, 0.05);
  const wasOnGround = state.onGround;
  const wasSprinting = state.isSprinting;
  let fallDamage = 0;
  let landed = false;
  let jumped = false;

  if (state.wTapWindowTimer !== undefined && state.wTapWindowTimer > 0) {
    state.wTapWindowTimer = Math.max(0, state.wTapWindowTimer - dt);
  }
  if (state.knockbackTimer !== undefined && state.knockbackTimer > 0) {
    state.knockbackTimer = Math.max(0, state.knockbackTimer - dt);
  }

  state.isSneaking = input.sneakHeld;
  const movingForward = input.forward > 0.1;

  if (!movingForward || state.isSneaking) {
    if (wasSprinting) {
      // Player released W while sprinting -> open 1.8.9 W-tap window (0.45s)
      state.wTapWindowTimer = 0.45;
    }
    state.isSprinting = false;
    state.sprintHitReady = false;
  } else if (input.sprintHeld || wasSprinting) {
    state.isSprinting = true;
    if (!wasSprinting) {
      // Fresh sprint burst started -> arm 1.8.9 first-hit sprint knockback!
      state.sprintHitReady = true;
      if ((state.wTapWindowTimer ?? 0) > 0) {
        state.lastWTapBoost = true;
        state.wTapWindowTimer = 0;
      }
    } else if (state.sprintHitReady === undefined) {
      state.sprintHitReady = true;
    }
  } else {
    state.isSprinting = false;
    state.sprintHitReady = false;
  }

  const speedMult = input.speedMultiplier ?? 1;
  const baseSpeed = state.isSneaking
    ? SNEAK_SPEED
    : state.isSprinting
      ? SPRINT_SPEED
      : WALK_SPEED;
  const moveSpeed = baseSpeed * speedMult;

  // Horizontal direction from yaw (yaw = 0 looks toward -Z)
  const sinY = Math.sin(state.yaw);
  const cosY = Math.cos(state.yaw);
  let wishX = -sinY * input.forward + cosY * input.strafe;
  let wishZ = -cosY * input.forward - sinY * input.strafe;
  const wishLen = Math.hypot(wishX, wishZ);
  if (wishLen > 1e-5) {
    wishX /= wishLen;
    wishZ /= wishLen;
  }

  // Coyote time
  if (state.onGround) {
    state.coyoteTimer = 0.09;
  } else {
    state.coyoteTimer = Math.max(0, state.coyoteTimer - dt);
  }

  // Ground movement vs Mid-Air W-only movement (W works in mid-air; A, D, and S do NOT work in mid-air)
  if (state.onGround) {
    const wTapAccelBonus = state.lastWTapBoost ? 6.5 : 0;
    const accel = 19.5 + wTapAccelBonus;
    const targetVx = wishX * moveSpeed;
    const targetVz = wishZ * moveSpeed;
    const blend = 1 - Math.exp(-accel * dt);
    state.vx += (targetVx - state.vx) * blend;
    state.vz += (targetVz - state.vz) * blend;
  } else {
    // Mid-Air Physics: W (input.forward > 0) propels/steers forward in mid-air; A, D, and S do not work in mid-air!
    // During active 1.8.9 knockback impulse (knockbackTimer > 0), preserve knockback velocity with 0.91 air drag
    // and light jumpMovementFactor air control so sword & projectile hits push targets back cleanly.
    const airForward = Math.max(0, input.forward);
    const ticks = dt * 20;
    const airDrag = Math.pow(0.91, ticks);

    if ((state.knockbackTimer ?? 0) > 0) {
      state.vx *= airDrag;
      state.vz *= airDrag;
      if (airForward > 0.01) {
        const airWishX = -sinY * airForward;
        const airWishZ = -cosY * airForward;
        const kbAirSteer = 2.2 * dt;
        state.vx += airWishX * moveSpeed * kbAirSteer;
        state.vz += airWishZ * moveSpeed * kbAirSteer;
      }
    } else if (airForward > 0.01) {
      const airWishX = -sinY * airForward;
      const airWishZ = -cosY * airForward;
      const airAccel = 12.5;
      const blend = 1 - Math.exp(-airAccel * dt);
      state.vx += (airWishX * moveSpeed - state.vx) * blend;
      state.vz += (airWishZ * moveSpeed - state.vz) * blend;
    } else {
      state.vx *= airDrag;
      state.vz *= airDrag;
    }
  }

  const onLadder = isStandingOnLadder(world, state.x, state.y, state.z);
  if (onLadder) {
    state.fallPeakY = state.y;
    if (input.jumpPressed || input.forward > 0.1) {
      state.vy = 3.2;
    } else if (input.sneakHeld) {
      state.vy = 0;
    } else {
      state.vy = Math.max(-2.5, state.vy - GRAVITY * 0.4 * dt);
    }
  } else {
    // Jump (1.8.9 EntityLivingBase.jump(): 0.42 blocks/tick Y + 0.2F horizontal sprint impulse)
    if (input.jumpPressed && state.coyoteTimer > 0) {
      state.vy = JUMP_VELOCITY * (input.jumpMultiplier ?? 1);
      if (state.isSprinting && wishLen > 0.1) {
        // 1.8.9 sprint-jump takeoff boost along movement heading
        state.vx += wishX * 2.45 * speedMult;
        state.vz += wishZ * 2.45 * speedMult;
        const horizSpeed = Math.hypot(state.vx, state.vz);
        const maxTakeoff = 7.75 * speedMult;
        if (horizSpeed > maxTakeoff) {
          state.vx = (state.vx / horizSpeed) * maxTakeoff;
          state.vz = (state.vz / horizSpeed) * maxTakeoff;
        }
      }
      state.onGround = false;
      state.coyoteTimer = 0;
      state.fallPeakY = state.y;
      jumped = true;
    }
    state.vy -= GRAVITY * dt;
    if (state.vy < -45) state.vy = -45;
  }

  // 1.8.9 Sneak Edge-Clamping (step back in ±0.025m increments if AABB has no block support at y - 0.15)
  let dx = state.vx * dt;
  let dz = state.vz * dt;

  if (state.isSneaking && wasOnGround) {
    const step = 0.025;
    while (
      Math.abs(dx) > 1e-5 &&
      !aabbIntersectsSolid(world, state.x + dx, state.y - 0.15, state.z)
    ) {
      if (Math.abs(dx) <= step) {
        dx = 0;
      } else {
        dx += dx > 0 ? -step : step;
      }
      state.vx = 0;
    }
    while (
      Math.abs(dz) > 1e-5 &&
      !aabbIntersectsSolid(world, state.x, state.y - 0.15, state.z + dz)
    ) {
      if (Math.abs(dz) <= step) {
        dz = 0;
      } else {
        dz += dz > 0 ? -step : step;
      }
      state.vz = 0;
    }
    while (
      Math.abs(dx) > 1e-5 &&
      Math.abs(dz) > 1e-5 &&
      !aabbIntersectsSolid(world, state.x + dx, state.y - 0.15, state.z + dz)
    ) {
      if (Math.abs(dx) <= step) dx = 0;
      else dx += dx > 0 ? -step : step;
      if (Math.abs(dz) <= step) dz = 0;
      else dz += dz > 0 ? -step : step;
      state.vx = 0;
      state.vz = 0;
    }
  }

  // X axis collision
  if (Math.abs(dx) > 1e-6) {
    const nextX = state.x + dx;
    if (!aabbIntersectsSolid(world, nextX, state.y, state.z)) {
      state.x = nextX;
    } else {
      // Sprint cancels on horizontal wall collision in 1.8.9
      state.vx = 0;
      state.isSprinting = false;
    }
  }

  // Z axis collision
  if (Math.abs(dz) > 1e-6) {
    const nextZ = state.z + dz;
    if (!aabbIntersectsSolid(world, state.x, state.y, nextZ)) {
      state.z = nextZ;
    } else {
      state.vz = 0;
      state.isSprinting = false;
    }
  }

  // Y axis collision
  const dy = state.vy * dt;
  const nextY = state.y + dy;
  if (!aabbIntersectsSolid(world, state.x, nextY, state.z)) {
    state.y = nextY;
    state.onGround = false;
    if (state.y > state.fallPeakY) {
      state.fallPeakY = state.y;
    }
  } else {
    if (state.vy < 0) {
      const feetBlockY = Math.floor(nextY);
      state.y = feetBlockY + 1;
      if (!wasOnGround) {
        landed = true;
        const dist = state.fallPeakY - state.y;
        fallDamage = calculateFallDamage(dist);
      }
      state.onGround = true;
      state.fallPeakY = state.y;
    } else {
      state.y = Math.floor(nextY + PLAYER_HEIGHT) - PLAYER_HEIGHT - 1e-4;
    }
    state.vy = 0;
  }

  return {
    fallDamage,
    voidDeath: state.y < 0,
    landed,
    jumped,
  };
}

export interface VoxelHit {
  bx: number;
  by: number;
  bz: number;
  nx: number;
  ny: number;
  nz: number;
  distance: number;
  block: BlockType;
}

/**
 * Exact 3D DDA voxel traversal (Amanatides & Woo) for crisp Minecraft raycasting.
 */
export function raycastVoxel(
  world: VoxelLookup,
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDistance = BLOCK_REACH,
): VoxelHit | null {
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-7) return null;
  dx /= len;
  dy /= len;
  dz /= len;

  let bx = Math.floor(ox);
  let by = Math.floor(oy);
  let bz = Math.floor(oz);

  const stepX = dx > 0 ? 1 : -1;
  const stepY = dy > 0 ? 1 : -1;
  const stepZ = dz > 0 ? 1 : -1;

  const tDeltaX = Math.abs(dx) < 1e-8 ? 1e8 : Math.abs(1 / dx);
  const tDeltaY = Math.abs(dy) < 1e-8 ? 1e8 : Math.abs(1 / dy);
  const tDeltaZ = Math.abs(dz) < 1e-8 ? 1e8 : Math.abs(1 / dz);

  let tMaxX =
    Math.abs(dx) < 1e-8
      ? 1e8
      : ((dx > 0 ? bx + 1 - ox : ox - bx) * tDeltaX);
  let tMaxY =
    Math.abs(dy) < 1e-8
      ? 1e8
      : ((dy > 0 ? by + 1 - oy : oy - by) * tDeltaY);
  let tMaxZ =
    Math.abs(dz) < 1e-8
      ? 1e8
      : ((dz > 0 ? bz + 1 - oz : oz - bz) * tDeltaZ);

  let nx = 0;
  let ny = 0;
  let nz = 0;
  let dist = 0;

  for (let i = 0; i < 64; i++) {
    const block = world.getBlock(bx, by, bz);
    if (block !== BlockType.AIR && !isPlantBlock(block) && i > 0) {
      return { bx, by, bz, nx, ny, nz, distance: dist, block };
    }
    if (tMaxX < tMaxY && tMaxX < tMaxZ) {
      dist = tMaxX;
      if (dist > maxDistance) break;
      bx += stepX;
      tMaxX += tDeltaX;
      nx = -stepX;
      ny = 0;
      nz = 0;
    } else if (tMaxY < tMaxZ) {
      dist = tMaxY;
      if (dist > maxDistance) break;
      by += stepY;
      tMaxY += tDeltaY;
      nx = 0;
      ny = -stepY;
      nz = 0;
    } else {
      dist = tMaxZ;
      if (dist > maxDistance) break;
      bz += stepZ;
      tMaxZ += tDeltaZ;
      nx = 0;
      ny = 0;
      nz = -stepZ;
    }
  }
  return null;
}

/**
 * Exact Minecraft 1.8.9 `EntityPlayer.attackTargetEntityWithCurrentItem()` sprint-hit consumption:
 * - Only the first melee hit of a fresh sprint burst (`sprintHitReady !== false`) deals full sprint knockback.
 * - Landing a sprint hit multiplies the attacker's horizontal velocity (`vx, vz`) by `0.6` (keeping optimal 2.8m combo spacing)
 *   and consumes `sprintHitReady = false` until the player W-taps (releases & re-presses W) or block-hits!
 */
export function consumeSprintHit(state: PlayerPhysicsState): {
  sprintResetBonus: boolean;
  wTapHit: boolean;
} {
  if (!state.isSprinting) {
    return { sprintResetBonus: false, wTapHit: false };
  }
  const sprintResetBonus = state.sprintHitReady !== false;
  const wTapHit = Boolean(state.lastWTapBoost && sprintResetBonus);
  if (sprintResetBonus) {
    // 1.8.9 attacker self-slowdown on sprint hit: motionX *= 0.6D; motionZ *= 0.6D;
    state.vx *= 0.6;
    state.vz *= 0.6;
  }
  state.sprintHitReady = false;
  state.lastWTapBoost = false;
  return { sprintResetBonus, wTapHit };
}

export interface KnockbackParams {
  attackerX: number;
  attackerZ: number;
  victimX: number;
  victimZ: number;
  attackerYaw?: number;
  attackerVx?: number;
  attackerVz?: number;
  victimVx?: number;
  victimVy?: number;
  victimVz?: number;
  victimOnGround?: boolean;
  attackerSprinting: boolean;
  sprintResetBonus?: boolean;
  wTapHit?: boolean;
  knockbackLevel: number;
  victimBlocking: boolean;
}

/**
 * Authentic Minecraft 1.8.9 Velocity-Based Melee Knockback (`EntityLivingBase.knockBack` + `attackTargetEntityWithCurrentItem`):
 * 1. Blends the radial position vector `(victim - attacker)` with the attacker's look yaw `(-sin(yaw), -cos(yaw))`
 *    and movement velocity `(attackerVx, attackerVz)` so aiming and sprinting direction steer the knockback arc.
 * 2. Halves the victim's existing velocity (`motionX /= 2.0D; motionZ /= 2.0D; motionY /= 2.0D;`) before adding
 *    the directional knockback impulse.
 * 3. Scales horizontal & vertical knockback with 1.8.9 W-tap / sprint-reset, Knockback enchantment, and sword block-hit reduction.
 */
export function computeKnockbackVector(params: KnockbackParams): {
  kx: number;
  ky: number;
  kz: number;
} {
  let radialDx = params.victimX - params.attackerX;
  let radialDz = params.victimZ - params.attackerZ;
  const radialDist = Math.hypot(radialDx, radialDz);
  if (radialDist > 1e-6) {
    radialDx /= radialDist;
    radialDz /= radialDist;
  } else if (params.attackerYaw !== undefined) {
    radialDx = -Math.sin(params.attackerYaw);
    radialDz = -Math.cos(params.attackerYaw);
  } else {
    radialDx = 0;
    radialDz = 1;
  }

  let dirX = radialDx;
  let dirZ = radialDz;

  // In 1.8.9, sprinting and Knockback enchantment apply directional push along the attacker's facing yaw
  if (params.attackerYaw !== undefined) {
    const lookDx = -Math.sin(params.attackerYaw);
    const lookDz = -Math.cos(params.attackerYaw);
    const yawWeight =
      params.attackerSprinting || params.knockbackLevel > 0 ? 0.45 : 0.3;
    dirX = dirX * (1 - yawWeight) + lookDx * yawWeight;
    dirZ = dirZ * (1 - yawWeight) + lookDz * yawWeight;
  }

  // Factor in attacker's current horizontal velocity direction & momentum
  let attackerSpeedBonus = 1.0;
  if (params.attackerVx !== undefined || params.attackerVz !== undefined) {
    const avx = params.attackerVx ?? 0;
    const avz = params.attackerVz ?? 0;
    const atkSpeed = Math.hypot(avx, avz);
    if (atkSpeed > 0.25) {
      dirX += (avx / atkSpeed) * 0.22;
      dirZ += (avz / atkSpeed) * 0.22;
      attackerSpeedBonus = 1 + Math.min(0.18, atkSpeed * 0.025);
    }
  }

  const dirLen = Math.hypot(dirX, dirZ) || 1;
  dirX /= dirLen;
  dirZ /= dirLen;

  // 1.8.9 W-tap / sprint-reset: first hit of a fresh sprint burst deals maximum KB (1.62x on W-tap, 1.52x on fresh sprint, vs 1.15x if holding W without resetting)
  const sprintBonus = params.attackerSprinting
    ? params.sprintResetBonus !== false
      ? params.wTapHit
        ? 1.62
        : 1.52
      : 1.15
    : 1.0;
  const kbLevelMult = 1 + params.knockbackLevel * 0.9;
  const blockReduction = params.victimBlocking ? 0.5 : 1.0;

  const horizontal =
    6.2 * sprintBonus * kbLevelMult * blockReduction * attackerSpeedBonus;
  const baseVertical =
    (params.attackerSprinting && params.sprintResetBonus !== false ? 4.85 : 4.5) *
    (params.victimBlocking ? 0.65 : 1.0);

  // 1.8.9 EntityLivingBase.knockBack velocity halving (motionX /= 2.0D; motionZ /= 2.0D; motionY /= 2.0D;)
  const retainedVx = (params.victimVx ?? 0) * 0.5;
  const retainedVz = (params.victimVz ?? 0) * 0.5;
  const retainedVy = (params.victimVy ?? 0) * 0.5;

  const ky =
    params.victimOnGround === false
      ? Math.min(baseVertical * 0.92, Math.max(2.8, retainedVy + baseVertical * 0.68))
      : Math.min(baseVertical * 1.08, Math.max(baseVertical, retainedVy + baseVertical));

  return {
    kx: retainedVx + dirX * horizontal,
    ky,
    kz: retainedVz + dirZ * horizontal,
  };
}

export interface ProjectileKnockbackParams {
  projectileVx: number;
  projectileVy?: number;
  projectileVz: number;
  punchLevel?: number;
  baseStrength?: number;
  verticalLift?: number;
  victimVx?: number;
  victimVy?: number;
  victimVz?: number;
  victimOnGround?: boolean;
  victimBlocking?: boolean;
}

/**
 * Authentic Minecraft 1.8.9 Velocity-Based Projectile Knockback (`EntityArrow.onUpdate` / Snowball / Fireball):
 * Pushes the victim along the projectile's horizontal flight velocity vector `(projectileVx, projectileVz)`
 * while halving the victim's existing velocity (`0.5x`) and scaling by projectile speed and Punch level.
 */
export function computeProjectileKnockbackVector(
  params: ProjectileKnockbackParams,
): { kx: number; ky: number; kz: number } {
  const horizSpeed = Math.hypot(params.projectileVx, params.projectileVz);
  const dirX = horizSpeed > 1e-5 ? params.projectileVx / horizSpeed : 0;
  const dirZ = horizSpeed > 1e-5 ? params.projectileVz / horizSpeed : 1;

  const speedScale = Math.min(1.35, Math.max(0.8, horizSpeed / 22.0));
  const baseStrength = params.baseStrength ?? 6.8;
  const punchBonus = (params.punchLevel ?? 0) * 5.8;
  const blockReduction = params.victimBlocking ? 0.55 : 1.0;

  const horizontal = (baseStrength * speedScale + punchBonus) * blockReduction;
  const baseLift = (params.verticalLift ?? 4.35) * (params.victimBlocking ? 0.7 : 1.0);

  const retainedVx = (params.victimVx ?? 0) * 0.5;
  const retainedVz = (params.victimVz ?? 0) * 0.5;
  const retainedVy = (params.victimVy ?? 0) * 0.5;

  const ky =
    params.victimOnGround === false
      ? Math.min(baseLift * 0.92, Math.max(2.6, retainedVy + baseLift * 0.65))
      : Math.min(baseLift * 1.08, Math.max(baseLift, retainedVy + baseLift));

  return {
    kx: retainedVx + dirX * horizontal,
    ky,
    kz: retainedVz + dirZ * horizontal,
  };
}

/**
 * Applies a computed 1.8.9 knockback velocity vector to a player or bot physics state,
 * immediately detaching `onGround` and arming `knockbackTimer` so ground friction
 * or mid-air W-holding does not cancel the knockback arc on the next frame.
 */
export function applyKnockbackImpulse(
  state: PlayerPhysicsState,
  kb: { kx: number; ky: number; kz: number },
  durationSeconds = 0.32,
): void {
  state.vx = kb.kx;
  state.vy = kb.ky;
  state.vz = kb.kz;
  state.onGround = false;
  state.coyoteTimer = 0;
  state.knockbackTimer = Math.max(state.knockbackTimer ?? 0, durationSeconds);
}

export interface BlockPlacementTarget {
  px: number;
  py: number;
  pz: number;
  supportBx: number;
  supportBy: number;
  supportBz: number;
  stepUpY?: number;
}

/**
 * Resolves the voxel coordinate `(px, py, pz)` for placing a block, including:
 * 1. Direct face placement `(hit.bx + hit.nx, hit.by + hit.ny, hit.bz + hit.nz)`
 *    — WITH Speed-Bridge Anti-Double-Place Protection: when a player is standing on `supportY`
 *    and looking down (`lookDy < -0.42`) at the top face (`ny === 1`) of a newly placed bridge
 *    block at `primaryHit.by === supportY`, NEVER place a second block upward at `(bx, supportY + 1, bz)`
 *    in front of the player's legs unless the player is actively jumping (`onGround === false && vy > 0.1`)!
 * 2. Speed-Bridge / Ninja-Bridge Top-Rim Redirect: when looking down at the block directly
 *    under the player's feet (`hit.ny === 1` and `distToBlockCenter <= 0.78`), redirects placement
 *    to the outer horizontal face (`+X/-X/+Z/-Z`) the player is overhanging!
 * 3. Void-Edge Raycast Assist: when `primaryHit === null` while looking downward near a ledge,
 *    traces the look ray to the player's support block plane (`supportY = Math.floor(player.y - 0.25)`)
 *    and snaps to an `AIR` voxel horizontally adjacent to the block directly under the player.
 * 4. Feet Step-Up Tolerance: allows placing a block whose top (`py + 1`) is within `0.24m` above
 *    `player.y` (during a 1-tick speedbridge uncrouch dip or block-clutch) and returns `stepUpY`.
 */
export function resolveBlockPlacementTarget(
  world: VoxelLookup,
  player: Pick<PlayerPhysicsState, 'x' | 'y' | 'z'> &
    Partial<Pick<PlayerPhysicsState, 'onGround' | 'vy'>>,
  eyeX: number,
  eyeY: number,
  eyeZ: number,
  lookDx: number,
  lookDy: number,
  lookDz: number,
  maxDistance = BLOCK_REACH,
): BlockPlacementTarget | null {
  const supportY = Math.floor(player.y - 0.25);
  const isStandingAtSupportLevel =
    Math.abs(player.y - (supportY + 1)) < 0.35 &&
    (player.onGround !== false || (player.vy ?? 0) <= 0.1);

  const findSupportCoords = (
    px: number,
    py: number,
    pz: number,
  ): [number, number, number] | null => {
    const neighbors: [number, number, number][] = [
      [px + 1, py, pz],
      [px - 1, py, pz],
      [px, py, pz + 1],
      [px, py, pz - 1],
      [px, py - 1, pz],
      [px, py + 1, pz],
    ];
    let best: [number, number, number] | null = null;
    let bestDist = Infinity;
    for (const [nx, ny, nz] of neighbors) {
      if (world.getBlock(nx, ny, nz) !== BlockType.AIR) {
        const d = Math.hypot(nx + 0.5 - player.x, nz + 0.5 - player.z);
        if (d < bestDist) {
          bestDist = d;
          best = [nx, ny, nz];
        }
      }
    }
    return best;
  };

  const canPlaceAt = (
    px: number,
    py: number,
    pz: number,
    explicitSupport?: [number, number, number],
  ): BlockPlacementTarget | null => {
    if (py < 1 || py > 56) return null;
    const existing = world.getBlock(px, py, pz);
    if (existing !== BlockType.AIR && !isPlantBlock(existing)) return null;

    const support = explicitSupport ?? findSupportCoords(px, py, pz);
    if (!support) return null;
    const [supportBx, supportBy, supportBz] = support;

    const horizOverlap =
      px + 1 > player.x - 0.24 &&
      px < player.x + 0.24 &&
      pz + 1 > player.z - 0.24 &&
      pz < player.z + 0.24;

    if (!horizOverlap) {
      return { px, py, pz, supportBx, supportBy, supportBz };
    }

    // If block top (py + 1) is at or below player feet + 0.24m tolerance (speedbridge uncrouch dip), allow & snap feet!
    if (py + 1 <= player.y + 0.24) {
      return {
        px,
        py,
        pz,
        supportBx,
        supportBy,
        supportBz,
        stepUpY: player.y < py + 1 ? py + 1 : undefined,
      };
    }

    // If block bottom is above player's head, allow
    if (py >= player.y + PLAYER_HEIGHT - 0.02) {
      return { px, py, pz, supportBx, supportBy, supportBz };
    }

    return null;
  };

  const primaryHit = raycastVoxel(
    world,
    eyeX,
    eyeY,
    eyeZ,
    lookDx,
    lookDy,
    lookDz,
    maxDistance,
  );

  if (primaryHit) {
    const distToHitCenter = Math.hypot(
      player.x - (primaryHit.bx + 0.5),
      player.z - (primaryHit.bz + 0.5),
    );
    const isHitOverVoid =
      world.getBlock(primaryHit.bx, primaryHit.by - 1, primaryHit.bz) ===
      BlockType.AIR;

    // 1. Speed-bridge / God-bridge top-rim redirect:
    // When looking down at the top face (ny === 1) of the support block under or right behind the player
    // near a void ledge, redirect placement to the horizontal bridge extension (primaryHit.by === supportY)
    // when overhanging the ledge or when standing on a floating bridge block over the void!
    if (
      primaryHit.ny === 1 &&
      primaryHit.by === supportY &&
      isStandingAtSupportLevel &&
      distToHitCenter <= 1.38 &&
      lookDy > -0.92
    ) {
      const offX = player.x - (primaryHit.bx + 0.5);
      const offZ = player.z - (primaryHit.bz + 0.5);
      const isOverhangingEdge =
        Math.abs(offX) > 0.26 || Math.abs(offZ) > 0.26 || isHitOverVoid;

      if (isOverhangingEdge) {
        const dirs: [number, number, number][] = [
          [1, 0, offX * 1.4 + (Math.abs(offX) > 0.22 ? -lookDx * 0.35 : lookDx * 0.55)],
          [-1, 0, -offX * 1.4 + (Math.abs(offX) > 0.22 ? lookDx * 0.35 : -lookDx * 0.55)],
          [0, 1, offZ * 1.4 + (Math.abs(offZ) > 0.22 ? -lookDz * 0.35 : lookDz * 0.55)],
          [0, -1, -offZ * 1.4 + (Math.abs(offZ) > 0.22 ? lookDz * 0.35 : -lookDz * 0.55)],
        ];
        dirs.sort((a, b) => b[2] - a[2]);
        for (const [enx, enz, score] of dirs) {
          if (score <= 0.04) continue;
          // Only redirect horizontally if the adjacent space is open over the void
          const adjBelow = world.getBlock(
            primaryHit.bx + enx,
            primaryHit.by - 1,
            primaryHit.bz + enz,
          );
          if (adjBelow !== BlockType.AIR) continue;
          const redirected = canPlaceAt(
            primaryHit.bx + enx,
            primaryHit.by,
            primaryHit.bz + enz,
            [primaryHit.bx, primaryHit.by, primaryHit.bz],
          );
          if (redirected) return redirected;
        }
        // Anti-double-place guard on floating 1-thick void bridges:
        // If primaryHit is a floating bridge block over the void right at our feet and we're looking diagonally,
        // do not stack a block at supportY + 1 in front of the player's legs.
        if (isHitOverVoid && lookDy < -0.35) {
          return null;
        }
      }
    }

    // 2. Standard 1.8.9 direct block face placement (works on floors, walls, beds, and towering)
    const direct = canPlaceAt(
      primaryHit.bx + primaryHit.nx,
      primaryHit.by + primaryHit.ny,
      primaryHit.bz + primaryHit.nz,
      [primaryHit.bx, primaryHit.by, primaryHit.bz],
    );
    if (direct) return direct;
  }

  // 3. Speed-Bridge / Butterfly-Click / Drag-Click Void-Edge Raycast Assist when looking downward past a ledge
  if (lookDy < -0.14 && primaryHit === null) {
    if (supportY >= 1) {
      for (const planeOffset of [0.85, 0.5, 0.2]) {
        const targetPlaneY = supportY + planeOffset;
        const t = (targetPlaneY - eyeY) / lookDy;
        if (t <= 0.2 || t > maxDistance) continue;
        const rx = eyeX + lookDx * t;
        const rz = eyeZ + lookDz * t;
        const tx = Math.floor(rx);
        const tz = Math.floor(rz);
        // Must be adjacent to an existing block near the player (<= 2.25m for butterfly/drag bridging)
        if (Math.hypot(tx + 0.5 - player.x, tz + 0.5 - player.z) <= 2.25) {
          const candidate = canPlaceAt(tx, supportY, tz);
          if (candidate) return candidate;
        }
      }
    }
  }

  return null;
}

export interface SpectatorFlightInput {
  forward: number; // -1..1
  strafe: number; // -1..1
  ascend: boolean; // Space -> fly up
  descend: boolean; // Shift -> fly down
  boost: boolean; // Sprint -> fast flight
}

/**
 * Authentic Minecraft 1.8.9 Spectator Mode 3D Noclip Flight Physics:
 * - WASD moves horizontally + along look pitch; Space ascends (+Y); Shift descends (-Y).
 * - Smooth exponential acceleration/deceleration and zero block collisions (noclip).
 */
export function stepSpectatorFlightPhysics(
  state: PlayerPhysicsState,
  input: SpectatorFlightInput,
  dt: number,
): void {
  const flySpeed = input.boost ? 26.0 : 15.0;
  const vertSpeed = input.boost ? 18.0 : 11.5;

  const sinY = Math.sin(state.yaw);
  const cosY = Math.cos(state.yaw);
  const cosP = Math.cos(state.pitch);
  const sinP = Math.sin(state.pitch);

  // Forward moves along 3D look direction (including pitch), strafe moves horizontally perpendicular to yaw
  let wishX = -sinY * cosP * input.forward + cosY * input.strafe;
  let wishZ = -cosY * cosP * input.forward - sinY * input.strafe;
  const horizLen = Math.hypot(wishX, wishZ);
  if (horizLen > 1.0) {
    wishX /= horizLen;
    wishZ /= horizLen;
  }

  const verticalInput = (input.ascend ? 1 : 0) - (input.descend ? 1 : 0);
  const pitchY = sinP * input.forward * 0.65;

  const targetVx = wishX * flySpeed;
  const targetVz = wishZ * flySpeed;
  const targetVy = THREE.clampY(
    verticalInput * vertSpeed + pitchY * flySpeed,
    -vertSpeed * 1.25,
    vertSpeed * 1.25,
  );

  const blend = 1 - Math.exp(-12.5 * dt);
  state.vx += (targetVx - state.vx) * blend;
  state.vy += (targetVy - state.vy) * blend;
  state.vz += (targetVz - state.vz) * blend;

  state.x = Math.max(-160, Math.min(160, state.x + state.vx * dt));
  state.y = Math.max(-8, Math.min(96, state.y + state.vy * dt));
  state.z = Math.max(-160, Math.min(160, state.z + state.vz * dt));
  state.onGround = false;
  state.fallPeakY = state.y;
}

const THREE = {
  clampY(val: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, val));
  },
};



