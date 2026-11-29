import * as THREE from 'three';
import { soundEngine } from './audio';
import {
  addItemToInventory,
  applyDeathToolDegrade,
  ARMOR_MAX_DURABILITY,
  computeMotionBlurIntensity,
  computeSpatialVolume,
  computeVoidPostProcessIntensity,
  createEmptyChestStorage,
  createKillFeedEntry,
  cycleSpectatorTarget,
  DamageIndicatorTarget,
  degradeArmorDurability,
  FloatingDamageHudItem,
  formatFloatingDamageText,
  formatGeneratorCountdown,
  getArmorDamageMultiplier,
  getArmorMaxDurability,
  getBlockBreakTimeSeconds,
  getForgeIntervals,
  getNextTimelineEvent,
  getTeamsForMode,
  getTeamSizeForMode,
  KillFeedEntry,
  SHOP_ITEMS,
  SpectatorTarget,
  TEAM_META,
  transferCurrencyFromChest,
  transferCurrencyToChest,
  transferSlotBetweenStorage,
} from './bedwars';
import {
  BotActor,
  BotAIState,
  BotRole,
  createBotActor,
  stepBotAI,
  TargetEntitySnapshot,
} from './bots';
import { InputHub, isTouchDevice } from './controls';
import {
  cellKey,
  generateBedwarsMap,
  generatePracticeMap,
  parseCellKey,
  VoxelWorld,
} from './maps';
import {
  loadLocalProfile,
  networkManager,
  RemotePlayerAttackPayload,
  RemotePlayerState,
} from './network';
import {
  applyKnockbackImpulse,
  computeKnockbackVector,
  computeProjectileKnockbackVector,
  consumeSprintHit,
  isPlantBlock,
  PLAYER_EYE_HEIGHT,
  PLAYER_SNEAK_EYE_HEIGHT,
  PlayerPhysicsState,
  raycastVoxel,
  resolveBlockPlacementTarget,
  stepPlayerPhysics,
  stepSpectatorFlightPhysics,
} from './physics';
import {
  BlockMaterialSet,
  buildExtrudedPixelItemMesh,
  createArmorPieceMaterial,
  createBlockMaterialSet,
  createMinecraftCharacterMaterials,
  createMinecraftSunTexture,
} from './textures';
import {
  computeVertexAo,
  getFaceVertexAoOffsets,
  shouldFlipAoQuad,
} from './voxelAo';
import {
  ArmorTier,
  BlockType,
  BotDifficulty,
  ChestStorageState,
  CurrencyBag,
  CurrencyType,
  GameMode,
  GameSettings,
  GeneratorSpeed,
  InventorySlot,
  ItemId,
  MapId,
  MatchSummary,
  PartyMember,
  PracticeMode,
  SkinId,
  TeamColor,
  TeamState,
  ToolTier,
} from './types';

export type EngineLifecycleState = 'title' | 'playing' | 'paused' | 'gameover';

export interface HudSnapshot {
  lifecycle: EngineLifecycleState;
  hp: number;
  maxHp: number;
  absorption: number;
  armorTier: ArmorTier;
  armorDurability: number;
  armorMaxDurability: number;
  armorBrokenAlert: string | null;
  pickaxeTier: ToolTier;
  axeTier: ToolTier;
  hasShears: boolean;
  bag: CurrencyBag;
  inventory: InventorySlot[];
  hotbarIndex: number;
  playerTeam: TeamColor;
  teams: TeamState[];
  kills: number;
  finalKills: number;
  killStreak: number;
  bedsBroken: number;
  combo: number;
  elapsedSeconds: number;
  nextEventLabel: string;
  nextEventSeconds: number;
  fps: number;
  cps: { lmb: number; rmb: number };
  respawnTimer: number;
  bedDestroyedTitle: { teamName: string; teamHex: string } | null;
  recentKillBanner: {
    id: number;
    victimName: string;
    teamHex: string;
    isFinal: boolean;
    streak: number;
  } | null;
  trapAlert: string | null;
  nearNpc: 'shop' | 'upgrade' | null;
  nearChest: 'team' | 'ender' | null;
  teamChestGold: number;
  enderChestGold: number;
  breakProgress: number; // 0..1
  practiceMode: PracticeMode;
  practiceTimerMs: number;
  practiceBestMs: number | null;
  speedActive: number;
  jumpActive: number;
  invisActive: number;
  wTapActive: boolean;
  sprintResetReady: boolean;
  pointerLocked: boolean;
  playerSkin: SkinId;
  isBedBroken: boolean;
  bedBrokenSpawnTimer: number;
  enderPearlCooldown: number;
  fireballCooldown: number;
  botRoles: {
    id: string;
    name: string;
    team: TeamColor;
    role: BotRole;
    skillLabel: string;
    aiState: BotAIState;
    objective: string;
    alive: boolean;
  }[];
  isSpectating: boolean;
  spectatorMode: 'free' | 'follow';
  spectatorPerspective: 'first_person' | 'third_person';
  spectatedTarget: SpectatorTarget | null;
  spectatorTargets: SpectatorTarget[];
  killFeed: KillFeedEntry[];
  floatingDamages: FloatingDamageHudItem[];
  damageIndicatorTarget: DamageIndicatorTarget | null;
  voidFadeIntensity: number;
  bedShakeActive: boolean;
  motionBlurIntensity: number;
}

export interface MatchConfig {
  mapId: MapId;
  mode: GameMode;
  generatorSpeed: GeneratorSpeed;
  botDifficulty: BotDifficulty;
  fillBots: boolean;
  practiceMode: PracticeMode;
  playerTeam?: TeamColor;
  isMultiplayer?: boolean;
  partyMembers?: PartyMember[];
}

interface ResourceDrop {
  id: number;
  type: CurrencyType;
  x: number;
  y: number;
  z: number;
  amount: number;
  mesh: THREE.Group;
  age: number;
}

interface ProjectileEntity {
  kind: 'fireball' | 'tnt' | 'pearl' | 'arrow' | 'bridge_egg' | 'snowball';
  ownerId: string;
  ownerTeam: TeamColor;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  fuse: number;
  damage: number;
  punchLevel: number;
  mesh: THREE.Object3D;
}

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  color: THREE.Color;
}

interface PlayerVisualRig {
  group: THREE.Group;
  head: THREE.Mesh;
  torso: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  swordMesh: THREE.Object3D;
  heldItemKey?: string;
  armorTierVisual?: ArmorTier;
  armorMeshes?: THREE.Mesh[];
  labelSprite: THREE.Sprite;
  walkPhase: number;
}

const _vec3 = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scaleVec = new THREE.Vector3();
const _color = new THREE.Color();

const FACE_DIRS: {
  dir: [number, number, number];
  corners: [number, number, number][];
  shade: number;
}[] = [
  {
    dir: [0, 1, 0],
    corners: [
      [0, 1, 1],
      [1, 1, 1],
      [1, 1, 0],
      [0, 1, 0],
    ],
    shade: 1.0,
  },
  {
    dir: [0, -1, 0],
    corners: [
      [0, 0, 0],
      [1, 0, 0],
      [1, 0, 1],
      [0, 0, 1],
    ],
    shade: 0.62,
  },
  {
    dir: [1, 0, 0],
    corners: [
      [1, 0, 1],
      [1, 0, 0],
      [1, 1, 0],
      [1, 1, 1],
    ],
    shade: 0.80,
  },
  {
    dir: [-1, 0, 0],
    corners: [
      [0, 0, 0],
      [0, 0, 1],
      [0, 1, 1],
      [0, 1, 0],
    ],
    shade: 0.80,
  },
  {
    dir: [0, 0, 1],
    corners: [
      [0, 0, 1],
      [1, 0, 1],
      [1, 1, 1],
      [0, 1, 1],
    ],
    shade: 0.90,
  },
  {
    dir: [0, 0, -1],
    corners: [
      [1, 0, 0],
      [0, 0, 0],
      [0, 1, 0],
      [1, 1, 0],
    ],
    shade: 0.86,
  },
];

function createTextSprite(text: string, colorHex: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 48;
  const ctx = canvas.getContext('2d')!;
  ctx.font = 'bold 18px monospace';
  const metrics = ctx.measureText(text);
  const padX = 14;
  const boxW = Math.min(312, Math.max(80, Math.ceil(metrics.width + padX * 2)));
  const boxX = Math.floor((320 - boxW) / 2);

  // Authentic Minecraft 1.8.9 semi-transparent black nametag plate
  ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
  ctx.fillRect(boxX, 8, boxW, 32);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Classic 2px Minecraft drop shadow
  ctx.fillStyle = '#111111';
  ctx.fillText(text, 162, 26);
  ctx.fillStyle = colorHex;
  ctx.fillText(text, 160, 24);

  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: true });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.65, 0.25, 1);
  return sprite;
}

function createFloatingDamageSprite(
  text: string,
  colorHex: string,
  isCrit: boolean,
): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.font = isCrit ? 'bold 28px monospace' : 'bold 24px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const metrics = ctx.measureText(text);
  const boxW = Math.min(248, Math.max(88, Math.ceil(metrics.width + 24)));
  const boxX = Math.floor((256 - boxW) / 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.58)';
  ctx.fillRect(boxX, 12, boxW, 40);
  ctx.strokeStyle = isCrit ? '#FFAA00' : '#AA0000';
  ctx.lineWidth = 2;
  ctx.strokeRect(boxX, 12, boxW, 40);

  // Classic 1.8.9 2px pixelated drop shadow
  ctx.fillStyle = '#111111';
  ctx.fillText(text, 130, 34);
  ctx.fillStyle = colorHex;
  ctx.fillText(text, 128, 32);

  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
  });
  const sprite = new THREE.Sprite(mat);
  const s = isCrit ? 1.55 : 1.28;
  sprite.scale.set(s, s * 0.26, 1);
  sprite.renderOrder = 999;
  return sprite;
}

function createVoxelHumanoidRig(
  name: string,
  teamHex: string,
  isNpc = false,
  skinId: SkinId = 'steve',
): PlayerVisualRig {
  const group = new THREE.Group();
  const isUpgradeNpc = isNpc && name.includes('UPGRADE');
  const charMats = createMinecraftCharacterMaterials(
    teamHex,
    isNpc,
    isUpgradeNpc,
    skinId,
  );

  // Authentic Minecraft Villager tall head (8x10x8) + iconic 3D protruding nose, vs Steve 8x8x8 head
  const headHeight = isNpc ? 0.60 : 0.48;
  const head = new THREE.Mesh(
    new THREE.BoxGeometry(0.48, headHeight, 0.48),
    charMats.headMaterials,
  );
  head.position.set(0, isNpc ? 1.62 : 1.54, 0);
  if (isNpc) {
    const noseMat = new THREE.MeshLambertMaterial({ color: 0xc29574 });
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.24, 0.14), noseMat);
    nose.position.set(0, -0.14, 0.30);
    head.add(nose);
  }
  group.add(head);

  const torso = new THREE.Mesh(
    new THREE.BoxGeometry(0.48, isNpc ? 0.76 : 0.68, isNpc ? 0.30 : 0.26),
    charMats.torsoMaterial,
  );
  torso.position.set(0, isNpc ? 0.94 : 0.96, 0);
  group.add(torso);

  const armGeo = new THREE.BoxGeometry(0.22, 0.66, 0.22);
  armGeo.translate(0, -0.24, 0);
  const leftArm = new THREE.Mesh(armGeo, charMats.armMaterial);
  leftArm.position.set(-0.35, 1.24, 0);
  group.add(leftArm);

  const rightArm = new THREE.Mesh(armGeo, charMats.armMaterial);
  rightArm.position.set(0.35, 1.24, 0);
  group.add(rightArm);

  if (isNpc) {
    // Classic folded Minecraft Villager arms across the chest
    leftArm.rotation.x = -0.72;
    rightArm.rotation.x = -0.72;
    leftArm.position.set(-0.32, 1.20, 0.06);
    rightArm.position.set(0.32, 1.20, 0.06);
    const crossedSleeves = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.22, 0.24),
      charMats.armMaterial,
    );
    crossedSleeves.position.set(0, 0.98, 0.24);
    group.add(crossedSleeves);
  }

  const swordMesh = buildExtrudedPixelItemMesh('iron_sword', false);
  swordMesh.scale.set(0.78, 0.78, 0.78);
  swordMesh.position.set(0, -0.44, 0.24);
  swordMesh.rotation.set(0.35, -Math.PI / 2, 0.25);
  swordMesh.visible = !isNpc;
  rightArm.add(swordMesh);

  const legGeo = new THREE.BoxGeometry(0.23, 0.62, 0.23);
  legGeo.translate(0, -0.31, 0);
  const leftLeg = new THREE.Mesh(legGeo, charMats.legMaterial);
  leftLeg.position.set(-0.12, 0.62, 0);
  group.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, charMats.legMaterial);
  rightLeg.position.set(0.12, 0.62, 0);
  group.add(rightLeg);

  // Contact shadow disc
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 16),
    new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;
  group.add(shadow);

  const labelSprite = createTextSprite(name, teamHex);
  labelSprite.position.set(0, isNpc ? 2.28 : 2.18, 0);
  group.add(labelSprite);

  return {
    group,
    head,
    torso,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    swordMesh,
    armorTierVisual: 'leather',
    armorMeshes: [],
    labelSprite,
    walkPhase: 0,
  };
}

function createBedMesh(
  teamHex: string,
  blanketMat: THREE.MeshLambertMaterial,
  pillowMat: THREE.MeshLambertMaterial,
  woodMat: THREE.MeshLambertMaterial,
): THREE.Group {
  const g = new THREE.Group();
  const coloredBlanket = blanketMat.clone();
  coloredBlanket.color.set(teamHex);

  // 4 Corner Oak Plank Legs
  const legGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
  for (const [lx, lz] of [
    [-0.41, -0.41],
    [0.41, -0.41],
    [-0.41, 1.41],
    [0.41, 1.41],
  ]) {
    const leg = new THREE.Mesh(legGeo, woodMat);
    leg.position.set(lx, 0.09, lz);
    g.add(leg);
  }
  // Oak Plank Base Frame
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.16, 2.0), woodMat);
  frame.position.set(0, 0.26, 0.5);
  g.add(frame);

  // Blanket (occupies foot + lower head)
  const blanket = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.22, 1.38), coloredBlanket);
  blanket.position.set(0, 0.45, 0.19);
  g.add(blanket);

  // White Pillow (head end)
  const pillow = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.23, 0.62), pillowMat);
  pillow.position.set(0, 0.455, 1.19);
  g.add(pillow);

  return g;
}

function createDropMesh(type: CurrencyType): THREE.Group {
  const g = new THREE.Group();
  if (type === 'iron' || type === 'gold') {
    const col = type === 'iron' ? 0xe2e8f0 : 0xfacc15;
    const mat = new THREE.MeshStandardMaterial({
      color: col,
      metalness: 0.78,
      roughness: 0.22,
    });
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.22), mat);
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.16), mat);
    top.position.y = 0.1;
    g.add(base, top);
  } else {
    const col = type === 'diamond' ? 0x38bdf8 : 0x10b981;
    const mat = new THREE.MeshStandardMaterial({
      color: col,
      emissive: col,
      emissiveIntensity: 0.25,
      metalness: 0.35,
      roughness: 0.15,
    });
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), mat);
    gem.scale.set(0.85, 1.25, 0.85);
    g.add(gem);
  }
  return g;
}

function createChestMesh(
  isEnder: boolean,
  materials: BlockMaterialSet,
): THREE.Group {
  const g = new THREE.Group();
  const sideMat = materials.materials.get(
    isEnder ? BlockType.ENDER_CHEST : BlockType.CHEST,
  )!;
  const frontMat = isEnder
    ? materials.enderChestFrontMaterial
    : materials.chestFrontMaterial;
  const topMat = isEnder
    ? materials.enderChestTopMaterial
    : materials.chestTopMaterial;

  // BoxGeometry faces: +X, -X, +Y, -Y, +Z (front), -Z
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.875, 0.875, 0.875), [
    sideMat,
    sideMat,
    topMat,
    topMat,
    frontMat,
    sideMat,
  ]);
  box.position.y = 0.4375;
  g.add(box);

  // Authentic Minecraft protruding 3D metal latch on +Z face
  const latch = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.22, 0.08),
    new THREE.MeshLambertMaterial({
      color: isEnder ? 0x55ffd8 : 0xe5d388,
      emissive: isEnder ? 0x166b5e : 0x000000,
    }),
  );
  latch.position.set(0, 0.56, 0.45);
  g.add(latch);

  const label = createTextSprite(
    isEnder ? 'ENDER CHEST' : 'TEAM CHEST',
    isEnder ? '#55FFD8' : '#FFDD55',
  );
  label.position.set(0, 1.38, 0);
  label.scale.set(1.6, 0.34, 1);
  g.add(label);

  return g;
}

interface GeneratorHologramHandle {
  type: 'diamond' | 'emerald';
  sprite: THREE.Sprite;
  update: (tierRoman: string, countdownText: string) => void;
  dispose: () => void;
}

function createGeneratorHologram(type: 'diamond' | 'emerald'): GeneratorHologramHandle {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 112;
  const ctx = canvas.getContext('2d')!;
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: true,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.85, 1.0, 1);

  const isDia = type === 'diamond';
  const titleColor = isDia ? '#55FFFF' : '#55FF55';
  const titleText = isDia ? 'DIAMOND' : 'EMERALD';

  const renderText = (tierRoman: string, countdownText: string) => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // Clean Hypixel translucent dark backdrop pill
    ctx.fillStyle = 'rgba(10, 14, 24, 0.62)';
    ctx.fillRect(18, 6, 284, 98);
    ctx.strokeStyle = isDia ? 'rgba(85, 255, 255, 0.45)' : 'rgba(85, 255, 85, 0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(18, 6, 284, 98);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Line 1: Tier
    ctx.font = 'bold 22px monospace';
    ctx.fillStyle = '#111111';
    ctx.fillText(`TIER ${tierRoman}`, 162, 26);
    ctx.fillStyle = '#FFDF55';
    ctx.fillText(`TIER ${tierRoman}`, 160, 24);

    // Line 2: Generator Name
    ctx.font = 'bold 28px monospace';
    ctx.fillStyle = '#111111';
    ctx.fillText(titleText, 162, 56);
    ctx.fillStyle = titleColor;
    ctx.fillText(titleText, 160, 54);

    // Line 3: Live Drop Countdown
    ctx.font = 'bold 22px monospace';
    ctx.fillStyle = '#111111';
    ctx.fillText(countdownText, 162, 86);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(countdownText, 160, 84);

    tex.needsUpdate = true;
  };

  renderText('I', isDia ? 'Spawns in 30s' : 'Spawns in 50s');

  return {
    type,
    sprite,
    update: renderText,
    dispose: () => {
      tex.dispose();
      mat.dispose();
    },
  };
}

export class BedwarsEngine {
  private container: HTMLElement;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private isSoftwareGl = false;
  private frameId = 0;
  private disposed = false;

  public input = new InputHub();
  private settings: GameSettings;
  private materials!: BlockMaterialSet;
  private world = new VoxelWorld();

  // Scene groups
  private staticWorldGroup = new THREE.Group();
  private dynamicBlocksGroup = new THREE.Group();
  private bedsGroup = new THREE.Group();
  private npcsGroup = new THREE.Group();
  private actorsGroup = new THREE.Group();
  private dropsGroup = new THREE.Group();
  private projectilesGroup = new THREE.Group();
  private dragonsGroup = new THREE.Group();
  private generatorBeaconsGroup = new THREE.Group();
  private cloudsGroup = new THREE.Group();
  private generatorBeaconCubes: { mesh: THREE.Mesh; baseY: number; phase: number }[] = [];
  private generatorHolograms: GeneratorHologramHandle[] = [];
  private lastDiaCountdownSec = -1;
  private lastEmCountdownSec = -1;
  private worldVisualTime = 0;

  // Instanced meshes for player-placed blocks
  private placedMeshes = new Map<
    BlockType,
    {
      mesh: THREE.InstancedMesh;
      keys: string[];
      keyToIndex: Map<string, number>;
      maxCount: number;
    }
  >();

  // Block highlight & crack overlay
  private highlightBox!: THREE.LineSegments;
  private crackOverlayMesh!: THREE.Mesh;

  // First-person viewmodel
  private viewModelGroup = new THREE.Group();
  private viewArm!: THREE.Mesh;
  private viewItemGroup = new THREE.Group();
  private viewSwingTimer = 0;
  private viewBlockHit = false;
  private viewWalkPhase = 0;

  // Particle Pool
  private particleMesh!: THREE.InstancedMesh;
  private particles: ParticleSlot[] = [];
  private particleCursor = 0;

  // Game State
  public lifecycle: EngineLifecycleState = 'title';
  private matchConfig: MatchConfig = {
    mapId: 'lighthouse',
    mode: 'solos',
    generatorSpeed: 'normal',
    botDifficulty: 'random',
    fillBots: true,
    practiceMode: 'none',
  };

  public playerPhysics: PlayerPhysicsState = {
    x: 0.5,
    y: 13,
    z: 0.5,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    pitch: 0,
    onGround: true,
    coyoteTimer: 0.09,
    fallPeakY: 13,
    isSprinting: false,
    isSneaking: false,
  };

  public playerTeam: TeamColor = 'red';
  public playerSkin: SkinId = 'steve';
  public hp = 20;
  public maxHp = 20;
  public absorption = 0;
  public armorTier: ArmorTier = 'leather';
  public armorDurability: number = ARMOR_MAX_DURABILITY.leather;
  public armorMaxDurability: number = ARMOR_MAX_DURABILITY.leather;
  public armorBrokenAlert: string | null = null;
  private armorBrokenAlertTimer = 0;
  public pickaxeTier: ToolTier = 0;
  public axeTier: ToolTier = 0;
  public hasShears = false;
  public bag: CurrencyBag = { iron: 0, gold: 0, diamond: 0, emerald: 0 };
  public inventory: InventorySlot[] = Array.from({ length: 36 }, () => ({
    itemId: null,
    count: 0,
  }));
  public hotbarIndex = 0;
  public respawnTimer = 0;
  public bedBrokenSpawnTimer = 10.0;
  public enderPearlCooldown = 0;
  public fireballCooldown = 0;
  private pendingRespawn = false;
  public isSpectating = false;
  public spectatorMode: 'free' | 'follow' = 'free';
  public spectatorPerspective: 'first_person' | 'third_person' = 'third_person';
  public spectatedTargetId: string | null = null;
  public kills = 0;
  public finalKills = 0;
  public killStreak = 0;
  public bedsBroken = 0;
  public combo = 0;
  private comboResetTimer = 0;
  private wTapBannerTimer = 0;
  private playerAttackCooldown = 0;
  private lastAttackedByTimer = 0;
  private speedTimer = 0;
  private jumpTimer = 0;
  private invisTimer = 0;
  private healPoolTick = 0;
  public trauma = 0;
  public bedShakeTimer = 0;
  public voidEffectTimer = 0;

