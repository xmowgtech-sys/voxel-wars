// First-person player controller with dual-gravity physics, Bedwars inventory, combat & shop catalogs
import * as THREE from 'three';
import { BLOCK, BLOCK_HARDNESS, MID_Y } from './world.js';
import { sfx } from './audio.js';

export const SHOP_CATALOG = [
  { id: 'wool', name: '16x Red Wool', desc: 'Fast bridging & defense blocks', currency: 'iron', cost: 4, kind: 'block', slot: 1, qty: 16 },
  { id: 'timber', name: '8x Timber Planks', desc: 'Mid-tier bed defense', currency: 'gold', cost: 4, kind: 'block', slot: 2, qty: 8 },
  { id: 'stone', name: '8x Bastion Stone', desc: 'Heavy blast-resistant defense', currency: 'iron', cost: 12, kind: 'block', slot: 3, qty: 8 },
  { id: 'stone_sword', name: 'Stone Blade', desc: 'Upgrade melee (5 dmg)', currency: 'iron', cost: 10, kind: 'sword', tier: 1, dmg: 5, label: 'STONE SWORD', color: '#94a3b8' },
  { id: 'iron_sword', name: 'Iron Blade', desc: 'Sharp melee (6.5 dmg)', currency: 'gold', cost: 7, kind: 'sword', tier: 2, dmg: 6.5, label: 'IRON SWORD', color: '#e2e8f0' },
  { id: 'dia_sword', name: 'Prism Blade', desc: 'Elite melee (8.5 dmg)', currency: 'diamond', cost: 4, kind: 'sword', tier: 3, dmg: 8.5, label: 'PRISM SWORD', color: '#22d3ee' },
  { id: 'pickaxe', name: 'Iron Pickaxe', desc: '2.5x faster bed & stone mining', currency: 'iron', cost: 10, kind: 'pickaxe' },
  { id: 'armor', name: 'Iron Mail Armor', desc: '-35% incoming combat damage', currency: 'gold', cost: 12, kind: 'armor' },
  { id: 'fireball', name: 'Sky Fireball', desc: 'RMB blast destroys enemy bridges', currency: 'iron', cost: 40, kind: 'fireball', slot: 5, qty: 1 },
];

export const UPGRADE_CATALOG = [
  { id: 'sharpness', name: 'Team Sharpness', desc: '+1.5 melee damage for Red', currency: 'diamond', cost: 4 },
  { id: 'armor', name: 'Reinforced Ward', desc: '-20% damage taken for Red', currency: 'diamond', cost: 4 },
  { id: 'forge', name: 'Overclocked Forge', desc: '1.85x faster Iron & Gold spawn', currency: 'diamond', cost: 2 },
];

export function computeGravityDir(y) {
  return y >= MID_Y ? 1 : -1;
}

export class Player {
  constructor(world, camera) {
    this.world = world;
    this.camera = camera;
    this.radius = 0.30;
    this.halfH = 0.88;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.roll = 0;
    this.gravDir = -1;
    this.grounded = false;

    this.maxHp = 20;
    this.hp = 20;
    this.alive = true;
    this.respawnTimer = 0;
    this.hurtFlash = 0;
    this.swingAnim = 0;
    this.attackCooldown = 0;
    this.placeCooldown = 0;
    this.regenTimer = 0;

    this.kills = 0;
    this.bedsBroken = 0;
    this.bag = { iron: 0, gold: 0, diamond: 0 };
    this.swordTier = 0;
    this.swordDmg = 4;
    this.armorTier = 0; // 0 tunic, 1 iron mail
    this.hasPickaxe = false;

    this.selectedSlot = 0;
    this.slots = [];
    this.mining = null; // { key, x, y, z, progress, total }
    this.targetHit = null;

    this.buildHandModel();
    this.resetMatch();
  }

