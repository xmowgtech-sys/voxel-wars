// Procedural 4-island Gravity-Flip Sky Bedwars voxel world with InstancedMesh castle architecture,
// classic pixel-art textures, 3D beds, striped market stalls, pixel-skinned NPCs, trees & Diamond Temples
import * as THREE from 'three';

export const MID_Y = 14; // Crossing y >= 14 flips gravity UP (+1) onto inverted Blue Citadel

export const BLOCK = {
  TURF: 1,
  SOIL: 2,
  COBBLE: 3,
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
  LOG: 15,
  LEAVES: 16,
  ENDSTONE: 17,
  TURF_INV: 18,
  MOSSY: 19,
  SPRUCE: 20,
  WOOL_WHITE: 21,
};

export const BLOCK_HARDNESS = {
  [BLOCK.WOOL_RED]: 0.30,
  [BLOCK.WOOL_BLUE]: 0.30,
  [BLOCK.WOOL_WHITE]: 0.30,
  [BLOCK.TIMBER]: 0.68,
  [BLOCK.SPRUCE]: 0.72,
  [BLOCK.ENDSTONE]: 1.25,
  [BLOCK.STONE]: 1.40,
  [BLOCK.COBBLE]: 1.50,
  [BLOCK.MOSSY]: 1.50,
  [BLOCK.BED_RED]: 0.50,
  [BLOCK.BED_BLUE]: 0.50,
  [BLOCK.TURF]: 0.65,
  [BLOCK.TURF_INV]: 0.65,
  [BLOCK.SOIL]: 0.65,
  [BLOCK.QUARTZ]: 1.35,
  [BLOCK.LOG]: 0.9,
  [BLOCK.LEAVES]: 0.2,
};

export const keyOf = (x, y, z) => `${x},${y},${z}`;

function makePixelTex(drawFn, size = 16) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  drawFn(ctx, size);
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function seededNoise(seedStr) {
  let seed = seedStr.split('').reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) & 0x7fffffff, 17);
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed & 1023) / 1024;
  };
}

function noiseTex(base, dark, light, pattern = 'noise') {
  return makePixelTex((ctx) => {
    const rand = seededNoise(base + dark + pattern);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 16, 16);
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const r = rand();
        if (pattern === 'planks') {
          const seam = y % 4 === 0 || (x === 7 && y < 8) || (x === 14 && y >= 8 && y < 12) || (x === 3 && y >= 12);
          ctx.fillStyle = seam ? dark : r > 0.72 ? light : r < 0.2 ? dark : base;
          ctx.fillRect(x, y, 1, 1);
        } else if (pattern === 'stonebrick') {
          // Clean, classic warm chiseled ashlar stone bricks
          const row = Math.floor(y / 8);
          const ox = (x + row * 8) % 16;
          const oy = y % 8;
          if (oy === 0 || ox === 0) ctx.fillStyle = dark;
          else if (oy === 1 || ox === 1) ctx.fillStyle = light;
          else if (r > 0.84) ctx.fillStyle = light;
          else if (r < 0.14) ctx.fillStyle = dark;
          else continue;
          ctx.fillRect(x, y, 1, 1);
        } else if (pattern === 'cobble' || pattern === 'mossy') {
          const cell = ((Math.floor(x / 4) * 7 + Math.floor(y / 4) * 13) % 5);
          const edge = x % 4 === 0 || y % 4 === (cell % 2);
          if (pattern === 'mossy' && r > 0.74 && (x + y) % 3 !== 0) ctx.fillStyle = '#3d8b40';
          else if (edge) ctx.fillStyle = dark;
          else if (r > 0.65) ctx.fillStyle = light;
          else if (r < 0.25) ctx.fillStyle = dark;
          else continue;
          ctx.fillRect(x, y, 1, 1);
        } else if (pattern === 'wool') {
          const weave = (x + y * 2) % 3 === 0;
          if (weave && r > 0.35) ctx.fillStyle = dark;
          else if (r > 0.78) ctx.fillStyle = light;
          else continue;
          ctx.fillRect(x, y, 1, 1);
        } else if (pattern === 'bark') {
          if (x % 3 === 0 && r > 0.22) ctx.fillStyle = dark;
          else if (x % 4 === 1 && r > 0.62) ctx.fillStyle = light;
          else continue;
          ctx.fillRect(x, y, 1, 1);
        } else if (pattern === 'leaves') {
          if (r < 0.28) ctx.fillStyle = dark;
          else if (r > 0.70) ctx.fillStyle = light;
          else continue;
          ctx.fillRect(x, y, 1, 1);
        } else if (pattern === 'forge') {
          const frame = x <= 1 || y <= 1 || x >= 14 || y >= 14;
          const grate = x >= 3 && x <= 12 && y >= 3 && y <= 12 && (x % 2 === 0 || y % 2 === 0);
          ctx.fillStyle = frame ? dark : grate ? light : base;
          ctx.fillRect(x, y, 1, 1);
        } else if (pattern === 'lantern') {
          const border = x <= 1 || y <= 1 || x >= 14 || y >= 14;
          const core = x >= 4 && x <= 11 && y >= 4 && y <= 11;
          ctx.fillStyle = border ? dark : core ? light : base;
          ctx.fillRect(x, y, 1, 1);
        } else if (pattern === 'diamond') {
          const border = x === 0 || y === 0 || x === 15 || y === 15;
          const gem = Math.abs(x - 7.5) + Math.abs(y - 7.5) <= 4.5;
          ctx.fillStyle = border ? dark : gem ? light : base;
          ctx.fillRect(x, y, 1, 1);
        } else {
          if (r > 0.72) ctx.fillStyle = light;
          else if (r < 0.26) ctx.fillStyle = dark;
          else continue;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
  });
}

