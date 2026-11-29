// Local offline AI bots for Red ally & Blue enemies with dual-gravity navigation and bridging
import * as THREE from 'three';
import { BLOCK, MID_Y, makeTextSprite } from './world.js';
import { computeGravityDir } from './player.js';

function createBotMesh(team, name) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const mainColor = team === 'red' ? 0xdc2626 : 0x2563eb;
  const trimColor = team === 'red' ? 0xfca5a5 : 0x93c5fd;
  const skinColor = 0xf1c27d;

  const torso = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.72, 0.30),
    new THREE.MeshLambertMaterial({ color: mainColor }),
  );
  torso.position.y = 0.05;

  const head = new THREE.Mesh(
    new THREE.BoxGeometry(0.44, 0.44, 0.44),
    new THREE.MeshLambertMaterial({ color: skinColor }),
  );
  head.position.y = 0.65;

  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.12, 0.46),
    new THREE.MeshLambertMaterial({ color: trimColor }),
  );
  visor.position.y = 0.78;

  const legMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.56, 0.24), legMat);
  legL.position.set(-0.15, -0.58, 0);
  const legR = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.56, 0.24), legMat);
  legR.position.set(0.15, -0.58, 0);

  const armMat = new THREE.MeshLambertMaterial({ color: mainColor });
  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.60, 0.20), armMat);
  armL.position.set(-0.39, 0.05, 0);
  const armR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.60, 0.20), armMat);
  armR.position.set(0.39, 0.05, 0);

  const sword = new THREE.Mesh(
    new THREE.BoxGeometry(0.07, 0.52, 0.05),
    new THREE.MeshLambertMaterial({ color: 0xe2e8f0 }),
  );
  sword.position.set(0.39, -0.05, -0.34);
  sword.rotation.x = -Math.PI / 3;

  body.add(torso, head, visor, legL, legR, armL, armR, sword);

  const tag = makeTextSprite([name, '20 / 20 HP'], team === 'red' ? '#f87171' : '#60a5fa');
  tag.sprite.scale.set(2.2, 0.8, 1);
  tag.sprite.position.set(0, 1.35, 0);
  root.add(tag.sprite);

  return { root, body, legL, legR, armR, tag };
}

