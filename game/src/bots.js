// Local offline AI Bedwars warriors with full 8x8/16x16 pixel-art skins, articulated shoulder/hip limbs,
// stepped voxel swords, dual-gravity navigation, and combat hurt flash
import * as THREE from 'three';
import { BLOCK, makeTextSprite } from './world.js';
import { computeGravityDir } from './player.js';

function skinCanvas(w, h, drawFn) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  drawFn(c.getContext('2d'));
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCharacterMats(pal) {
  // 8x8 Pixel Face (hair bangs, brows, crisp 2-pixel white+iris eyes, nose shade, mouth)
  const faceFront = skinCanvas(8, 8, (ctx) => {
    ctx.fillStyle = pal.skin;
    ctx.fillRect(0, 0, 8, 8);
    // Hair / helmet top & sideburns
    ctx.fillStyle = pal.hair;
    ctx.fillRect(0, 0, 8, 2);
    ctx.fillRect(0, 2, 1, 2);
    ctx.fillRect(7, 2, 1, 2);
    ctx.fillStyle = pal.helmet;
    ctx.fillRect(0, 0, 8, 1);
    ctx.fillRect(3, 1, 2, 1);
    // Crisp expressive voxel eyes (white sclera + team/dark iris)
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(1, 4, 2, 1);
    ctx.fillRect(5, 4, 2, 1);
    ctx.fillStyle = pal.eye;
    ctx.fillRect(2, 4, 1, 1);
    ctx.fillRect(5, 4, 1, 1);
    // Eyebrows
    ctx.fillStyle = pal.hair;
    ctx.fillRect(1, 3, 2, 1);
    ctx.fillRect(5, 3, 2, 1);
    // Nose & determined mouth/chin shadow
    ctx.fillStyle = pal.skinDark;
    ctx.fillRect(3, 5, 2, 1);
    ctx.fillStyle = '#8b5a3c';
    ctx.fillRect(2, 6, 4, 1);
  });

  const headSide = skinCanvas(8, 8, (ctx) => {
    ctx.fillStyle = pal.skin;
    ctx.fillRect(0, 0, 8, 8);
    ctx.fillStyle = pal.hair;
    ctx.fillRect(0, 0, 8, 4);
    ctx.fillRect(0, 4, 3, 2);
    ctx.fillStyle = pal.helmet;
    ctx.fillRect(0, 0, 8, 2);
  });

  const headBack = skinCanvas(8, 8, (ctx) => {
    ctx.fillStyle = pal.hair;
    ctx.fillRect(0, 0, 8, 7);
    ctx.fillStyle = pal.skinDark;
    ctx.fillRect(1, 7, 6, 1);
    ctx.fillStyle = pal.helmet;
    ctx.fillRect(0, 0, 8, 3);
  });

  // 8x12 Pixel Armored Tunic Torso (iron chestplate trim, team tabard, leather belt + gold buckle)
  const torsoFront = skinCanvas(8, 12, (ctx) => {
    ctx.fillStyle = pal.tunic;
    ctx.fillRect(0, 0, 8, 12);
    // Armored chestplate shoulders & collar
    ctx.fillStyle = pal.armor;
    ctx.fillRect(0, 0, 8, 5);
    ctx.fillStyle = pal.armorHi;
    ctx.fillRect(1, 1, 6, 2);
    // Team crest down center
    ctx.fillStyle = pal.tunic;
    ctx.fillRect(3, 1, 2, 8);
    ctx.fillStyle = pal.trim;
    ctx.fillRect(3, 3, 2, 2);
    // Belt & brass buckle
    ctx.fillStyle = '#3b2414';
    ctx.fillRect(0, 8, 8, 2);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(3, 8, 2, 2);
    // Lower tunic shading
    ctx.fillStyle = pal.tunicDark;
    ctx.fillRect(0, 10, 8, 2);
  });

  const torsoBack = skinCanvas(8, 12, (ctx) => {
    ctx.fillStyle = pal.tunicDark;
    ctx.fillRect(0, 0, 8, 12);
    ctx.fillStyle = pal.armor;
    ctx.fillRect(0, 0, 8, 4);
    ctx.fillStyle = '#3b2414';
    ctx.fillRect(0, 8, 8, 2);
  });

  // 4x12 Pixel Arm (shoulder pauldron, sleeve, leather bracer, skin hand)
  const armTex = skinCanvas(4, 12, (ctx) => {
    ctx.fillStyle = pal.armor;
    ctx.fillRect(0, 0, 4, 3);
    ctx.fillStyle = pal.tunic;
    ctx.fillRect(0, 3, 4, 3);
    ctx.fillStyle = '#4a2f1b';
    ctx.fillRect(0, 6, 4, 2);
    ctx.fillStyle = pal.skin;
    ctx.fillRect(0, 8, 4, 4);
    ctx.fillStyle = pal.skinDark;
    ctx.fillRect(0, 11, 4, 1);
  });

  // 4x12 Pixel Leg (dark trousers, armored knee guard, iron-trimmed boots)
  const legTex = skinCanvas(4, 12, (ctx) => {
    ctx.fillStyle = pal.pants;
    ctx.fillRect(0, 0, 4, 8);
    ctx.fillStyle = pal.armor;
    ctx.fillRect(0, 4, 4, 2);
    ctx.fillStyle = '#292524';
    ctx.fillRect(0, 8, 4, 4);
    ctx.fillStyle = pal.trim;
    ctx.fillRect(0, 8, 4, 1);
  });

  const mk = (tex) => new THREE.MeshLambertMaterial({ map: tex });
  const helmetMat = new THREE.MeshLambertMaterial({ color: pal.helmet });
  return {
    head: [mk(headSide), mk(headSide), helmetMat, new THREE.MeshLambertMaterial({ color: pal.skinDark }), mk(headBack), mk(faceFront)],
    torso: [mk(torsoBack), mk(torsoBack), helmetMat, mk(torsoBack), mk(torsoBack), mk(torsoFront)],
    arm: mk(armTex),
    leg: mk(legTex),
  };
}