function grassSideTex(inverted = false) {
  return makePixelTex((ctx) => {
    const rand = seededNoise(inverted ? 'grass_inv' : 'grass_up');
    ctx.fillStyle = '#85583a';
    ctx.fillRect(0, 0, 16, 16);
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const r = rand();
        if (r < 0.24) { ctx.fillStyle = '#684228'; ctx.fillRect(x, y, 1, 1); }
        else if (r > 0.82) { ctx.fillStyle = '#9c6c4a'; ctx.fillRect(x, y, 1, 1); }
      }
    }
    for (let x = 0; x < 16; x++) {
      const depth = 3 + Math.floor(rand() * 3);
      for (let d = 0; d < depth; d++) {
        const y = inverted ? 15 - d : d;
        ctx.fillStyle = d === 0 ? '#65c452' : d === depth - 1 ? '#368a39' : '#4ca843';
        ctx.fillRect(x, y, 1, 1);
      }
    }
  });
}

export function makeTextSprite(lines, borderHex = '#22d3ee', bgAlpha = 0.76) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 84;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.8, 0.92, 1);

  const redraw = (newLines) => {
    ctx.clearRect(0, 0, 256, 84);
    ctx.fillStyle = `rgba(10, 14, 24, ${bgAlpha})`;
    ctx.fillRect(6, 6, 244, 72);
    ctx.strokeStyle = borderHex;
    ctx.lineWidth = 3;
    ctx.strokeRect(7, 7, 242, 70);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    newLines.forEach((line, i) => {
      ctx.font = i === 0 ? 'bold 19px monospace' : 'bold 15px monospace';
      ctx.fillStyle = i === 0 ? borderHex : '#f8fafc';
      ctx.fillText(line, 128, 27 + i * 24);
    });
    tex.needsUpdate = true;
  };
  redraw(lines);
  return { sprite, redraw };
}

function buildBedPartMesh(team, isHead, inverted) {
  const grp = new THREE.Group();
  const quiltColor = team === 'red' ? 0xdc2626 : 0x2563eb;
  const trimColor = team === 'red' ? 0x991b1b : 0x1d4ed8;
  const woodMat = new THREE.MeshLambertMaterial({ color: 0x8b5a2b });
  const quiltMat = new THREE.MeshLambertMaterial({ color: quiltColor });
  const trimMat = new THREE.MeshLambertMaterial({ color: trimColor });
  const pillowMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc });

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.16, 0.96), woodMat);
  base.position.y = -0.22;
  grp.add(base);
  for (const lx of [-0.38, 0.38]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.16), woodMat);
    leg.position.set(lx, -0.39, isHead ? 0.36 : -0.36);
    grp.add(leg);
  }

  if (isHead) {
    const headboard = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.42, 0.12), woodMat);
    headboard.position.set(0, -0.04, 0.42);
    const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.26, 0.48), pillowMat);
    pillow.position.set(0, -0.01, 0.12);
    const quiltEdge = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.28, 0.38), quiltMat);
    quiltEdge.position.set(0, -0.01, -0.31);
    grp.add(headboard, pillow, quiltEdge);
  } else {
    const quilt = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.28, 0.96), quiltMat);
    quilt.position.y = -0.01;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.10, 0.22), trimMat);
    stripe.position.set(0, 0.08, -0.25);
    grp.add(quilt, stripe);
  }

  if (inverted) {
    grp.rotation.z = Math.PI;
    grp.rotation.y = Math.PI;
  }
  return grp;
}

