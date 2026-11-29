// Procedural 4-island Gravity-Flip Sky Bedwars voxel world + original textures & generators
import * as THREE from 'three';

export const MID_Y = 14; // Crossing y >= 14 flips gravity UP (+1) onto inverted Blue Base!

export const BLOCK = {
  TURF: 1,
  SOIL: 2,
  BASALT: 3,
  TIMBER: 4,
  STONE: 5,
  WOOL_RED: 6,
  WOOL_BLUE: 7,
  FORGE: 8,
  DIAMOND_CORE: 9,
  GLOW: 10,
  BED_RED: 11,
  BED_BLUE: 12,
  SHOP: 13,
  QUARTZ: 14,
};

export const BLOCK_HARDNESS = {
  [BLOCK.WOOL_RED]: 0.32,
  [BLOCK.WOOL_BLUE]: 0.32,
  [BLOCK.TIMBER]: 0.72,
  [BLOCK.STONE]: 1.45,
  [BLOCK.BED_RED]: 0.55,
  [BLOCK.BED_BLUE]: 0.55,
  [BLOCK.TURF]: 0.65,
  [BLOCK.SOIL]: 0.65,
  [BLOCK.BASALT]: 1.6,
  [BLOCK.QUARTZ]: 1.4,
};

export const keyOf = (x, y, z) => `${x},${y},${z}`;

function makePixelTex(baseHex, accentHex, pattern = 'noise') {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 16, 16);

  // Deterministic pseudo-random pixel art (original VoxelWars palette)
  let seed = baseHex.split('').reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7);
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed & 1023) / 1024;
  };

  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const r = rand();
      if (pattern === 'planks') {
        if (y % 4 === 0 || (x === 8 && y < 8) || (x === 3 && y >= 8)) {
          ctx.fillStyle = accentHex;
          ctx.fillRect(x, y, 1, 1);
        } else if (r > 0.75) {
          ctx.fillStyle = 'rgba(255,255,255,0.08)';
          ctx.fillRect(x, y, 1, 1);
        }
      } else if (pattern === 'bricks') {
        const mortar = y % 4 === 0 || (x + (Math.floor(y / 4) % 2) * 4) % 8 === 0;
        if (mortar) {
          ctx.fillStyle = accentHex;
          ctx.fillRect(x, y, 1, 1);
        } else if (r > 0.72) {
          ctx.fillStyle = 'rgba(0,0,0,0.12)';
          ctx.fillRect(x, y, 1, 1);
        }
      } else if (pattern === 'wool') {
        if ((x + y) % 2 === 0 && r > 0.35) {
          ctx.fillStyle = accentHex;
          ctx.fillRect(x, y, 1, 1);
        } else if (r > 0.8) {
          ctx.fillStyle = 'rgba(255,255,255,0.16)';
          ctx.fillRect(x, y, 1, 1);
        }
      } else if (pattern === 'core') {
        if (x === 0 || y === 0 || x === 15 || y === 15 || (x >= 5 && x <= 10 && y >= 5 && y <= 10)) {
          ctx.fillStyle = accentHex;
          ctx.fillRect(x, y, 1, 1);
        }
      } else {
        if (r > 0.68) {
          ctx.fillStyle = accentHex;
          ctx.fillRect(x, y, 1, 1);
        } else if (r < 0.18) {
          ctx.fillStyle = 'rgba(255,255,255,0.09)';
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeTextSprite(lines, borderHex = '#22d3ee') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(3.4, 1.28, 1);

  const redraw = (newLines) => {
    ctx.clearRect(0, 0, 256, 96);
    ctx.fillStyle = 'rgba(8, 12, 24, 0.82)';
    ctx.fillRect(6, 6, 244, 84);
    ctx.strokeStyle = borderHex;
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, 240, 80);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    newLines.forEach((line, i) => {
      ctx.font = i === 0 ? 'bold 20px monospace' : 'bold 17px monospace';
      ctx.fillStyle = i === 0 ? borderHex : '#f8fafc';
      ctx.fillText(line, 128, 30 + i * 26);
    });
    tex.needsUpdate = true;
  };
  redraw(lines);
  return { sprite, redraw };
}