// Mini stepped pixel-art voxel sword held by warrior bots!
function buildMiniVoxelSword(bladeHex, edgeHex) {
  const grp = new THREE.Group();
  const px = 0.042;
  const geo = new THREE.BoxGeometry(px, px, px * 0.85);
  const edgeMat = new THREE.MeshLambertMaterial({ color: edgeHex });
  const bladeMat = new THREE.MeshLambertMaterial({ color: bladeHex });
  const gripMat = new THREE.MeshLambertMaterial({ color: 0x6b3e1d });
  const goldMat = new THREE.MeshLambertMaterial({ color: 0xfacc15 });
  const add = (x, y, mat) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(0, y * px, -x * px);
    grp.add(m);
  };
  add(0, 0, goldMat);
  add(1, 1, gripMat);
  add(2, 2, gripMat);
  add(1, 3, goldMat);
  add(3, 1, goldMat);
  add(2, 3, edgeMat);
  add(3, 2, edgeMat);
  for (let i = 3; i <= 8; i++) {
    add(i, i, bladeMat);
    add(i, i + 1, edgeMat);
    add(i + 1, i, edgeMat);
  }
  add(9, 9, edgeMat);
  return grp;
}

const WARRIOR_SKINS = {
  CrimsonGuard: {
    skin: '#f0c49a', skinDark: '#d6a477', hair: '#451a03', helmet: '#b91c1c',
    eye: '#7f1d1d', tunic: '#dc2626', tunicDark: '#991b1b', armor: '#cbd5e1',
    armorHi: '#f8fafc', trim: '#facc15', pants: '#334155', blade: 0xe2e8f0, edge: 0x64748b,
  },
  AzureDefender: {
    skin: '#ebc096', skinDark: '#cf9e72', hair: '#1e293b', helmet: '#1d4ed8',
    eye: '#1d4ed8', tunic: '#2563eb', tunicDark: '#1e40af', armor: '#cbd5e1',
    armorHi: '#f8fafc', trim: '#38bdf8', pants: '#1e293b', blade: 0xe2e8f0, edge: 0x475569,
  },
  CobaltBreaker: {
    skin: '#dfb086', skinDark: '#c48f62', hair: '#0f172a', helmet: '#0284c7',
    eye: '#0ea5e9', tunic: '#1d4ed8', tunicDark: '#172554', armor: '#94a3b8',
    armorHi: '#e2e8f0', trim: '#facc15', pants: '#0f172a', blade: 0x38bdf8, edge: 0x0369a1,
  },
};