  // Mining & Placement progress
  private miningTargetKey: string | null = null;
  private miningProgress = 0;
  private digSoundTimer = 0;
  private placeCooldown = 0;
  private lastBlockPlaceTime = 0;

  // Entities & Timers
  private bots: BotActor[] = [];
  private botRigs = new Map<string, PlayerVisualRig>();
  private remoteRigs = new Map<string, PlayerVisualRig>();
  private bedMeshes = new Map<TeamColor, THREE.Group>();
  private drops: ResourceDrop[] = [];
  private dropIdCounter = 1;
  private projectiles: ProjectileEntity[] = [];
  private dragons: { group: THREE.Group; angle: number; radius: number; y: number }[] = [];
  private floatingDamageGroup = new THREE.Group();
  private floatingDamages: {
    id: number;
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    text: string;
    colorHex: string;
    isCrit: boolean;
    age: number;
    maxAge: number;
    sprite: THREE.Sprite;
  }[] = [];
  private floatingDamageIdCounter = 1;
  private damageIndicatorTarget: (DamageIndicatorTarget & { ttl: number }) | null = null;

  private elapsedSeconds = 0;
  private forgeIronTimer = 0;
  private forgeGoldTimer = 0;
  private forgeEmeraldTimer = 0;
  private diaGenTimer = 0;
  private emGenTimer = 0;
  private autoBedDestroyDone = false;
  private suddenDeathSpawned = false;

  // Banners & Feeds
  private bedDestroyedTitle: { teamName: string; teamHex: string } | null = null;
  private bedBannerTimer = 0;
  private recentKillBanner: {
    id: number;
    victimName: string;
    teamHex: string;
    isFinal: boolean;
    streak: number;
  } | null = null;
  private killBannerTimer = 0;
  private trapAlert: string | null = null;
  private trapAlertTimer = 0;
  private killFeed: (KillFeedEntry & { ttl: number })[] = [];
  private feedCounter = 1;

  // Practice mode timers
  private practiceTimerMs = 0;
  private practiceRunning = false;
  private practiceBestMs: number | null = null;

  // FPS & HUD throttle
  private fpsAccum = 0;
  private fpsFrames = 0;
  private currentFps = 60;
  private hudSyncTimer = 0;
  private netSyncTimer = 0;
  private titleOrbitAngle = 0;
  private lastTime = performance.now();

  // Chest Storage (Shared Team Chests + Private Ender Chest)
  private teamChests = new Map<TeamColor, ChestStorageState>();
  private enderChest: ChestStorageState = createEmptyChestStorage(27);

  // Motion Blur tracking
  private smoothedTurnRate = 0;
  private motionBlurIntensity = 0;

  // Callbacks to React
  public onHudUpdate?: (snapshot: HudSnapshot) => void;
  public onOpenShop?: (tab: 'shop' | 'upgrades') => void;
  public onOpenChest?: (kind: 'team' | 'ender') => void;
  public onRequestPause?: () => void;
  public onMatchEnd?: (summary: MatchSummary) => void;
  public isOverlayOpen: () => boolean = () => false;

  constructor(container: HTMLElement, settings: GameSettings) {
    this.container = container;
    this.settings = settings;
    if (typeof window !== 'undefined') {
      (window as unknown as { __bedwarsEngine?: BedwarsEngine }).__bedwarsEngine = this;
    }
    this.initThree();
    this.loadTitleShowcase('lighthouse', 'solos');
    this.startLoop();
  }

  private initThree() {
    this.isSoftwareGl = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    this.renderer.setSize(
      this.container.clientWidth || window.innerWidth,
      this.container.clientHeight || window.innerHeight,
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const skyColor = new THREE.Color(0x78a7ff);
    const fogColor = new THREE.Color(0xc5dfff);
    this.scene.background = skyColor;
    this.scene.fog = new THREE.Fog(fogColor, 96, 248);

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(this.settings.fov, w / h, 0.1, 380);
    this.scene.add(this.camera);

    // Authentic Minecraft 1.8.9 Sky Dome (zenith #6194FF -> azure #84B5FF -> bright horizon #CAE2FF -> twilight void below)
    const skyGeo = new THREE.SphereGeometry(285, 24, 18);
    const skyPos = skyGeo.attributes.position;
    const skyColors = new Float32Array(skyPos.count * 3);
    const colZenith = new THREE.Color(0x6295ff);
    const colMidSky = new THREE.Color(0x84b5ff);
    const colHorizon = new THREE.Color(0xcbe2ff);
    const colSubHorizon = new THREE.Color(0x526b96);
    const colAbyss = new THREE.Color(0x1f2840);
    const tmpSky = new THREE.Color();
    for (let i = 0; i < skyPos.count; i++) {
      const ny = skyPos.getY(i) / 285;
      if (ny >= 0.32) {
        tmpSky.copy(colMidSky).lerp(colZenith, Math.min(1, (ny - 0.32) / 0.68));
      } else if (ny >= 0.0) {
        tmpSky.copy(colHorizon).lerp(colMidSky, ny / 0.32);
      } else if (ny >= -0.22) {
        tmpSky.copy(colHorizon).lerp(colSubHorizon, -ny / 0.22);
      } else {
        tmpSky.copy(colSubHorizon).lerp(colAbyss, Math.min(1, (-ny - 0.22) / 0.55));
      }
      skyColors[i * 3] = tmpSky.r;
      skyColors[i * 3 + 1] = tmpSky.g;
      skyColors[i * 3 + 2] = tmpSky.b;
    }
    skyGeo.setAttribute('color', new THREE.BufferAttribute(skyColors, 3));
    const skyDome = new THREE.Mesh(
      skyGeo,
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        side: THREE.BackSide,
        fog: false,
        depthWrite: false,
      }),
    );
    skyDome.renderOrder = -10;
    this.scene.add(skyDome);

    // Bright authentic Minecraft 1.8.9 full-daylight rig (crisp sky-bounce + clean ambient + gentle warm sun)
    const hemi = new THREE.HemisphereLight(0xf2f8ff, 0x9aa8ba, 0.88);
    this.scene.add(hemi);

    const ambient = new THREE.AmbientLight(0xffffff, 0.58);
    this.scene.add(ambient);

    const dir = new THREE.DirectionalLight(0xfffbe6, 0.48);
    dir.position.set(55, 96, 42);
    if (!this.isSoftwareGl) {
      dir.castShadow = true;
      dir.shadow.mapSize.set(1024, 1024);
      dir.shadow.camera.near = 5;
      dir.shadow.camera.far = 210;
      const d = 76;
      dir.shadow.camera.left = -d;
      dir.shadow.camera.right = d;
      dir.shadow.camera.top = d;
      dir.shadow.camera.bottom = -d;
      dir.shadow.bias = -0.0005;
    }
    this.scene.add(dir);

    // Iconic Minecraft 1.8.9 16x16 Glowing Square Pixel Sun
    const sunTex = createMinecraftSunTexture();
    const sunPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(28, 28),
      new THREE.MeshBasicMaterial({
        map: sunTex,
        transparent: true,
        fog: false,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    sunPlane.position.set(95, 118, -82);
    sunPlane.lookAt(0, 14, 0);
    this.scene.add(sunPlane);

    // Expansive Drifting Minecraft Flat Blocky Cloud Deck (bright snowy tops + luminous pale sky undersides)
    const cloudMat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      emissive: 0xdbeafe,
      emissiveIntensity: 0.62,
      transparent: true,
      opacity: 0.92,
    });
    const cloudDeck: [number, number, number, number][] = [
      [-115, -95, 28, 12],
      [-72, -88, 20, 16],
      [-18, -108, 34, 14],
      [42, -92, 26, 12],
      [98, -76, 30, 16],
      [-125, -24, 24, 14],
      [-58, -36, 22, 12],
      [18, -46, 28, 14],
      [82, -22, 26, 12],
      [-96, 32, 30, 14],
      [-34, 44, 24, 12],
      [34, 28, 28, 16],
      [106, 42, 24, 14],
      [-76, 94, 32, 14],
      [-12, 86, 22, 12],
      [56, 96, 30, 14],
      [-140, 74, 26, 12],
      [135, -18, 26, 14],
    ];
    for (const [cx, cz, cw, cd] of cloudDeck) {
      const cluster = new THREE.Group();
      const mainSlab = new THREE.Mesh(new THREE.BoxGeometry(cw, 2.4, cd), cloudMat);
      cluster.add(mainSlab);
      // Secondary stepped Minecraft pixel-cloud lobe
      const wing = new THREE.Mesh(
        new THREE.BoxGeometry(cw * 0.55, 2.4, cd * 0.7),
        cloudMat,
      );
      wing.position.set(cw * 0.25, 0, cd * 0.42);
      cluster.add(wing);
      cluster.position.set(cx, 56, cz);
      this.cloudsGroup.add(cluster);
    }
    this.scene.add(this.cloudsGroup);

    this.materials = createBlockMaterialSet(this.settings.texturePack);

    this.scene.add(
      this.staticWorldGroup,
      this.dynamicBlocksGroup,
      this.bedsGroup,
      this.npcsGroup,
      this.actorsGroup,
      this.dropsGroup,
      this.projectilesGroup,
      this.dragonsGroup,
      this.generatorBeaconsGroup,
      this.floatingDamageGroup,
    );

