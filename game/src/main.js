// VoxelWars main entry point — sunlit Sky Bedwars with Gravity-Flip twist, floating damage numbers & bed-break screen shake
import * as THREE from 'three';
import { VoxelWorld, MID_Y } from './world.js';
import { Player } from './player.js';
import { BotManager } from './bots.js';
import { Input } from './input.js';
import { HudController } from './hud.js';
import { sfx } from './audio.js';
import { applyShot } from './shots.js';

const errBox = document.getElementById('err');
function showError(err) {
  if (!errBox) return;
  errBox.style.display = 'block';
  errBox.textContent = `VoxelWars Runtime Error:\n${err?.stack || err?.message || String(err)}`;
}
window.addEventListener('error', (e) => showError(e.error || e.message));
window.addEventListener('unhandledrejection', (e) => showError(e.reason));

const canvas = document.getElementById('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x52a6f5);
scene.fog = new THREE.FogExp2(0x7cc3fa, 0.0042);

const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.1, 260);
scene.add(camera);

// Bright sunlit Sky Bedwars lighting + cool sky underlight for inverted Blue island
const hemi = new THREE.HemisphereLight(0xf0f9ff, 0x475569, 1.32);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfffbeb, 1.42);
sun.position.set(34, 52, 28);
scene.add(sun);
const underLight = new THREE.DirectionalLight(0x7dd3fc, 0.96);
underLight.position.set(-24, -30, -22);
scene.add(underLight);

// Procedural Sky Dome (bright azure zenith -> sunlit horizon -> twilight void below) + Voxel Clouds
function buildSkyAtmosphere() {
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 4;
  skyCanvas.height = 256;
  const ctx = skyCanvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#1e6fe2');
  grad.addColorStop(0.32, '#4ba7ff');
  grad.addColorStop(0.50, '#bfe6ff');
  grad.addColorStop(0.62, '#62a4e8');
  grad.addColorStop(0.80, '#233b6e');
  grad.addColorStop(1.0, '#0f172a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 4, 256);
  const skyTex = new THREE.CanvasTexture(skyCanvas);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(180, 24, 16),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false }),
  );
  scene.add(dome);

  const cloudGroup = new THREE.Group();
  const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.84, fog: false });
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2 + 0.2;
    const dist = 68 + (i % 3) * 18;
    const y = i % 2 === 0 ? 38 + (i % 4) * 5 : -14 - (i % 3) * 4;
    const cluster = new THREE.Group();
    const main = new THREE.Mesh(new THREE.BoxGeometry(14 + (i % 3) * 4, 2.4, 7 + (i % 2) * 3), cloudMat);
    const puff = new THREE.Mesh(new THREE.BoxGeometry(8, 2.2, 5), cloudMat);
    puff.position.set(2.5, 1.4, 1.2);
    cluster.add(main, puff);
    cluster.position.set(Math.cos(ang) * dist, y, Math.sin(ang) * dist);
    cloudGroup.add(cluster);
  }
  const sunCore = new THREE.Mesh(new THREE.BoxGeometry(11, 11, 11), new THREE.MeshBasicMaterial({ color: 0xfef9c3, fog: false }));
  sunCore.position.set(78, 68, -64);
  const sunHalo = new THREE.Mesh(
    new THREE.BoxGeometry(16, 16, 16),
    new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.28, fog: false }),
  );
  sunHalo.position.copy(sunCore.position);
  cloudGroup.add(sunCore, sunHalo);
  scene.add(cloudGroup);
}
buildSkyAtmosphere();

const world = new VoxelWorld(scene);
world.generate();

const player = new Player(world, camera);
const bots = new BotManager(scene, world);
bots.reset();

// Wireframe target block highlight
const highlightMesh = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(1.02, 1.02, 1.02)),
  new THREE.LineBasicMaterial({ color: 0x0f172a }),
);
highlightMesh.visible = false;
scene.add(highlightMesh);

// Particle bursts, Fireballs & Floating 3D Pixel Damage Numbers
const particles = [];
const particleGroup = new THREE.Group();
scene.add(particleGroup);
const pGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);

function burst(x, y, z, colorHex, count = 14) {
  const mat = new THREE.MeshBasicMaterial({ color: colorHex });
  for (let i = 0; i < count; i++) {
    const mesh = new THREE.Mesh(pGeo, mat);
    mesh.position.set(x, y, z);
    const vel = new THREE.Vector3(
      (Math.random() - 0.5) * 7.5,
      (Math.random() - 0.5) * 7.5,
      (Math.random() - 0.5) * 7.5,
    );
    particleGroup.add(mesh);
    particles.push({ mesh, vel, life: 0.65 + Math.random() * 0.35 });
  }
}

const dmgNumbers = [];
const dmgGroup = new THREE.Group();
scene.add(dmgGroup);