// Detailed pixel-textured Merchant NPC (hooded robe, pixel face with brows/eyes/beard, belted tunic, boots)
function buildMerchantNpc(robeHex, trimHex, gemHex, inverted) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const faceTex = makePixelTex((ctx) => {
    ctx.fillStyle = '#e4b386';
    ctx.fillRect(0, 0, 8, 8);
    // Hood rim & thick brow
    ctx.fillStyle = robeHex;
    ctx.fillRect(0, 0, 8, 2);
    ctx.fillStyle = '#4a2f1b';
    ctx.fillRect(1, 2, 6, 1);
    // Eyes with white sclera + emerald/dark pupil
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(1, 3, 2, 1);
    ctx.fillRect(5, 3, 2, 1);
    ctx.fillStyle = '#15803d';
    ctx.fillRect(2, 3, 1, 1);
    ctx.fillRect(5, 3, 1, 1);
    // Nose bridge & trimmed beard
    ctx.fillStyle = '#c99364';
    ctx.fillRect(3, 4, 2, 2);
    ctx.fillStyle = '#5c3c24';
    ctx.fillRect(1, 6, 6, 2);
    ctx.fillStyle = '#3b2414';
    ctx.fillRect(3, 6, 2, 1);
  }, 8);

  const robeTex = makePixelTex((ctx) => {
    ctx.fillStyle = robeHex;
    ctx.fillRect(0, 0, 8, 8);
    ctx.fillStyle = trimHex;
    ctx.fillRect(3, 0, 2, 8);
    ctx.fillStyle = '#3b2414';
    ctx.fillRect(0, 5, 8, 1);
    ctx.fillStyle = gemHex;
    ctx.fillRect(3, 5, 2, 1);
  }, 8);

  const hoodMat = new THREE.MeshLambertMaterial({ color: robeHex });
  const robeMat = new THREE.MeshLambertMaterial({ map: robeTex });
  const bootMat = new THREE.MeshLambertMaterial({ color: 0x3b2414 });

  // Head with crisp pixel face on +Z
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.46), [
    hoodMat, hoodMat, hoodMat, hoodMat,
    new THREE.MeshLambertMaterial({ map: faceTex }),
    hoodMat,
  ]);
  head.position.y = 0.65;

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.72, 0.32), robeMat);
  torso.position.y = 0.06;

  // Folded merchant sleeves across chest
  const sleeves = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.24, 0.34), robeMat);
  sleeves.position.set(0, 0.18, 0.08);

  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.56, 0.24), bootMat);
  legL.position.set(-0.14, -0.58, 0);
  const legR = legL.clone();
  legR.position.x = 0.14;

  body.add(head, torso, sleeves, legL, legR);
  if (inverted) body.rotation.z = Math.PI;
  return root;
}

export class VoxelWorld {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.staticGroup = new THREE.Group();
    this.scene.add(this.staticGroup);
    this.scene.add(this.group);
    this.blocks = new Map();
    this.generators = [];
    this.drops = [];
    this.horizonGroup = new THREE.Group();
    this.scene.add(this.horizonGroup);
    this.dropsGroup = new THREE.Group();
    this.scene.add(this.dropsGroup);

    this.geo = new THREE.BoxGeometry(1, 1, 1);

    // Preserve the exact wool and grass textures the user loved, and elevate stone/cobble/wood/mossy!
    const grassTop = new THREE.MeshLambertMaterial({ map: noiseTex('#52b548', '#3c9435', '#76d160') });
    const dirtMat = new THREE.MeshLambertMaterial({ map: noiseTex('#865a3c', '#684229', '#9f6e4d') });
    const grassSideUp = new THREE.MeshLambertMaterial({ map: grassSideTex(false) });
    const grassSideInv = new THREE.MeshLambertMaterial({ map: grassSideTex(true) });
    const logSide = new THREE.MeshLambertMaterial({ map: noiseTex('#6e4b2e', '#4c321d', '#865e3d', 'bark') });
    const logCap = new THREE.MeshLambertMaterial({ map: noiseTex('#a97d50', '#6e4b2e', '#c69a68') });