  buildHandModel() {
    this.handGroup = new THREE.Group();
    this.camera.add(this.handGroup);

    // Held sword mesh (original voxel blade)
    this.swordMesh = new THREE.Group();
    const handle = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.20, 0.06),
      new THREE.MeshLambertMaterial({ color: 0x78350f }),
    );
    handle.position.set(0, -0.18, 0);
    const guard = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.05, 0.07),
      new THREE.MeshLambertMaterial({ color: 0xfacc15 }),
    );
    guard.position.set(0, -0.07, 0);
    this.bladeMat = new THREE.MeshLambertMaterial({ color: 0xb45309 });
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.44, 0.04), this.bladeMat);
    blade.position.set(0, 0.17, 0);
    this.swordMesh.add(handle, guard, blade);
    this.swordMesh.position.set(0.42, -0.34, -0.62);
    this.swordMesh.rotation.set(-0.28, -0.35, 0.14);

    // Held block cube
    this.blockMat = new THREE.MeshLambertMaterial({ color: 0xdc2626 });
    this.blockMesh = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.24), this.blockMat);
    this.blockMesh.position.set(0.44, -0.34, -0.64);
    this.blockMesh.rotation.set(0.25, 0.55, 0);

    // Held fireball orb
    this.orbMesh = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.13, 0),
      new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c }),
    );
    this.orbMesh.position.set(0.44, -0.34, -0.64);

    this.handGroup.add(this.swordMesh, this.blockMesh, this.orbMesh);
  }

  resetMatch() {
    this.kills = 0;
    this.bedsBroken = 0;
    this.bag = { iron: 8, gold: 0, diamond: 0 };
    this.swordTier = 0;
    this.swordDmg = 4;
    this.armorTier = 0;
    this.hasPickaxe = false;
    this.selectedSlot = 0;
    this.slots = [
      { kind: 'sword', name: 'OAK SWORD', color: '#b45309', count: 1 },
      { kind: 'block', name: 'WOOL', blockType: BLOCK.WOOL_RED, color: '#dc2626', count: 16 },
      { kind: 'block', name: 'TIMBER', blockType: BLOCK.TIMBER, color: '#c08543', count: 0 },
      { kind: 'block', name: 'STONE', blockType: BLOCK.STONE, color: '#94a3b8', count: 0 },
      { kind: 'pickaxe', name: 'PICKAXE', color: '#64748b', count: 0 },
      { kind: 'fireball', name: 'FIREBALL', color: '#f97316', count: 0 },
    ];
    this.spawnAtBase();
  }

  spawnAtBase() {
    const sp = this.world.teams.red.spawn;
    this.pos.set(sp.x, sp.y + this.halfH, sp.z);
    this.vel.set(0, 0, 0);
    this.yaw = 0; // faces -Z toward mid-line & inverted Blue Base
    this.pitch = 0.22; // slightly upward so player immediately sees the Blue sky citadel!
    this.gravDir = -1;
    this.roll = 0;
    this.hp = this.maxHp;
    this.alive = true;
    this.respawnTimer = 0;
    this.mining = null;
    this.syncCamera(1);
  }

  getEyePos() {
    const eyeOff = Math.cos(this.roll) * 0.68;
    return new THREE.Vector3(this.pos.x, this.pos.y + eyeOff, this.pos.z);
  }

  syncCamera(lerpAlpha = 0.2) {
    const targetRoll = this.gravDir === 1 ? Math.PI : 0;
    this.roll += (targetRoll - this.roll) * Math.min(1, lerpAlpha);
    if (Math.abs(targetRoll - this.roll) < 0.002) this.roll = targetRoll;

    const eye = this.getEyePos();
    this.camera.position.copy(eye);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(this.pitch, this.yaw, this.roll);

    // Update held item visuals
    const cur = this.slots[this.selectedSlot];
    this.swordMesh.visible = cur.kind === 'sword' || (cur.kind === 'pickaxe' && cur.count > 0);
    this.blockMesh.visible = cur.kind === 'block' && cur.count > 0;
    this.orbMesh.visible = cur.kind === 'fireball' && cur.count > 0;

    if (this.swordMesh.visible) {
      this.bladeMat.color.set(cur.color);
    }
    if (this.blockMesh.visible) {
      this.blockMat.color.set(cur.color);
    }

    const sw = Math.sin(this.swingAnim * Math.PI);
    this.handGroup.position.set(0, -sw * 0.08, -sw * 0.14);
    this.handGroup.rotation.set(-sw * 0.55, 0, sw * 0.2);
  }

  collidesAt(nx, ny, nz) {
    const r = this.radius;
    const h = this.halfH;
    const minX = Math.floor(nx - r);
    const maxX = Math.floor(nx + r);
    const minY = Math.floor(ny - h);
    const maxY = Math.floor(ny + h);
    const minZ = Math.floor(nz - r);
    const maxZ = Math.floor(nz + r);
    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        for (let z = minZ; z <= maxZ; z++) {
          if (this.world.isSolid(x, y, z)) return true;
        }
      }
    }
    return false;
  }

  hasSupportUnder(nx, ny, nz) {
    const footY = this.gravDir === -1
      ? Math.floor(ny - this.halfH - 0.12)
      : Math.floor(ny + this.halfH + 0.12);
    const r = this.radius * 0.85;
    for (const ox of [-r, r]) {
      for (const oz of [-r, r]) {
        if (this.world.isSolid(Math.floor(nx + ox), footY, Math.floor(nz + oz))) {
          return true;
        }
      }
    }
    return false;
  }

  buyItem(itemId) {
    const item = SHOP_CATALOG.find((i) => i.id === itemId);
    if (!item) return { ok: false, msg: 'Unknown item' };
    if ((this.bag[item.currency] || 0) < item.cost) return { ok: false, msg: `Need ${item.cost} ${item.currency}` };

    if (item.kind === 'sword') {
      if (this.swordTier >= item.tier) return { ok: false, msg: 'Already owned better blade' };
      this.swordTier = item.tier;
      this.swordDmg = item.dmg;
      this.slots[0].name = item.label;
      this.slots[0].color = item.color;
    } else if (item.kind === 'pickaxe') {
      if (this.hasPickaxe) return { ok: false, msg: 'Pickaxe already owned' };
      this.hasPickaxe = true;
      this.slots[4].count = 1;
      this.slots[4].color = '#e2e8f0';
    } else if (item.kind === 'armor') {
      if (this.armorTier >= 1) return { ok: false, msg: 'Iron Mail already equipped' };
      this.armorTier = 1;
    } else if (item.kind === 'block' || item.kind === 'fireball') {
      this.slots[item.slot].count = Math.min(64, this.slots[item.slot].count + item.qty);
    }

    this.bag[item.currency] -= item.cost;
    sfx.buy();
    return { ok: true, msg: `Purchased ${item.name}` };
  }

  buyUpgrade(upgId) {
    const upg = UPGRADE_CATALOG.find((u) => u.id === upgId);
    if (!upg) return { ok: false, msg: 'Unknown upgrade' };
    const redUp = this.world.teams.red.upgrades;
    if (redUp[upgId] > 0) return { ok: false, msg: 'Upgrade already active' };
    if ((this.bag.diamond || 0) < upg.cost) return { ok: false, msg: `Need ${upg.cost} Diamonds` };
    this.bag.diamond -= upg.cost;
    redUp[upgId] = 1;
    sfx.buy();
    return { ok: true, msg: `Unlocked ${upg.name}!` };
  }

  takeDamage(amount, knockVec, callbacks) {
    if (!this.alive) return;
    let mult = this.armorTier >= 1 ? 0.65 : 1.0;
    if (this.world.teams.red.upgrades.armor > 0) mult *= 0.8;
    this.hp = Math.max(0, this.hp - amount * mult);
    this.hurtFlash = 0.25;
    if (knockVec) {
      this.vel.add(knockVec);
    }
    sfx.hurt();
    if (this.hp <= 0) {
      this.die('eliminated in combat', callbacks);
    }
  }

  die(reason, callbacks) {
    if (!this.alive) return;
    this.alive = false;
    this.mining = null;
    // Lose half carried ingots on death (classic Bedwars penalty)
    this.bag.iron = Math.floor(this.bag.iron * 0.5);
    this.bag.gold = Math.floor(this.bag.gold * 0.5);

    if (this.world.teams.red.bedAlive) {
      this.respawnTimer = 5.0;
      callbacks.onToast?.(`You fell (${reason}) — respawning in 5s`, '#f87171');
    } else {
      this.respawnTimer = 0;
      callbacks.onPlayerFinalDeath?.();
    }
  }

  update(dt, input, bots, callbacks) {
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    this.placeCooldown = Math.max(0, this.placeCooldown - dt);
    this.hurtFlash = Math.max(0, this.hurtFlash - dt);
    if (this.swingAnim > 0) this.swingAnim = Math.max(0, this.swingAnim - dt * 4.5);

    if (!this.alive) {
      if (this.world.teams.red.bedAlive && this.respawnTimer > 0) {
        this.respawnTimer = Math.max(0, this.respawnTimer - dt);
        if (this.respawnTimer <= 0) {
          this.spawnAtBase();
          callbacks.onToast?.('Respawned at Red Base!', '#4ade80');
        }
      }
      return;
    }

    // Gentle out-of-combat health regen
    this.regenTimer += dt;
    if (this.regenTimer >= 2.2 && this.hp < this.maxHp) {
      this.regenTimer = 0;
      this.hp = Math.min(this.maxHp, this.hp + 1);
    }

    // Mouse look (auto-inverts cleanly when upside-down so turning right ALWAYS turns screen-right)
    const look = input.consumeLook();
    const sens = 0.0022;
    const flip = -this.gravDir;
    this.yaw -= look.dx * sens * flip;
    this.pitch = Math.max(-1.44, Math.min(1.44, this.pitch - look.dy * sens * flip));

    // Sync camera briefly so world movement basis matches screen view
    this.syncCamera(dt * 8.5);

    // Camera-relative horizontal WASD
    const fwd = new THREE.Vector3();
    this.camera.getWorldDirection(fwd);
    fwd.y = 0;
    if (fwd.lengthSq() < 1e-4) fwd.set(0, 0, -1);
    fwd.normalize();

    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
    right.y = 0;
    if (right.lengthSq() < 1e-4) right.set(1, 0, 0);
    right.normalize();

    const move = new THREE.Vector3();
    if (input.isDown('KeyW')) move.add(fwd);
    if (input.isDown('KeyS')) move.sub(fwd);
    if (input.isDown('KeyD')) move.add(right);
    if (input.isDown('KeyA')) move.sub(right);
    if (move.lengthSq() > 0) move.normalize();

    const sneaking = input.isDown('ShiftLeft') || input.isDown('ShiftRight');
    const speed = sneaking ? 3.2 : 6.1;
    const accel = this.grounded ? 18 : 6.5;
    this.vel.x += (move.x * speed - this.vel.x) * Math.min(1, accel * dt);
    this.vel.z += (move.z * speed - this.vel.z) * Math.min(1, accel * dt);

    // Dual-gravity transition at y = MID_Y (14)
    const nextGrav = computeGravityDir(this.pos.y);
    if (nextGrav !== this.gravDir) {
      this.gravDir = nextGrav;
      this.grounded = false;
      sfx.gravityFlip(this.gravDir === 1);
      callbacks.onGravityFlip?.(this.gravDir);
    }

    // Jump away from current gravity
    if (input.isDown('Space') && this.grounded) {
      this.vel.y = -this.gravDir * 8.5;
      this.grounded = false;
      sfx.jump();
    }

    // Apply gravity acceleration
    this.vel.y += this.gravDir * 23.0 * dt;
    this.vel.y = Math.max(-22, Math.min(22, this.vel.y));

    // Move & resolve axis-by-axis (with Shift safe-bridge edge guard)
    const dx = this.vel.x * dt;
    if (dx !== 0) {
      const nx = this.pos.x + dx;
      const safeOk = !sneaking || !this.grounded || this.hasSupportUnder(nx, this.pos.y, this.pos.z);
      if (safeOk && !this.collidesAt(nx, this.pos.y, this.pos.z)) {
        this.pos.x = nx;
      } else {
        this.vel.x = 0;
      }
    }

    const dz = this.vel.z * dt;
    if (dz !== 0) {
      const nz = this.pos.z + dz;
      const safeOk = !sneaking || !this.grounded || this.hasSupportUnder(this.pos.x, this.pos.y, nz);
      if (safeOk && !this.collidesAt(this.pos.x, this.pos.y, nz)) {
        this.pos.z = nz;
      } else {
        this.vel.z = 0;
      }
    }

    const dy = this.vel.y * dt;
    this.grounded = false;
    if (dy !== 0) {
      const ny = this.pos.y + dy;
      if (!this.collidesAt(this.pos.x, ny, this.pos.z)) {
        this.pos.y = ny;
      } else {
        // Landed or hit head depending on gravDir
        if (Math.sign(dy) === this.gravDir) {
          this.grounded = true;
        }
        this.vel.y = 0;
      }
    }

    // Void out-of-bounds check (falling too far down OR too far up into Blue void!)
    if (this.pos.y < -18 || this.pos.y > 46) {
      this.die('void fall', callbacks);
      return;
    }

    // Re-sync camera after movement
    this.syncCamera(dt * 8.5);

    // Collect nearby forge & diamond drops
    this.world.collectDropsNear(this.pos, 2.0, this.bag, (kind) => sfx.pickup(kind));

    // Raycast target block
    const eye = this.getEyePos();
    const lookDir = new THREE.Vector3();
    this.camera.getWorldDirection(lookDir);
    this.targetHit = this.world.raycast(eye, lookDir, 5.4);

    // Handle left / right mouse interactions
    const clicks = input.consumeClicks();
    if (clicks.left) {
      this.swingAnim = 1;
      const hitBot = bots.hitTest(eye, lookDir, 3.8, 'red');
      if (hitBot && this.attackCooldown <= 0) {
        this.attackCooldown = 0.32;
        const sharpBonus = this.world.teams.red.upgrades.sharpness > 0 ? 1.5 : 0;
        const dmg = this.swordDmg + sharpBonus;
        const knock = lookDir.clone().multiplyScalar(6.5);
        knock.y += -hitBot.gravDir * 3.8;
        const killed = bots.damageBot(hitBot, dmg, knock, 'player', callbacks);
        sfx.hit();
        if (killed) this.kills++;
      }
    }

    // Continuous block mining while holding LMB
    if (input.leftDown && this.targetHit && !this.targetHit.block.static) {
      const { x, y, z, block } = this.targetHit;
      if (block.type === BLOCK.BED_RED) {
        this.mining = null;
      } else {
        const key = `${x},${y},${z}`;
        let baseHard = BLOCK_HARDNESS[block.type] ?? 0.6;
        if (this.hasPickaxe && (block.type === BLOCK.STONE || block.type === BLOCK.TIMBER || block.type === BLOCK.BED_BLUE)) {
          baseHard *= 0.42;
        }
        if (!this.mining || this.mining.key !== key) {
          this.mining = { key, x, y, z, progress: 0, total: baseHard };
        }
        this.mining.progress += dt;
        if (this.swingAnim <= 0.1) this.swingAnim = 0.85;
        if (this.mining.progress >= this.mining.total) {
          this.mining = null;
          if (block.type === BLOCK.BED_BLUE) {
            if (this.world.destroyBed('blue')) {
              this.bedsBroken++;
              sfx.bedBreak();
              callbacks.onBurst?.(x + 0.5, y + 0.5, z + 0.5, 0x3b82f6, 26);
              callbacks.onBedBroken?.('blue');
            }
          } else {
            this.world.removeBlock(x, y, z);
            sfx.mine();
            callbacks.onBurst?.(x + 0.5, y + 0.5, z + 0.5, 0xcbd5e1, 10);
          }
        }
      }
    } else {
      this.mining = null;
    }

    // Right-click: Shop pedestal, Fireball, or Place Block
    if ((clicks.right || (input.rightDown && this.placeCooldown <= 0)) && this.placeCooldown <= 0) {
      if (this.targetHit && this.targetHit.block.type === BLOCK.SHOP) {
        this.placeCooldown = 0.35;
        callbacks.onOpenShop?.();
        return;
      }
      const cur = this.slots[this.selectedSlot];
      if (cur.kind === 'fireball' && cur.count > 0 && clicks.right) {
        cur.count--;
        this.placeCooldown = 0.4;
        this.swingAnim = 1;
        sfx.fireball();
        callbacks.onFireball?.(eye.clone().addScaledVector(lookDir, 0.7), lookDir.clone(), 'red');
      } else if (cur.kind === 'block' && cur.count > 0 && this.targetHit) {
        const { placeX, placeY, placeZ } = this.targetHit;
        if (!this.world.isSolid(placeX, placeY, placeZ)) {
          // Ensure block does not overlap player body
          const overlapX = Math.abs(this.pos.x - (placeX + 0.5)) < this.radius + 0.48;
          const overlapY = Math.abs(this.pos.y - (placeY + 0.5)) < this.halfH + 0.48;
          const overlapZ = Math.abs(this.pos.z - (placeZ + 0.5)) < this.radius + 0.48;
          if (!(overlapX && overlapY && overlapZ)) {
            this.world.setBlock(placeX, placeY, placeZ, cur.blockType, false);
            cur.count--;
            this.placeCooldown = 0.16;
            this.swingAnim = 0.8;
            sfx.place();
          }
        }
      }
    }
  }
}