function spawnDamageNumber(x, y, z, amount, crit = false) {
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.font = crit ? 'bold 34px monospace' : 'bold 30px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const text = crit ? `-${amount.toFixed(1)}!` : `-${amount.toFixed(1)}`;
  ctx.fillStyle = '#000';
  ctx.fillText(text, 83, 35);
  ctx.fillStyle = crit ? '#facc15' : '#f87171';
  ctx.fillText(text, 80, 32);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sprite.position.set(x + (Math.random() - 0.5) * 0.4, y, z + (Math.random() - 0.5) * 0.4);
  sprite.scale.set(crit ? 1.8 : 1.45, crit ? 0.72 : 0.58, 1);
  dmgGroup.add(sprite);
  dmgNumbers.push({ sprite, life: 0.95 });
}

const fireballs = [];
const fbGeo = new THREE.DodecahedronGeometry(0.28, 0);
const fbMat = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c });

function spawnFireball(origin, dir, team) {
  const mesh = new THREE.Mesh(fbGeo, fbMat);
  mesh.position.copy(origin);
  scene.add(mesh);
  fireballs.push({ mesh, vel: dir.clone().multiplyScalar(19), team, life: 3.0 });
}

let mode = 'title';
let elapsedSec = 0;
let shotFrozen = false;
let shakeTime = 0;

const hud = new HudController({
  onStart: () => startMatch(),
  onRestart: () => startMatch(),
  onBackToTitle: () => {
    input.unlock();
    mode = 'title';
    hud.setMode('title');
    player.handGroup.visible = false;
  },
  onToggleShop: () => toggleShop(),
  onCloseShop: () => hud.setShopOpen(false, player, world),
  onSelectSlot: (idx) => {
    player.selectedSlot = idx;
  },
});

const input = new Input(canvas, {
  isOverlayOpen: () => mode !== 'playing' || hud.isShopOpen(),
  onUserGesture: () => sfx.unlock(),
  onSlot: (idx) => { if (mode === 'playing') player.selectedSlot = idx; },
  onSlotDelta: (d) => { if (mode === 'playing') player.selectedSlot = (player.selectedSlot + d + 6) % 6; },
  onToggleShop: () => { if (mode === 'playing') toggleShop(); },
  onRestart: () => { if (mode !== 'title') startMatch(); },
  onEscape: () => { if (hud.isShopOpen()) hud.setShopOpen(false, player, world); },
});

function toggleShop() {
  const next = !hud.isShopOpen();
  hud.setShopOpen(next, player, world);
  if (next) input.unlock();
}

function setMode(next) {
  mode = next;
  hud.setMode(next);
}

function startMatch() {
  sfx.unlock();
  shotFrozen = false;
  elapsedSec = 0;
  shakeTime = 0;
  world.generate();
  player.resetMatch();
  bots.reset();
  hud.clearKillFeed();
  particleGroup.clear();
  particles.length = 0;
  dmgGroup.clear();
  dmgNumbers.length = 0;
  for (const fb of fireballs) scene.remove(fb.mesh);
  fireballs.length = 0;

  player.handGroup.visible = true;
  setMode('playing');
  hud.setShopOpen(false, player, world);
  hud.showToast('BRIDGE UP PAST Y=14 TO FLIP GRAVITY & SMASH BLUE BED!', '#22d3ee', 3.4);
  hud.update(0, player, world, bots, 0);
}

const callbacks = {
  onToast: (msg, color, dur) => hud.showToast(msg, color, dur),
  onBurst: burst,
  onDamageNumber: spawnDamageNumber,
  onKillFeed: (text, tone) => hud.pushKillFeed(text, tone),
  onGravityFlip: (dir) => {
    hud.showToast(
      dir === 1 ? '▲ GRAVITY INVERTED! YOU ARE IN BLUE SKY ZONE!' : '▼ GRAVITY NORMALIZED (RED ZONE)',
      dir === 1 ? '#22d3ee' : '#4ade80',
      2.3,
    );
  },
  onOpenShop: () => toggleShop(),
  onFireball: spawnFireball,
  onBedBroken: (team) => {
    shakeTime = 0.55;
    if (team === 'blue') {
      hud.pushKillFeed('BLUE BED DESTROYED by You!', 'gold');
      hud.showToast('BED DESTRUCTION! Blue Team can no longer respawn!', '#4ade80', 4.0);
      checkMatchEnd();
    } else {
      hud.pushKillFeed('RED BED DESTROYED!', 'red');
      hud.showToast('RED BED DESTROYED! No more respawns!', '#f87171', 4.0);
    }
  },
  onTeamCheck: () => checkMatchEnd(),
  onPlayerFinalDeath: () => {
    if (mode !== 'playing') return;
    sfx.defeat();
    input.unlock();
    mode = 'defeat';
    player.handGroup.visible = false;
    hud.showEndModal(false, 'Your Red Bed was lost and you were eliminated.', player, elapsedSec);
  },
};

function checkMatchEnd() {
  if (mode !== 'playing') return;
  if (!world.teams.blue.bedAlive && bots.aliveCount('blue') === 0) {
    sfx.victory();
    input.unlock();
    mode = 'victory';
    player.handGroup.visible = false;
    hud.showEndModal(
      true,
      'You crossed the gravity flip line, shattered the inverted Blue Bed, and cleared Blue Team!',
      player,
      elapsedSec,
    );
  }
}