    this.mats = {
      [BLOCK.TURF]: [grassSideUp, grassSideUp, grassTop, dirtMat, grassSideUp, grassSideUp],
      [BLOCK.TURF_INV]: [grassSideInv, grassSideInv, dirtMat, grassTop, grassSideInv, grassSideInv],
      [BLOCK.SOIL]: dirtMat,
      [BLOCK.COBBLE]: new THREE.MeshLambertMaterial({ map: noiseTex('#7b8591', '#565f6b', '#9aa4b0', 'cobble') }),
      [BLOCK.MOSSY]: new THREE.MeshLambertMaterial({ map: noiseTex('#707c82', '#4c575c', '#8f9ba1', 'mossy') }),
      [BLOCK.TIMBER]: new THREE.MeshLambertMaterial({ map: noiseTex('#c98f4b', '#8d5b28', '#e0a964', 'planks') }),
      [BLOCK.SPRUCE]: new THREE.MeshLambertMaterial({ map: noiseTex('#7b5230', '#4f331c', '#94653d', 'planks') }),
      [BLOCK.STONE]: new THREE.MeshLambertMaterial({ map: noiseTex('#9aa2ab', '#717982', '#b7bfc7', 'stonebrick') }),
      [BLOCK.ENDSTONE]: new THREE.MeshLambertMaterial({ map: noiseTex('#e4dfaa', '#bfb779', '#f4f0c8') }),
      [BLOCK.WOOL_RED]: new THREE.MeshLambertMaterial({ map: noiseTex('#dc2626', '#b91c1c', '#ef4444', 'wool') }),
      [BLOCK.WOOL_BLUE]: new THREE.MeshLambertMaterial({ map: noiseTex('#2563eb', '#1d4ed8', '#3b82f6', 'wool') }),
      [BLOCK.WOOL_WHITE]: new THREE.MeshLambertMaterial({ map: noiseTex('#f1f5f9', '#cbd5e1', '#ffffff', 'wool') }),
      [BLOCK.FORGE]: new THREE.MeshLambertMaterial({ map: noiseTex('#f59e0b', '#475569', '#fef08a', 'forge'), emissive: 0x451a03 }),
      [BLOCK.DIAMOND_CORE]: new THREE.MeshLambertMaterial({ map: noiseTex('#0891b2', '#164e63', '#67e8f9', 'diamond'), emissive: 0x0e4f63 }),
      [BLOCK.GLOW]: new THREE.MeshLambertMaterial({ map: noiseTex('#fde047', '#b45309', '#fef9c3', 'lantern'), emissive: 0x854d0e }),
      [BLOCK.BED_RED]: new THREE.MeshLambertMaterial({ color: 0xdc2626 }),
      [BLOCK.BED_BLUE]: new THREE.MeshLambertMaterial({ color: 0x2563eb }),
      [BLOCK.SHOP]: new THREE.MeshLambertMaterial({ map: noiseTex('#eab308', '#713f12', '#fef08a', 'stonebrick') }),
      [BLOCK.QUARTZ]: new THREE.MeshLambertMaterial({ map: noiseTex('#eef2f6', '#cbd5e1', '#ffffff', 'stonebrick') }),
      [BLOCK.LOG]: [logSide, logSide, logCap, logCap, logSide, logSide],
      [BLOCK.LEAVES]: new THREE.MeshLambertMaterial({ map: noiseTex('#2f8f3b', '#1e6b29', '#4db853', 'leaves') }),
    };