export class BotManager {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.group = new THREE.Group();
    this.scene.add(this.group);
    this.bots = [];
  }

  reset() {
    this.group.clear();
    this.bots = [
      this.makeBot('CrimsonGuard', 'red', 'defender'),
      this.makeBot('AzureDefender', 'blue', 'defender'),
      this.makeBot('CobaltBreaker', 'blue', 'bridger'),
    ];
  }

  makeBot(name, team, role) {
    const rig = createBotMesh(team, name);
    this.group.add(rig.root);
    const bot = {
      name,
      team,
      role,
      rig,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      halfH: 0.88,
      radius: 0.30,
      gravDir: team === 'red' ? -1 : 1,
      roll: team === 'red' ? 0 : Math.PI,
      hp: 20,
      maxHp: 20,
      alive: true,
      eliminated: false,
      respawnTimer: 0,
      attackCd: 0,
      bridgeCd: 0,
      bridgeStep: 0,
      walkPhase: Math.random() * 6,
      lastShownHp: 20,
    };
    this.spawnBot(bot);
    return bot;
  }

  spawnBot(bot) {
    const t = this.world.teams[bot.team];
    const jitterX = bot.role === 'bridger' ? -2.0 : 2.0;
    const yOff = t.gravDir === -1 ? bot.halfH : -bot.halfH;
    bot.pos.set(t.spawn.x + jitterX, t.spawn.y + yOff, t.spawn.z);
    bot.vel.set(0, 0, 0);
    bot.gravDir = t.gravDir;
    bot.roll = t.gravDir === 1 ? Math.PI : 0;
    bot.hp = bot.maxHp;
    bot.alive = true;
    bot.respawnTimer = 0;
    bot.rig.root.visible = true;
    bot.rig.root.position.copy(bot.pos);
    bot.rig.body.rotation.z = bot.roll;
    bot.lastShownHp = -1;
  }

  aliveCount(team) {
    return this.bots.filter((b) => b.team === team && !b.eliminated).length;
  }

  collides(nx, ny, nz, bot) {
    const r = bot.radius;
    const h = bot.halfH;
    for (let x = Math.floor(nx - r); x <= Math.floor(nx + r); x++) {
      for (let y = Math.floor(ny - h); y <= Math.floor(ny + h); y++) {
        for (let z = Math.floor(nz - r); z <= Math.floor(nz + r); z++) {
          if (this.world.isSolid(x, y, z)) return true;
        }
      }
    }
    return false;
  }

  hitTest(origin, dir, maxDist, attackerTeam) {
    let best = null;
    let bestDist = maxDist;
    for (const b of this.bots) {
      if (!b.alive || b.team === attackerTeam) continue;
      const toBot = b.pos.clone().sub(origin);
      const proj = toBot.dot(dir);
      if (proj < 0.2 || proj > bestDist) continue;
      const closest = origin.clone().addScaledVector(dir, proj);
      const perp = closest.distanceTo(b.pos);
      if (perp <= 0.85) {
        best = b;
        bestDist = proj;
      }
    }
    return best;
  }

  damageBot(bot, amount, knockVec, attackerName, callbacks) {
    if (!bot.alive) return false;
    bot.hp = Math.max(0, bot.hp - amount);
    if (knockVec) bot.vel.add(knockVec);
    callbacks.onBurst?.(bot.pos.x, bot.pos.y, bot.pos.z, bot.team === 'red' ? 0xf87171 : 0x60a5fa, 8);
    if (bot.hp <= 0) {
      this.killBot(bot, attackerName, callbacks);
      return true;
    }
    return false;
  }

  killBot(bot, killerName, callbacks) {
    bot.alive = false;
    bot.rig.root.visible = false;
    const bedAlive = this.world.teams[bot.team].bedAlive;
    if (bedAlive) {
      bot.respawnTimer = 5.0;
      if (killerName === 'player') {
        callbacks.onToast?.(`Eliminated ${bot.name}! (Bed intact — 5s respawn)`, '#facc15');
      }
    } else {
      bot.eliminated = true;
      callbacks.onToast?.(`FINAL KILL: ${bot.name} eliminated!`, '#22d3ee');
      callbacks.onTeamCheck?.();
    }
  }

  update(dt, player, callbacks) {
    for (const b of this.bots) {
      if (b.eliminated) continue;
      if (!b.alive) {
        if (this.world.teams[b.team].bedAlive) {
          b.respawnTimer -= dt;
          if (b.respawnTimer <= 0) this.spawnBot(b);
        } else {
          b.eliminated = true;
          callbacks.onTeamCheck?.();
        }
        continue;
      }

      b.attackCd = Math.max(0, b.attackCd - dt);
      b.bridgeCd = Math.max(0, b.bridgeCd - dt);

      // Update label if HP changed
      const hpInt = Math.ceil(b.hp);
      if (hpInt !== b.lastShownHp) {
        b.lastShownHp = hpInt;
        b.rig.tag.redraw([b.name, `${hpInt} / ${b.maxHp} HP`]);
      }

      // Gravity flip at y = MID_Y
      b.gravDir = computeGravityDir(b.pos.y);
      const targetRoll = b.gravDir === 1 ? Math.PI : 0;
      b.roll += (targetRoll - b.roll) * Math.min(1, dt * 8);

      // Target selection
      const enemies = this.bots.filter((o) => o.alive && o.team !== b.team);
      if (b.team === 'blue' && player.alive) {
        enemies.push({ isPlayer: true, pos: player.pos, gravDir: player.gravDir });
      }

      let nearestEnemy = null;
      let nearestDist = 999;
      for (const e of enemies) {
        const d = b.pos.distanceTo(e.pos);
        if (d < nearestDist) {
          nearestDist = d;
          nearestEnemy = e;
        }
      }

      const home = this.world.teams[b.team];
      const goal = new THREE.Vector3();
      let wantBridge = false;

      if (nearestEnemy && nearestDist < 10.5 && Math.sign(nearestEnemy.gravDir) === Math.sign(b.gravDir)) {
        goal.copy(nearestEnemy.pos);
      } else if (b.role === 'bridger' && b.team === 'blue') {
        // CobaltBreaker slowly extends a visible blue wool bridge downward toward the mid-line
        const zTarget = -13 + Math.min(18, b.bridgeStep);
        const yTarget = Math.max(15, 25 - Math.floor(b.bridgeStep * 0.65));
        goal.set(0.5, yTarget - b.halfH, zTarget + 0.5);
        wantBridge = true;
      } else {
        // Defender patrols around team bed
        const angle = b.walkPhase * 0.35;
        const bedZ = b.team === 'red' ? 21.5 : -21.5;
        const deckY = b.team === 'red' ? 1.0 + b.halfH : 28.0 - b.halfH;
        goal.set(Math.cos(angle) * 3.2, deckY, bedZ + Math.sin(angle) * 2.2);
      }

      // Steering on XZ
      const toGoal = goal.clone().sub(b.pos);
      const horizDist = Math.hypot(toGoal.x, toGoal.z);
      const moveSpeed = nearestEnemy && nearestDist < 10.5 ? 4.3 : 3.2;

      if (horizDist > 0.45) {
        const dirX = toGoal.x / horizDist;
        const dirZ = toGoal.z / horizDist;
        const nextX = b.pos.x + dirX * moveSpeed * dt;
        const nextZ = b.pos.z + dirZ * moveSpeed * dt;

        // Check support under next step so bots don't mindlessly walk into the void
        const footY = b.gravDir === -1
          ? Math.floor(b.pos.y - b.halfH - 0.15)
          : Math.floor(b.pos.y + b.halfH + 0.15);
        const hasFloor = this.world.isSolid(Math.floor(nextX), footY, Math.floor(nextZ));

        if (!hasFloor && wantBridge && b.bridgeCd <= 0 && b.bridgeStep < 14) {
          // Place a blue wool stair block stepping down toward y = 14
          const bx = Math.floor(nextX);
          const bz = Math.floor(nextZ);
          const by = Math.max(15, footY - (b.bridgeStep % 2));
          if (!this.world.isSolid(bx, by, bz)) {
            this.world.setBlock(bx, by, bz, BLOCK.WOOL_BLUE, false);
            b.bridgeStep++;
            b.bridgeCd = 1.6;
          }
        }

        if (hasFloor || (nearestEnemy && nearestDist < 3.5)) {
          b.vel.x += (dirX * moveSpeed - b.vel.x) * Math.min(1, 10 * dt);
          b.vel.z += (dirZ * moveSpeed - b.vel.z) * Math.min(1, 10 * dt);
          b.rig.root.rotation.y = Math.atan2(-dirX, -dirZ);
          b.walkPhase += dt * 7;
        } else {
          b.vel.x *= 0.7;
          b.vel.z *= 0.7;
        }
      } else {
        b.vel.x *= 0.8;
        b.vel.z *= 0.8;
      }

      // Gravity & collision
      b.vel.y += b.gravDir * 22.0 * dt;
      b.vel.y = Math.max(-18, Math.min(18, b.vel.y));

      const nx = b.pos.x + b.vel.x * dt;
      if (!this.collides(nx, b.pos.y, b.pos.z, b)) b.pos.x = nx;
      else {
        // Hop up 1-block step when blocked
        if (Math.abs(b.vel.y) < 0.2) b.vel.y = -b.gravDir * 7.2;
        b.vel.x = 0;
      }

      const nz = b.pos.z + b.vel.z * dt;
      if (!this.collides(b.pos.x, b.pos.y, nz, b)) b.pos.z = nz;
      else {
        if (Math.abs(b.vel.y) < 0.2) b.vel.y = -b.gravDir * 7.2;
        b.vel.z = 0;
      }

      const ny = b.pos.y + b.vel.y * dt;
      if (!this.collides(b.pos.x, ny, b.pos.z, b)) b.pos.y = ny;
      else b.vel.y = 0;

      // Void death check
      if (b.pos.y < -18 || b.pos.y > 46) {
        this.killBot(b, 'void', callbacks);
        continue;
      }

      // Melee attack if in range
      if (nearestEnemy && nearestDist < 2.35 && b.attackCd <= 0) {
        b.attackCd = 0.85;
        const knock = nearestEnemy.pos.clone().sub(b.pos).normalize().multiplyScalar(4.8);
        knock.y += -nearestEnemy.gravDir * 2.6;
        if (nearestEnemy.isPlayer) {
          player.takeDamage(3.0, knock, callbacks);
        } else {
          const sharp = b.team === 'red' && this.world.teams.red.upgrades.sharpness > 0 ? 1.5 : 0;
          this.damageBot(nearestEnemy, 3.5 + sharp, knock, b.name, callbacks);
        }
      }

      // Sync visual mesh & limb swing
      b.rig.root.position.copy(b.pos);
      b.rig.body.rotation.z = b.roll;
      const swing = Math.sin(b.walkPhase) * 0.45;
      b.rig.legL.rotation.x = swing;
      b.rig.legR.rotation.x = -swing;
      b.rig.armR.rotation.x = b.attackCd > 0.6 ? -1.1 : -swing * 0.6;
      b.rig.tag.sprite.position.y = b.gravDir === 1 ? -1.45 : 1.45;
    }
  }
}