export class VoxelWorld {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);
    this.blocks = new Map(); // key -> { x, y, z, type, static, mesh }
    this.generators = [];
    this.drops = [];
    this.horizonGroup = new THREE.Group();
    this.scene.add(this.horizonGroup);
    this.dropsGroup = new THREE.Group();
    this.scene.add(this.dropsGroup);

    this.geo = new THREE.BoxGeometry(1, 1, 1);
    this.bedGeo = new THREE.BoxGeometry(0.98, 0.56, 0.98);
    this.mats = {
      [BLOCK.TURF]: new THREE.MeshLambertMaterial({ map: makePixelTex('#3da35d', '#2b7a44') }),
      [BLOCK.SOIL]: new THREE.MeshLambertMaterial({ map: makePixelTex('#7c5236', '#5e3c25') }),
      [BLOCK.BASALT]: new THREE.MeshLambertMaterial({ map: makePixelTex('#475569', '#334155') }),
      [BLOCK.TIMBER]: new THREE.MeshLambertMaterial({ map: makePixelTex('#c08543', '#8c5a27', 'planks') }),
      [BLOCK.STONE]: new THREE.MeshLambertMaterial({ map: makePixelTex('#94a3b8', '#475569', 'bricks') }),
      [BLOCK.WOOL_RED]: new THREE.MeshLambertMaterial({ map: makePixelTex('#dc2626', '#b91c1c', 'wool') }),
      [BLOCK.WOOL_BLUE]: new THREE.MeshLambertMaterial({ map: makePixelTex('#2563eb', '#1d4ed8', 'wool') }),
      [BLOCK.FORGE]: new THREE.MeshLambertMaterial({ map: makePixelTex('#f59e0b', '#78350f', 'core') }),
      [BLOCK.DIAMOND_CORE]: new THREE.MeshLambertMaterial({ map: makePixelTex('#06b6d4', '#cffafe', 'core'), emissive: 0x083344 }),
      [BLOCK.GLOW]: new THREE.MeshLambertMaterial({ map: makePixelTex('#fef08a', '#f59e0b', 'core'), emissive: 0x713f12 }),
      [BLOCK.BED_RED]: new THREE.MeshLambertMaterial({ map: makePixelTex('#ef4444', '#ffffff', 'wool') }),
      [BLOCK.BED_BLUE]: new THREE.MeshLambertMaterial({ map: makePixelTex('#3b82f6', '#ffffff', 'wool') }),
      [BLOCK.SHOP]: new THREE.MeshLambertMaterial({ map: makePixelTex('#eab308', '#1e293b', 'core') }),
      [BLOCK.QUARTZ]: new THREE.MeshLambertMaterial({ map: makePixelTex('#e2e8f0', '#94a3b8', 'bricks') }),
    };

    this.teams = {
      red: {
        name: 'Red',
        bedAlive: true,
        bedCells: [],
        spawn: new THREE.Vector3(0.5, 1.0, 26.5),
        forge: new THREE.Vector3(0.5, 1.2, 28.5),
        shopPos: new THREE.Vector3(-4.5, 1.5, 24.5),
        gravDir: -1,
        upgrades: { sharpness: 0, armor: 0, forge: 0 },
      },
      blue: {
        name: 'Blue',
        bedAlive: true,
        bedCells: [],
        spawn: new THREE.Vector3(0.5, 27.0, -26.5),
        forge: new THREE.Vector3(0.5, 26.8, -28.5),
        shopPos: new THREE.Vector3(4.5, 26.5, -24.5),
        gravDir: 1,
        upgrades: { sharpness: 0, armor: 0, forge: 0 },
      },
    };
  }

  clear() {
    for (const b of this.blocks.values()) this.group.remove(b.mesh);
    this.blocks.clear();
    this.horizonGroup.clear();
    this.dropsGroup.clear();
    this.generators = [];
    this.drops = [];
  }

  setBlock(x, y, z, type, isStatic = false) {
    const k = keyOf(x, y, z);
    const prev = this.blocks.get(k);
    if (prev) this.group.remove(prev.mesh);

    const isBed = type === BLOCK.BED_RED || type === BLOCK.BED_BLUE;
    const mesh = new THREE.Mesh(isBed ? this.bedGeo : this.geo, this.mats[type]);
    const yOff = isBed ? (type === BLOCK.BED_BLUE ? 0.72 : 0.28) : 0.5;
    mesh.position.set(x + 0.5, y + yOff, z + 0.5);
    this.group.add(mesh);
    const cell = { x, y, z, type, static: isStatic, mesh };
    this.blocks.set(k, cell);
    return cell;
  }

  removeBlock(x, y, z) {
    const k = keyOf(x, y, z);
    const cell = this.blocks.get(k);
    if (!cell) return null;
    this.group.remove(cell.mesh);
    this.blocks.delete(k);
    return cell;
  }

  getBlock(x, y, z) {
    return this.blocks.get(keyOf(x, y, z)) ?? null;
  }

  isSolid(x, y, z) {
    return this.blocks.has(keyOf(x, y, z));
  }

  generate() {
    this.clear();

    // Reset team states
    this.teams.red.bedAlive = true;
    this.teams.red.bedCells = [
      { x: 0, y: 1, z: 21 },
      { x: 0, y: 1, z: 20 },
    ];
    this.teams.red.upgrades = { sharpness: 0, armor: 0, forge: 0 };

    this.teams.blue.bedAlive = true;
    this.teams.blue.bedCells = [
      { x: 0, y: 27, z: -21 },
      { x: 0, y: 27, z: -20 },
    ];
    this.teams.blue.upgrades = { sharpness: 0, armor: 0, forge: 0 };

    // 1. RED BASE ISLAND (Lower upright, deck y = 0, centered at x=0, z=23)
    this.buildBaseIsland(0, 0, 23, -1, 'red');

    // 2. BLUE BASE ISLAND (Upper INVERTED, ceiling-deck y = 28, centered at x=0, z=-23)
    this.buildBaseIsland(0, 28, -23, 1, 'blue');

    // 3. TWO MID DIAMOND SHRINE ISLANDS along the Gravity Mid-Line (y = 14)
    this.buildDiamondIsland(-18, MID_Y, 0);
    this.buildDiamondIsland(18, MID_Y, 0);

    // 4. Visual Gravity Horizon Ring & Beacons at y = 14 (communicates the gravity flip line!)
    this.buildGravityHorizon();

    // 5. Generators: Base Forges (Iron 2s, Gold 8s) + Mid Diamond Shrines (Diamond 12s)
    this.generators = [
      { kind: 'iron', team: 'red', pos: this.teams.red.forge.clone(), timer: 0.4, interval: 2.0 },
      { kind: 'gold', team: 'red', pos: this.teams.red.forge.clone(), timer: 4.0, interval: 8.0 },
      { kind: 'iron', team: 'blue', pos: this.teams.blue.forge.clone(), timer: 0.4, interval: 2.0 },
      { kind: 'gold', team: 'blue', pos: this.teams.blue.forge.clone(), timer: 4.0, interval: 8.0 },
      this.makeDiamondGen(-18, MID_Y, 0),
      this.makeDiamondGen(18, MID_Y, 0),
    ];

    // Pre-seed initial starter Iron & Gold in Red Forge so players can buy wool right away
    this.spawnDrop('iron', 0.5, 1.35, 28.5, 4);
    this.spawnDrop('gold', 0.5, 1.35, 28.5, 1);
  }

  buildBaseIsland(cx, deckY, cz, gravDir, team) {
    // gravDir = -1 (upright Red: top at deckY, island tapers to deckY - 6, structures at deckY + h)
    // gravDir = +1 (inverted Blue: standing surface at underside of deckY, island tapers UP to deckY + 6, structures hang at deckY - h)
    const up = -gravDir; // +1 for Red, -1 for Blue
    const wool = team === 'red' ? BLOCK.WOOL_RED : BLOCK.WOOL_BLUE;
    const bed = team === 'red' ? BLOCK.BED_RED : BLOCK.BED_BLUE;
    const towardMidZ = team === 'red' ? -1 : 1;

    // Tapered floating island body (15x15 diamond-rounded plateau)
    for (let dx = -7; dx <= 7; dx++) {
      for (let dz = -7; dz <= 7; dz++) {
        const dist = Math.hypot(dx, dz);
        if (dist > 7.6) continue;
        const depth = Math.max(1, Math.round(5.8 - dist * 0.65));
        for (let d = 0; d < depth; d++) {
          const y = deckY - up * d;
          let type = BLOCK.BASALT;
          if (d === 0) {
            type = dist > 6.3 ? wool : Math.abs(dx) <= 1 ? BLOCK.STONE : BLOCK.TURF;
          } else if (d === 1) {
            type = BLOCK.SOIL;
          }
          this.setBlock(cx + dx, y, cz + dz, type, true);
        }
      }
    }

    // Rear Forge Chamber + Glowing Archway
    const rearZ = cz - towardMidZ * 5;
    for (let dx = -3; dx <= 3; dx++) {
      this.setBlock(cx + dx, deckY, rearZ, BLOCK.QUARTZ, true);
      for (let h = 1; h <= 4; h++) {
        if (Math.abs(dx) === 3 || h === 4) {
          this.setBlock(cx + dx, deckY + up * h, rearZ - towardMidZ, h === 4 ? wool : BLOCK.STONE, true);
        }
      }
    }
    this.setBlock(cx, deckY, rearZ, BLOCK.FORGE, true);
    this.setBlock(cx - 3, deckY + up * 3, rearZ, BLOCK.GLOW, true);
    this.setBlock(cx + 3, deckY + up * 3, rearZ, BLOCK.GLOW, true);

    // Side Towers / Spires for dramatic silhouette from across the void
    for (const sx of [-6, 6]) {
      for (let h = 1; h <= 5; h++) {
        this.setBlock(cx + sx, deckY + up * h, cz - towardMidZ * 2, h === 5 ? BLOCK.GLOW : BLOCK.STONE, true);
      }
      this.setBlock(cx + sx, deckY + up * 6, cz - towardMidZ * 2, wool, true);
    }

    // Shop Pedestal + Floating Label
    const shopX = team === 'red' ? -5 : 4;
    const shopZ = cz - towardMidZ * 1;
    this.setBlock(shopX, deckY + up * 1, shopZ, BLOCK.SHOP, true);
    const shopLabel = makeTextSprite([`${team.toUpperCase()} SHOP`, 'RMB or [B]'], '#facc15');
    shopLabel.sprite.position.set(shopX + 0.5, deckY + up * 2.8, shopZ + 0.5);
    this.horizonGroup.add(shopLabel.sprite);

    // Team Bed (2 blocks) + Starter Defense Arch (breakable!)
    const bedCells = this.teams[team].bedCells;
    for (const c of bedCells) {
      this.setBlock(c.x, c.y, c.z, bed, false);
    }
    // Starter timber defense cap on Blue's bed so breaking through feels rewarding
    if (team === 'blue') {
      this.setBlock(-1, deckY + up * 1, -21, BLOCK.TIMBER, false);
      this.setBlock(1, deckY + up * 1, -21, BLOCK.TIMBER, false);
      this.setBlock(0, deckY + up * 2, -21, BLOCK.WOOL_BLUE, false);
    }

    // Front Launch Ramp (3 starter upward-bridging steps toward the Gravity Mid-Line!)
    for (let step = 0; step < 3; step++) {
      const z = cz + towardMidZ * (8 + step);
      const y = deckY + up * (step + 1);
      this.setBlock(0, y, z, wool, false);
    }
  }

  buildDiamondIsland(cx, midY, cz) {
    // Symmetric double-sided crystal island sitting right at y = 14
    for (let dx = -4; dx <= 4; dx++) {
      for (let dz = -4; dz <= 4; dz++) {
        const dist = Math.hypot(dx, dz);
        if (dist > 4.4) continue;
        const isEdge = dist > 3.2;
        this.setBlock(cx + dx, midY, cz + dz, isEdge ? BLOCK.QUARTZ : BLOCK.STONE, true);
        if (dist <= 2.3) {
          this.setBlock(cx + dx, midY - 1, cz + dz, BLOCK.BASALT, true);
          this.setBlock(cx + dx, midY + 1, cz + dz, BLOCK.BASALT, true);
        }
      }
    }
    this.setBlock(cx, midY, cz, BLOCK.DIAMOND_CORE, true);
    // 4 Corner Cyan/Glow Pillars
    for (const [px, pz] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) {
      this.setBlock(cx + px, midY + 1, cz + pz, BLOCK.STONE, true);
      this.setBlock(cx + px, midY + 2, cz + pz, BLOCK.GLOW, true);
      this.setBlock(cx + px, midY - 1, cz + pz, BLOCK.STONE, true);
      this.setBlock(cx + px, midY - 2, cz + pz, BLOCK.GLOW, true);
    }
  }

  makeDiamondGen(x, y, z) {
    const holo = makeTextSprite(['DIAMOND', 'Spawns in 12s'], '#22d3ee');
    holo.sprite.position.set(x + 0.5, y + 3.4, z + 0.5);
    this.horizonGroup.add(holo.sprite);

    const crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.42, 0),
      new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x0891b2, roughness: 0.2 }),
    );
    crystal.position.set(x + 0.5, y + 2.1, z + 0.5);
    this.horizonGroup.add(crystal);

    return {
      kind: 'diamond',
      team: null,
      pos: new THREE.Vector3(x + 0.5, y + 1.4, z + 0.5),
      timer: 5.0,
      interval: 12.0,
      holo,
      crystal,
      lastShownSec: -1,
    };
  }

  buildGravityHorizon() {
    // Glowing cyan horizon ring at y = MID_Y (14) so gravity flip altitude is unmistakably clear!
    const ringGeo = new THREE.RingGeometry(24.5, 25.3, 64);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, MID_Y, 0);
    this.horizonGroup.add(ring);

    // Subtle translucent grid lines along mid-line plane
    const grid = new THREE.GridHelper(64, 16, 0x22d3ee, 0x0e7490);
    grid.position.set(0, MID_Y, 0);
    grid.material.transparent = true;
    grid.material.opacity = 0.16;
    this.horizonGroup.add(grid);

    const midSign = makeTextSprite(['▲ GRAVITY FLIP LINE ▲', 'Y = 14 · CROSS TO INVERT'], '#22d3ee');
    midSign.sprite.position.set(0, MID_Y + 0.4, 0);
    midSign.sprite.scale.set(5.2, 1.7, 1);
    this.horizonGroup.add(midSign.sprite);
  }

  spawnDrop(kind, x, y, z, amount = 1) {
    const color = kind === 'diamond' ? 0x22d3ee : kind === 'gold' ? 0xfacc15 : 0xe2e8f0;
    const geo = kind === 'diamond'
      ? new THREE.OctahedronGeometry(0.24, 0)
      : new THREE.BoxGeometry(0.32, 0.16, 0.22);
    const mat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.25, roughness: 0.25 });
    const mesh = new THREE.Mesh(geo, mat);
    const ox = (Math.random() - 0.5) * 1.0;
    const oz = (Math.random() - 0.5) * 1.0;
    mesh.position.set(x + ox, y, z + oz);
    this.dropsGroup.add(mesh);
    this.drops.push({ kind, amount, baseY: y, phase: Math.random() * 6, mesh });
  }

  updateGenerators(dt, time) {
    for (const g of this.generators) {
      const speedMult = g.team && this.teams[g.team].upgrades.forge > 0 ? 1.85 : 1.0;
      g.timer += dt * speedMult;
      if (g.crystal) {
        g.crystal.rotation.y = time * 1.8;
        g.crystal.position.y = MID_Y + 2.1 + Math.sin(time * 2.5) * 0.2;
      }
      if (g.holo) {
        const rem = Math.max(1, Math.ceil((g.interval - g.timer) / speedMult));
        if (rem !== g.lastShownSec) {
          g.lastShownSec = rem;
          g.holo.redraw(['DIAMOND', `Spawns in ${rem}s`]);
        }
      }
      if (g.timer >= g.interval) {
        g.timer = 0;
        // Cap dropped stack clutter at each generator
        const nearby = this.drops.filter((d) => d.kind === g.kind && d.mesh.position.distanceTo(g.pos) < 3.2);
        if (nearby.length < 6) {
          this.spawnDrop(g.kind, g.pos.x, g.pos.y, g.pos.z, 1);
        }
      }
    }

    for (const d of this.drops) {
      d.mesh.rotation.y = time * 2.2 + d.phase;
      d.mesh.position.y = d.baseY + Math.sin(time * 3 + d.phase) * 0.12;
    }
  }

  collectDropsNear(pos, radius, bag, onPickup) {
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      if (d.mesh.position.distanceTo(pos) <= radius) {
        bag[d.kind] = (bag[d.kind] || 0) + d.amount;
        this.dropsGroup.remove(d.mesh);
        this.drops.splice(i, 1);
        onPickup?.(d.kind);
      }
    }
  }

  raycast(origin, dir, maxDist = 5.5) {
    const step = 0.08;
    let prevX = Math.floor(origin.x);
    let prevY = Math.floor(origin.y);
    let prevZ = Math.floor(origin.z);
    for (let t = 0.2; t <= maxDist; t += step) {
      const px = origin.x + dir.x * t;
      const py = origin.y + dir.y * t;
      const pz = origin.z + dir.z * t;
      const bx = Math.floor(px);
      const by = Math.floor(py);
      const bz = Math.floor(pz);
      if (bx !== prevX || by !== prevY || bz !== prevZ) {
        const block = this.getBlock(bx, by, bz);
        if (block) {
          return {
            block,
            x: bx,
            y: by,
            z: bz,
            placeX: prevX,
            placeY: prevY,
            placeZ: prevZ,
            dist: t,
          };
        }
        prevX = bx;
        prevY = by;
        prevZ = bz;
      }
    }
    return null;
  }

  destroyBed(team) {
    const t = this.teams[team];
    if (!t || !t.bedAlive) return false;
    t.bedAlive = false;
    for (const c of t.bedCells) this.removeBlock(c.x, c.y, c.z);
    return true;
  }
}