    this.teams = {
      red: {
        name: 'Red',
        bedAlive: true,
        bedCells: [],
        spawn: new THREE.Vector3(0.5, 1.0, 27.5),
        forge: new THREE.Vector3(0.5, 1.25, 30.5),
        shopPos: new THREE.Vector3(-5.5, 1.5, 25.5),
        gravDir: -1,
        upgrades: { sharpness: 0, armor: 0, forge: 0 },
      },
      blue: {
        name: 'Blue',
        bedAlive: true,
        bedCells: [],
        spawn: new THREE.Vector3(0.5, 27.0, -27.5),
        forge: new THREE.Vector3(0.5, 26.75, -30.5),
        shopPos: new THREE.Vector3(5.5, 26.5, -25.5),
        gravDir: 1,
        upgrades: { sharpness: 0, armor: 0, forge: 0 },
      },
    };
  }

  clear() {
    for (const b of this.blocks.values()) {
      if (b.mesh) this.group.remove(b.mesh);
    }
    this.blocks.clear();
    this.staticGroup.clear();
    this.horizonGroup.clear();
    this.dropsGroup.clear();
    this.generators = [];
    this.drops = [];
  }

  // Static terrain blocks are stored without individual meshes and batched via InstancedMesh for 60fps castle detail!
  setBlock(x, y, z, type, isStatic = false, meta = null) {
    const k = keyOf(x, y, z);
    const prev = this.blocks.get(k);
    if (prev && prev.mesh) this.group.remove(prev.mesh);

    let mesh = null;
    if (!isStatic) {
      if (type === BLOCK.BED_RED || type === BLOCK.BED_BLUE) {
        const team = type === BLOCK.BED_RED ? 'red' : 'blue';
        mesh = buildBedPartMesh(team, Boolean(meta?.isHead), team === 'blue');
        mesh.position.set(x + 0.5, y + 0.5, z + 0.5);
      } else {
        mesh = new THREE.Mesh(this.geo, this.mats[type]);
        mesh.position.set(x + 0.5, y + 0.5, z + 0.5);
      }
      this.group.add(mesh);
    }

    const cell = { x, y, z, type, static: isStatic, mesh };
    this.blocks.set(k, cell);
    return cell;
  }

  rebuildStaticMeshes() {
    this.staticGroup.clear();
    const buckets = new Map();
    for (const b of this.blocks.values()) {
      if (!b.static) continue;
      // Cull completely buried interior blocks so draw & vertex counts stay tiny!
      if (
        this.isSolid(b.x + 1, b.y, b.z) &&
        this.isSolid(b.x - 1, b.y, b.z) &&
        this.isSolid(b.x, b.y + 1, b.z) &&
        this.isSolid(b.x, b.y - 1, b.z) &&
        this.isSolid(b.x, b.y, b.z + 1) &&
        this.isSolid(b.x, b.y, b.z - 1)
      ) {
        continue;
      }
      let list = buckets.get(b.type);
      if (!list) {
        list = [];
        buckets.set(b.type, list);
      }
      list.push(b);
    }

    const dummy = new THREE.Object3D();
    for (const [type, cells] of buckets) {
      const inst = new THREE.InstancedMesh(this.geo, this.mats[type], cells.length);
      for (let i = 0; i < cells.length; i++) {
        dummy.position.set(cells[i].x + 0.5, cells[i].y + 0.5, cells[i].z + 0.5);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
      this.staticGroup.add(inst);
    }
  }

  removeBlock(x, y, z) {
    const k = keyOf(x, y, z);
    const cell = this.blocks.get(k);
    if (!cell) return null;
    if (cell.mesh) this.group.remove(cell.mesh);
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

    this.teams.red.bedAlive = true;
    this.teams.red.bedCells = [
      { x: 0, y: 1, z: 22, isHead: true },
      { x: 0, y: 1, z: 21, isHead: false },
    ];
    this.teams.red.upgrades = { sharpness: 0, armor: 0, forge: 0 };

    this.teams.blue.bedAlive = true;
    this.teams.blue.bedCells = [
      { x: 0, y: 27, z: -22, isHead: true },
      { x: 0, y: 27, z: -21, isHead: false },
    ];
    this.teams.blue.upgrades = { sharpness: 0, armor: 0, forge: 0 };

    // 1. RED CASTLE ISLAND (Lower upright, deck y = 0, centered at z = 25)
    this.buildBaseIsland(0, 0, 25, -1, 'red');

    // 2. BLUE SKY CITADEL (Upper INVERTED, ceiling-deck y = 28, centered at z = -25)
    this.buildBaseIsland(0, 28, -25, 1, 'blue');

    // 3. TWO MID DIAMOND TEMPLES along the Gravity Flip Line (y = 14)
    this.buildDiamondIsland(-19, MID_Y, 0);
    this.buildDiamondIsland(19, MID_Y, 0);

    // Batch all static terrain/castle blocks into ~18 ultra-fast InstancedMeshes!
    this.rebuildStaticMeshes();

    // 4. Shimmering Gravity Horizon Ring at y = 14
    this.buildGravityHorizon();

    // 5. Generators: Base Forges (Iron 2s, Gold 8s) + Mid Diamond Temples (Diamond 12s)
    this.generators = [
      { kind: 'iron', team: 'red', pos: this.teams.red.forge.clone(), timer: 0.4, interval: 2.0 },
      { kind: 'gold', team: 'red', pos: this.teams.red.forge.clone(), timer: 4.0, interval: 8.0 },
      { kind: 'iron', team: 'blue', pos: this.teams.blue.forge.clone(), timer: 0.4, interval: 2.0 },
      { kind: 'gold', team: 'blue', pos: this.teams.blue.forge.clone(), timer: 4.0, interval: 8.0 },
      this.makeDiamondGen(-19, MID_Y, 0),
      this.makeDiamondGen(19, MID_Y, 0),
    ];

    this.spawnDrop('iron', 0.5, 1.35, 30.5, 4);
    this.spawnDrop('gold', 0.5, 1.35, 30.5, 1);
  }

  buildBaseIsland(cx, deckY, cz, gravDir, team) {
    const up = -gravDir; // +1 upright Red, -1 inverted Blue
    const inverted = gravDir === 1;
    const turf = inverted ? BLOCK.TURF_INV : BLOCK.TURF;
    const wool = team === 'red' ? BLOCK.WOOL_RED : BLOCK.WOOL_BLUE;
    const bed = team === 'red' ? BLOCK.BED_RED : BLOCK.BED_BLUE;
    const towardMidZ = team === 'red' ? -1 : 1;

    // 1. Sculpted Floating Sky Island (19x17 lush plateau + craggy mossy cobble underside)
    for (let dx = -9; dx <= 9; dx++) {
      for (let dz = -8; dz <= 8; dz++) {
        const dist = Math.hypot(dx * 0.88, dz * 0.96);
        if (dist > 8.4) continue;
        const crag = ((Math.abs(dx * 7 + dz * 11) % 3) - 1) * 0.55;
        const depth = Math.max(1, Math.round(7.4 - dist * 0.72 + crag));
        for (let d = 0; d < depth; d++) {
          const y = deckY - up * d;
          let type = (dx + dz + d) % 4 === 0 ? BLOCK.MOSSY : BLOCK.COBBLE;
          if (d === 0) {
            if (dist > 7.55) type = BLOCK.STONE;
            else if (Math.abs(dx) <= 1 && dz * towardMidZ >= -6) type = BLOCK.STONE;
            else if (Math.abs(dx) <= 2 && Math.abs(dz - towardMidZ * 3) <= 2) type = BLOCK.QUARTZ;
            else type = turf;
          } else if (d === 1) {
            type = BLOCK.SOIL;
          }
          this.setBlock(cx + dx, y, cz + dz, type, true);
        }
      }
    }

    // 2. Medieval Spawn & Forge Keep (stone-brick hall + pitched gable roof + glowing forge grate)
    const rearZ = cz - towardMidZ * 5;
    for (let dx = -4; dx <= 4; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const z = rearZ - towardMidZ * dz;
        this.setBlock(cx + dx, deckY, z, Math.abs(dx) <= 1 && dz === 0 ? BLOCK.FORGE : BLOCK.STONE, true);
      }
      // Back & side walls with warm glow windows
      for (let h = 1; h <= 4; h++) {
        if (Math.abs(dx) === 4) {
          this.setBlock(cx + dx, deckY + up * h, rearZ - towardMidZ, h === 4 ? BLOCK.LOG : BLOCK.STONE, true);
          this.setBlock(cx + dx, deckY + up * h, rearZ + towardMidZ, h === 3 ? BLOCK.GLOW : BLOCK.LOG, true);
        } else if (Math.abs(dx) <= 3 && (h === 1 || Math.abs(dx) >= 2)) {
          this.setBlock(cx + dx, deckY + up * h, rearZ - towardMidZ * 2, h === 3 && Math.abs(dx) === 2 ? BLOCK.GLOW : BLOCK.STONE, true);
        }
      }
      // Pitched Spruce + Team Wool Castle Gable Roof
      const roofH = 5 + Math.max(0, 3 - Math.floor(Math.abs(dx) * 0.75));
      for (let dz = -2; dz <= 1; dz++) {
        const isEdge = Math.abs(dx) === 4 || dz === -2 || dz === 1;
        this.setBlock(cx + dx, deckY + up * roofH, rearZ - towardMidZ * dz, isEdge ? BLOCK.SPRUCE : wool, true);
      }
    }
    // Roof ridge beam & team banner finial
    for (let dz = -2; dz <= 1; dz++) {
      this.setBlock(cx, deckY + up * 8, rearZ - towardMidZ * dz, BLOCK.SPRUCE, true);
    }
    this.setBlock(cx, deckY + up * 9, rearZ + towardMidZ, wool, true);
    const forgeSign = makeTextSprite([`${team.toUpperCase()} FORGE`, 'IRON 2s · GOLD 8s'], '#facc15', 0.65);
    forgeSign.sprite.position.set(cx + 0.5, deckY + up * 3.1, rearZ + 0.5);
    this.horizonGroup.add(forgeSign.sprite);

    // 3. Crenellated 3x3 Corner Castle Watchtowers (flanking the base with real battlements & lanterns)
    for (const sx of [-7, 7]) {
      const tz = cz - towardMidZ * 2;
      for (let h = 1; h <= 6; h++) {
        for (let tx = -1; tx <= 1; tx++) {
          for (let tzOff = -1; tzOff <= 1; tzOff++) {
            const isCorner = Math.abs(tx) === 1 && Math.abs(tzOff) === 1;
            const isWall = Math.abs(tx) === 1 || Math.abs(tzOff) === 1;
            if (!isWall) continue;
            if (h === 6 && !isCorner) continue; // Classic castle merlons/battlements!
            if (h === 4 && !isCorner) {
              this.setBlock(cx + sx + tx, deckY + up * h, tz + tzOff, BLOCK.GLOW, true);
            } else {
              this.setBlock(cx + sx + tx, deckY + up * h, tz + tzOff, isCorner ? BLOCK.LOG : BLOCK.STONE, true);
            }
          }
        }
      }
      // Tower flag
      this.setBlock(cx + sx, deckY + up * 7, tz, BLOCK.LOG, true);
      this.setBlock(cx + sx, deckY + up * 8, tz, wool, true);
      this.setBlock(cx + sx - Math.sign(sx), deckY + up * 8, tz, wool, true);
    }

    // 4. Striped Bedwars Market Stalls + Detailed Pixel-Skinned Merchant NPCs!
    const stallZ = cz;
    const buildStall = (sx, isItemShop) => {
      // Oak counter & corner posts
      for (let dz = -1; dz <= 1; dz++) {
        this.setBlock(cx + sx, deckY + up * 1, stallZ + dz, BLOCK.SPRUCE, true);
        if (Math.abs(dz) === 1) {
          this.setBlock(cx + sx, deckY + up * 2, stallZ + dz, BLOCK.LOG, true);
          this.setBlock(cx + sx, deckY + up * 3, stallZ + dz, BLOCK.LOG, true);
        }
      }
      // Striped red/white or blue/white wool market canopy awning
      for (let ax = -1; ax <= 1; ax++) {
        for (let dz = -1; dz <= 1; dz++) {
          const stripe = (dz + 2) % 2 === 0 ? wool : BLOCK.WOOL_WHITE;
          this.setBlock(cx + sx + ax, deckY + up * 4, stallZ + dz, stripe, true);
        }
      }
      const npcX = sx + (sx < 0 ? -1 : 1);
      this.setBlock(cx + sx, deckY, stallZ, isItemShop ? BLOCK.SHOP : BLOCK.DIAMOND_CORE, true);
      const npc = isItemShop
        ? buildMerchantNpc('#b45309', '#facc15', '#fef08a', inverted)
        : buildMerchantNpc('#0369a1', '#38bdf8', '#e0f2fe', inverted);
      npc.position.set(cx + npcX + 0.5, deckY + up * 1.44, stallZ + 0.5);
      npc.rotation.y = sx < 0 ? Math.PI / 2 : -Math.PI / 2;
      this.horizonGroup.add(npc);
      const lbl = makeTextSprite(
        isItemShop ? ['ITEM SHOP', 'RMB or [B]'] : ['TEAM UPGRADES', 'DIAMONDS [B]'],
        isItemShop ? '#facc15' : '#22d3ee',
        0.72,
      );
      lbl.sprite.position.set(cx + sx + 0.5, deckY + up * 2.8, stallZ + 0.5);
      lbl.sprite.scale.set(2.2, 0.76, 1);
      this.horizonGroup.add(lbl.sprite);
    };
    buildStall(team === 'red' ? -5 : 5, true);
    buildStall(team === 'red' ? 5 : -5, false);

    // 5. Lush Oak Tree on Front-Right Garden Knoll + Wildflowers + Hanging Vines
    const treeX = team === 'red' ? 6 : -6;
    const treeZ = cz + towardMidZ * 4;
    for (let h = 1; h <= 5; h++) this.setBlock(cx + treeX, deckY + up * h, treeZ, BLOCK.LOG, true);
    for (let lx = -2; lx <= 2; lx++) {
      for (let lz = -2; lz <= 2; lz++) {
        for (let ly = 4; ly <= 7; ly++) {
          if (Math.abs(lx) + Math.abs(lz) + Math.max(0, ly - 5) > 3) continue;
          if (lx === 0 && lz === 0 && ly <= 5) continue;
          this.setBlock(cx + treeX + lx, deckY + up * ly, treeZ + lz, BLOCK.LEAVES, true);
        }
      }
    }
    // Hanging mossy leaf vines along island rim
    for (const [vx, vz, len] of [[-7, 3, 3], [7, 2, 4], [-5, 6, 2], [4, 6, 3]]) {
      for (let d = 1; d <= len; d++) {
        this.setBlock(cx + vx, deckY - up * d, cz + vz * towardMidZ, BLOCK.LEAVES, true);
      }
    }

    // Wildflowers & grass tufts
    for (const [fx, fz, col] of [[-4, 4, 0xfef08a], [4, 3, 0xf43f5e], [-3, 5, 0x38bdf8], [3, 5, 0xfef08a]]) {
      const stem = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.34, 0.12),
        new THREE.MeshLambertMaterial({ color: 0x22c55e }),
      );
      const petal = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.20, 0.24),
        new THREE.MeshLambertMaterial({ color: col }),
      );
      const fy = deckY + up * 0.72;
      stem.position.set(cx + fx + 0.5, fy, cz + fz * towardMidZ + 0.5);
      petal.position.set(cx + fx + 0.5, fy + up * 0.20, cz + fz * towardMidZ + 0.5);
      this.horizonGroup.add(stem, petal);
    }

    // 6. Classic 2-block Bed + Bed Defense Shell on Quartz Altar
    for (const c of this.teams[team].bedCells) {
      this.setBlock(c.x, c.y, c.z, bed, false, { isHead: c.isHead });
    }
    if (team === 'blue') {
      this.setBlock(-1, deckY + up * 1, -22, BLOCK.ENDSTONE, false);
      this.setBlock(1, deckY + up * 1, -22, BLOCK.ENDSTONE, false);
      this.setBlock(-1, deckY + up * 1, -21, BLOCK.TIMBER, false);
      this.setBlock(1, deckY + up * 1, -21, BLOCK.TIMBER, false);
      this.setBlock(0, deckY + up * 1, -23, BLOCK.WOOL_BLUE, false);
    } else {
      this.setBlock(-1, deckY + up * 1, 22, BLOCK.WOOL_RED, false);
      this.setBlock(1, deckY + up * 1, 22, BLOCK.WOOL_RED, false);
    }

    // 7. Front Bridge Launch Deck (3 starter upward-bridging wool steps!)
    for (let step = 0; step < 3; step++) {
      const z = cz + towardMidZ * (9 + step);
      const y = deckY + up * (step + 1);
      this.setBlock(0, y, z, wool, false);
    }
  }

  buildDiamondIsland(cx, midY, cz) {
    // Double-sided floating Quartz & Stone-Brick Sky Temple at Y = 14
    for (let dx = -5; dx <= 5; dx++) {
      for (let dz = -5; dz <= 5; dz++) {
        const dist = Math.hypot(dx, dz);
        if (dist > 5.1) continue;
        const isTrim = dist > 3.6;
        this.setBlock(cx + dx, midY, cz + dz, isTrim ? BLOCK.QUARTZ : BLOCK.STONE, true);
        if (dist <= 3.1) {
          this.setBlock(cx + dx, midY - 1, cz + dz, BLOCK.COBBLE, true);
          this.setBlock(cx + dx, midY + 1, cz + dz, BLOCK.COBBLE, true);
        }
        if (dist <= 1.6) {
          this.setBlock(cx + dx, midY - 2, cz + dz, BLOCK.MOSSY, true);
          this.setBlock(cx + dx, midY + 2, cz + dz, BLOCK.MOSSY, true);
        }
      }
    }
    this.setBlock(cx, midY, cz, BLOCK.DIAMOND_CORE, true);
    // 4 Arched Quartz Temple Columns + Glowing Lantern Caps (symmetric top & bottom!)
    for (const [px, pz] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) {
      for (const dir of [1, -1]) {
        this.setBlock(cx + px, midY + dir * 1, cz + pz, BLOCK.QUARTZ, true);
        this.setBlock(cx + px, midY + dir * 2, cz + pz, BLOCK.QUARTZ, true);
        this.setBlock(cx + px, midY + dir * 3, cz + pz, BLOCK.GLOW, true);
        this.setBlock(cx + px, midY + dir * 4, cz + pz, BLOCK.STONE, true);
      }
    }
    // Arch cross-lintels linking temple pillars
    for (let i = -2; i <= 2; i++) {
      for (const dir of [1, -1]) {
        this.setBlock(cx + i, midY + dir * 4, cz - 3, BLOCK.QUARTZ, true);
        this.setBlock(cx + i, midY + dir * 4, cz + 3, BLOCK.QUARTZ, true);
        this.setBlock(cx - 3, midY + dir * 4, cz + i, BLOCK.QUARTZ, true);
        this.setBlock(cx + 3, midY + dir * 4, cz + i, BLOCK.QUARTZ, true);
      }
    }
  }

  makeDiamondGen(x, y, z) {
    const holo = makeTextSprite(['DIAMOND GEN', 'Spawns in 12s'], '#22d3ee', 0.72);
    holo.sprite.position.set(x + 0.5, y + 3.2, z + 0.5);
    this.horizonGroup.add(holo.sprite);

    const crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.52, 0),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, roughness: 0.15, metalness: 0.3 }),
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
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(25.2, 26.0, 72),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.52, side: THREE.DoubleSide, depthWrite: false }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, MID_Y, 0);
    this.horizonGroup.add(ring);

    const innerRing = new THREE.Mesh(
      new THREE.RingGeometry(13.8, 14.15, 64),
      new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false }),
    );
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.set(0, MID_Y, 0);
    this.horizonGroup.add(innerRing);

    const midSign = makeTextSprite(['▲ GRAVITY FLIP LINE ▲', 'Y = 14 · CROSS TO INVERT'], '#38bdf8', 0.74);
    midSign.sprite.position.set(0, MID_Y + 0.4, 0);
    midSign.sprite.scale.set(4.5, 1.4, 1);
    this.horizonGroup.add(midSign.sprite);
  }

  spawnDrop(kind, x, y, z, amount = 1) {
    const color = kind === 'diamond' ? 0x38bdf8 : kind === 'gold' ? 0xfacc15 : 0xf1f5f9;
    const geo = kind === 'diamond'
      ? new THREE.OctahedronGeometry(0.24, 0)
      : new THREE.BoxGeometry(0.32, 0.14, 0.20);
    const mat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.22, roughness: 0.22 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x + (Math.random() - 0.5) * 1.1, y, z + (Math.random() - 0.5) * 1.1);
    this.dropsGroup.add(mesh);
    this.drops.push({ kind, amount, baseY: y, phase: Math.random() * 6, mesh });
  }

  updateGenerators(dt, time) {
    for (const g of this.generators) {
      const speedMult = g.team && this.teams[g.team].upgrades.forge > 0 ? 1.85 : 1.0;
      g.timer += dt * speedMult;
      if (g.crystal) {
        g.crystal.rotation.y = time * 1.9;
        g.crystal.position.y = MID_Y + 2.1 + Math.sin(time * 2.6) * 0.22;
      }
      if (g.holo) {
        const rem = Math.max(1, Math.ceil((g.interval - g.timer) / speedMult));
        if (rem !== g.lastShownSec) {
          g.lastShownSec = rem;
          g.holo.redraw(['DIAMOND GEN', `Spawns in ${rem}s`]);
        }
      }
      if (g.timer >= g.interval) {
        g.timer = 0;
        const nearby = this.drops.filter((d) => d.kind === g.kind && d.mesh.position.distanceTo(g.pos) < 3.2);
        if (nearby.length < 6) this.spawnDrop(g.kind, g.pos.x, g.pos.y, g.pos.z, 1);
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
      const bx = Math.floor(origin.x + dir.x * t);
      const by = Math.floor(origin.y + dir.y * t);
      const bz = Math.floor(origin.z + dir.z * t);
      if (bx !== prevX || by !== prevY || bz !== prevZ) {
        const block = this.getBlock(bx, by, bz);
        if (block) {
          return { block, x: bx, y: by, z: bz, placeX: prevX, placeY: prevY, placeZ: prevZ, dist: t };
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
