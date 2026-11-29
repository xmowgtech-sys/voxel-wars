// VoxelWars main entry point — offline Gravity-Flip Sky Bedwars
import * as THREE from 'three';
import { VoxelWorld, MID_Y } from './world.js';
import { Player } from './player.js';
import { BotManager } from './bots.js';
import { Input } from './input.js';
import { HudController } from './hud.js';
import { sfx } from './audio.js';
import { applyShot } from './shots.js';

// Visible error surface (never fail silently)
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
scene.background = new THREE.Color(0x1e3c72);
scene.fog = new THREE.FogExp2(0x1e3c72, 0.0068);

const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.1, 220);
scene.add(camera);

// Lighting (bright twilight sky + warm sun + cool cyan underglow for inverted Blue island)
const hemi = new THREE.HemisphereLight(0xdbeafe, 0x4c3a6e, 1.35);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff7dd, 1.45);
sun.position.set(28, 42, 26);
scene.add(sun);
const underLight = new THREE.DirectionalLight(0x38bdf8, 0.92);
underLight.position.set(-22, -26, -24);
scene.add(underLight);

// Distant decorative voxel clouds & sun disc
function buildSkyDecor() {
  const skyGroup = new THREE.Group();
  const cloudMat = new THREE.MeshLambertMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.35 });
  for (let i = 0; i < 14; i++) {
    const angle = (i / 14) * Math.PI * 2;
    const dist = 58 + (i % 3) * 14;
    const c = new THREE.Mesh(new THREE.BoxGeometry(10 + (i % 4) * 3, 2.2, 6 + (i % 3) * 2), cloudMat);
    c.position.set(Math.cos(angle) * dist, -6 + (i % 5) * 10, Math.sin(angle) * dist);
    skyGroup.add(c);
  }
  const sunDisc = new THREE.Mesh(
    new THREE.BoxGeometry(9, 9, 9),
    new THREE.MeshBasicMaterial({ color: 0xfef08a }),
  );
  sunDisc.position.set(62, 58, -52);
  skyGroup.add(sunDisc);
  scene.add(skyGroup);
}
buildSkyDecor();

const world = new VoxelWorld(scene);
world.generate();

const player = new Player(world, camera);
const bots = new BotManager(scene, world);
bots.reset();

// Wireframe target block highlight
const highlightMesh = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(1.02, 1.02, 1.02)),
  new THREE.LineBasicMaterial({ color: 0xfacc15 }),
);
highlightMesh.visible = false;
scene.add(highlightMesh);

// Particle burst pool + Fireballs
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
      (Math.random() - 0.5) * 7,
      (Math.random() - 0.5) * 7,
      (Math.random() - 0.5) * 7,
    );
    particleGroup.add(mesh);
    particles.push({ mesh, vel, life: 0.65 + Math.random() * 0.35 });
  }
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

let mode = 'title'; // 'title' | 'playing' | 'victory' | 'defeat'
let elapsedSec = 0;
let shotFrozen = false;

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
  onCloseShop: () => {
    hud.setShopOpen(false, player, world);
  },
  onSelectSlot: (idx) => {
    player.selectedSlot = idx;
  },
});

const input = new Input(canvas, {
  isOverlayOpen: () => mode !== 'playing' || hud.isShopOpen(),
  onUserGesture: () => sfx.unlock(),
  onSlot: (idx) => {
    if (mode === 'playing') player.selectedSlot = idx;
  },
  onSlotDelta: (d) => {
    if (mode === 'playing') player.selectedSlot = (player.selectedSlot + d + 6) % 6;
  },
  onToggleShop: () => {
    if (mode === 'playing') toggleShop();
  },
  onRestart: () => {
    if (mode !== 'title') startMatch();
  },
  onEscape: () => {
    if (hud.isShopOpen()) hud.setShopOpen(false, player, world);
  },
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
  world.generate();
  player.resetMatch();
  bots.reset();
  particleGroup.clear();
  particles.length = 0;
  for (const fb of fireballs) scene.remove(fb.mesh);
  fireballs.length = 0;

  player.handGroup.visible = true;
  setMode('playing');
  hud.setShopOpen(false, player, world);
  hud.showToast('BRIDGE UP PAST Y=14 TO FLIP GRAVITY & SMASH BLUE BED!', '#22d3ee', 3.4);
  hud.update(0, player, world, bots, 0);
}

const callbacks = {
  onToast: (msg, color) => hud.showToast(msg, color),
  onBurst: burst,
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
    if (team === 'blue') {
      hud.showToast('BLUE BED DESTROYED! Eliminate remaining Blue defenders to WIN!', '#4ade80', 4.0);
      checkMatchEnd();
    } else {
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
            bots.damageBot(b, 8, knock, 'player', callbacks);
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

// Check URL params (?shot=cover|bridge|bed|win or ?autostart=1)
const params = new URLSearchParams(window.location.search);
const shotParam = params.get('shot');
if (shotParam) {
  shotFrozen = applyShot(shotParam, { world, player, bots, hud, camera, setMode, burst });
} else if (params.get('autostart') === '1') {
  startMatch();
} else {
  player.handGroup.visible = false;
  setMode('title');
}

// Expose state hook for deterministic verification
window.__voxelwars = {
  getState: () => ({
    mode,
    gravDir: player.gravDir,
    pos: { x: +player.pos.x.toFixed(2), y: +player.pos.y.toFixed(2), z: +player.pos.z.toFixed(2) },
    bag: { ...player.bag },
    hp: player.hp,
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
    shotFrozen = applyShot(name, { world, player, bots, hud, camera, setMode, burst });
  },
};

// Fixed-clamped animation loop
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

      if (player.alive && player.targetHit && !hud.isShopOpen()) {
        highlightMesh.visible = true;
        highlightMesh.position.set(
          player.targetHit.x + 0.5,
          player.targetHit.y + 0.5,
          player.targetHit.z + 0.5,
        );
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