    // Block target wireframe highlight (classic Minecraft 1.8.9 black 1px selection outline)
    const edgeGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.005, 1.005, 1.005));
    this.highlightBox = new THREE.LineSegments(
      edgeGeo,
      new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.65 }),
    );
    this.highlightBox.visible = false;
    this.scene.add(this.highlightBox);

    // Block crack overlay
    this.crackOverlayMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.008, 1.008, 1.008),
      this.materials.crackMaterials[0],
    );
    this.crackOverlayMesh.visible = false;
    this.scene.add(this.crackOverlayMesh);

    // First-person Viewmodel attached to camera (wrist-pivoted at bottom-right)
    const steveArmMat = createMinecraftCharacterMaterials(
      '#CC2929',
      false,
      false,
      this.playerSkin,
    ).armMaterial;
    this.viewArm = new THREE.Mesh(
      new THREE.BoxGeometry(0.20, 0.56, 0.20),
      steveArmMat,
    );
    this.viewModelGroup.position.set(0.46, -0.36, -0.62);
    this.viewModelGroup.add(this.viewArm);
    this.viewModelGroup.add(this.viewItemGroup);
    this.camera.add(this.viewModelGroup);
    this.rebuildViewModelItem(null);

    // Pooled particle ring buffer (300 particles, zero-GC)
    const pGeo = new THREE.BoxGeometry(0.12, 0.12, 0.12);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, 300);
    this.particleMesh.frustumCulled = false;
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < 300; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        scale: 0,
        color: new THREE.Color(0xffffff),
      });
      _mat4.makeScale(0, 0, 0);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, _color.setHex(0xffffff));
    }
    this.scene.add(this.particleMesh);

    this.initPlacedInstancedMeshes();

    this.input.attach(
      this.renderer.domElement,
      () => this.lifecycle === 'playing',
      () => this.isOverlayOpen(),
    );

    window.addEventListener('resize', this.onResize);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.onResize());
      this.resizeObserver.observe(this.container);
    }
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private resizeObserver?: ResizeObserver;

  private initPlacedInstancedMeshes() {
    this.dynamicBlocksGroup.clear();
    this.placedMeshes.clear();

    const specs: [BlockType, number][] = [
      [BlockType.WOOL, 4096],
      [BlockType.TERRACOTTA, 1024],
      [BlockType.GLASS, 512],
      [BlockType.END_STONE, 1024],
      [BlockType.OAK_PLANKS, 1024],
      [BlockType.OBSIDIAN, 512],
      [BlockType.LADDER, 256],
      [BlockType.SPONGE, 256],
    ];
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);

    for (const [bType, maxCount] of specs) {
      const mat = this.materials.materials.get(bType)!;
      const mesh = new THREE.InstancedMesh(boxGeo, mat, maxCount);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.castShadow = !this.isSoftwareGl && bType !== BlockType.GLASS;
      mesh.receiveShadow = !this.isSoftwareGl;
      // Initialize instanceColor buffer
      mesh.instanceColor = new THREE.InstancedBufferAttribute(
        new Float32Array(maxCount * 3),
        3,
      );
      this.dynamicBlocksGroup.add(mesh);
      this.placedMeshes.set(bType, {
        mesh,
        keys: [],
        keyToIndex: new Map(),
        maxCount,
      });
    }
  }

  private onResize = () => {
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
  };

  public applySettings(newSettings: GameSettings) {
    const packChanged = newSettings.texturePack !== this.settings.texturePack;
    const smoothChanged = newSettings.smoothLighting !== this.settings.smoothLighting;
    this.settings = newSettings;

    this.camera.fov = newSettings.fov;
    this.camera.updateProjectionMatrix();
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.near = Math.max(70, newSettings.renderDistance * 0.75);
      this.scene.fog.far = Math.max(185, newSettings.renderDistance * 1.9);
    }
    soundEngine.setVolumes(newSettings.audio);

    if (packChanged) {
      this.materials.dispose();
      this.materials = createBlockMaterialSet(newSettings.texturePack);
      this.buildStaticWorldMeshes();
      this.initPlacedInstancedMeshes();
      // Re-populate placed blocks into new instanced meshes
      this.world.blocks.forEach((cell, key) => {
        if (cell.playerPlaced) {
          const [x, y, z] = parseCellKey(key);
          this.addPlacedBlockInstance(x, y, z, cell.block, cell.teamColor);
        }
      });
      this.rebuildViewModelItem(this.inventory[this.hotbarIndex]?.itemId ?? null);
    } else if (smoothChanged) {
      this.buildStaticWorldMeshes();
    }
  }

  public loadTitleShowcase(mapId: MapId, mode: GameMode) {
    this.lifecycle = 'title';
    this.input.exitPointerLock();
    this.matchConfig.mapId = mapId;
    this.matchConfig.mode = mode;
    this.matchConfig.practiceMode = 'none';
    const data = generateBedwarsMap(mapId, mode);
    this.world = new VoxelWorld(data);
    this.resetMatchEntities();
    this.buildStaticWorldMeshes();
    this.spawnMapProps();
    this.viewModelGroup.visible = false;
    this.emitHudSnapshot();
  }

  public startMatch(config: MatchConfig) {
    this.matchConfig = { ...config };
    const data =
      config.practiceMode === 'none'
        ? generateBedwarsMap(config.mapId, config.mode)
        : generatePracticeMap(config.practiceMode);
    this.world = new VoxelWorld(data);

    this.resetMatchEntities();
    this.buildStaticWorldMeshes();
    this.spawnMapProps();

    this.lifecycle = 'playing';
    document.body.dataset.state = 'playing';
    this.viewModelGroup.visible = true;
    soundEngine.unlock();
    if (config.practiceMode === 'none') {
      soundEngine.speakVoice('Bed Wars! Protect your bed!', {
        pitch: 0.98,
        rate: 1.08,
      });
    }

    // Setup player spawn & starter kit
    this.hp = 20;
    this.maxHp = 20;
    this.absorption = 0;
    this.armorTier = 'leather';
    this.armorDurability = ARMOR_MAX_DURABILITY.leather;
    this.armorMaxDurability = ARMOR_MAX_DURABILITY.leather;
    this.armorBrokenAlert = null;
    this.armorBrokenAlertTimer = 0;
    this.pickaxeTier = 0;
    this.axeTier = 0;
    this.hasShears = false;
    this.kills = 0;
    this.finalKills = 0;
    this.killStreak = 0;
    this.bedsBroken = 0;
    this.combo = 0;
    this.recentKillBanner = null;
    this.killBannerTimer = 0;
    this.respawnTimer = 0;
    this.bedBrokenSpawnTimer = 10.0;
    this.enderPearlCooldown = 0;
    this.fireballCooldown = 0;
    this.pendingRespawn = false;
    this.isSpectating = false;
    this.spectatorMode = 'free';
    this.spectatorPerspective = 'third_person';
    this.spectatedTargetId = null;
    this.trauma = 0;
    this.bedShakeTimer = 0;
    this.voidEffectTimer = 0;
    this.damageIndicatorTarget = null;
    this.elapsedSeconds = 0;
    this.autoBedDestroyDone = false;
    this.suddenDeathSpawned = false;
    this.bag =
      config.practiceMode === 'sandbox'
        ? { iron: 999, gold: 999, diamond: 99, emerald: 99 }
        : { iron: 0, gold: 0, diamond: 0, emerald: 0 };

    this.inventory = Array.from({ length: 36 }, () => ({ itemId: null, count: 0 }));
    if (config.practiceMode === 'bridging') {
      this.inventory[0] = { itemId: 'wool', count: 64 };
      this.inventory[1] = { itemId: 'wool', count: 64 };
      this.hotbarIndex = 0;
      const sp = this.world.bridgeStartPos ?? [0.5, 13, 2.5];
      this.setPlayerSpawn(sp[0], sp[1], sp[2], 0); // Looking toward -Z finish island
      this.practiceTimerMs = 0;
      this.practiceRunning = false;
      try {
        const best = localStorage.getItem('voxelwars_best_bridge_ms');
        this.practiceBestMs = best ? Number(best) : null;
      } catch {
        this.practiceBestMs = null;
      }
    } else if (config.practiceMode === 'sandbox') {
      this.inventory[0] = { itemId: 'fireball', count: 64 };
      this.inventory[1] = { itemId: 'tnt', count: 64 };
      this.inventory[2] = { itemId: 'wool', count: 64 };
      this.inventory[3] = { itemId: 'ender_pearl', count: 16 };
      this.inventory[4] = { itemId: 'bridge_egg', count: 16 };
      this.inventory[5] = { itemId: 'iron_sword', count: 1 };
      this.inventory[6] = { itemId: 'pop_up_tower', count: 8 };
      this.inventory[7] = { itemId: 'sponge', count: 32 };
      this.inventory[8] = { itemId: 'bedbug_snowball', count: 16 };
      this.hotbarIndex = 0;
      const sp = this.world.sandboxSpawnPos ?? [0.5, 13, 3.5];
      this.setPlayerSpawn(sp[0], sp[1], sp[2], 0);
    } else {
      // Standard Bedwars Match
      this.inventory[0] = { itemId: 'wood_sword', count: 1 };
      this.hotbarIndex = 0;
      const teams = getTeamsForMode(config.mode);
      this.playerTeam = config.playerTeam ?? teams[0];
      networkManager.syncTeamChannel(this.playerTeam);

      // Reset Team Chests (shared per team) & Private Ender Chest
      this.teamChests.clear();
      teams.forEach((t) => this.teamChests.set(t, createEmptyChestStorage(27)));
      this.enderChest = createEmptyChestStorage(27);

      const ownTeam = this.world.teams.get(this.playerTeam)!;
      ownTeam.totalCount += 1;
      ownTeam.aliveCount += 1;
      // Face inward toward Bed & Mid!
      const yawToMid = Math.atan2(ownTeam.spawnPos[0], ownTeam.spawnPos[2]);
      this.setPlayerSpawn(
        ownTeam.spawnPos[0],
        ownTeam.spawnPos[1],
        ownTeam.spawnPos[2],
        yawToMid,
      );

      // Account for real human party members on every team so friends never get replaced or duplicated by bots
      const humanCountByTeam = new Map<TeamColor, number>();
      humanCountByTeam.set(this.playerTeam, 1);
      if (config.partyMembers && config.partyMembers.length > 0) {
        const mySocketId = networkManager.getSocketId();
        for (const m of config.partyMembers) {
          if (m.id === mySocketId || m.id === 'local_host') continue;
          const mTeam = m.team ?? teams[0];
          humanCountByTeam.set(mTeam, (humanCountByTeam.get(mTeam) ?? 0) + 1);
          const targetTeam = this.world.teams.get(mTeam);
          if (targetTeam) {
            targetTeam.totalCount += 1;
            targetTeam.aliveCount += 1;
          }
        }
      }

      // Spawn AI Bots ONLY for unfilled team slots
      if (config.fillBots) {
        const teamSize = getTeamSizeForMode(config.mode);
        let botIdx = 0;
        teams.forEach((teamColor) => {
          const team = this.world.teams.get(teamColor)!;
          const humansOnTeam = humanCountByTeam.get(teamColor) ?? 0;
          const needed = Math.max(0, teamSize - humansOnTeam);
          for (let i = 0; i < needed; i++) {
            const botId = `bot_${teamColor}_${i}`;
            const offset = i * 0.8 - (needed - 1) * 0.4;
            const spawn: [number, number, number] = [
              team.spawnPos[0] + offset,
              team.spawnPos[1],
              team.spawnPos[2],
            ];
            const bot = createBotActor(
              botId,
              botIdx++,
              teamColor,
              config.botDifficulty,
              spawn,
            );
            this.bots.push(bot);
            const rig = createVoxelHumanoidRig(
              `${bot.name} [${bot.skillLabel}]`,
              TEAM_META[teamColor].hex,
              false,
              bot.skinId,
            );
            rig.group.position.set(spawn[0], spawn[1], spawn[2]);
            this.actorsGroup.add(rig.group);
            this.botRigs.set(botId, rig);
            team.totalCount += 1;
            team.aliveCount += 1;
          }
        });
      }
      // Pre-seed every team's base generator with initial Iron & Gold so forges are immediately active
      this.world.teams.forEach((team) => {
        this.spawnDrop('iron', team.forgePos[0], team.forgePos[1], team.forgePos[2], 2);
        this.spawnDrop('gold', team.forgePos[0], team.forgePos[1], team.forgePos[2], 1);
      });
    }

    this.rebuildViewModelItem(this.inventory[this.hotbarIndex]?.itemId ?? null);
    this.input.clearAll();
    if (!isTouchDevice() && this.settings.mobileControls !== 'on') {
      this.input.requestPointerLock();
    }
    this.emitHudSnapshot();
  }

  public resetPractice() {
    if (this.matchConfig.practiceMode !== 'none') {
      this.startMatch(this.matchConfig);
    }
  }

  public setPaused(paused: boolean) {
    if (this.lifecycle === 'title' || this.lifecycle === 'gameover') return;
    this.lifecycle = paused ? 'paused' : 'playing';
    document.body.dataset.state = this.lifecycle;
    if (paused) {
      this.input.exitPointerLock();
      this.input.clearAll();
    }
    this.emitHudSnapshot();
  }

  private setPlayerSpawn(x: number, y: number, z: number, yaw: number) {
    this.playerPhysics.x = x;
    this.playerPhysics.y = y;
    this.playerPhysics.z = z;
    this.playerPhysics.vx = 0;
    this.playerPhysics.vy = 0;
    this.playerPhysics.vz = 0;
    this.playerPhysics.yaw = yaw;
    this.playerPhysics.pitch = -0.05;
    this.playerPhysics.onGround = true;
    this.playerPhysics.fallPeakY = y;
  }

  private resetMatchEntities() {
    this.initPlacedInstancedMeshes();
    this.bots = [];
    this.botRigs.clear();
    this.remoteRigs.clear();
    this.actorsGroup.clear();
    this.drops = [];
    this.dropsGroup.clear();
    this.projectiles = [];
    this.projectilesGroup.clear();
    this.dragons = [];
    this.dragonsGroup.clear();
    this.floatingDamages.forEach((f) => {
      (f.sprite.material as THREE.SpriteMaterial).map?.dispose();
      f.sprite.material.dispose();
    });
    this.floatingDamages = [];
    this.floatingDamageGroup.clear();
    this.damageIndicatorTarget = null;
    this.killFeed = [];
    this.bedDestroyedTitle = null;
    this.trapAlert = null;
    this.armorBrokenAlert = null;
    this.armorBrokenAlertTimer = 0;
    this.miningTargetKey = null;
    this.miningProgress = 0;
    if (this.renderer?.domElement) {
      this.renderer.domElement.style.filter = 'none';
    }
  }

  private buildStaticWorldMeshes() {
    this.staticWorldGroup.clear();
    const buckets = new Map<
      THREE.MeshLambertMaterial,
      {
        bType: BlockType;
        pos: number[];
        norm: number[];
        uv: number[];
        col: number[];
        idx: number[];
      }
    >();

    const getBucket = (mat: THREE.MeshLambertMaterial, bType: BlockType) => {
      let b = buckets.get(mat);
      if (!b) {
        b = { bType, pos: [], norm: [], uv: [], col: [], idx: [] };
        buckets.set(mat, b);
      }
      return b;
    };

    const isTransparent = (b: BlockType) =>
      b === BlockType.AIR ||
      b === BlockType.GLASS ||
      b === BlockType.LADDER ||
      b === BlockType.BED_FOOT ||
      b === BlockType.BED_HEAD ||
      b === BlockType.CHEST ||
      b === BlockType.ENDER_CHEST ||
      isPlantBlock(b);

    const isAoOccluder = (b: BlockType) => !isTransparent(b);

    // Crossed-quad foliage buckets (Poppies, Dandelions, Tall Grass)
    const plantBuckets = new Map<
      BlockType,
      { pos: number[]; norm: number[]; uv: number[]; idx: number[] }
    >();
    const pushPlantCross = (bType: BlockType, x: number, y: number, z: number) => {
      let pb = plantBuckets.get(bType);
      if (!pb) {
        pb = { pos: [], norm: [], uv: [], idx: [] };
        plantBuckets.set(bType, pb);
      }
      // Two crisp diagonal planes crossing at 45 degrees inside the voxel
      const quads: [number, number, number][][] = [
        [
          [x + 0.14, y, z + 0.14],
          [x + 0.86, y, z + 0.86],
          [x + 0.86, y + 0.92, z + 0.86],
          [x + 0.14, y + 0.92, z + 0.14],
        ],
        [
          [x + 0.86, y, z + 0.14],
          [x + 0.14, y, z + 0.86],
          [x + 0.14, y + 0.92, z + 0.86],
          [x + 0.86, y + 0.92, z + 0.14],
        ],
      ];
      for (const q of quads) {
        const base = pb.pos.length / 3;
        for (let i = 0; i < 4; i++) {
          pb.pos.push(q[i][0], q[i][1], q[i][2]);
          pb.norm.push(0, 1, 0);
          pb.uv.push(i === 1 || i === 2 ? 1 : 0, i >= 2 ? 1 : 0);
        }
        pb.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    };

    this.world.blocks.forEach((cell, key) => {
      if (
        cell.playerPlaced ||
        cell.block === BlockType.BED_FOOT ||
        cell.block === BlockType.BED_HEAD ||
        cell.block === BlockType.CHEST ||
        cell.block === BlockType.ENDER_CHEST
      ) {
        return;
      }
      const [x, y, z] = parseCellKey(key);
      if (isPlantBlock(cell.block)) {
        pushPlantCross(cell.block, x, y, z);
        return;
      }
      const tint = cell.teamColor
        ? _color.set(TEAM_META[cell.teamColor].hex)
        : _color.setHex(0xffffff);

      for (const face of FACE_DIRS) {
        const nx = x + face.dir[0];
        const ny = y + face.dir[1];
        const nz = z + face.dir[2];
        const neighbor = this.world.getBlock(nx, ny, nz);
        if (!isTransparent(neighbor)) continue;

        const faceMat = this.materials.getFaceMaterial(cell.block, face.dir[1]);
        const bucket = getBucket(faceMat, cell.block);
        const baseVertex = bucket.pos.length / 3;

        const cornerAos: [number, number, number, number] = [1, 1, 1, 1];
        for (let i = 0; i < 4; i++) {
          const c = face.corners[i];
          bucket.pos.push(x + c[0], y + c[1], z + c[2]);
          bucket.norm.push(face.dir[0], face.dir[1], face.dir[2]);
          const u = i === 1 || i === 2 ? 1 : 0;
          const v = i >= 2 ? 1 : 0;
          bucket.uv.push(u, v);

          let ao = 1.0;
          if (this.settings.smoothLighting) {
            const offsets = getFaceVertexAoOffsets(face.dir, c);
            const s1 = isAoOccluder(
              this.world.getBlock(
                x + offsets.side1[0],
                y + offsets.side1[1],
                z + offsets.side1[2],
              ),
            );
            const s2 = isAoOccluder(
              this.world.getBlock(
                x + offsets.side2[0],
                y + offsets.side2[1],
                z + offsets.side2[2],
              ),
            );
            const cr = isAoOccluder(
              this.world.getBlock(
                x + offsets.corner[0],
                y + offsets.corner[1],
                z + offsets.corner[2],
              ),
            );
            ao = computeVertexAo(s1, s2, cr);
          }
          cornerAos[i] = ao;
          const shade = face.shade * ao;
          bucket.col.push(tint.r * shade, tint.g * shade, tint.b * shade);
        }

        if (
          shouldFlipAoQuad(
            cornerAos[0],
            cornerAos[1],
            cornerAos[2],
            cornerAos[3],
          )
        ) {
          bucket.idx.push(
            baseVertex + 1,
            baseVertex + 2,
            baseVertex + 3,
            baseVertex + 1,
            baseVertex + 3,
            baseVertex,
          );
        } else {
          bucket.idx.push(
            baseVertex,
            baseVertex + 1,
            baseVertex + 2,
            baseVertex,
            baseVertex + 2,
            baseVertex + 3,
          );
        }
      }
    });

    buckets.forEach((b, baseMat) => {
      if (b.pos.length === 0) return;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.norm, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
      geo.setIndex(b.idx);
      const mat = baseMat.clone();
      mat.vertexColors = true;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.receiveShadow = !this.isSoftwareGl;
      mesh.castShadow = !this.isSoftwareGl && b.bType !== BlockType.GLASS;
      this.staticWorldGroup.add(mesh);
    });

    plantBuckets.forEach((pb, bType) => {
      if (pb.pos.length === 0) return;
      const mat = this.materials.materials.get(bType);
      if (!mat) return;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pb.pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(pb.norm, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(pb.uv, 2));
      geo.setIndex(pb.idx);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      this.staticWorldGroup.add(mesh);
    });
  }

  private spawnMapProps() {
    this.bedsGroup.clear();
    this.bedMeshes.clear();
    this.npcsGroup.clear();
    this.generatorBeaconsGroup.clear();
    this.generatorBeaconCubes = [];
    this.generatorHolograms.forEach((h) => h.dispose());
    this.generatorHolograms = [];
    this.lastDiaCountdownSec = -1;
    this.lastEmCountdownSec = -1;

    this.world.teams.forEach((team, color) => {
      // 2-block Bed Model
      const bed = createBedMesh(
        team.hex,
        this.materials.bedBlanketMaterial,
        this.materials.bedPillowMaterial,
        this.materials.bedWoodMaterial,
      );
      const [bx, by, bz] = team.bedPos;
      const [fx, fz] = team.bedFacing;
      bed.position.set(bx + 0.5, by, bz + 0.5);
      // Local bed goes along +Z from foot (0) to head (+1)
      bed.rotation.y = Math.atan2(fx, fz);
      this.bedsGroup.add(bed);
      this.bedMeshes.set(color, bed);

      // Shopkeeper NPC
      const shopNpc = createVoxelHumanoidRig('ITEM SHOP', '#FFFF55', true);
      shopNpc.group.position.set(team.shopPos[0], team.shopPos[1], team.shopPos[2]);
      shopNpc.group.lookAt(team.spawnPos[0], team.shopPos[1], team.spawnPos[2]);
      this.npcsGroup.add(shopNpc.group);

      // Team Upgrades NPC
      const upgNpc = createVoxelHumanoidRig('UPGRADES', '#55FFFF', true);
      upgNpc.group.position.set(team.upgradePos[0], team.upgradePos[1], team.upgradePos[2]);
      upgNpc.group.lookAt(team.spawnPos[0], team.upgradePos[1], team.spawnPos[2]);
      this.npcsGroup.add(upgNpc.group);

      // 3D Team Chest (shared team storage for Gold, Iron, Diamonds, Emeralds & items)
      if (team.chestPos) {
        const teamChestMesh = createChestMesh(false, this.materials);
        teamChestMesh.position.set(
          team.chestPos[0] + 0.5,
          team.chestPos[1],
          team.chestPos[2] + 0.5,
        );
        teamChestMesh.lookAt(team.spawnPos[0], team.chestPos[1], team.spawnPos[2]);
        this.npcsGroup.add(teamChestMesh);
      }

      // 3D Ender Chest (private safe storage for Gold & gear)
      if (team.enderChestPos) {
        const enderChestMesh = createChestMesh(true, this.materials);
        enderChestMesh.position.set(
          team.enderChestPos[0] + 0.5,
          team.enderChestPos[1],
          team.enderChestPos[2] + 0.5,
        );
        enderChestMesh.lookAt(team.spawnPos[0], team.enderChestPos[1], team.spawnPos[2]);
        this.npcsGroup.add(enderChestMesh);
      }
    });

    // Iconic Hypixel Bedwars Floating Spinning Diamond & Emerald Generator Beacons + Live Countdown Timers
    const beaconGeo = new THREE.BoxGeometry(0.58, 0.58, 0.58);
    this.world.generators.forEach((gen, idx) => {
      const isDiamond = gen.type === 'diamond';
      const mat = this.materials.materials.get(
        isDiamond ? BlockType.DIAMOND_BLOCK : BlockType.EMERALD_BLOCK,
      )!;
      const cube = new THREE.Mesh(beaconGeo, mat);
      const baseY = gen.y + 1.35;
      cube.position.set(gen.x, baseY, gen.z);
      this.generatorBeaconsGroup.add(cube);
      this.generatorBeaconCubes.push({ mesh: cube, baseY, phase: idx * 1.1 });

      const holo = createGeneratorHologram(gen.type);
      holo.sprite.position.set(gen.x, baseY + 0.98, gen.z);
      this.generatorBeaconsGroup.add(holo.sprite);
      this.generatorHolograms.push(holo);
    });
  }

  private addPlacedBlockInstance(
    x: number,
    y: number,
    z: number,
    block: BlockType,
    teamColor?: TeamColor,
  ) {
    const slot = this.placedMeshes.get(block);
    if (!slot || slot.mesh.count >= slot.maxCount) return;
    const k = cellKey(x, y, z);
    if (slot.keyToIndex.has(k)) return;
    const idx = slot.mesh.count;
    slot.mesh.count += 1;
    slot.keys.push(k);
    slot.keyToIndex.set(k, idx);

    _mat4.makeTranslation(x + 0.5, y + 0.5, z + 0.5);
    slot.mesh.setMatrixAt(idx, _mat4);
    const tint = teamColor
      ? _color.set(TEAM_META[teamColor].hex)
      : _color.setHex(0xffffff);
    slot.mesh.setColorAt(idx, tint);
    slot.mesh.instanceMatrix.needsUpdate = true;
    if (slot.mesh.instanceColor) slot.mesh.instanceColor.needsUpdate = true;
  }

  private removePlacedBlockInstance(x: number, y: number, z: number, block: BlockType) {
    const slot = this.placedMeshes.get(block);
    if (!slot) return;
    const k = cellKey(x, y, z);
    const idx = slot.keyToIndex.get(k);
    if (idx === undefined) return;
    const lastIdx = slot.mesh.count - 1;
    if (idx !== lastIdx) {
      const lastKey = slot.keys[lastIdx];
      slot.mesh.getMatrixAt(lastIdx, _mat4);
      slot.mesh.setMatrixAt(idx, _mat4);
      slot.mesh.getColorAt(lastIdx, _color);
      slot.mesh.setColorAt(idx, _color);
      slot.keys[idx] = lastKey;
      slot.keyToIndex.set(lastKey, idx);
    }
    slot.keys.pop();
    slot.keyToIndex.delete(k);
    slot.mesh.count -= 1;
    slot.mesh.instanceMatrix.needsUpdate = true;
    if (slot.mesh.instanceColor) slot.mesh.instanceColor.needsUpdate = true;
  }

  private getSpatialAudioScale(x: number, y: number, z: number, maxDist = 18): number {
    const dist = Math.hypot(
      x - this.playerPhysics.x,
      y - (this.playerPhysics.y + 1.0),
      z - this.playerPhysics.z,
    );
    return computeSpatialVolume(dist, maxDist);
  }

  public placeBlockWorld(
    x: number,
    y: number,
    z: number,
    block: BlockType,
    teamColor?: TeamColor,
    fromNetwork = false,
  ) {
    const existing = this.world.getBlock(x, y, z);
    if (existing !== BlockType.AIR && !isPlantBlock(existing)) return;
    this.world.setBlock(x, y, z, block, true, teamColor);
    this.addPlacedBlockInstance(x, y, z, block, teamColor);
    if (block === BlockType.SPONGE) {
      this.spawnParticles(x + 0.5, y + 0.5, z + 0.5, 22, 0xfef08a, 4.5);
    }
    const vol = this.getSpatialAudioScale(x + 0.5, y + 0.5, z + 0.5, 18);
    if (vol > 0.015) {
      soundEngine.playBlockPlace(block, vol);
    }
    if (!fromNetwork) {
      networkManager.emitBlockPlace(x, y, z, block, teamColor);
    }
  }

  public breakBlockWorld(
    x: number,
    y: number,
    z: number,
    breakerName: string,
    breakerTeam: TeamColor | null,
    isLocalPlayer: boolean,
    fromNetwork = false,
  ) {
    const cell = this.world.getCell(x, y, z);
    if (!cell) return;

    // Check if breaking a Bed!
    if (cell.block === BlockType.BED_FOOT || cell.block === BlockType.BED_HEAD) {
      const bedTeamColor = cell.teamColor;
      if (!bedTeamColor || bedTeamColor === breakerTeam) return;
      this.destroyTeamBed(bedTeamColor, breakerName, isLocalPlayer, fromNetwork);
      return;
    }

    if (!cell.playerPlaced && !fromNetwork) return;
    const brokenBlockType = cell.block;
    this.world.setBlock(x, y, z, BlockType.AIR);
    this.removePlacedBlockInstance(x, y, z, brokenBlockType);
    this.spawnParticles(x + 0.5, y + 0.5, z + 0.5, 10, 0xe2e8f0, 4.0);
    const vol = isLocalPlayer
      ? 1.0
      : this.getSpatialAudioScale(x + 0.5, y + 0.5, z + 0.5, 18);
    if (vol > 0.015) {
      soundEngine.playBlockBreak(brokenBlockType, vol);
    }
    if (!fromNetwork) {
      networkManager.emitBlockBreak(x, y, z);
    }
  }

  public destroyTeamBed(
    teamColor: TeamColor,
    destroyerName: string,
    byLocalPlayer: boolean,
    fromNetwork = false,
  ) {
    const team = this.world.teams.get(teamColor);
    if (!team || !team.bedAlive) return;
    team.bedAlive = false;

    // Remove both bed blocks from world
    const [bx, by, bz] = team.bedPos;
    const [fx, fz] = team.bedFacing;
    this.world.setBlock(bx, by, bz, BlockType.AIR);
    this.world.setBlock(bx + fx, by, bz + fz, BlockType.AIR);
    const bedMesh = this.bedMeshes.get(teamColor);
    if (bedMesh) bedMesh.visible = false;

    if (byLocalPlayer) {
      this.bedsBroken += 1;
    }

    this.bedDestroyedTitle = { teamName: team.name, teamHex: team.hex };
    this.bedBannerTimer = 3.2;
    this.trauma = 1.0;
    this.bedShakeTimer = 0.85;
    soundEngine.playEnderDragonBedBreak();

    // Multi-wave 1.8.9 bed destruction particle explosion (wool blanket, oak frame, white pillow, golden sparks)
    const cx = bx + fx * 0.5 + 0.5;
    const cy = by + 0.55;
    const cz = bz + fz * 0.5 + 0.5;
    this.spawnParticles(cx, cy, cz, 32, TEAM_META[teamColor].int, 8.8);
    this.spawnParticles(cx, cy - 0.1, cz, 18, 0x9a6e3a, 7.2);
    this.spawnParticles(bx + fx + 0.5, cy + 0.15, bz + fz + 0.5, 16, 0xffffff, 7.8);
    this.spawnParticles(cx, cy + 0.25, cz, 14, 0xfacc15, 9.5);

    const destroyerTeam = byLocalPlayer
      ? this.playerTeam
      : (this.bots.find((b) => b.name === destroyerName)?.team ?? null);
    this.pushKillFeedEntry({
      killerName: destroyerName,
      killerTeam: destroyerTeam,
      victimName: `${team.name} Bed`,
      victimTeam: teamColor,
      weaponLabel: 'BED',
      isBedDestruction: true,
    });

    if (!fromNetwork) {
      networkManager.emitBedDestroy(teamColor, destroyerName);
    }
    this.checkTeamEliminations();
    this.emitHudSnapshot();
  }

  public pushKillFeedEntry(params: {
    killerName: string | null;
    killerTeam: TeamColor | null;
    victimName: string;
    victimTeam: TeamColor;
    weaponLabel?: string;
    viaVoid?: boolean;
    isFinalKill?: boolean;
    isBedDestruction?: boolean;
  }) {
    const entry = createKillFeedEntry({
      id: this.feedCounter++,
      killerName: params.killerName,
      killerTeam: params.killerTeam,
      victimName: params.victimName,
      victimTeam: params.victimTeam,
      viewerTeam: this.playerTeam,
      weaponLabel: params.weaponLabel,
      viaVoid: params.viaVoid,
      isFinalKill: params.isFinalKill,
      isBedDestruction: params.isBedDestruction,
    });
    this.killFeed.unshift({ ...entry, ttl: 6.5 });
    if (this.killFeed.length > 6) this.killFeed.pop();
  }

  public spawnFloatingDamage(
    x: number,
    y: number,
    z: number,
    amount: number,
    isCrit = false,
  ) {
    const formatted = formatFloatingDamageText(amount, isCrit);
    const sprite = createFloatingDamageSprite(
      formatted.text,
      formatted.colorHex,
      isCrit,
    );
    const jitterX = (Math.random() - 0.5) * 0.35;
    const jitterZ = (Math.random() - 0.5) * 0.35;
    sprite.position.set(x + jitterX, y, z + jitterZ);
    this.floatingDamageGroup.add(sprite);
    this.floatingDamages.push({
      id: this.floatingDamageIdCounter++,
      x: x + jitterX,
      y,
      z: z + jitterZ,
      vx: jitterX * 0.9,
      vy: isCrit ? 1.85 : 1.45,
      vz: jitterZ * 0.9,
      text: formatted.text,
      colorHex: formatted.colorHex,
      isCrit,
      age: 0,
      maxAge: 1.05,
      sprite,
    });
    if (this.floatingDamages.length > 24) {
      const oldest = this.floatingDamages.shift();
      if (oldest) {
        this.floatingDamageGroup.remove(oldest.sprite);
        (oldest.sprite.material as THREE.SpriteMaterial).map?.dispose();
        oldest.sprite.material.dispose();
      }
    }
  }

  public setDamageIndicatorTarget(
    name: string,
    team: TeamColor,
    hp: number,
    maxHp: number,
    lastDamage: number,
  ) {
    this.damageIndicatorTarget = {
      name,
      team,
      teamHex: TEAM_META[team]?.hex ?? '#FF5555',
      hp: Math.max(0, Math.round(hp * 10) / 10),
      maxHp,
      lastDamage: Math.max(0.5, Math.round(lastDamage * 10) / 10),
      ttl: 3.2,
    };
  }

  private spawnParticles(
    x: number,
    y: number,
    z: number,
    count: number,
    hex: number,
    speed: number,
  ) {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % this.particles.length;
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 0.4;
      p.y = y + (Math.random() - 0.5) * 0.4;
      p.z = z + (Math.random() - 0.5) * 0.4;
      p.vx = (Math.random() - 0.5) * speed;
      p.vy = Math.random() * speed * 0.8 + 1.2;
      p.vz = (Math.random() - 0.5) * speed;
      p.life = 0.45 + Math.random() * 0.35;
      p.maxLife = p.life;
      p.scale = 0.7 + Math.random() * 0.6;
      p.color.setHex(hex);
    }
  }

  private spawnDrop(type: CurrencyType, x: number, y: number, z: number, amount = 1) {
    // Allow up to 3 visible rotating 3D ingot/gem models per generator pit before merging stack counts
    const maxCap =
      type === 'iron' ? 64 : type === 'gold' ? 24 : type === 'diamond' ? 12 : 8;
    const nearby = this.drops.filter(
      (d) => d.type === type && Math.hypot(d.x - x, d.z - z) < 2.2,
    );
    const total = nearby.reduce((sum, d) => sum + d.amount, 0);
    if (total >= maxCap) {
      nearby.forEach((d) => (d.age = 0));
      return;
    }
    if (nearby.length >= 3) {
      nearby[0].amount = Math.min(maxCap, nearby[0].amount + amount);
      nearby[0].age = 0;
      return;
    }
    if (this.drops.length > 160) return;

    const jitterX = (nearby.length - 1) * 0.22;
    const jitterZ = ((nearby.length % 2) - 0.5) * 0.22;
    const mesh = createDropMesh(type);
    mesh.position.set(x + jitterX, y + 0.35, z + jitterZ);
    this.dropsGroup.add(mesh);
    this.drops.push({
      id: this.dropIdCounter++,
      type,
      x: x + jitterX,
      y: y + 0.35,
      z: z + jitterZ,
      amount,
      mesh,
      age: 0,
    });
  }

  public setPlayerSkin(skinId: SkinId) {
    this.playerSkin = skinId;
    const teamHex = TEAM_META[this.playerTeam]?.hex ?? '#CC2929';
    const armMat = createMinecraftCharacterMaterials(
      teamHex,
      false,
      false,
      skinId,
    ).armMaterial;
    if (this.viewArm) {
      this.viewArm.material = armMat;
    }
    this.rebuildViewModelItem(this.inventory[this.hotbarIndex]?.itemId ?? null);
    this.emitHudSnapshot();
  }

  private rebuildViewModelItem(itemId: ItemId | null) {
    this.viewItemGroup.clear();
    const teamHex = TEAM_META[this.playerTeam]?.hex ?? '#CC2929';
    this.viewArm.material = createMinecraftCharacterMaterials(
      teamHex,
      false,
      false,
      this.playerSkin,
    ).armMaterial;

    if (!itemId) {
      this.viewArm.visible = true;
      this.viewArm.position.set(0.06, -0.08, 0.04);
      this.viewArm.rotation.set(-0.62, -0.32, 0.24);
      return;
    }

    // Authentic Minecraft 1.8.9 ItemRenderer: hide bare arm when holding a 3D item/block
    this.viewArm.visible = false;

    const isShort = this.settings.texturePack === 'pvp_short';
    const def = SHOP_ITEMS[itemId];

    // 1. Block held in first-person right hand (authentic Minecraft 1.8.9 isometric corner pose)
    if (def?.isBlock && def.blockType) {
      const cubeMats = this.materials.getCubeMaterials(
        def.blockType,
        TEAM_META[this.playerTeam].hex,
      );
      const cube = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.28), cubeMats);
      cube.position.set(0.02, -0.04, -0.04);
      cube.rotation.set(0.18, 0.78, 0.04);
      this.viewItemGroup.add(cube);
      return;
    }

    // 2. TNT block held in first-person right hand
    if (itemId === 'tnt') {
      const s = this.materials.tntSideMaterial;
      const t = this.materials.tntTopMaterial;
      const cube = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.28), [
        s,
        s,
        t,
        t,
        s,
        s,
      ]);
      cube.position.set(0.02, -0.04, -0.04);
      cube.rotation.set(0.18, 0.78, 0.04);
      this.viewItemGroup.add(cube);
      return;
    }

    // 3. Authentic Minecraft 1.8.9 3D Extruded First-Person Sword / Tool / Item Viewmodel
    // Rz(+0.92) places handle at lower-right and aims tip cleanly up-left; Ry(-0.46) shows 90% of the crisp
    // pixel face while giving subtle 3D pixel edge depth and leaning the tip forward into the arena!
    const mesh = buildExtrudedPixelItemMesh(itemId, isShort);
    if (
      itemId.includes('sword') ||
      itemId === 'kb_stick' ||
      itemId.includes('pickaxe') ||
      itemId.includes('axe') ||
      itemId === 'shears'
    ) {
      mesh.scale.set(0.88, 0.88, 0.88);
      mesh.position.set(0.02, 0.05, -0.04);
      mesh.rotation.set(-0.14, -0.46, 0.92);
    } else {
      mesh.scale.set(0.72, 0.72, 0.72);
      mesh.position.set(0.02, 0.02, -0.04);
      mesh.rotation.set(-0.10, -0.38, 0.22);
    }
    this.viewItemGroup.add(mesh);
  }

  public selectHotbarSlot(idx: number) {
    const clamped = ((idx % 9) + 9) % 9;
    if (this.hotbarIndex !== clamped) {
      this.hotbarIndex = clamped;
      this.miningTargetKey = null;
      this.miningProgress = 0;
      this.rebuildViewModelItem(this.inventory[this.hotbarIndex]?.itemId ?? null);
    }
  }

  public refreshViewModel() {
    this.rebuildViewModelItem(this.inventory[this.hotbarIndex]?.itemId ?? null);
  }

  public swapInventorySlots(fromIdx: number, toIdx: number) {
    if (
      fromIdx < 0 ||
      fromIdx >= this.inventory.length ||
      toIdx < 0 ||
      toIdx >= this.inventory.length ||
      fromIdx === toIdx
    ) {
      return;
    }
    const a = this.inventory[fromIdx];
    const b = this.inventory[toIdx];
    if (a.itemId && b.itemId && a.itemId === b.itemId) {
      const def = SHOP_ITEMS[a.itemId];
      const stackable =
        def?.isBlock ||
        a.itemId === 'arrow' ||
        a.itemId === 'fireball' ||
        a.itemId === 'tnt' ||
        a.itemId === 'gapple' ||
        a.itemId === 'ender_pearl' ||
        a.itemId === 'bridge_egg' ||
        a.itemId === 'pop_up_tower' ||
        a.itemId === 'bedbug_snowball';
      if (stackable && b.count < 64) {
        const space = 64 - b.count;
        const move = Math.min(space, a.count);
        b.count += move;
        a.count -= move;
        if (a.count <= 0) {
          a.itemId = null;
          a.count = 0;
        }
        this.refreshViewModel();
        this.emitHudSnapshot();
        return;
      }
    }
    this.inventory[fromIdx] = { ...b };
    this.inventory[toIdx] = { ...a };
    this.refreshViewModel();
    this.emitHudSnapshot();
  }

  public dropInventorySlot(slotIdx: number) {
    if (slotIdx < 0 || slotIdx >= this.inventory.length) return;
    const slot = this.inventory[slotIdx];
    if (!slot || !slot.itemId) return;
    if (
      slot.itemId === 'wood_sword' ||
      slot.itemId === 'pickaxe' ||
      slot.itemId === 'axe' ||
      slot.itemId === 'shears'
    ) {
      return;
    }
    slot.count -= 1;
    if (slot.count <= 0) {
      slot.itemId = null;
      slot.count = 0;
    }
    if (
      slot.itemId === null &&
      !this.inventory.some((s) => s.itemId && s.itemId.includes('sword'))
    ) {
      this.inventory[0] = { itemId: 'wood_sword', count: 1 };
    }
    this.refreshViewModel();
    this.emitHudSnapshot();
  }

  private startLoop() {
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

      this.fpsAccum += rawDt;
      this.fpsFrames += 1;
      if (this.fpsAccum >= 0.5) {
        this.currentFps = this.isSoftwareGl
          ? 60
          : Math.round(this.fpsFrames / this.fpsAccum);
        this.fpsAccum = 0;
        this.fpsFrames = 0;
      }

      // Gently drift Minecraft flat clouds & spin Diamond/Emerald generator beacons
      this.worldVisualTime += dt;
      for (let i = 0; i < this.cloudsGroup.children.length; i++) {
        const cloud = this.cloudsGroup.children[i];
        cloud.position.x += dt * 0.85;
        if (cloud.position.x > 160) cloud.position.x = -160;
      }
      for (let i = 0; i < this.generatorBeaconCubes.length; i++) {
        const b = this.generatorBeaconCubes[i];
        b.mesh.rotation.y = this.worldVisualTime * 1.45 + b.phase;
        b.mesh.position.y = b.baseY + Math.sin(this.worldVisualTime * 2.4 + b.phase) * 0.14;
      }

      if (this.lifecycle === 'title') {
        this.titleOrbitAngle += dt * 0.14;
        const r = 64;
        this.camera.position.set(
          Math.cos(this.titleOrbitAngle) * r,
          34 + Math.sin(this.titleOrbitAngle * 1.5) * 4,
          Math.sin(this.titleOrbitAngle) * r,
        );
        this.camera.lookAt(0, 14, 0);
      } else if (this.lifecycle === 'playing') {
        this.stepGameplay(dt);
      }

      this.renderer.render(this.scene, this.camera);
      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };
    if (this.isSoftwareGl) {
      this.afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private stepGameplay(dt: number) {
    const kb = this.settings.keybinds;

    // Hotkeys for Pause / Drop (Shop hotkey B removed; interact directly with Shop NPC)
    if (this.input.justPressed.has('Escape') && !this.isOverlayOpen()) {
      this.onRequestPause?.();
      this.input.consumeFrameEdges();
      return;
    }
    if (this.input.justPressed.has(kb.drop) && !this.isOverlayOpen()) {
      this.dropHeldItem();
    }

    // Hotbar selection
    if (this.input.selectedHotbarSlot !== null) {
      this.selectHotbarSlot(this.input.selectedHotbarSlot);
    }
    if (this.input.scrollSlotDelta !== 0) {
      this.selectHotbarSlot(this.hotbarIndex + this.input.scrollSlotDelta);
    }

    // Timers
    this.elapsedSeconds += dt;
    if (this.playerAttackCooldown > 0) this.playerAttackCooldown = Math.max(0, this.playerAttackCooldown - dt);
    if (this.placeCooldown > 0) this.placeCooldown = Math.max(0, this.placeCooldown - dt);
    if (this.enderPearlCooldown > 0) this.enderPearlCooldown = Math.max(0, this.enderPearlCooldown - dt);
    if (this.fireballCooldown > 0) this.fireballCooldown = Math.max(0, this.fireballCooldown - dt);
    if (this.lastAttackedByTimer > 0) this.lastAttackedByTimer = Math.max(0, this.lastAttackedByTimer - dt);

    const ownTeamForTimer = this.world.teams.get(this.playerTeam);
    if (ownTeamForTimer && !ownTeamForTimer.bedAlive) {
      if (this.respawnTimer > 0) {
        this.bedBrokenSpawnTimer = this.respawnTimer;
      } else {
        this.bedBrokenSpawnTimer -= dt;
        if (this.bedBrokenSpawnTimer <= 0) {
          this.bedBrokenSpawnTimer = 10.0;
        }
      }
    } else {
      this.bedBrokenSpawnTimer = 10.0;
    }

    if (this.comboResetTimer > 0) {
      this.comboResetTimer -= dt;
      if (this.comboResetTimer <= 0) this.combo = 0;
    }
    if (this.wTapBannerTimer > 0) {
      this.wTapBannerTimer = Math.max(0, this.wTapBannerTimer - dt);
    }
    if (this.speedTimer > 0) this.speedTimer = Math.max(0, this.speedTimer - dt);
    if (this.jumpTimer > 0) this.jumpTimer = Math.max(0, this.jumpTimer - dt);
    if (this.invisTimer > 0) this.invisTimer = Math.max(0, this.invisTimer - dt);
    if (this.bedBannerTimer > 0) {
      this.bedBannerTimer -= dt;
      if (this.bedBannerTimer <= 0) this.bedDestroyedTitle = null;
    }
    if (this.killBannerTimer > 0) {
      this.killBannerTimer -= dt;
      if (this.killBannerTimer <= 0) this.recentKillBanner = null;
    }
    if (this.trapAlertTimer > 0) {
      this.trapAlertTimer -= dt;
      if (this.trapAlertTimer <= 0) this.trapAlert = null;
    }
    if (this.armorBrokenAlertTimer > 0) {
      this.armorBrokenAlertTimer -= dt;
      if (this.armorBrokenAlertTimer <= 0) this.armorBrokenAlert = null;
    }
    if (this.bedShakeTimer > 0) {
      this.bedShakeTimer = Math.max(0, this.bedShakeTimer - dt);
    }
    if (this.voidEffectTimer > 0) {
      this.voidEffectTimer = Math.max(0, this.voidEffectTimer - dt);
    }
    if (this.damageIndicatorTarget) {
      this.damageIndicatorTarget.ttl -= dt;
      if (this.damageIndicatorTarget.ttl <= 0) {
        this.damageIndicatorTarget = null;
      }
    }
    this.killFeed.forEach((k) => (k.ttl -= dt));
    this.killFeed = this.killFeed.filter((k) => k.ttl > 0);
    this.stepFloatingDamages(dt);

    // Practice Bridging Timer
    if (this.matchConfig.practiceMode === 'bridging') {
      if (this.playerPhysics.z < 0.5 && !this.practiceRunning) {
        this.practiceRunning = true;
        this.practiceTimerMs = 0;
      }
      if (this.practiceRunning) {
        this.practiceTimerMs += dt * 1000;
        if (
          this.world.bridgeFinishZ !== undefined &&
          this.playerPhysics.z <= this.world.bridgeFinishZ &&
          this.playerPhysics.onGround
        ) {
          this.practiceRunning = false;
          soundEngine.playVictory();
          if (
            this.practiceBestMs === null ||
            this.practiceTimerMs < this.practiceBestMs
          ) {
            this.practiceBestMs = Math.round(this.practiceTimerMs);
            try {
              localStorage.setItem(
                'voxelwars_best_bridge_ms',
                String(this.practiceBestMs),
              );
            } catch {
              // ignore
            }
          }
        }
      }
    }

    // Player Respawn or Movement
    if (this.respawnTimer > 0) {
      this.respawnTimer -= dt;
      const team = this.world.teams.get(this.playerTeam);
      // Allow mouse look at the respawn point without any automatic spinning camera
      const sens = 0.0022 * this.settings.sensitivity;
      this.playerPhysics.yaw -= this.input.lookDeltaX * sens;
      this.playerPhysics.pitch = THREE.MathUtils.clamp(
        this.playerPhysics.pitch - this.input.lookDeltaY * sens,
        -Math.PI / 2 + 0.02,
        Math.PI / 2 - 0.02,
      );
      if (team) {
        this.camera.position.set(
          team.spawnPos[0],
          team.spawnPos[1] + PLAYER_EYE_HEIGHT,
          team.spawnPos[2],
        );
        this.camera.rotation.order = 'YXZ';
        this.camera.rotation.y = this.playerPhysics.yaw;
        this.camera.rotation.x = this.playerPhysics.pitch;
        this.camera.rotation.z = 0;
      }
      if (this.respawnTimer <= 0) {
        this.respawnTimer = 0;
        if (team && (this.pendingRespawn || team.bedAlive)) {
          this.pendingRespawn = false;
          this.hp = this.maxHp;
          this.absorption = 0;
          this.armorMaxDurability = getArmorMaxDurability(this.armorTier);
          if (this.armorDurability <= 0) {
            this.armorDurability = this.armorMaxDurability;
          }
          // Ensure player-placed blocks never block the respawn point
          const sx = Math.floor(team.spawnPos[0]);
          const sy = Math.floor(team.spawnPos[1]);
          const sz = Math.floor(team.spawnPos[2]);
          for (let dy = 0; dy <= 1; dy++) {
            const c = this.world.getCell(sx, sy + dy, sz);
            if (c && c.playerPlaced) {
              this.breakBlockWorld(sx, sy + dy, sz, 'Spawn', null, false);
            }
          }
          const yaw = Math.atan2(team.spawnPos[0], team.spawnPos[2]);
          this.setPlayerSpawn(team.spawnPos[0], team.spawnPos[1], team.spawnPos[2], yaw);
          // Spawn fresh Iron & Gold in the base forge upon respawn so the player can immediately collect
          this.spawnDrop('iron', team.forgePos[0], team.forgePos[1], team.forgePos[2], 2);
          this.spawnDrop('gold', team.forgePos[0], team.forgePos[1], team.forgePos[2], 1);
          this.rebuildViewModelItem(this.inventory[this.hotbarIndex]?.itemId ?? null);
          this.emitHudSnapshot();
        }
      }
    } else if (this.isSpectating) {
      if (!this.isOverlayOpen()) {
        this.stepSpectator(dt);
      }
    } else if (!this.isOverlayOpen()) {
      if (this.hp <= 0) {
        this.hp = this.maxHp;
      }
      this.stepLocalPlayer(dt);
    }

    // Bedwars Generators, Timeline Events, Bots, Projectiles, Particles
    if (this.matchConfig.practiceMode === 'none') {
      this.stepGeneratorsAndEvents(dt);
      this.stepBots(dt);
    }
    this.stepDrops(dt);
    this.stepProjectiles(dt);
    this.stepParticles(dt);
    this.stepDragons(dt);
    this.syncRemotePlayerRigs(dt);

    // Periodic Network State Broadcast (20Hz)
    this.netSyncTimer += dt;
    if (this.netSyncTimer >= 0.05) {
      this.netSyncTimer = 0;
      const prof = loadLocalProfile();
      networkManager.sendPlayerState({
        name: prof.name || 'Player',
        team: this.playerTeam,
        x: this.playerPhysics.x,
        y: this.playerPhysics.y,
        z: this.playerPhysics.z,
        yaw: this.playerPhysics.yaw,
        pitch: this.playerPhysics.pitch,
        hp: this.hp,
        crouching: this.playerPhysics.isSneaking,
        swinging: this.viewSwingTimer > 0,
        heldItem: this.inventory[this.hotbarIndex]?.itemId ?? null,
        skinId: this.playerSkin,
        armorTier: this.armorTier,
      });
    }

    // Throttled HUD update (12Hz)
    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.08) {
      this.hudSyncTimer = 0;
      this.emitHudSnapshot();
    }

    this.input.consumeFrameEdges();
  }

  private stepLocalPlayer(dt: number) {
    const kb = this.settings.keybinds;

    // Mouse / Touch Look + Motion Blur angular turn-rate tracking
    const sens = 0.0022 * this.settings.sensitivity;
    const dYaw = this.input.lookDeltaX * sens;
    const dPitch = this.input.lookDeltaY * sens;
    const instantTurnRate = Math.hypot(dYaw, dPitch) / Math.max(0.008, dt);
    this.smoothedTurnRate = THREE.MathUtils.damp(this.smoothedTurnRate, instantTurnRate, 14, dt);
    this.playerPhysics.yaw -= dYaw;
    this.playerPhysics.pitch = THREE.MathUtils.clamp(
      this.playerPhysics.pitch - dPitch,
      -Math.PI / 2 + 0.02,
      Math.PI / 2 - 0.02,
    );

    const forwardKey =
      (this.input.keysHeld.has(kb.forward) ? 1 : 0) -
      (this.input.keysHeld.has(kb.backward) ? 1 : 0);
    const strafeKey =
      (this.input.keysHeld.has(kb.right) ? 1 : 0) -
      (this.input.keysHeld.has(kb.left) ? 1 : 0);

    const forward = THREE.MathUtils.clamp(forwardKey - this.input.mobileMoveY, -1, 1);
    const strafe = THREE.MathUtils.clamp(strafeKey + this.input.mobileMoveX, -1, 1);
    const jumpPressed =
      this.input.keysHeld.has(kb.jump) || this.input.mobileJumpHeld;
    const sneakHeld =
      this.input.keysHeld.has(kb.sneak) || this.input.mobileSneakToggle;
    const sprintHeld =
      this.settings.autoSprint ||
      this.input.keysHeld.has(kb.sprint) ||
      this.input.mobileSprintLock;

    const moveRes = stepPlayerPhysics(
      this.playerPhysics,
      {
        forward,
        strafe,
        jumpPressed,
        sprintHeld,
        sneakHeld,
        speedMultiplier: this.speedTimer > 0 ? 1.4 : 1.0,
        jumpMultiplier: this.jumpTimer > 0 ? 1.45 : 1.0,
      },
      this.world,
      dt,
    );

    if (moveRes.fallDamage > 0 && this.matchConfig.practiceMode !== 'sandbox') {
      this.applyDamageToLocalPlayer(moveRes.fallDamage, 'Fall Damage');
    }
    if (moveRes.voidDeath) {
      this.voidEffectTimer = 0.85;
      if (this.matchConfig.practiceMode !== 'none') {
        this.resetPractice();
        return;
      }
      this.handleLocalPlayerDeath('fell into the void', true);
      return;
    }

    // Heal Pool regeneration near own base
    const ownTeam = this.world.teams.get(this.playerTeam);
    if (ownTeam && ownTeam.upgrades.healPool > 0 && this.hp < this.maxHp) {
      const d = Math.hypot(
        this.playerPhysics.x - ownTeam.bedPos[0],
        this.playerPhysics.z - ownTeam.bedPos[2],
      );
      if (d < 10) {
        this.healPoolTick += dt;
        if (this.healPoolTick >= 1.5) {
          this.healPoolTick = 0;
          this.hp = Math.min(this.maxHp, this.hp + 1);
        }
      }
    }

    // Camera position + 1.8.9 Bed Destruction / Combat Screen-Shake
    const eyeH = this.playerPhysics.isSneaking
      ? PLAYER_SNEAK_EYE_HEIGHT
      : PLAYER_EYE_HEIGHT;
    this.trauma = Math.max(0, this.trauma - dt * 2.2);
    const bedShakeBoost = this.bedShakeTimer > 0 ? (this.bedShakeTimer / 0.85) * 0.85 : 0;
    const totalTrauma = Math.min(1, Math.max(this.trauma, bedShakeBoost));
    const shake = totalTrauma * totalTrauma;
    const shakeTime = this.elapsedSeconds * 44;
    const shakeX = shake > 0.001 ? Math.sin(shakeTime * 1.1) * 0.22 * shake : 0;
    const shakeY = shake > 0.001 ? Math.cos(shakeTime * 1.7) * 0.18 * shake : 0;
    const shakeZ = shake > 0.001 ? Math.sin(shakeTime * 1.3) * 0.22 * shake : 0;
    const shakeRoll = shake > 0.001 ? Math.sin(shakeTime * 1.9) * 0.048 * shake : 0;

    this.camera.position.set(
      this.playerPhysics.x + shakeX,
      this.playerPhysics.y + eyeH + shakeY,
      this.playerPhysics.z + shakeZ,
    );
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.playerPhysics.yaw;
    this.camera.rotation.x = this.playerPhysics.pitch;
    this.camera.rotation.z = shakeRoll;

    // Combined Void Fall Post-Processing + Optional PvP Motion Blur directly on WebGL Canvas (zero backdrop-filter!)
    const horizSpeed = Math.hypot(this.playerPhysics.vx, this.playerPhysics.vz);
    this.motionBlurIntensity = computeMotionBlurIntensity(
      this.settings.motionBlur,
      this.settings.motionBlurStrength,
      this.smoothedTurnRate,
      horizSpeed,
    );
    const voidIntensity = computeVoidPostProcessIntensity(
      this.playerPhysics.y,
      this.voidEffectTimer,
    );
    if (this.renderer?.domElement) {
      const filters: string[] = [];
      if (voidIntensity > 0.01) {
        const gray = Math.round(voidIntensity * 88);
        const sat = Math.round(100 - voidIntensity * 65);
        const bright = (1 - voidIntensity * 0.26).toFixed(2);
        filters.push(
          `grayscale(${gray}%) saturate(${sat}%) brightness(${bright}) hue-rotate(${Math.round(voidIntensity * -28)}deg)`,
        );
      }
      if (this.motionBlurIntensity > 0.04) {
        filters.push(`blur(${(this.motionBlurIntensity * 2.1).toFixed(2)}px)`);
      }
      const nextFilter = filters.length > 0 ? filters.join(' ') : 'none';
      if (this.renderer.domElement.style.filter !== nextFilter) {
        this.renderer.domElement.style.filter = nextFilter;
      }
    }

    if (this.settings.dynamicFov) {
      const targetFov =
        this.settings.fov +
        (this.playerPhysics.isSprinting ? 7 : 0) +
        (this.speedTimer > 0 ? 8 : 0);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 12, dt);
      this.camera.updateProjectionMatrix();
    }

    // Look vector for raycasting
    const cosP = Math.cos(this.playerPhysics.pitch);
    const lookDx = -Math.sin(this.playerPhysics.yaw) * cosP;
    const lookDy = Math.sin(this.playerPhysics.pitch);
    const lookDz = -Math.cos(this.playerPhysics.yaw) * cosP;

    const hit = raycastVoxel(
      this.world,
      this.camera.position.x,
      this.camera.position.y,
      this.camera.position.z,
      lookDx,
      lookDy,
      lookDz,
      4.8,
    );

    const heldId = this.inventory[this.hotbarIndex]?.itemId ?? null;
    const heldDef = heldId ? SHOP_ITEMS[heldId] : undefined;
    const isHoldingBlock = Boolean(heldDef?.isBlock && heldDef.blockType);

    const placementTarget = isHoldingBlock
      ? resolveBlockPlacementTarget(
          this.world,
          this.playerPhysics,
          this.camera.position.x,
          this.camera.position.y,
          this.camera.position.z,
          lookDx,
          lookDy,
          lookDz,
          4.8,
        )
      : null;

    if (hit) {
      this.highlightBox.visible = true;
      this.highlightBox.position.set(hit.bx + 0.5, hit.by + 0.5, hit.bz + 0.5);
    } else if (placementTarget) {
      this.highlightBox.visible = true;
      this.highlightBox.position.set(
        placementTarget.supportBx + 0.5,
        placementTarget.supportBy + 0.5,
        placementTarget.supportBz + 0.5,
      );
    } else {
      this.highlightBox.visible = false;
    }

    // Viewmodel animation (authentic MC 1.8.9 lower-right diagonal rest, smooth walk bob, crisp swing & RMB block-hit)
    const isSword = heldId !== null && (heldId.includes('sword') || heldId === 'kb_stick');
    const wasBlockHitting = this.viewBlockHit;
    this.viewBlockHit =
      isSword && (this.input.mouseRightHeld || this.input.mobilePlaceHeld);
    if (this.viewBlockHit && !wasBlockHitting && this.playerPhysics.isSprinting) {
      this.playerPhysics.sprintHitReady = true;
      this.playerPhysics.lastWTapBoost = true;
    }

    if (this.playerPhysics.onGround && horizSpeed > 0.25) {
      this.viewWalkPhase += horizSpeed * dt * 2.2;
    } else {
      this.viewWalkPhase = THREE.MathUtils.damp(this.viewWalkPhase, 0, 8, dt);
    }
    const bobX = Math.sin(this.viewWalkPhase) * 0.015;
    const bobY = -Math.abs(Math.cos(this.viewWalkPhase)) * 0.015;

    if (this.viewSwingTimer > 0) {
      this.viewSwingTimer = Math.max(0, this.viewSwingTimer - dt);
      const t = 1 - this.viewSwingTimer / 0.20;
      const swing = Math.sin(t * Math.PI);
      if (this.viewBlockHit) {
        // Authentic 1.8.9 Block-Hit Swing combination
        this.viewModelGroup.position.set(
          0.36 - swing * 0.08,
          -0.34 - swing * 0.05,
          -0.58 - swing * 0.06,
        );
        this.viewModelGroup.rotation.set(
          0.24 - swing * 0.62,
          0.62 + swing * 0.24,
          -0.52 + swing * 0.20,
        );
      } else {
        this.viewModelGroup.position.set(
          0.52 + bobX - swing * 0.18,
          -0.44 + bobY - swing * 0.06,
          -0.64 - swing * 0.12,
        );
        this.viewModelGroup.rotation.set(
          -swing * 0.88,
          swing * 0.42,
          swing * 0.34,
        );
      }
    } else if (this.viewBlockHit) {
      this.viewModelGroup.position.set(0.32 + bobX * 0.5, -0.28 + bobY * 0.5, -0.56);
      this.viewModelGroup.rotation.set(0.24, 0.58, -0.48);
    } else {
      this.viewModelGroup.position.set(0.46 + bobX, -0.36 + bobY, -0.62);
      this.viewModelGroup.rotation.set(0, 0, 0);
    }

    // Attack (LMB) — Melee PvP (bots + remote multiplayer friends) & Block Mining ONLY
    const lmbHeld = this.input.mouseLeftHeld || this.input.mobileAttackHeld;
    const lmbClick =
      this.input.mouseLeftJustPressed ||
      this.input.mobileAttackJustPressed ||
      this.input.leftClickCount > 0;

    if (lmbClick) {
      this.viewSwingTimer = 0.20;
      const targetBot = this.findMeleeBotTarget(lookDx, lookDy, lookDz);
      if (targetBot && this.playerAttackCooldown <= 0) {
        this.playerAttackCooldown = 0.22;
        this.hitBotWithLocalPlayer(targetBot);
        return;
      }
      const targetRemote = this.findMeleeRemoteTarget(lookDx, lookDy, lookDz);
      if (targetRemote && this.playerAttackCooldown <= 0) {
        this.playerAttackCooldown = 0.22;
        this.hitRemotePlayerWithLocal(targetRemote);
        return;
      }
    }

    // Block Mining
    if (lmbHeld && hit && this.world.isBreakable(hit.bx, hit.by, hit.bz)) {
      const cell = this.world.getCell(hit.bx, hit.by, hit.bz);
      if (
        cell &&
        !((cell.block === BlockType.BED_FOOT || cell.block === BlockType.BED_HEAD) &&
          cell.teamColor === this.playerTeam)
      ) {
        const key = cellKey(hit.bx, hit.by, hit.bz);
        if (this.miningTargetKey !== key) {
          this.miningTargetKey = key;
          this.miningProgress = 0;
        }
        const hasteTier = ownTeam?.upgrades.haste ?? 0;
        const breakTime = getBlockBreakTimeSeconds(
          cell.block,
          heldId,
          this.pickaxeTier,
          this.axeTier,
          this.hasShears,
          hasteTier,
        );
        this.miningProgress += dt / breakTime;
        this.digSoundTimer += dt;
        if (this.digSoundTimer >= 0.22) {
          this.digSoundTimer = 0;
          soundEngine.playBlockDig(cell.block);
        }
        const stage = Math.min(9, Math.floor(this.miningProgress * 10));
        this.crackOverlayMesh.visible = true;
        this.crackOverlayMesh.position.set(hit.bx + 0.5, hit.by + 0.5, hit.bz + 0.5);
        this.crackOverlayMesh.material = this.materials.crackMaterials[stage];
        if (this.viewSwingTimer <= 0) this.viewSwingTimer = 0.2;

        if (this.miningProgress >= 1) {
          this.breakBlockWorld(
            hit.bx,
            hit.by,
            hit.bz,
            'You',
            this.playerTeam,
            true,
          );
          this.miningTargetKey = null;
          this.miningProgress = 0;
          this.digSoundTimer = 0;
          this.crackOverlayMesh.visible = false;
        }
      }
    } else {
      this.miningTargetKey = null;
      this.miningProgress = 0;
      this.digSoundTimer = 0;
      this.crackOverlayMesh.visible = false;
    }

    // Right Click (RMB): Interact with Shop/Upgrades NPC, Place Block (supports Butterfly Clicking + Speed-Bridging), or Use Item
    const rmbClick =
      this.input.mouseRightJustPressed ||
      this.input.mobilePlaceJustPressed ||
      this.input.rightClickCount > 0;
    const rmbHeld = this.input.mouseRightHeld || this.input.mobilePlaceHeld;

    const isCoveringBed =
      isHoldingBlock &&
      hit !== null &&
      (hit.block === BlockType.BED_FOOT || hit.block === BlockType.BED_HEAD);

    if (rmbClick && !isCoveringBed) {
      const aimedNpc = this.getAimedAtNpcType(
        lookDx,
        lookDy,
        lookDz,
        hit ? hit.distance : 999,
      );
      if (aimedNpc) {
        soundEngine.playVillagerVoice('greet');
        this.input.exitPointerLock();
        this.onOpenShop?.(aimedNpc === 'shop' ? 'shop' : 'upgrades');
        return;
      }
      const aimedChest = this.getAimedAtChestKind(hit);
      if (aimedChest) {
        soundEngine.playChestOpen();
        this.input.exitPointerLock();
        this.onOpenChest?.(aimedChest);
        return;
      }
    }

    // Authentic Minecraft 1.8.9 block placement:
    // - Every distinct physical RMB click (butterfly click or drag click, rmbClick === true) places immediately with 0ms delay!
    // - Holding RMB uses the classic 4-tick (0.18s) repeat cooldown.
    const nowSec = performance.now() / 1000;
    const clickReady = rmbClick;
    const holdReady = rmbHeld && this.placeCooldown <= 0;
    const canPlaceNow = clickReady || holdReady;

    if (canPlaceNow && heldId) {
      if (isHoldingBlock && heldDef?.blockType) {
        const burstClicks = rmbClick
          ? Math.min(2, Math.max(1, this.input.rightClickCount))
          : 1;
        const supportY = Math.floor(this.playerPhysics.y - 0.25);

        for (let bIdx = 0; bIdx < burstClicks; bIdx++) {
          const currentSlotId = this.inventory[this.hotbarIndex]?.itemId;
          const currentDef = currentSlotId ? SHOP_ITEMS[currentSlotId] : undefined;
          if (!currentDef?.isBlock || !currentDef.blockType) break;

          const target =
            bIdx === 0
              ? placementTarget
              : resolveBlockPlacementTarget(
                  this.world,
                  this.playerPhysics,
                  this.camera.position.x,
                  this.camera.position.y,
                  this.camera.position.z,
                  lookDx,
                  lookDy,
                  lookDz,
                );
          if (!target) break;
          // On the 2nd click of a single-frame drag-click burst, only extend horizontal bridges at supportY
          if (bIdx > 0 && target.py !== supportY) break;

          // Prevent placing inside an enemy bot's torso/head
          const hitsBot = this.bots.some(
            (b) =>
              b.alive &&
              !b.eliminated &&
              target.px + 1 > b.physics.x - 0.28 &&
              target.px < b.physics.x + 0.28 &&
              target.pz + 1 > b.physics.z - 0.28 &&
              target.pz < b.physics.z + 0.28 &&
              target.py + 1 > b.physics.y + 0.15 &&
              target.py < b.physics.y + 1.75,
          );
          if (!hitsBot) {
            if (target.stepUpY !== undefined) {
              this.playerPhysics.y = target.stepUpY;
              this.playerPhysics.vy = Math.max(0, this.playerPhysics.vy);
              this.playerPhysics.onGround = true;
            }

            this.placeBlockWorld(
              target.px,
              target.py,
              target.pz,
              currentDef.blockType,
              currentDef.blockType === BlockType.WOOL ||
                currentDef.blockType === BlockType.TERRACOTTA
                ? this.playerTeam
                : undefined,
            );
            this.lastBlockPlaceTime = nowSec;
            this.viewSwingTimer = 0.18;
            this.placeCooldown = 0.18;
            if (this.matchConfig.practiceMode === 'none') {
              this.consumeSelectedHotbarItem(1);
            }
          }
        }
      } else if (rmbClick) {
        this.useUtilityOrRangedItem(heldId, lookDx, lookDy, lookDz, hit);
        this.placeCooldown = 0.20;
      }
    }
  }

  private consumeSelectedHotbarItem(amount: number) {
    const slot = this.inventory[this.hotbarIndex];
    if (!slot || !slot.itemId) return;
    slot.count -= amount;
    if (slot.count <= 0) {
      slot.itemId = null;
      slot.count = 0;
      this.rebuildViewModelItem(null);
    }
  }

  private useUtilityOrRangedItem(
    itemId: ItemId,
    dx: number,
    dy: number,
    dz: number,
    hit: ReturnType<typeof raycastVoxel>,
  ) {
    if (itemId === 'gapple') {
      this.hp = Math.min(this.maxHp, this.hp + 8);
      this.absorption = Math.min(8, this.absorption + 4);
      soundEngine.playPurchase();
      this.consumeSelectedHotbarItem(1);
      return;
    }
    if (itemId === 'speed_pot') {
      this.speedTimer = 45;
      soundEngine.playPurchase();
      this.consumeSelectedHotbarItem(1);
      return;
    }
    if (itemId === 'jump_pot') {
      this.jumpTimer = 45;
      soundEngine.playPurchase();
      this.consumeSelectedHotbarItem(1);
      return;
    }
    if (itemId === 'invis_pot') {
      this.invisTimer = 30;
      soundEngine.playPurchase();
      this.consumeSelectedHotbarItem(1);
      return;
    }
    if (itemId === 'water_bucket') {
      const targetX = hit ? hit.bx + hit.nx + 0.5 : this.playerPhysics.x;
      const targetY = hit ? hit.by + hit.ny + 0.5 : this.playerPhysics.y;
      const targetZ = hit ? hit.bz + hit.nz + 0.5 : this.playerPhysics.z;
      this.playerPhysics.fallPeakY = this.playerPhysics.y;
      if (this.playerPhysics.vy < 0) {
        this.playerPhysics.vy = Math.max(this.playerPhysics.vy * 0.25, -2.5);
      }
      this.spawnParticles(targetX, targetY, targetZ, 16, 0x38bdf8, 5.5);
      soundEngine.playPickup('diamond');
      if (this.matchConfig.practiceMode === 'none') this.consumeSelectedHotbarItem(1);
      return;
    }
    if (itemId === 'tnt' && hit) {
      const px = hit.bx + hit.nx + 0.5;
      const py = hit.by + hit.ny + 0.5;
      const pz = hit.bz + hit.nz + 0.5;
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.95, 0.95),
        new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x991b1b, emissiveIntensity: 0.4 }),
      );
      mesh.position.set(px, py, pz);
      this.projectilesGroup.add(mesh);
      this.projectiles.push({
        kind: 'tnt',
        ownerId: 'local',
        ownerTeam: this.playerTeam,
        x: px,
        y: py,
        z: pz,
        vx: 0,
        vy: 0,
        vz: 0,
        fuse: 2.2,
        damage: 8,
        punchLevel: 0,
        mesh,
      });
      soundEngine.playBlockPlace();
      if (this.matchConfig.practiceMode === 'none') this.consumeSelectedHotbarItem(1);
      return;
    }
    if (itemId === 'fireball') {
      if (this.fireballCooldown > 0) {
        return;
      }
      this.fireballCooldown = 0.5;
      const g = new THREE.Group();
      const core = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 12, 12),
        new THREE.MeshBasicMaterial({ color: 0xfef08a }),
      );
      const outer = new THREE.Mesh(
        new THREE.SphereGeometry(0.38, 10, 10),
        new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.7 }),
      );
      g.add(core, outer);
      const sx = this.camera.position.x + dx * 0.9;
      const sy = this.camera.position.y + dy * 0.9;
      const sz = this.camera.position.z + dz * 0.9;
      g.position.set(sx, sy, sz);
      this.projectilesGroup.add(g);
      this.projectiles.push({
        kind: 'fireball',
        ownerId: 'local',
        ownerTeam: this.playerTeam,
        x: sx,
        y: sy,
        z: sz,
        vx: dx * 26,
        vy: dy * 26,
        vz: dz * 26,
        fuse: 4,
        damage: 6,
        punchLevel: 0,
        mesh: g,
      });
      soundEngine.playFireballShoot();
      if (this.matchConfig.practiceMode === 'none') this.consumeSelectedHotbarItem(1);
      this.emitHudSnapshot();
      return;
    }
    if (itemId === 'ender_pearl' || itemId === 'bridge_egg') {
      if (itemId === 'ender_pearl') {
        if (this.enderPearlCooldown > 0) {
          return;
        }
        this.enderPearlCooldown = 0.5;
      }
      const col = itemId === 'ender_pearl' ? 0x06b6d4 : 0xf8fafc;
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 10, 10),
        new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.4 }),
      );
      const sx = this.camera.position.x + dx * 0.8;
      const sy = this.camera.position.y + dy * 0.8;
      const sz = this.camera.position.z + dz * 0.8;
      mesh.position.set(sx, sy, sz);
      this.projectilesGroup.add(mesh);
      this.projectiles.push({
        kind: itemId === 'ender_pearl' ? 'pearl' : 'bridge_egg',
        ownerId: 'local',
        ownerTeam: this.playerTeam,
        x: sx,
        y: sy,
        z: sz,
        vx: dx * 22,
        vy: dy * 22 + 2.5,
        vz: dz * 22,
        fuse: 5,
        damage: 0,
        punchLevel: 0,
        mesh,
      });
      if (itemId === 'ender_pearl') {
        soundEngine.playEnderPearlThrow();
      } else {
        soundEngine.playFireballShoot();
      }
      if (this.matchConfig.practiceMode === 'none') this.consumeSelectedHotbarItem(1);
      this.emitHudSnapshot();
      return;
    }
    if (itemId === 'pop_up_tower') {
      const cx = hit ? hit.bx + hit.nx : Math.floor(this.playerPhysics.x + dx * 3);
      const cy = hit ? hit.by + hit.ny : Math.floor(this.playerPhysics.y);
      const cz = hit ? hit.bz + hit.nz : Math.floor(this.playerPhysics.z + dz * 3);
      for (let ty = 0; ty <= 4; ty++) {
        for (let tx = -1; tx <= 1; tx++) {
          for (let tz = -1; tz <= 1; tz++) {
            const isWall = Math.abs(tx) === 1 || Math.abs(tz) === 1;
            const isDoor = ty <= 1 && tx === 0 && tz === 1;
            const isRoof = ty === 3 && !(tx === 0 && tz === 0);
            const isBattlement =
              ty === 4 && isWall && (Math.abs(tx) + Math.abs(tz)) % 2 === 0;
            if ((ty < 3 && isWall && !isDoor) || isRoof || isBattlement) {
              this.placeBlockWorld(cx + tx, cy + ty, cz + tz, BlockType.WOOL, this.playerTeam);
            } else if (tx === 0 && tz === 0 && ty <= 3) {
              this.placeBlockWorld(cx, cy + ty, cz, BlockType.LADDER);
            }
          }
        }
      }
      soundEngine.playBlockPlace(BlockType.OAK_PLANKS);
      if (this.matchConfig.practiceMode === 'none') this.consumeSelectedHotbarItem(1);
      return;
    }
    if (itemId === 'bedbug_snowball') {
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xffffff }),
      );
      const sx = this.camera.position.x + dx * 0.8;
      const sy = this.camera.position.y + dy * 0.8;
      const sz = this.camera.position.z + dz * 0.8;
      mesh.position.set(sx, sy, sz);
      this.projectilesGroup.add(mesh);
      this.projectiles.push({
        kind: 'snowball',
        ownerId: 'local',
        ownerTeam: this.playerTeam,
        x: sx,
        y: sy,
        z: sz,
        vx: dx * 28,
        vy: dy * 28 + 1.8,
        vz: dz * 28,
        fuse: 4,
        damage: 3,
        punchLevel: 1,
        mesh,
      });
      soundEngine.playEnderPearlThrow();
      if (this.matchConfig.practiceMode === 'none') this.consumeSelectedHotbarItem(1);
      return;
    }
    if (itemId === 'bow' || itemId === 'bow_power' || itemId === 'bow_punch') {
      const arrowSlot = this.inventory.find((s) => s.itemId === 'arrow' && s.count > 0);
      if (!arrowSlot && this.matchConfig.practiceMode === 'none') {
        soundEngine.playError();
        return;
      }
      if (arrowSlot && this.matchConfig.practiceMode === 'none') {
        arrowSlot.count -= 1;
        if (arrowSlot.count <= 0) {
          arrowSlot.itemId = null;
          arrowSlot.count = 0;
        }
      }
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.08, 0.55),
        new THREE.MeshStandardMaterial({ color: 0x78350f }),
      );
      const sx = this.camera.position.x + dx * 0.8;
      const sy = this.camera.position.y + dy * 0.8;
      const sz = this.camera.position.z + dz * 0.8;
      mesh.position.set(sx, sy, sz);
      this.projectilesGroup.add(mesh);
      this.projectiles.push({
        kind: 'arrow',
        ownerId: 'local',
        ownerTeam: this.playerTeam,
        x: sx,
        y: sy,
        z: sz,
        vx: dx * 36,
        vy: dy * 36 + 1.5,
        vz: dz * 36,
        fuse: 5,
        damage: itemId === 'bow' ? 5 : 7,
        punchLevel: itemId === 'bow_punch' ? 1 : 0,
        mesh,
      });
      soundEngine.playFireballShoot();
    }
  }

  private findMeleeBotTarget(dx: number, dy: number, dz: number): BotActor | null {
    let best: BotActor | null = null;
    let bestDist = 3.6;
    for (const bot of this.bots) {
      if (!bot.alive || bot.eliminated || bot.team === this.playerTeam) continue;
      const tx = bot.physics.x - this.camera.position.x;
      const ty = bot.physics.y + 1.0 - this.camera.position.y;
      const tz = bot.physics.z - this.camera.position.z;
      const dist = Math.hypot(tx, ty, tz);
      if (dist > bestDist) continue;
      const dot = (tx * dx + ty * dy + tz * dz) / dist;
      if (dot > 0.72) {
        bestDist = dist;
        best = bot;
      }
    }
    return best;
  }

  private findMeleeRemoteTarget(dx: number, dy: number, dz: number): RemotePlayerState | null {
    let best: RemotePlayerState | null = null;
    let bestDist = 3.7;
    networkManager.remotePlayers.forEach((rp) => {
      if (rp.team === this.playerTeam || rp.hp <= 0) return;
      const tx = rp.x - this.camera.position.x;
      const ty = rp.y + 1.0 - this.camera.position.y;
      const tz = rp.z - this.camera.position.z;
      const dist = Math.hypot(tx, ty, tz);
      if (dist > bestDist) return;
      const dot = (tx * dx + ty * dy + tz * dz) / dist;
      if (dot > 0.72) {
        bestDist = dist;
        best = rp;
      }
    });
    return best;
  }

  private hitRemotePlayerWithLocal(remote: RemotePlayerState) {
    const held = this.inventory[this.hotbarIndex]?.itemId ?? null;
    const baseDmg = held && SHOP_ITEMS[held]?.damage ? SHOP_ITEMS[held].damage! : 2;
    const sharpBonus = (this.world.teams.get(this.playerTeam)?.upgrades.sharpness ?? 0) * 1.5;
    const isCrit = !this.playerPhysics.onGround && this.playerPhysics.vy < 0;
    const rawDmg = (baseDmg + sharpBonus) * (isCrit ? 1.5 : 1.0);
    const prof = loadLocalProfile();

    networkManager.emitPlayerAttack({
      targetId: remote.id,
      damage: rawDmg,
      attackerName: prof.name || 'Player',
      attackerTeam: this.playerTeam,
      attackerX: this.playerPhysics.x,
      attackerZ: this.playerPhysics.z,
      attackerYaw: this.playerPhysics.yaw,
      attackerVx: this.playerPhysics.vx,
      attackerVz: this.playerPhysics.vz,
      attackerSprinting: this.playerPhysics.isSprinting,
      knockbackLevel: held === 'kb_stick' ? 2 : 0,
      weaponLabel: held === 'kb_stick' ? 'KB STICK' : 'SWORD',
    });

    this.spawnFloatingDamage(remote.x, remote.y + 1.95, remote.z, rawDmg, isCrit);
    this.setDamageIndicatorTarget(
      remote.name,
      remote.team,
      Math.max(0, remote.hp - rawDmg),
      20,
      rawDmg,
    );
    this.combo += 1;
    this.comboResetTimer = 3.0;
    soundEngine.playHit(isCrit, 1.0);
    this.spawnParticles(remote.x, remote.y + 1.1, remote.z, isCrit ? 14 : 7, isCrit ? 0xfacc15 : 0xef4444, 4.5);
    this.emitHudSnapshot();
  }

  public handleRemotePlayerAttack(payload: RemotePlayerAttackPayload) {
    if (this.lifecycle !== 'playing' || this.isSpectating || this.respawnTimer > 0) return;
    if (payload.attackerTeam === this.playerTeam) return;
    this.applyDamageToLocalPlayer(
      payload.damage,
      payload.attackerName,
      payload.attackerTeam,
      payload.weaponLabel || 'SWORD',
    );
    if (!this.isSpectating && this.hp > 0) {
      const kb = computeKnockbackVector({
        attackerX: payload.attackerX,
        attackerZ: payload.attackerZ,
        victimX: this.playerPhysics.x,
        victimZ: this.playerPhysics.z,
        attackerYaw: payload.attackerYaw,
        attackerVx: payload.attackerVx,
        attackerVz: payload.attackerVz,
        victimVx: this.playerPhysics.vx,
        victimVy: this.playerPhysics.vy,
        victimVz: this.playerPhysics.vz,
        victimOnGround: this.playerPhysics.onGround,
        attackerSprinting: payload.attackerSprinting,
        sprintResetBonus: payload.attackerSprinting,
        wTapHit: false,
        knockbackLevel: payload.knockbackLevel || 0,
        victimBlocking: this.viewBlockHit,
      });
      applyKnockbackImpulse(this.playerPhysics, kb, 0.34);
    }
  }

  public getChestStorage(kind: 'team' | 'ender'): ChestStorageState {
    if (kind === 'ender') {
      return {
        bag: { ...this.enderChest.bag },
        slots: this.enderChest.slots.map((s) => ({ ...s })),
      };
    }
    let storage = this.teamChests.get(this.playerTeam);
    if (!storage) {
      storage = createEmptyChestStorage(27);
      this.teamChests.set(this.playerTeam, storage);
    }
    return {
      bag: { ...storage.bag },
      slots: storage.slots.map((s) => ({ ...s })),
    };
  }

  private getMutableChest(kind: 'team' | 'ender'): ChestStorageState {
    if (kind === 'ender') return this.enderChest;
    let storage = this.teamChests.get(this.playerTeam);
    if (!storage) {
      storage = createEmptyChestStorage(27);
      this.teamChests.set(this.playerTeam, storage);
    }
    return storage;
  }

  private broadcastTeamChestIfNeeded(kind: 'team' | 'ender') {
    if (kind === 'team') {
      networkManager.emitChestUpdate(this.playerTeam, this.getChestStorage('team'));
    }
  }

  public depositCurrencyToChest(
    kind: 'team' | 'ender',
    currency: CurrencyType,
    amount: number,
  ): number {
    const chest = this.getMutableChest(kind);
    const moved = transferCurrencyToChest(this.bag, chest, currency, amount);
    if (moved > 0) {
      soundEngine.playPickup(currency);
      this.broadcastTeamChestIfNeeded(kind);
      this.emitHudSnapshot();
    }
    return moved;
  }

  public withdrawCurrencyFromChest(
    kind: 'team' | 'ender',
    currency: CurrencyType,
    amount: number,
  ): number {
    const chest = this.getMutableChest(kind);
    const moved = transferCurrencyFromChest(this.bag, chest, currency, amount);
    if (moved > 0) {
      soundEngine.playPickup(currency);
      this.broadcastTeamChestIfNeeded(kind);
      this.emitHudSnapshot();
    }
    return moved;
  }

  public depositSlotToChest(kind: 'team' | 'ender', invIdx: number): boolean {
    const chest = this.getMutableChest(kind);
    const ok = transferSlotBetweenStorage(this.inventory, invIdx, chest.slots, true);
    if (ok) {
      soundEngine.playPurchase();
      this.rebuildViewModelItem(this.inventory[this.hotbarIndex]?.itemId ?? null);
      this.broadcastTeamChestIfNeeded(kind);
      this.emitHudSnapshot();
    }
    return ok;
  }

  public withdrawSlotFromChest(kind: 'team' | 'ender', chestIdx: number): boolean {
    const chest = this.getMutableChest(kind);
    const ok = transferSlotBetweenStorage(chest.slots, chestIdx, this.inventory, false);
    if (ok) {
      soundEngine.playPurchase();
      this.rebuildViewModelItem(this.inventory[this.hotbarIndex]?.itemId ?? null);
      this.broadcastTeamChestIfNeeded(kind);
      this.emitHudSnapshot();
    }
    return ok;
  }

  public applyRemoteChestUpdate(team: TeamColor, storage: ChestStorageState) {
    if (!storage || !storage.bag || !Array.isArray(storage.slots)) return;
    this.teamChests.set(team, {
      bag: { ...storage.bag },
      slots: storage.slots.map((s) => ({ ...s })),
    });
    this.emitHudSnapshot();
  }

  private hitBotWithLocalPlayer(bot: BotActor) {
    const held = this.inventory[this.hotbarIndex]?.itemId ?? null;
    const baseDmg = held && SHOP_ITEMS[held]?.damage ? SHOP_ITEMS[held].damage! : 2;
    const sharpBonus = (this.world.teams.get(this.playerTeam)?.upgrades.sharpness ?? 0) * 1.5;
    const isCrit = !this.playerPhysics.onGround && this.playerPhysics.vy < 0;
    const rawDmg = (baseDmg + sharpBonus) * (isCrit ? 1.5 : 1.0);
    const botTeamProt = this.world.teams.get(bot.team)?.upgrades.protection ?? 0;
    const finalDmg = rawDmg * getArmorDamageMultiplier(bot.armorTier, botTeamProt);

    bot.hp -= finalDmg;
    bot.hitFlashTimer = 0.14;
    bot.lastAttackerId = 'local';
    bot.lastAttackedTimer = 10.0;
    this.spawnFloatingDamage(
      bot.physics.x,
      bot.physics.y + 1.95,
      bot.physics.z,
      finalDmg,
      isCrit,
    );
    this.setDamageIndicatorTarget(
      bot.name,
      bot.team,
      Math.max(0, bot.hp),
      20,
      finalDmg,
    );

    const attackerVx = this.playerPhysics.vx;
    const attackerVz = this.playerPhysics.vz;
    const { sprintResetBonus, wTapHit } = consumeSprintHit(this.playerPhysics);
    const kb = computeKnockbackVector({
      attackerX: this.playerPhysics.x,
      attackerZ: this.playerPhysics.z,
      victimX: bot.physics.x,
      victimZ: bot.physics.z,
      attackerYaw: this.playerPhysics.yaw,
      attackerVx,
      attackerVz,
      victimVx: bot.physics.vx,
      victimVy: bot.physics.vy,
      victimVz: bot.physics.vz,
      victimOnGround: bot.physics.onGround,
      attackerSprinting: this.playerPhysics.isSprinting,
      sprintResetBonus,
      wTapHit,
      knockbackLevel: held === 'kb_stick' ? 2 : 0,
      victimBlocking: false,
    });
    applyKnockbackImpulse(bot.physics, kb, 0.34);

    this.combo += 1;
    this.comboResetTimer = 3.0;
    if (wTapHit || (sprintResetBonus && this.combo >= 2)) {
      this.wTapBannerTimer = 1.35;
    }
    soundEngine.playHit(isCrit);
    this.spawnParticles(
      bot.physics.x,
      bot.physics.y + 1.1,
      bot.physics.z,
      isCrit ? 14 : 7,
      isCrit ? 0xfacc15 : 0xef4444,
      4.5,
    );

    if (bot.hp <= 0) {
      this.handleBotDeath(bot, 'You', false, held === 'kb_stick' ? 'KB STICK' : 'SWORD');
    } else {
      this.emitHudSnapshot();
    }
  }

  private handleBotDeath(
    bot: BotActor,
    killerName: string,
    viaVoid = false,
    weaponLabel?: string,
  ) {
    if (!bot.alive && bot.hp <= 0 && bot.respawnTimer > 0) return;
    const team = this.world.teams.get(bot.team);
    bot.alive = false;
    bot.hp = 0;
    bot.lastAttackerId = null;
    bot.lastAttackedTimer = 0;
    const rig = this.botRigs.get(bot.id);
    if (rig) rig.group.visible = false;

    const isFinal = !team || !team.bedAlive;
    let killerTeam: TeamColor | null = null;
    if (killerName === 'You') {
      killerTeam = this.playerTeam;
      // Real-time Kills Stat Tracker: every player kill increments Kills immediately, plus Final Kills when bed is broken
      this.kills += 1;
      if (isFinal) this.finalKills += 1;
      this.killStreak += 1;
      this.recentKillBanner = {
        id: this.feedCounter,
        victimName: bot.name,
        teamHex: TEAM_META[bot.team].hex,
        isFinal,
        streak: this.killStreak,
      };
      this.killBannerTimer = 2.6;
      soundEngine.playBowDing();
      if (isFinal) {
        soundEngine.speakVoice('Final Kill!', { pitch: 0.94, rate: 1.1 });
      } else if (this.killStreak === 2) {
        soundEngine.speakVoice('Double Kill!', { pitch: 1.0, rate: 1.1 });
      } else if (this.killStreak >= 3) {
        soundEngine.speakVoice('Triple Kill!', { pitch: 1.04, rate: 1.12 });
      } else if (this.kills === 1) {
        soundEngine.speakVoice('First Blood!', { pitch: 0.96, rate: 1.08 });
      }
    } else if (killerName !== 'the Void') {
      const killerBot = this.bots.find((b) => b.name === killerName);
      if (killerBot) {
        killerBot.kills += 1;
        killerTeam = killerBot.team;
      }
    }

    const effectiveKiller = killerName === 'the Void' ? null : killerName;
    if (isFinal) {
      bot.eliminated = true;
      if (team) team.aliveCount = Math.max(0, team.aliveCount - 1);
      this.pushKillFeedEntry({
        killerName: effectiveKiller,
        killerTeam,
        victimName: bot.name,
        victimTeam: bot.team,
        weaponLabel,
        viaVoid,
        isFinalKill: true,
      });
      this.checkTeamEliminations();
    } else {
      bot.respawnTimer = 5.0;
      bot.pickaxeTier = applyDeathToolDegrade(bot.pickaxeTier);
      bot.axeTier = applyDeathToolDegrade(bot.axeTier);
      this.pushKillFeedEntry({
        killerName: effectiveKiller,
        killerTeam,
        victimName: bot.name,
        victimTeam: bot.team,
        weaponLabel,
        viaVoid,
        isFinalKill: false,
      });
    }

    // Immediate HUD sync so the scoreboard Kills tracker updates in real-time (0ms delay)
    this.emitHudSnapshot();
  }

  public applyDamageToLocalPlayer(
    rawDmg: number,
    source: string,
    attackerTeam: TeamColor | null = null,
    weaponLabel?: string,
  ) {
    const ownProt = this.world.teams.get(this.playerTeam)?.upgrades.protection ?? 0;
    let dmg =
      rawDmg *
      getArmorDamageMultiplier(this.armorTier, ownProt, this.armorDurability);
    if (this.viewBlockHit) dmg *= 0.5;

    // Degrade armor durability on combat & explosion hits
    if (source !== 'Fall Damage' && source !== 'Ender Pearl') {
      const durRes = degradeArmorDurability(this, rawDmg);
      if (durRes.broke) {
        this.armorBrokenAlert = `${durRes.previousTier.toUpperCase()} ARMOR BROKE!`;
        this.armorBrokenAlertTimer = 3.2;
        soundEngine.playBlockBreak(BlockType.GLASS);
        this.spawnParticles(
          this.playerPhysics.x,
          this.playerPhysics.y + 1.15,
          this.playerPhysics.z,
          18,
          0x94a3b8,
          5.5,
        );
      }
    }

    if (this.absorption > 0) {
      const absorbed = Math.min(this.absorption, dmg);
      this.absorption -= absorbed;
      dmg -= absorbed;
    }
    this.hp = Math.max(0, this.hp - dmg);
    this.trauma = Math.min(1, this.trauma + 0.32);
    soundEngine.playHit(false);
    this.spawnFloatingDamage(
      this.playerPhysics.x,
      this.playerPhysics.y + 1.9,
      this.playerPhysics.z,
      dmg,
      false,
    );

    if (this.hp <= 0) {
      this.handleLocalPlayerDeath(
        `was slain by ${source}`,
        false,
        source,
        attackerTeam,
        weaponLabel,
      );
    } else {
      this.emitHudSnapshot();
    }
  }

  private handleLocalPlayerDeath(
    reason: string,
    viaVoid = false,
    killerName: string | null = null,
    killerTeam: TeamColor | null = null,
    weaponLabel?: string,
  ) {
    const ownTeam = this.world.teams.get(this.playerTeam);
    this.combo = 0;
    this.killStreak = 0;
    this.hp = 0;
    this.absorption = 0;
    this.pickaxeTier = applyDeathToolDegrade(this.pickaxeTier);
    this.axeTier = applyDeathToolDegrade(this.axeTier);

    // Strip non-permanent items except wood sword + tools
    this.inventory = this.inventory.map((slot) => {
      if (!slot.itemId) return slot;
      if (slot.itemId === 'pickaxe' || slot.itemId === 'axe' || slot.itemId === 'shears') {
        return slot;
      }
      return { itemId: null, count: 0 };
    });
    if (!this.inventory.some((s) => s.itemId?.includes('sword'))) {
      addItemToInventory(this.inventory, 'wood_sword', 1);
    }
    this.bag = { iron: 0, gold: 0, diamond: 0, emerald: 0 };
    this.rebuildViewModelItem(this.inventory[this.hotbarIndex]?.itemId ?? null);

    if (!ownTeam || !ownTeam.bedAlive) {
      // Player's bed is destroyed and they have been eliminated -> activate Spectator Mode!
      this.enterSpectatorMode(reason, viaVoid, killerName, killerTeam, weaponLabel);
    } else {
      this.respawnTimer = 5.0;
      this.pendingRespawn = true;
      // Immediately move player physics state to the team Respawn Point Pad facing the Bed
      const yaw = Math.atan2(ownTeam.spawnPos[0], ownTeam.spawnPos[2]);
      this.setPlayerSpawn(ownTeam.spawnPos[0], ownTeam.spawnPos[1], ownTeam.spawnPos[2], yaw);
      this.pushKillFeedEntry({
        killerName,
        killerTeam,
        victimName: 'You',
        victimTeam: this.playerTeam,
        weaponLabel,
        viaVoid,
        isFinalKill: false,
      });
      this.emitHudSnapshot();
    }
  }

  /**
   * Activates Spectator Mode when the local player's bed is destroyed and they are eliminated.
   * Allows free 3D noclip flight across the arena and toggling between viewing active players.
   */
  public enterSpectatorMode(
    reason = 'were eliminated',
    viaVoid = false,
    killerName: string | null = null,
    killerTeam: TeamColor | null = null,
    weaponLabel?: string,
  ) {
    const ownTeam = this.world.teams.get(this.playerTeam);
    this.isSpectating = true;
    this.pendingRespawn = false;
    this.respawnTimer = 0;
    this.hp = 0;
    this.absorption = 0;
    this.viewModelGroup.visible = false;
    this.highlightBox.visible = false;
    this.crackOverlayMesh.visible = false;

    if (ownTeam) {
      ownTeam.aliveCount = Math.max(0, ownTeam.aliveCount - 1);
    }

    // Position spectator camera comfortably above the death point (or overlooking Mid if void death)
    if (this.playerPhysics.y < 6) {
      this.playerPhysics.x = 0.5;
      this.playerPhysics.y = 22;
      this.playerPhysics.z = 18.5;
      this.playerPhysics.yaw = 0;
      this.playerPhysics.pitch = -0.32;
    } else {
      this.playerPhysics.y = Math.max(15, this.playerPhysics.y + 3.5);
      this.playerPhysics.pitch = -0.25;
    }
    this.playerPhysics.vx = 0;
    this.playerPhysics.vy = 0;
    this.playerPhysics.vz = 0;

    const targets = this.getSpectatorTargets();
    const initialTarget = cycleSpectatorTarget(targets, null, 1);
    this.spectatedTargetId = initialTarget?.id ?? null;
    this.spectatorMode = 'free';

    this.camera.position.set(
      this.playerPhysics.x,
      this.playerPhysics.y + PLAYER_EYE_HEIGHT,
      this.playerPhysics.z,
    );
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.playerPhysics.yaw;
    this.camera.rotation.x = this.playerPhysics.pitch;
    this.camera.rotation.z = 0;

    this.pushKillFeedEntry({
      killerName,
      killerTeam,
      victimName: 'You',
      victimTeam: this.playerTeam,
      weaponLabel: weaponLabel ?? (reason.includes('void') ? 'VOID' : 'SWORD'),
      viaVoid: viaVoid || reason.includes('void'),
      isFinalKill: true,
    });
    soundEngine.speakVoice('You have been eliminated! Spectator mode activated.', {
      pitch: 0.94,
      rate: 1.06,
    });

    this.checkTeamEliminations();
    this.emitHudSnapshot();
  }

  public getSpectatorTargets(): SpectatorTarget[] {
    const list: SpectatorTarget[] = [];
    for (const b of this.bots) {
      if (b.eliminated) continue;
      list.push({
        id: b.id,
        name: b.name,
        team: b.team,
        teamHex: TEAM_META[b.team].hex,
        role: b.role,
        hp: Math.max(0, Math.ceil(b.hp)),
        maxHp: 20,
        kills: b.kills,
        x: b.physics.x,
        y: b.physics.y,
        z: b.physics.z,
        yaw: b.physics.yaw,
        pitch: b.physics.pitch,
        alive: b.alive,
      });
    }
    networkManager.remotePlayers.forEach((rp, id) => {
      if (rp.hp <= 0) return;
      list.push({
        id: `remote_${id}`,
        name: rp.name,
        team: rp.team,
        teamHex: TEAM_META[rp.team]?.hex ?? '#FFFFFF',
        hp: Math.ceil(rp.hp),
        maxHp: 20,
        kills: 0,
        x: rp.x,
        y: rp.y,
        z: rp.z,
        yaw: rp.yaw,
        pitch: rp.pitch,
        alive: rp.hp > 0,
      });
    });
    return list;
  }

  public spectateNextPlayer(direction: 1 | -1 = 1) {
    if (!this.isSpectating) return;
    const targets = this.getSpectatorTargets();
    const next = cycleSpectatorTarget(targets, this.spectatedTargetId, direction);
    if (!next) return;
    this.spectatedTargetId = next.id;
    this.spectatorMode = 'follow';
    this.playerPhysics.x = next.x;
    this.playerPhysics.y = next.y + 1.8;
    this.playerPhysics.z = next.z;
    this.playerPhysics.yaw = next.yaw;
    this.syncSpectatorCameraToTarget(next);
    this.emitHudSnapshot();
  }

  public spectatePlayerById(targetId: string) {
    if (!this.isSpectating) return;
    const targets = this.getSpectatorTargets();
    const found = targets.find((t) => t.id === targetId);
    if (!found) return;
    this.spectatedTargetId = found.id;
    this.spectatorMode = 'follow';
    this.playerPhysics.x = found.x;
    this.playerPhysics.y = found.y + 1.8;
    this.playerPhysics.z = found.z;
    this.playerPhysics.yaw = found.yaw;
    this.syncSpectatorCameraToTarget(found);
    this.emitHudSnapshot();
  }

  public setSpectatorFreeFly() {
    if (!this.isSpectating) return;
    this.spectatorMode = 'free';
    // Restore head visibility on all bots
    this.botRigs.forEach((rig) => {
      rig.head.visible = true;
    });
    this.playerPhysics.x = this.camera.position.x;
    this.playerPhysics.y = Math.max(12, this.camera.position.y - PLAYER_EYE_HEIGHT + 1.0);
    this.playerPhysics.z = this.camera.position.z;
    this.emitHudSnapshot();
  }

  public toggleSpectatorPerspective() {
    if (!this.isSpectating) return;
    this.spectatorPerspective =
      this.spectatorPerspective === 'first_person'
        ? 'third_person'
        : 'first_person';
    if (this.spectatorMode !== 'follow') {
      this.spectatorMode = 'follow';
      if (!this.spectatedTargetId) {
        const next = cycleSpectatorTarget(this.getSpectatorTargets(), null, 1);
        this.spectatedTargetId = next?.id ?? null;
      }
    }
    const target = this.getSpectatorTargets().find(
      (t) => t.id === this.spectatedTargetId,
    );
    if (target) {
      this.syncSpectatorCameraToTarget(target);
    }
    this.emitHudSnapshot();
  }

  public finishSpectating() {
    this.finishMatch(false);
  }

  private syncSpectatorCameraToTarget(target: SpectatorTarget) {
    this.botRigs.forEach((rig, id) => {
      rig.head.visible = !(
        this.spectatorMode === 'follow' &&
        this.spectatorPerspective === 'first_person' &&
        id === target.id
      );
    });

    if (this.spectatorPerspective === 'first_person') {
      this.camera.position.set(
        target.x,
        target.y + PLAYER_EYE_HEIGHT,
        target.z,
      );
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = target.yaw;
      this.camera.rotation.x = target.pitch;
      this.camera.rotation.z = 0;
    } else {
      const orbitDist = 4.2;
      const orbitHeight = 1.9;
      const sinY = Math.sin(this.playerPhysics.yaw);
      const cosY = Math.cos(this.playerPhysics.yaw);
      const camX = target.x + sinY * orbitDist;
      const camY = target.y + orbitHeight - Math.sin(this.playerPhysics.pitch) * 1.6;
      const camZ = target.z + cosY * orbitDist;
      this.camera.position.set(camX, camY, camZ);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = this.playerPhysics.yaw;
      this.camera.rotation.x = this.playerPhysics.pitch;
      this.camera.rotation.z = 0;
    }
  }

  private stepSpectator(dt: number) {
    const kb = this.settings.keybinds;
    this.viewModelGroup.visible = false;
    this.highlightBox.visible = false;
    this.crackOverlayMesh.visible = false;

    // Mouse / Touch Look
    const sens = 0.0022 * this.settings.sensitivity;
    this.playerPhysics.yaw -= this.input.lookDeltaX * sens;
    this.playerPhysics.pitch = THREE.MathUtils.clamp(
      this.playerPhysics.pitch - this.input.lookDeltaY * sens,
      -Math.PI / 2 + 0.02,
      Math.PI / 2 - 0.02,
    );

    // Spectator hotkeys for cycling players, toggling free-fly, and switching POV
    if (
      this.input.justPressed.has('BracketRight') ||
      this.input.justPressed.has('KeyN') ||
      (this.input.pointerLocked && this.input.mouseLeftJustPressed)
    ) {
      this.spectateNextPlayer(1);
    } else if (
      this.input.justPressed.has('BracketLeft') ||
      this.input.justPressed.has('KeyP') ||
      (this.input.pointerLocked && this.input.mouseRightJustPressed)
    ) {
      this.spectateNextPlayer(-1);
    } else if (this.input.justPressed.has('KeyV')) {
      this.setSpectatorFreeFly();
    } else if (this.input.justPressed.has('KeyC')) {
      this.toggleSpectatorPerspective();
    }

    const forwardKey =
      (this.input.keysHeld.has(kb.forward) ? 1 : 0) -
      (this.input.keysHeld.has(kb.backward) ? 1 : 0);
    const strafeKey =
      (this.input.keysHeld.has(kb.right) ? 1 : 0) -
      (this.input.keysHeld.has(kb.left) ? 1 : 0);
    const forward = THREE.MathUtils.clamp(
      forwardKey - this.input.mobileMoveY,
      -1,
      1,
    );
    const strafe = THREE.MathUtils.clamp(
      strafeKey + this.input.mobileMoveX,
      -1,
      1,
    );
    const ascend =
      this.input.keysHeld.has(kb.jump) || this.input.mobileJumpHeld;
    const descend =
      this.input.keysHeld.has(kb.sneak) || this.input.mobileSneakToggle;
    const boost =
      this.input.keysHeld.has(kb.sprint) || this.input.mobileSprintLock;

    // Pressing any movement/flight key automatically switches from follow-cam into free-fly mode
    if (
      this.spectatorMode === 'follow' &&
      (Math.abs(forward) > 0.05 || Math.abs(strafe) > 0.05 || ascend || descend)
    ) {
      this.setSpectatorFreeFly();
    }

    if (this.spectatorMode === 'follow') {
      const targets = this.getSpectatorTargets();
      let current = targets.find(
        (t) => t.id === this.spectatedTargetId && t.alive,
      );
      if (!current) {
        current = cycleSpectatorTarget(targets, this.spectatedTargetId, 1) ?? undefined;
        this.spectatedTargetId = current?.id ?? null;
      }
      if (current) {
        this.playerPhysics.x = current.x;
        this.playerPhysics.y = current.y + 1.5;
        this.playerPhysics.z = current.z;
        this.syncSpectatorCameraToTarget(current);
        return;
      }
      this.spectatorMode = 'free';
    }

    // Free-Fly 3D Noclip Movement
    this.botRigs.forEach((rig) => {
      rig.head.visible = true;
    });
    stepSpectatorFlightPhysics(
      this.playerPhysics,
      { forward, strafe, ascend, descend, boost },
      dt,
    );
    this.camera.position.set(
      this.playerPhysics.x,
      this.playerPhysics.y + PLAYER_EYE_HEIGHT,
      this.playerPhysics.z,
    );
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.playerPhysics.yaw;
    this.camera.rotation.x = this.playerPhysics.pitch;
    this.camera.rotation.z = 0;
  }

  private checkTeamEliminations() {
    if (this.matchConfig.practiceMode !== 'none') return;
    let activeEnemyTeams = 0;
    let playerTeamAlive = true;

    this.world.teams.forEach((team, color) => {
      const aliveBots = this.bots.filter(
        (b) => b.team === color && !b.eliminated,
      ).length;
      const playerStillAlive =
        color === this.playerTeam &&
        !this.isSpectating &&
        (this.hp > 0 || this.respawnTimer > 0 || this.pendingRespawn);
      if (!team.bedAlive && aliveBots === 0 && !playerStillAlive) {
        team.eliminated = true;
      }
      if (color === this.playerTeam) {
        playerTeamAlive = !team.eliminated;
      } else if (!team.eliminated) {
        activeEnemyTeams += 1;
      }
    });

    if (playerTeamAlive && activeEnemyTeams === 0 && this.bots.length > 0) {
      this.finishMatch(true);
    }
  }

  private async finishMatch(victory: boolean) {
    if (this.lifecycle === 'gameover') return;
    this.lifecycle = 'gameover';
    document.body.dataset.state = 'gameover';
    this.input.exitPointerLock();
    this.input.clearAll();
    if (victory) soundEngine.playVictory();

    const { eloDelta, profile } = await networkManager.recordMatchResult({
      victory,
      bedsBroken: this.bedsBroken,
      finalKills: this.finalKills,
      kills: this.kills,
    });

    this.onMatchEnd?.({
      victory,
      winnerTeam: victory ? this.playerTeam : null,
      kills: this.kills,
      finalKills: this.finalKills,
      bedsBroken: this.bedsBroken,
      durationSeconds: Math.round(this.elapsedSeconds),
      eloDelta,
      newElo: profile.elo,
      rank: (await networkManager.fetchLeaderboard('all')).find((e) => e.id === profile.id)?.rank ?? 'Silver',
    });
    this.emitHudSnapshot();
  }

  private stepGeneratorsAndEvents(dt: number) {
    const timeline = getNextTimelineEvent(this.elapsedSeconds);

    // Base Forges
    const ownTeam = this.world.teams.get(this.playerTeam);
    const forgeTier = ownTeam?.upgrades.forge ?? 0;
    const intervals = getForgeIntervals(forgeTier, this.matchConfig.generatorSpeed);

    this.forgeIronTimer += dt;
    if (this.forgeIronTimer >= intervals.ironInterval) {
      this.forgeIronTimer = 0;
      // Base generators NEVER close — all islands spawn Iron & Gold continuously
      this.world.teams.forEach((team) => {
        this.spawnDrop('iron', team.forgePos[0], team.forgePos[1], team.forgePos[2], 1);
      });
    }

    this.forgeGoldTimer += dt;
    if (this.forgeGoldTimer >= intervals.goldInterval) {
      this.forgeGoldTimer = 0;
      this.world.teams.forEach((team) => {
        this.spawnDrop('gold', team.forgePos[0], team.forgePos[1], team.forgePos[2], 1);
      });
    }

    if (intervals.emeraldInterval !== null && ownTeam) {
      this.forgeEmeraldTimer += dt;
      if (this.forgeEmeraldTimer >= intervals.emeraldInterval) {
        this.forgeEmeraldTimer = 0;
        this.spawnDrop('emerald', ownTeam.forgePos[0], ownTeam.forgePos[1], ownTeam.forgePos[2], 1);
      }
    }

    // Diamond & Emerald Sub-Islands / Mid
    const diaInterval =
      timeline.diamondTier === 3 ? 12 : timeline.diamondTier === 2 ? 20 : 30;
    const emInterval =
      timeline.emeraldTier === 3 ? 22 : timeline.emeraldTier === 2 ? 35 : 50;

    this.diaGenTimer += dt;
    if (this.diaGenTimer >= diaInterval) {
      this.diaGenTimer = 0;
      this.world.generators
        .filter((g) => g.type === 'diamond')
        .forEach((g) => this.spawnDrop('diamond', g.x, g.y, g.z, 1));
    }

    this.emGenTimer += dt;
    if (this.emGenTimer >= emInterval) {
      this.emGenTimer = 0;
      this.world.generators
        .filter((g) => g.type === 'emerald')
        .forEach((g) => this.spawnDrop('emerald', g.x, g.y, g.z, 1));
    }

    // Update live 3D Diamond & Emerald Generator countdown holograms once per second
    const diaRemSec = Math.max(1, Math.ceil(diaInterval - this.diaGenTimer));
    const emRemSec = Math.max(1, Math.ceil(emInterval - this.emGenTimer));
    const diaRoman = timeline.diamondTier === 3 ? 'III' : timeline.diamondTier === 2 ? 'II' : 'I';
    const emRoman = timeline.emeraldTier === 3 ? 'III' : timeline.emeraldTier === 2 ? 'II' : 'I';

    if (diaRemSec !== this.lastDiaCountdownSec || emRemSec !== this.lastEmCountdownSec) {
      this.lastDiaCountdownSec = diaRemSec;
      this.lastEmCountdownSec = emRemSec;
      const diaText = formatGeneratorCountdown(diaRemSec);
      const emText = formatGeneratorCountdown(emRemSec);
      for (const holo of this.generatorHolograms) {
        if (holo.type === 'diamond') {
          holo.update(diaRoman, diaText);
        } else {
          holo.update(emRoman, emText);
        }
      }
    }

    // Bed Destruction event (30m)
    if (timeline.bedsAutoDestroyed && !this.autoBedDestroyDone) {
      this.autoBedDestroyDone = true;
      this.world.teams.forEach((t, color) => {
        if (t.bedAlive) {
          this.destroyTeamBed(color, 'Game Event', false);
        }
      });
    }

    // Sudden Death Dragons (40m)
    if (timeline.suddenDeath && !this.suddenDeathSpawned) {
      this.suddenDeathSpawned = true;
      this.spawnSuddenDeathDragons();
    }
  }

  private spawnSuddenDeathDragons() {
    for (let i = 0; i < 2; i++) {
      const g = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 });
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0xd946ef });
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.0, 3.4), bodyMat);
      const head = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.9, 1.2), bodyMat);
      head.position.set(0, 0.2, 2.1);
      const wingL = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 1.6), bodyMat);
      wingL.position.set(-2.2, 0.3, 0);
      const wingR = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 1.6), bodyMat);
      wingR.position.set(2.2, 0.3, 0);
      const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.18), eyeMat);
      eyeL.position.set(-0.32, 0.35, 2.72);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.32;
      g.add(body, head, wingL, wingR, eyeL, eyeR);
      this.dragonsGroup.add(g);
      this.dragons.push({ group: g, angle: i * Math.PI, radius: 24, y: 26 + i * 4 });
    }
  }

  private stepDragons(dt: number) {
    for (const d of this.dragons) {
      d.angle += dt * 0.6;
      const x = Math.cos(d.angle) * d.radius;
      const z = Math.sin(d.angle) * d.radius;
      d.group.position.set(x, d.y + Math.sin(d.angle * 3) * 2, z);
      d.group.rotation.y = -d.angle;
    }
  }

  private stepBots(dt: number) {
    const snapshots: TargetEntitySnapshot[] = [
      {
        id: 'local',
        team: this.playerTeam,
        x: this.playerPhysics.x,
        y: this.playerPhysics.y,
        z: this.playerPhysics.z,
        alive:
          !this.isSpectating &&
          this.respawnTimer <= 0 &&
          this.hp > 0 &&
          this.invisTimer <= 0,
      },
      ...this.bots.map((b) => ({
        id: b.id,
        team: b.team,
        x: b.physics.x,
        y: b.physics.y,
        z: b.physics.z,
        alive: b.alive && !b.eliminated,
      })),
    ];

    for (const bot of this.bots) {
      stepBotAI(bot, dt, this.world, this.world.teams, snapshots, {
        onPlaceBlock: (x, y, z, block, color) => {
          this.placeBlockWorld(x, y, z, block, color);
        },
        onBreakBlock: (x, y, z, breaker) => {
          this.breakBlockWorld(x, y, z, breaker.name, breaker.team, false);
        },
        onMeleeHitTarget: (attacker, targetId, dmg) => {
          const attackerVx = attacker.physics.vx;
          const attackerVz = attacker.physics.vz;
          const { sprintResetBonus, wTapHit } = consumeSprintHit(attacker.physics);
          if (targetId === 'local') {
            this.applyDamageToLocalPlayer(dmg, attacker.name, attacker.team, 'SWORD');
            if (!this.isSpectating && this.hp > 0) {
              const kb = computeKnockbackVector({
                attackerX: attacker.physics.x,
                attackerZ: attacker.physics.z,
                victimX: this.playerPhysics.x,
                victimZ: this.playerPhysics.z,
                attackerYaw: attacker.physics.yaw,
                attackerVx,
                attackerVz,
                victimVx: this.playerPhysics.vx,
                victimVy: this.playerPhysics.vy,
                victimVz: this.playerPhysics.vz,
                victimOnGround: this.playerPhysics.onGround,
                attackerSprinting: attacker.physics.isSprinting,
                sprintResetBonus,
                wTapHit,
                knockbackLevel: 0,
                victimBlocking: this.viewBlockHit,
              });
              applyKnockbackImpulse(this.playerPhysics, kb, 0.32);
            }
          } else {
            const victim = this.bots.find((b) => b.id === targetId);
            if (victim && victim.alive) {
              const dealtDmg = dmg * getArmorDamageMultiplier(victim.armorTier, 0);
              victim.hp -= dealtDmg;
              victim.hitFlashTimer = 0.14;
              victim.lastAttackerId = attacker.id;
              victim.lastAttackedTimer = 10.0;
              this.spawnFloatingDamage(
                victim.physics.x,
                victim.physics.y + 1.95,
                victim.physics.z,
                dealtDmg,
                false,
              );
              const kb = computeKnockbackVector({
                attackerX: attacker.physics.x,
                attackerZ: attacker.physics.z,
                victimX: victim.physics.x,
                victimZ: victim.physics.z,
                attackerYaw: attacker.physics.yaw,
                attackerVx,
                attackerVz,
                victimVx: victim.physics.vx,
                victimVy: victim.physics.vy,
                victimVz: victim.physics.vz,
                victimOnGround: victim.physics.onGround,
                attackerSprinting: attacker.physics.isSprinting,
                sprintResetBonus,
                wTapHit,
                knockbackLevel: 0,
                victimBlocking: false,
              });
              applyKnockbackImpulse(victim.physics, kb, 0.32);
              if (victim.hp <= 0) {
                this.handleBotDeath(victim, attacker.name, false, 'SWORD');
              }
            }
          }
        },
        onVoidDeath: (b) => {
          if (b.lastAttackerId && b.lastAttackedTimer > 0) {
            if (b.lastAttackerId === 'local') {
              this.handleBotDeath(b, 'You', true);
              return;
            }
            const attackerBot = this.bots.find((other) => other.id === b.lastAttackerId);
            if (attackerBot) {
              this.handleBotDeath(b, attackerBot.name, true);
              return;
            }
          }
          this.handleBotDeath(b, 'the Void', true);
        },
      });

      // Trap Trigger check when enemy bot nears player's bed
      const ownTeam = this.world.teams.get(this.playerTeam);
      if (
        ownTeam &&
        ownTeam.bedAlive &&
        ownTeam.upgrades.traps.length > 0 &&
        bot.alive &&
        bot.team !== this.playerTeam
      ) {
        const dBed = Math.hypot(
          bot.physics.x - ownTeam.bedPos[0],
          bot.physics.z - ownTeam.bedPos[2],
        );
        if (dBed < 8.0) {
          const trap = ownTeam.upgrades.traps.shift()!;
          this.trapAlert =
            trap === 'trap_alarm'
              ? 'ALARM TRAP TRIGGERED!'
              : trap === 'trap_counter'
                ? 'COUNTER-OFFENSIVE TRAP ACTIVATED!'
                : "IT'S A TRAP! ENEMY AT BASE!";
          this.trapAlertTimer = 3.5;
          if (trap === 'trap_counter') {
            this.speedTimer = Math.max(this.speedTimer, 10);
            this.jumpTimer = Math.max(this.jumpTimer, 10);
          }
          soundEngine.playEnderDragonBedBreak();
        }
      }

      // Sync Bot 3D Rig
      const rig = this.botRigs.get(bot.id);
      if (rig) {
        rig.group.visible = bot.alive && !bot.eliminated;
        if (rig.group.visible) {
          rig.group.position.set(bot.physics.x, bot.physics.y, bot.physics.z);
          rig.group.rotation.y = bot.physics.yaw;
          rig.head.rotation.x = bot.physics.pitch;
          const horizSpeed = Math.hypot(bot.physics.vx, bot.physics.vz);
          rig.walkPhase += horizSpeed * dt * 2.1;
          const legSwing = Math.sin(rig.walkPhase) * 0.55;
          rig.leftLeg.rotation.x = legSwing;
          rig.rightLeg.rotation.x = -legSwing;
          rig.leftArm.rotation.x = -legSwing * 0.7;
          rig.rightArm.rotation.x =
            bot.swingTimer > 0 ? -Math.PI * 0.65 : legSwing * 0.7;

          // Update Bot's 3D held item mesh so players see bots holding wool, endstone, swords, or tools
          const desiredItem = bot.heldItem ?? 'wood_sword';
          if (rig.heldItemKey !== desiredItem) {
            rig.heldItemKey = desiredItem;
            rig.rightArm.remove(rig.swordMesh);
            if (desiredItem === 'wool' || desiredItem === 'end_stone' || desiredItem === 'oak_planks') {
              const bType =
                desiredItem === 'end_stone'
                  ? BlockType.END_STONE
                  : desiredItem === 'oak_planks'
                    ? BlockType.OAK_PLANKS
                    : BlockType.WOOL;
              const mat = this.materials.getCubeMaterials(
                bType,
                bType === BlockType.WOOL ? TEAM_META[bot.team].hex : undefined,
              );
              const blockMesh = new THREE.Mesh(
                new THREE.BoxGeometry(0.32, 0.32, 0.32),
                mat,
              );
              blockMesh.position.set(0, -0.44, 0.22);
              rig.swordMesh = blockMesh;
            } else {
              const itemMesh = buildExtrudedPixelItemMesh(desiredItem, false);
              itemMesh.scale.set(0.78, 0.78, 0.78);
              itemMesh.position.set(0, -0.44, 0.24);
              itemMesh.rotation.set(0.35, -Math.PI / 2, 0.25);
              rig.swordMesh = itemMesh;
            }
            rig.rightArm.add(rig.swordMesh);
          }

          // Sync visible 3D Minecraft Worn Armor (Chainmail / Iron / Diamond chestplate & boots)
          if (rig.armorTierVisual !== bot.armorTier) {
            rig.armorTierVisual = bot.armorTier;
            if (rig.armorMeshes && rig.armorMeshes.length > 0) {
              rig.armorMeshes.forEach((m) => m.parent?.remove(m));
              rig.armorMeshes = [];
            }
            const armorMat = createArmorPieceMaterial(bot.armorTier);
            if (armorMat) {
              const chest = new THREE.Mesh(
                new THREE.BoxGeometry(0.53, 0.56, 0.31),
                armorMat,
              );
              chest.position.set(0, 0.04, 0);
              rig.torso.add(chest);
              const bootGeo = new THREE.BoxGeometry(0.26, 0.24, 0.26);
              const lBoot = new THREE.Mesh(bootGeo, armorMat);
              lBoot.position.set(0, -0.50, 0);
              rig.leftLeg.add(lBoot);
              const rBoot = new THREE.Mesh(bootGeo, armorMat);
              rBoot.position.set(0, -0.50, 0);
              rig.rightLeg.add(rBoot);
              rig.armorMeshes = [chest, lBoot, rBoot];
            }
          }

          const torsoMat = rig.torso.material as THREE.MeshLambertMaterial;
          if (bot.hitFlashTimer > 0) {
            torsoMat.emissive.setHex(0xff2222);
            torsoMat.emissiveIntensity = 0.75;
          } else {
            torsoMat.emissiveIntensity = 0;
          }
        }
      }
    }
  }

  private stepDrops(dt: number) {
    const ownTeam = this.world.teams.get(this.playerTeam);

    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.age += dt;
      d.mesh.rotation.y += dt * 2.2;
      d.mesh.position.y = d.y + Math.sin(d.age * 3.5) * 0.14;

      if (this.respawnTimer <= 0 && !this.isSpectating) {
        const dist = Math.hypot(
          d.x - this.playerPhysics.x,
          d.z - this.playerPhysics.z,
        );
        if (dist < 2.65 && Math.abs(d.y - (this.playerPhysics.y + 0.9)) < 3.0) {
          this.bag[d.type] += d.amount;
          soundEngine.playPickup(d.type);
          this.dropsGroup.remove(d.mesh);
          this.drops.splice(i, 1);
          continue;
        }
      }

      // Prevent bots from stealing physical drops out of the human player's base forge
      if (
        ownTeam &&
        Math.hypot(d.x - ownTeam.forgePos[0], d.z - ownTeam.forgePos[2]) < 3.5
      ) {
        continue;
      }

      // Allow AI bots to pick up diamond/emerald/bot-base drops
      let pickedByBot = false;
      for (const bot of this.bots) {
        if (!bot.alive || bot.eliminated) continue;
        const bDist = Math.hypot(d.x - bot.physics.x, d.z - bot.physics.z);
        if (bDist < 1.85 && Math.abs(d.y - (bot.physics.y + 0.8)) < 2.2) {
          bot.bag[d.type] += d.amount;
          this.dropsGroup.remove(d.mesh);
          this.drops.splice(i, 1);
          pickedByBot = true;
          break;
        }
      }
      if (pickedByBot) continue;

      if (d.age > 240) {
        this.dropsGroup.remove(d.mesh);
        this.drops.splice(i, 1);
      }
    }
  }

  private stepProjectiles(dt: number) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.fuse -= dt;

      if (p.kind === 'tnt') {
        const pulse = Math.sin(p.fuse * 14) > 0;
        ((p.mesh as THREE.Mesh).material as THREE.MeshStandardMaterial).emissiveIntensity =
          pulse ? 0.9 : 0.2;
        if (p.fuse <= 0) {
          this.triggerExplosion(p.x, p.y, p.z, 4.2, true);
          this.projectilesGroup.remove(p.mesh);
          this.projectiles.splice(i, 1);
        }
        continue;
      }

      if (p.kind !== 'fireball') {
        p.vy -= 18 * dt;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.mesh.position.set(p.x, p.y, p.z);

      // Bridge egg spawns wool trail behind it!
      if (p.kind === 'bridge_egg' && p.fuse < 4.92) {
        const bx = Math.floor(p.x);
        const by = Math.floor(p.y - 1);
        const bz = Math.floor(p.z);
        if (by >= 2 && by <= 42) {
          this.placeBlockWorld(bx, by, bz, BlockType.WOOL, p.ownerTeam);
        }
      }

      const hitSolid =
        this.world.getBlock(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z)) !==
        BlockType.AIR;

      // Check hit against bots and local player for arrows/fireballs/snowballs
      let hitBot: BotActor | null = null;
      let hitLocalPlayer = false;
      if (p.kind === 'arrow' || p.kind === 'fireball' || p.kind === 'snowball') {
        for (const b of this.bots) {
          if (!b.alive || b.team === p.ownerTeam) continue;
          if (
            Math.hypot(b.physics.x - p.x, b.physics.z - p.z) < 0.75 &&
            p.y >= b.physics.y &&
            p.y <= b.physics.y + 1.9
          ) {
            hitBot = b;
            break;
          }
        }
        if (
          !hitBot &&
          p.ownerTeam !== this.playerTeam &&
          !this.isSpectating &&
          this.respawnTimer <= 0 &&
          this.hp > 0 &&
          Math.hypot(this.playerPhysics.x - p.x, this.playerPhysics.z - p.z) < 0.75 &&
          p.y >= this.playerPhysics.y &&
          p.y <= this.playerPhysics.y + 1.9
        ) {
          hitLocalPlayer = true;
        }
      }

      if (hitSolid || hitBot || hitLocalPlayer || p.fuse <= 0 || p.y < -15) {
        if (p.kind === 'fireball') {
          this.triggerExplosion(p.x, p.y, p.z, 3.4, false);
        } else if (p.kind === 'pearl' && hitSolid && p.y > 0) {
          this.playerPhysics.x = p.x;
          this.playerPhysics.y = p.y + 0.6;
          this.playerPhysics.z = p.z;
          this.playerPhysics.vx = 0;
          this.playerPhysics.vy = 0;
          this.playerPhysics.vz = 0;
          this.playerPhysics.fallPeakY = p.y + 0.6;
          if (this.matchConfig.practiceMode === 'none') {
            this.applyDamageToLocalPlayer(2.5, 'Ender Pearl');
          }
        } else if ((p.kind === 'arrow' || p.kind === 'snowball') && hitBot) {
          hitBot.hp -= p.damage;
          hitBot.hitFlashTimer = 0.14;
          hitBot.lastAttackerId = 'local';
          hitBot.lastAttackedTimer = 10.0;
          this.spawnFloatingDamage(
            hitBot.physics.x,
            hitBot.physics.y + 1.95,
            hitBot.physics.z,
            p.damage,
            p.kind === 'arrow' && p.damage >= 7,
          );
          this.setDamageIndicatorTarget(
            hitBot.name,
            hitBot.team,
            Math.max(0, hitBot.hp),
            20,
            p.damage,
          );
          const kb = computeProjectileKnockbackVector({
            projectileVx: p.vx,
            projectileVy: p.vy,
            projectileVz: p.vz,
            punchLevel: p.punchLevel,
            baseStrength: p.kind === 'arrow' ? 7.2 : 5.8,
            verticalLift: p.kind === 'arrow' ? 4.4 : 4.0,
            victimVx: hitBot.physics.vx,
            victimVy: hitBot.physics.vy,
            victimVz: hitBot.physics.vz,
            victimOnGround: hitBot.physics.onGround,
          });
          applyKnockbackImpulse(hitBot.physics, kb, 0.34);
          soundEngine.playBowDing();
          if (p.kind === 'snowball') {
            this.spawnParticles(p.x, p.y, p.z, 18, 0x94a3b8, 5.0);
          }
          if (hitBot.hp <= 0) {
            this.handleBotDeath(
              hitBot,
              'You',
              false,
              p.kind === 'arrow' ? 'BOW' : 'SNOWBALL',
            );
          } else {
            this.emitHudSnapshot();
          }
        } else if ((p.kind === 'arrow' || p.kind === 'snowball') && hitLocalPlayer) {
          this.applyDamageToLocalPlayer(
            p.damage,
            p.kind === 'arrow' ? 'Bow Arrow' : 'Bedbug Snowball',
            p.ownerTeam,
            p.kind === 'arrow' ? 'BOW' : 'SNOWBALL',
          );
          if (!this.isSpectating && this.hp > 0) {
            const kb = computeProjectileKnockbackVector({
              projectileVx: p.vx,
              projectileVy: p.vy,
              projectileVz: p.vz,
              punchLevel: p.punchLevel,
              baseStrength: p.kind === 'arrow' ? 7.2 : 5.8,
              verticalLift: p.kind === 'arrow' ? 4.4 : 4.0,
              victimVx: this.playerPhysics.vx,
              victimVy: this.playerPhysics.vy,
              victimVz: this.playerPhysics.vz,
              victimOnGround: this.playerPhysics.onGround,
              victimBlocking: this.viewBlockHit,
            });
            applyKnockbackImpulse(this.playerPhysics, kb, 0.34);
          }
        } else if (p.kind === 'snowball' && hitSolid) {
          this.spawnParticles(p.x, p.y, p.z, 16, 0x94a3b8, 4.5);
        }
        this.projectilesGroup.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private triggerExplosion(
    ex: number,
    ey: number,
    ez: number,
    radius: number,
    isTnt: boolean,
  ) {
    const vol = this.getSpatialAudioScale(ex, ey, ez, 28);
    if (vol > 0.015) {
      soundEngine.playExplosion(vol);
    }
    this.trauma = Math.min(1, this.trauma + 0.55 * vol);
    this.spawnParticles(ex, ey, ez, 28, 0xf97316, 8.5);
    this.spawnParticles(ex, ey, ez, 14, 0x334155, 6.0);

    // Break player-placed blocks (blocked by Blast-Proof Glass & Obsidian!)
    const rCeil = Math.ceil(radius);
    for (let dx = -rCeil; dx <= rCeil; dx++) {
      for (let dy = -rCeil; dy <= rCeil; dy++) {
        for (let dz = -rCeil; dz <= rCeil; dz++) {
          const dist = Math.hypot(dx, dy, dz);
          if (dist > radius) continue;
          const bx = Math.floor(ex) + dx;
          const by = Math.floor(ey) + dy;
          const bz = Math.floor(ez) + dz;
          const cell = this.world.getCell(bx, by, bz);
          if (!cell || !cell.playerPlaced) continue;
          if (cell.block === BlockType.GLASS || cell.block === BlockType.OBSIDIAN) {
            continue;
          }
          if (!isTnt && cell.block === BlockType.END_STONE) continue;
          this.breakBlockWorld(bx, by, bz, 'Explosion', null, false);
        }
      }
    }

    // Fireball / TNT Knockback Jumping on local player!
    const pdx = this.playerPhysics.x - ex;
    const pdy = this.playerPhysics.y + 0.8 - ey;
    const pdz = this.playerPhysics.z - ez;
    const pDist = Math.hypot(pdx, pdy, pdz);
    if (pDist < radius + 2.2 && !this.isSpectating) {
      const falloff = 1 - pDist / (radius + 2.2);
      const nx = pdx / (pDist || 1);
      const ny = Math.max(0.45, pdy / (pDist || 1));
      const nz = pdz / (pDist || 1);
      const launch = isTnt ? 19.5 : 17.0;
      applyKnockbackImpulse(
        this.playerPhysics,
        {
          kx: this.playerPhysics.vx * 0.5 + nx * launch * falloff,
          ky: Math.max(this.playerPhysics.vy, ny * launch * falloff + 5.5),
          kz: this.playerPhysics.vz * 0.5 + nz * launch * falloff,
        },
        0.45,
      );
      this.playerPhysics.fallPeakY = this.playerPhysics.y;
      if (this.matchConfig.practiceMode === 'none') {
        this.applyDamageToLocalPlayer(4 * falloff, 'Explosion');
      }
    }

    // Knockback on nearby bots
    for (const bot of this.bots) {
      if (!bot.alive) continue;
      const bdx = bot.physics.x - ex;
      const bdy = bot.physics.y + 0.8 - ey;
      const bdz = bot.physics.z - ez;
      const bDist = Math.hypot(bdx, bdy, bdz);
      if (bDist < radius + 2.0) {
        const falloff = 1 - bDist / (radius + 2.0);
        bot.lastAttackerId = 'local';
        bot.lastAttackedTimer = 10.0;
        applyKnockbackImpulse(
          bot.physics,
          {
            kx: bot.physics.vx * 0.5 + (bdx / (bDist || 1)) * 16 * falloff,
            ky: 10 * falloff + 4,
            kz: bot.physics.vz * 0.5 + (bdz / (bDist || 1)) * 16 * falloff,
          },
          0.45,
        );
        const expDmg = 8 * falloff;
        bot.hp -= expDmg;
        this.spawnFloatingDamage(
          bot.physics.x,
          bot.physics.y + 1.95,
          bot.physics.z,
          expDmg,
          true,
        );
        this.setDamageIndicatorTarget(
          bot.name,
          bot.team,
          Math.max(0, bot.hp),
          20,
          expDmg,
        );
        if (bot.hp <= 0) {
          this.handleBotDeath(bot, 'You', false, isTnt ? 'TNT' : 'FIREBALL');
        }
      }
    }
  }

  private stepFloatingDamages(dt: number) {
    for (let i = this.floatingDamages.length - 1; i >= 0; i--) {
      const f = this.floatingDamages[i];
      f.age += dt;
      if (f.age >= f.maxAge) {
        this.floatingDamageGroup.remove(f.sprite);
        (f.sprite.material as THREE.SpriteMaterial).map?.dispose();
        f.sprite.material.dispose();
        this.floatingDamages.splice(i, 1);
        continue;
      }
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.z += f.vz * dt;
      f.vy = Math.max(0.35, f.vy - dt * 1.4);
      f.sprite.position.set(f.x, f.y, f.z);
      const progress = f.age / f.maxAge;
      const mat = f.sprite.material as THREE.SpriteMaterial;
      mat.opacity = progress < 0.65 ? 1 : Math.max(0, 1 - (progress - 0.65) / 0.35);
    }
  }

  private getProjectedFloatingDamages(): FloatingDamageHudItem[] {
    const items: FloatingDamageHudItem[] = [];
    this.camera.updateMatrixWorld();
    for (const f of this.floatingDamages) {
      _vec3.set(f.x, f.y, f.z);
      _vec3.project(this.camera);
      // Only include numbers in front of the camera or fallback centered for nearby hits
      const inFront = _vec3.z >= -1 && _vec3.z <= 1;
      const sx = inFront
        ? Math.min(82, Math.max(18, (_vec3.x * 0.5 + 0.5) * 100))
        : 50 + ((f.id % 3) - 1) * 6;
      const sy = inFront
        ? Math.min(76, Math.max(30, (-_vec3.y * 0.5 + 0.5) * 100))
        : Math.max(32, 48 - (f.age / f.maxAge) * 14);
      const progress = f.age / f.maxAge;
      const opacity =
        progress < 0.65 ? 1 : Math.max(0, 1 - (progress - 0.65) / 0.35);
      items.push({
        id: f.id,
        screenX: Math.round(sx * 10) / 10,
        screenY: Math.round(sy * 10) / 10,
        text: f.text,
        colorHex: f.colorHex,
        isCrit: f.isCrit,
        opacity: Math.round(opacity * 100) / 100,
        scale: f.isCrit ? 1.2 : 1.0,
      });
    }
    return items;
  }

  private stepParticles(dt: number) {
    let anyChanged = false;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyChanged = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _mat4.makeScale(0, 0, 0);
        this.particleMesh.setMatrixAt(i, _mat4);
        continue;
      }
      p.vy -= 18 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const s = p.scale * (p.life / p.maxLife);
      _vec3.set(p.x, p.y, p.z);
      _scaleVec.set(s, s, s);
      _mat4.compose(_vec3, _quat, _scaleVec);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, p.color);
    }
    if (anyChanged) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) {
        this.particleMesh.instanceColor.needsUpdate = true;
      }
    }
  }

  private syncRemotePlayerRigs(dt: number) {
    // Clean up rigs for disconnected remote players
    this.remoteRigs.forEach((rig, id) => {
      if (!networkManager.remotePlayers.has(id)) {
        this.actorsGroup.remove(rig.group);
        this.remoteRigs.delete(id);
      }
    });

    networkManager.remotePlayers.forEach((rp, id) => {
      let rig = this.remoteRigs.get(id);
      if (!rig) {
        rig = createVoxelHumanoidRig(
          rp.name || 'Friend',
          TEAM_META[rp.team]?.hex ?? '#55FFFF',
          false,
          rp.skinId ?? 'steve',
        );
        rig.group.position.set(rp.x, rp.y, rp.z);
        this.actorsGroup.add(rig.group);
        this.remoteRigs.set(id, rig);
      }
      rig.group.visible = rp.hp > 0;
      rig.group.position.x = THREE.MathUtils.damp(rig.group.position.x, rp.x, 15, dt);
      rig.group.position.y = THREE.MathUtils.damp(rig.group.position.y, rp.y, 15, dt);
      rig.group.position.z = THREE.MathUtils.damp(rig.group.position.z, rp.z, 15, dt);
      rig.group.rotation.y = rp.yaw;
      rig.head.rotation.x = rp.pitch || 0;
      rig.rightArm.rotation.x = rp.swinging ? -Math.PI * 0.65 : 0;

      // Sync remote player's worn armor
      const armorTier = rp.armorTier ?? 'leather';
      if (rig.armorTierVisual !== armorTier) {
        rig.armorTierVisual = armorTier;
        if (rig.armorMeshes && rig.armorMeshes.length > 0) {
          rig.armorMeshes.forEach((m) => m.parent?.remove(m));
          rig.armorMeshes = [];
        }
        const armorMat = createArmorPieceMaterial(armorTier);
        if (armorMat) {
          const chest = new THREE.Mesh(new THREE.BoxGeometry(0.53, 0.56, 0.31), armorMat);
          chest.position.set(0, 0.04, 0);
          rig.torso.add(chest);
          rig.armorMeshes = [chest];
        }
      }
    });
  }

  private dropHeldItem() {
    const slot = this.inventory[this.hotbarIndex];
    if (!slot || !slot.itemId) return;
    if (slot.itemId.includes('sword') || slot.itemId === 'pickaxe' || slot.itemId === 'axe' || slot.itemId === 'shears') {
      return;
    }
    this.consumeSelectedHotbarItem(1);
  }

  /**
   * Raycasts the player's crosshair against ALL Shopkeeper ('shop') and Team Upgrades ('upgrade')
   * Villager NPCs across EVERY island on the map using a generous 3D vertical capsule hitbox
   * (feet to nametag: y..y+2.25, radius 0.80m, range up to 4.6m).
   */
  private getAimedAtNpcType(
    lookDx?: number,
    lookDy?: number,
    lookDz?: number,
    maxBlockDist = 999,
  ): 'shop' | 'upgrade' | null {
    const cosP = Math.cos(this.playerPhysics.pitch);
    const dx = lookDx ?? -Math.sin(this.playerPhysics.yaw) * cosP;
    const dy = lookDy ?? Math.sin(this.playerPhysics.pitch);
    const dz = lookDz ?? -Math.cos(this.playerPhysics.yaw) * cosP;

    const ox = this.camera.position.x;
    const oy = this.camera.position.y;
    const oz = this.camera.position.z;

    const checkNpc = (pos: [number, number, number]): number | null => {
      const nx = pos[0];
      const ny = pos[1];
      const nz = pos[2];

      const horizDist = Math.hypot(nx - ox, nz - oz);
      if (horizDist > 4.6) return null;

      // Test 4 vertical sample points along the NPC's body & nametag (legs, torso, head, label)
      let bestDist: number | null = null;
      for (const hOffset of [0.45, 0.95, 1.5, 2.0]) {
        const toX = nx - ox;
        const toY = ny + hOffset - oy;
        const toZ = nz - oz;
        const dist = Math.hypot(toX, toY, toZ);
        if (dist > 4.6 || dist > maxBlockDist + 0.55) continue;
        // Project ray forward by `dist` and measure distance from ray point to NPC sample point
        const rayX = ox + dx * dist;
        const rayY = oy + dy * dist;
        const rayZ = oz + dz * dist;
        const miss = Math.hypot(rayX - nx, (rayY - (ny + hOffset)) * 0.65, rayZ - nz);
        if (miss <= 0.78) {
          if (bestDist === null || dist < bestDist) {
            bestDist = dist;
          }
        }
      }
      return bestDist;
    };

    let closestType: 'shop' | 'upgrade' | null = null;
    let closestDist = Infinity;

    this.world.teams.forEach((team) => {
      const shopDist = checkNpc(team.shopPos);
      if (shopDist !== null && shopDist < closestDist) {
        closestDist = shopDist;
        closestType = 'shop';
      }
      const upgDist = checkNpc(team.upgradePos);
      if (upgDist !== null && upgDist < closestDist) {
        closestDist = upgDist;
        closestType = 'upgrade';
      }
    });

    return closestType;
  }

  private getAimedAtChestKind(
    precomputedHit?: ReturnType<typeof raycastVoxel>,
  ): 'team' | 'ender' | null {
    const hit =
      precomputedHit !== undefined
        ? precomputedHit
        : (() => {
            const cosP = Math.cos(this.playerPhysics.pitch);
            const dx = -Math.sin(this.playerPhysics.yaw) * cosP;
            const dy = Math.sin(this.playerPhysics.pitch);
            const dz = -Math.cos(this.playerPhysics.yaw) * cosP;
            return raycastVoxel(
              this.world,
              this.camera.position.x,
              this.camera.position.y,
              this.camera.position.z,
              dx,
              dy,
              dz,
              4.6,
            );
          })();
    if (!hit) return null;
    if (hit.block === BlockType.CHEST) return 'team';
    if (hit.block === BlockType.ENDER_CHEST) return 'ender';
    return null;
  }

  public emitHudSnapshot() {
    if (!this.onHudUpdate) return;
    const tl = getNextTimelineEvent(this.elapsedSeconds);
    const teamChestGold = this.teamChests.get(this.playerTeam)?.bag.gold ?? 0;
    this.onHudUpdate({
      lifecycle: this.lifecycle,
      hp: Math.ceil(this.hp),
      maxHp: this.maxHp,
      absorption: Math.ceil(this.absorption),
      armorTier: this.armorTier,
      armorDurability: Math.max(0, Math.round(this.armorDurability)),
      armorMaxDurability: Math.max(1, Math.round(this.armorMaxDurability)),
      armorBrokenAlert: this.armorBrokenAlert,
      pickaxeTier: this.pickaxeTier,
      axeTier: this.axeTier,
      hasShears: this.hasShears,
      bag: { ...this.bag },
      inventory: this.inventory.map((s) => ({ ...s })),
      hotbarIndex: this.hotbarIndex,
      playerTeam: this.playerTeam,
      teams: Array.from(this.world.teams.values()).map((t) => ({ ...t })),
      kills: this.kills,
      finalKills: this.finalKills,
      killStreak: this.killStreak,
      bedsBroken: this.bedsBroken,
      combo: this.combo,
      elapsedSeconds: Math.floor(this.elapsedSeconds),
      nextEventLabel: tl.event.label,
      nextEventSeconds: tl.remainingSeconds,
      fps: this.currentFps,
      cps: this.input.getCps(),
      respawnTimer: Math.max(0, this.respawnTimer),
      bedDestroyedTitle: this.bedDestroyedTitle,
      recentKillBanner: this.recentKillBanner,
      trapAlert: this.trapAlert,
      nearNpc: this.getAimedAtNpcType(),
      nearChest: this.getAimedAtChestKind(),
      teamChestGold,
      enderChestGold: this.enderChest.bag.gold,
      breakProgress: this.miningProgress,
      practiceMode: this.matchConfig.practiceMode,
      practiceTimerMs: Math.round(this.practiceTimerMs),
      practiceBestMs: this.practiceBestMs,
      speedActive: Math.ceil(this.speedTimer),
      jumpActive: Math.ceil(this.jumpTimer),
      invisActive: Math.ceil(this.invisTimer),
      wTapActive: this.wTapBannerTimer > 0,
      sprintResetReady: Boolean(
        this.playerPhysics.isSprinting && this.playerPhysics.sprintHitReady !== false,
      ),
      pointerLocked: this.input.pointerLocked,
      playerSkin: this.playerSkin,
      isBedBroken: !(this.world.teams.get(this.playerTeam)?.bedAlive ?? true),
      bedBrokenSpawnTimer: Math.max(
        0,
        this.respawnTimer > 0 ? this.respawnTimer : this.bedBrokenSpawnTimer,
      ),
      enderPearlCooldown: Math.max(0, this.enderPearlCooldown),
      fireballCooldown: Math.max(0, this.fireballCooldown),
      botRoles: this.bots.map((b) => ({
        id: b.id,
        name: b.name,
        team: b.team,
        role: b.role,
        skillLabel: b.skillLabel,
        aiState: b.aiState,
        objective: b.currentObjective,
        alive: b.alive,
      })),
      isSpectating: this.isSpectating,
      spectatorMode: this.spectatorMode,
      spectatorPerspective: this.spectatorPerspective,
      spectatedTarget:
        this.getSpectatorTargets().find((t) => t.id === this.spectatedTargetId) ??
        null,
      spectatorTargets: this.getSpectatorTargets(),
      killFeed: this.killFeed.map(({ ttl: _ttl, ...rest }) => rest),
      floatingDamages: this.getProjectedFloatingDamages(),
      damageIndicatorTarget: this.damageIndicatorTarget
        ? {
            name: this.damageIndicatorTarget.name,
            team: this.damageIndicatorTarget.team,
            teamHex: this.damageIndicatorTarget.teamHex,
            hp: this.damageIndicatorTarget.hp,
            maxHp: this.damageIndicatorTarget.maxHp,
            lastDamage: this.damageIndicatorTarget.lastDamage,
          }
        : null,
      voidFadeIntensity: computeVoidPostProcessIntensity(
        this.playerPhysics.y,
        this.voidEffectTimer,
      ),
      bedShakeActive: this.bedShakeTimer > 0 || this.trauma > 0.25,
      motionBlurIntensity: this.motionBlurIntensity,
    });
  }

  public getOwnTeamUpgrades() {
    return this.world.teams.get(this.playerTeam)?.upgrades ?? null;
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.onResize);
    this.resizeObserver?.disconnect();
    this.input.detach();
    this.input.exitPointerLock();
    this.materials.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