function createWarriorMesh(team, name) {
  const pal = WARRIOR_SKINS[name] ?? WARRIOR_SKINS.AzureDefender;
  const mats = makeCharacterMats(pal);
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // Classic blocky voxel warrior proportions (total height = 1.78 blocks, feet at y = -0.88)
  // Head (0.46 cube, facing -Z!)
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.46), mats.head);
  head.position.set(0, 0.65, 0);

  // Subtle 3D helmet crown rim for heroic silhouette
  const helmRim = new THREE.Mesh(
    new THREE.BoxGeometry(0.50, 0.14, 0.50),
    new THREE.MeshLambertMaterial({ color: pal.helmet }),
  );
  helmRim.position.set(0, 0.84, 0);

  // Torso (0.48 x 0.68 x 0.26)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.68, 0.26), mats.torso);
  torso.position.set(0, 0.08, 0);

  // Articulated Left & Right Arm pivots at shoulders (y = 0.36)
  const armLPivot = new THREE.Group();
  armLPivot.position.set(-0.35, 0.36, 0);
  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.66, 0.22), mats.arm);
  armL.position.y = -0.26;
  armLPivot.add(armL);

  const armRPivot = new THREE.Group();
  armRPivot.position.set(0.35, 0.36, 0);
  const armR = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.66, 0.22), mats.arm);
  armR.position.y = -0.26;
  const sword = buildMiniVoxelSword(pal.blade, pal.edge);
  sword.position.set(0.02, -0.56, -0.08);
  sword.rotation.set(0.25, 0, 0);
  armRPivot.add(armR, sword);

  // Articulated Left & Right Leg pivots at hips (y = -0.24, boots touch y = -0.88)
  const legLPivot = new THREE.Group();
  legLPivot.position.set(-0.12, -0.24, 0);
  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.64, 0.24), mats.leg);
  legL.position.y = -0.32;
  legLPivot.add(legL);

  const legRPivot = new THREE.Group();
  legRPivot.position.set(0.12, -0.24, 0);
  const legR = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.64, 0.24), mats.leg);
  legR.position.y = -0.32;
  legRPivot.add(legR);

  body.add(head, helmRim, torso, armLPivot, armRPivot, legLPivot, legRPivot);

  const tag = makeTextSprite([`[${team === 'red' ? 'R' : 'B'}] ${name}`, '20 ♥'], team === 'red' ? '#f87171' : '#60a5fa', 0.72);
  tag.sprite.scale.set(2.3, 0.76, 1);
  tag.sprite.position.set(0, 1.38, 0);
  root.add(tag.sprite);

  return { root, body, head, armL: armLPivot, armR: armRPivot, legL: legLPivot, legR: legRPivot, tag };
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
    const rig = createWarriorMesh(team, name);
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
    const jitterX = bot.role === 'bridger' ? -2.2 : 2.2;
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
      if (closest.distanceTo(b.pos) <= 0.85) {
        best = b;
        bestDist = proj;
      }
    }
    return best;
  }

  damageBot(bot, amount, knockVec, attackerName, callbacks, crit = false) {
    if (!bot.alive) return false;
    bot.hp = Math.max(0, bot.hp - amount);
    if (knockVec) bot.vel.add(knockVec);
    callbacks.onBurst?.(bot.pos.x, bot.pos.y, bot.pos.z, bot.team === 'red' ? 0xf87171 : 0x60a5fa, crit ? 14 : 8);
    callbacks.onDamageNumber?.(bot.pos.x, bot.pos.y + (bot.gravDir === 1 ? -0.9 : 0.9), bot.pos.z, amount, crit);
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
    const tag = bedAlive ? '' : ' FINAL KILL!';
    const who = killerName === 'player' ? 'You' : killerName;
    callbacks.onKillFeed?.(
      killerName === 'void' ? `${bot.name} fell into the void${tag}` : `${who} slain ${bot.name}${tag}`,
      bot.team === 'blue' ? 'red' : 'blue',
    );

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

      const hpInt = Math.ceil(b.hp);
      if (hpInt !== b.lastShownHp) {
        b.lastShownHp = hpInt;
        b.rig.tag.redraw([`[${b.team === 'red' ? 'R' : 'B'}] ${b.name}`, `${hpInt} ♥`]);
      }

      b.gravDir = computeGravityDir(b.pos.y);
      const targetRoll = b.gravDir === 1 ? Math.PI : 0;
      b.roll += (targetRoll - b.roll) * Math.min(1, dt * 8);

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

      const goal = new THREE.Vector3();
      let wantBridge = false;

      if (nearestEnemy && nearestDist < 11.0 && Math.sign(nearestEnemy.gravDir) === Math.sign(b.gravDir)) {
        goal.copy(nearestEnemy.pos);
      } else if (b.role === 'bridger' && b.team === 'blue') {
        const zTarget = -14 + Math.min(18, b.bridgeStep);
        const yTarget = Math.max(15, 25 - Math.floor(b.bridgeStep * 0.65));
        goal.set(0.5, yTarget - b.halfH, zTarget + 0.5);
        wantBridge = true;
      } else {
        const angle = b.walkPhase * 0.32;
        const bedZ = b.team === 'red' ? 22.5 : -22.5;
        const deckY = b.team === 'red' ? 1.0 + b.halfH : 28.0 - b.halfH;
        goal.set(Math.cos(angle) * 3.4, deckY, bedZ + Math.sin(angle) * 2.4);
      }

      const toGoal = goal.clone().sub(b.pos);
      const horizDist = Math.hypot(toGoal.x, toGoal.z);
      const moveSpeed = nearestEnemy && nearestDist < 11.0 ? 4.3 : 3.2;

      if (horizDist > 0.45) {
        const dirX = toGoal.x / horizDist;
        const dirZ = toGoal.z / horizDist;
        const nextX = b.pos.x + dirX * moveSpeed * dt;
        const nextZ = b.pos.z + dirZ * moveSpeed * dt;

        const footY = b.gravDir === -1
          ? Math.floor(b.pos.y - b.halfH - 0.15)
          : Math.floor(b.pos.y + b.halfH + 0.15);
        const hasFloor = this.world.isSolid(Math.floor(nextX), footY, Math.floor(nextZ));

        if (!hasFloor && wantBridge && b.bridgeCd <= 0 && b.bridgeStep < 14) {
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
          b.walkPhase += dt * 7.5;
        } else {
          b.vel.x *= 0.7;
          b.vel.z *= 0.7;
        }
      } else {
        b.vel.x *= 0.8;
        b.vel.z *= 0.8;
      }

      b.vel.y += b.gravDir * 22.0 * dt;
      b.vel.y = Math.max(-18, Math.min(18, b.vel.y));

      const nx = b.pos.x + b.vel.x * dt;
      if (!this.collides(nx, b.pos.y, b.pos.z, b)) b.pos.x = nx;
      else {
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

      if (b.pos.y < -18 || b.pos.y > 46) {
        this.killBot(b, 'void', callbacks);
        continue;
      }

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

      b.rig.root.position.copy(b.pos);
      b.rig.body.rotation.z = b.roll;
      const swing = Math.sin(b.walkPhase) * 0.55;
      b.rig.legL.rotation.x = swing;
      b.rig.legR.rotation.x = -swing;
      b.rig.armL.rotation.x = -swing * 0.65;
      b.rig.armR.rotation.x = b.attackCd > 0.55 ? -1.35 : swing * 0.55;
      b.rig.tag.sprite.position.y = b.gravDir === 1 ? -1.45 : 1.45;
    }
  }
}