function updateEffects(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    p.mesh.position.addScaledVector(p.vel, dt);
    p.vel.multiplyScalar(0.95);
    p.mesh.scale.setScalar(Math.max(0.01, p.life));
    if (p.life <= 0) {
      particleGroup.remove(p.mesh);
      particles.splice(i, 1);
    }
  }

  for (let i = dmgNumbers.length - 1; i >= 0; i--) {
    const d = dmgNumbers[i];
    d.life -= dt;
    d.sprite.position.y += dt * 1.1;
    d.sprite.material.opacity = Math.max(0, d.life);
    if (d.life <= 0) {
      dmgGroup.remove(d.sprite);
      dmgNumbers.splice(i, 1);
    }
  }

  for (let i = fireballs.length - 1; i >= 0; i--) {
    const fb = fireballs[i];
    fb.life -= dt;
    fb.mesh.position.addScaledVector(fb.vel, dt);
    const bx = Math.floor(fb.mesh.position.x);
    const by = Math.floor(fb.mesh.position.y);
    const bz = Math.floor(fb.mesh.position.z);
    const hitBlock = world.getBlock(bx, by, bz);
    if (hitBlock || fb.life <= 0) {
      if (hitBlock) {
        shakeTime = Math.max(shakeTime, 0.25);
        burst(fb.mesh.position.x, fb.mesh.position.y, fb.mesh.position.z, 0xf97316, 18);
        sfx.fireball();
        for (let dx = -1; dx <= 1; dx++) {
          for (let dy = -1; dy <= 1; dy++) {
            for (let dz = -1; dz <= 1; dz++) {
              const cell = world.getBlock(bx + dx, by + dy, bz + dz);
              if (cell && !cell.static && cell.type !== 11 && cell.type !== 12) {
                world.removeBlock(bx + dx, by + dy, bz + dz);
              }
            }
          }
        }
        for (const b of bots.bots) {
          if (b.alive && b.team !== fb.team && b.pos.distanceTo(fb.mesh.position) < 3.6) {
            const knock = b.pos.clone().sub(fb.mesh.position).normalize().multiplyScalar(8);
            bots.damageBot(b, 8, knock, 'player', callbacks, true);
          }
        }
      }
      scene.remove(fb.mesh);
      fireballs.splice(i, 1);
    }
  }
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight, false);
});

const params = new URLSearchParams(window.location.search);
const shotParam = params.get('shot');
if (shotParam) {
  shotFrozen = applyShot(shotParam, { world, player, bots, hud, camera, setMode, burst, spawnDamageNumber });
} else if (params.get('autostart') === '1') {
  startMatch();
} else {
  player.handGroup.visible = false;
  setMode('title');
}

window.__voxelwars = {
  getState: () => ({
    mode,
    gravDir: player.gravDir,
    pos: { x: +player.pos.x.toFixed(2), y: +player.pos.y.toFixed(2), z: +player.pos.z.toFixed(2) },
    bag: { ...player.bag },
    hp: player.hp,
    armorDurability: player.armorDurability,
    kills: player.kills,
    bedsBroken: player.bedsBroken,
    blueBedAlive: world.teams.blue.bedAlive,
    redBedAlive: world.teams.red.bedAlive,
    blueAlive: bots.aliveCount('blue'),
    blockCount: world.blocks.size,
  }),
  startMatch,
  toggleShop,
  applyShot: (name) => {
    shotFrozen = applyShot(name, { world, player, bots, hud, camera, setMode, burst, spawnDamageNumber });
  },
};

let lastTs = performance.now();
function loop(ts) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (ts - lastTs) / 1000);
  lastTs = ts;
  const sec = ts * 0.001;

  if (!shotFrozen) {
    if (mode === 'title') {
      const ang = sec * 0.16;
      camera.position.set(Math.cos(ang) * 40, MID_Y + 4 + Math.sin(sec * 0.4) * 3, Math.sin(ang) * 40);
      camera.rotation.order = 'YXZ';
      camera.lookAt(0, MID_Y, 0);
      world.updateGenerators(dt, sec);
    } else if (mode === 'playing') {
      elapsedSec += dt;
      world.updateGenerators(dt, sec);
      if (!hud.isShopOpen()) {
        player.update(dt, input, bots, callbacks);
      }
      bots.update(dt, player, callbacks);
      updateEffects(dt);
      hud.update(dt, player, world, bots, elapsedSec);

      if (shakeTime > 0) {
        shakeTime = Math.max(0, shakeTime - dt);
        const s = shakeTime * 0.35;
        camera.position.x += (Math.random() - 0.5) * s;
        camera.position.y += (Math.random() - 0.5) * s;
      }

      if (player.alive && player.targetHit && !hud.isShopOpen()) {
        highlightMesh.visible = true;
        highlightMesh.position.set(player.targetHit.x + 0.5, player.targetHit.y + 0.5, player.targetHit.z + 0.5);
      } else {
        highlightMesh.visible = false;
      }
    } else {
      updateEffects(dt);
    }
  }

  renderer.render(scene, camera);
}

requestAnimationFrame(loop);
