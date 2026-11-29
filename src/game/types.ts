export type TeamColor =
  | 'red'
  | 'blue'
  | 'green'
  | 'yellow'
  | 'aqua'
  | 'white'
  | 'pink'
  | 'gray';

export type GameMode = 'solos' | 'doubles' | '4v4v4v4';
export type MapId = 'lighthouse' | 'airshow' | 'speedway' | 'void_temple';
export type PracticeMode = 'none' | 'bridging' | 'sandbox';
export type BotSkillTier = 'easy' | 'normal' | 'sweat';
export type BotDifficulty = 'random' | BotSkillTier;
export type GeneratorSpeed = 'normal' | 'fast_iron' | 'rush';
export type TexturePackId = 'default' | 'pvp_short' | 'clean_pastel';
export type SkinId =
  | 'steve'
  | 'alex'
  | 'techno'
  | 'sweat_hoodie'
  | 'diamond_knight'
  | 'enderman';
export type RankTier = 'Bronze' | 'Silver' | 'Gold' | 'Diamond' | 'Bedwars Master';

export interface SkinMeta {
  id: SkinId;
  name: string;
  tag: string;
  skinTone: string;
  hairColor: string;
  shirtColor: string;
  pantsColor: string;
  eyeColor: string;
}

export const SKIN_CATALOG: SkinMeta[] = [
  {
    id: 'steve',
    name: 'Classic Steve',
    tag: '1.8.9 Default',
    skinTone: '#C68662',
    hairColor: '#3B2614',
    shirtColor: '#00AAAA',
    pantsColor: '#3B3B8F',
    eyeColor: '#42329B',
  },
  {
    id: 'alex',
    name: 'Classic Alex',
    tag: 'Explorer',
    skinTone: '#F1C29E',
    hairColor: '#C86428',
    shirtColor: '#5B8731',
    pantsColor: '#5C4033',
    eyeColor: '#2E6930',
  },
  {
    id: 'techno',
    name: 'Crown Legend',
    tag: 'Royal Pig',
    skinTone: '#F4A6B8',
    hairColor: '#FACC15',
    shirtColor: '#B91C1C',
    pantsColor: '#1E293B',
    eyeColor: '#111827',
  },
  {
    id: 'sweat_hoodie',
    name: 'Ranked Sweat',
    tag: 'Godbridger',
    skinTone: '#E5B899',
    hairColor: '#18181B',
    shirtColor: '#1F2937',
    pantsColor: '#0F172A',
    eyeColor: '#EF4444',
  },
  {
    id: 'diamond_knight',
    name: 'Diamond Knight',
    tag: 'Crusader',
    skinTone: '#94A3B8',
    hairColor: '#38BDF8',
    shirtColor: '#0284C7',
    pantsColor: '#1E3A8A',
    eyeColor: '#67E8F9',
  },
  {
    id: 'enderman',
    name: 'Void Enderman',
    tag: 'Ender Pearl',
    skinTone: '#18181B',
    hairColor: '#09090B',
    shirtColor: '#18181B',
    pantsColor: '#09090B',
    eyeColor: '#E879F9',
  },
];

export enum BlockType {
  AIR = 0,
  STONE = 1,
  GRASS = 2,
  DIRT = 3,
  OAK_PLANKS = 4,
  OAK_LOG = 5,
  WOOL = 6,
  TERRACOTTA = 7,
  GLASS = 8,
  END_STONE = 9,
  OBSIDIAN = 10,
  LADDER = 11,
  BED_FOOT = 12,
  BED_HEAD = 13,
  IRON_BLOCK = 14,
  GOLD_BLOCK = 15,
  DIAMOND_BLOCK = 16,
  EMERALD_BLOCK = 17,
  SANDSTONE = 18,
  PRISMARINE = 19,
  QUARTZ = 20,
  LEAVES = 21,
  SPONGE = 22,
  STONE_BRICKS = 23,
  COBBLESTONE = 24,
  GLOWSTONE = 25,
  CHEST = 26,
  ENDER_CHEST = 27,
  POPPY = 28,
  DANDELION = 29,
  TALL_GRASS = 30,
}

export type CurrencyType = 'iron' | 'gold' | 'diamond' | 'emerald';

export type ItemCategory =
  | 'quick_buy'
  | 'blocks'
  | 'melee'
  | 'armor'
  | 'tools'
  | 'ranged'
  | 'potions'
  | 'utility';

export type ItemId =
  | 'wool'
  | 'terracotta'
  | 'glass'
  | 'end_stone'
  | 'oak_planks'
  | 'obsidian'
  | 'ladder'
  | 'sponge'
  | 'wood_sword'
  | 'stone_sword'
  | 'iron_sword'
  | 'diamond_sword'
  | 'kb_stick'
  | 'chainmail_armor'
  | 'iron_armor'
  | 'diamond_armor'
  | 'pickaxe'
  | 'axe'
  | 'shears'
  | 'bow'
  | 'bow_power'
  | 'bow_punch'
  | 'arrow'
  | 'speed_pot'
  | 'jump_pot'
  | 'invis_pot'
  | 'gapple'
  | 'fireball'
  | 'tnt'
  | 'ender_pearl'
  | 'water_bucket'
  | 'bridge_egg'
  | 'pop_up_tower'
  | 'bedbug_snowball';

export interface ShopItemDef {
  id: ItemId;
  name: string;
  category: Exclude<ItemCategory, 'quick_buy'>;
  cost: number;
  currency: CurrencyType;
  amount: number;
  description: string;
  isBlock?: boolean;
  blockType?: BlockType;
  isPermanent?: boolean;
  isTool?: boolean;
  damage?: number;
}

export type ArmorTier = 'leather' | 'chainmail' | 'iron' | 'diamond';
export type ToolTier = 0 | 1 | 2 | 3 | 4; // 0 = none, 1 = wood, 2 = stone/iron, 3 = gold, 4 = diamond

export type UpgradeId =
  | 'sharpness'
  | 'protection'
  | 'haste'
  | 'forge'
  | 'heal_pool'
  | 'trap_blindness'
  | 'trap_counter'
  | 'trap_alarm';

export interface TeamUpgradeDef {
  id: UpgradeId;
  name: string;
  description: string;
  maxTier: number;
  costs: number[]; // in diamonds per tier
  isTrap?: boolean;
}

export interface TeamUpgradesState {
  sharpness: number; // 0 or 1
  protection: number; // 0..4
  haste: number; // 0..2
  forge: number; // 0..4 (0=base, 1=iron, 2=golden, 3=emerald, 4=molten)
  healPool: number; // 0 or 1
  traps: ('trap_blindness' | 'trap_counter' | 'trap_alarm')[];
}

export interface TeamState {
  color: TeamColor;
  name: string;
  hex: string;
  bedAlive: boolean;
  eliminated: boolean;
  bedPos: [number, number, number];
  bedFacing: [number, number]; // dx, dz from foot to head
  spawnPos: [number, number, number];
  forgePos: [number, number, number];
  shopPos: [number, number, number];
  upgradePos: [number, number, number];
  chestPos: [number, number, number];
  enderChestPos: [number, number, number];
  upgrades: TeamUpgradesState;
  aliveCount: number;
  totalCount: number;
}

export interface ChestStorageState {
  bag: CurrencyBag;
  slots: InventorySlot[];
}

export interface InventorySlot {
  itemId: ItemId | null;
  count: number;
}

export interface CurrencyBag {
  iron: number;
  gold: number;
  diamond: number;
  emerald: number;
}

export type TimelineEventId =
  | 'diamond_2'
  | 'emerald_2'
  | 'diamond_3'
  | 'emerald_3'
  | 'bed_destruction'
  | 'sudden_death'
  | 'game_end';

export interface TimelineEvent {
  id: TimelineEventId;
  label: string;
  timeSeconds: number;
}

export interface MobileButtonLayout {
  x: number; // percentage 0-100 from left
  y: number; // percentage 0-100 from top
  size: number; // px
}

export interface GameSettings {
  fov: number;
  renderDistance: number;
  dynamicFov: boolean;
  smoothLighting: boolean;
  fpsCounter: boolean;
  texturePack: TexturePackId;
  sensitivity: number;
  autoSprint: boolean;
  crosshairColor: string;
  crosshairSize: number;
  showCps: boolean;
  showKeystrokes: boolean;
  motionBlur: boolean;
  motionBlurStrength: number; // 0-100
  hud: {
    showBotRoles: boolean;
    showScoreboard: boolean;
    showKillFeed: boolean;
    showChat: boolean;
    hudScale: number; // 0.8-1.2
  };
  mobileControls: 'auto' | 'on' | 'off';
  mobileLayout: {
    jump: MobileButtonLayout;
    sneak: MobileButtonLayout;
    attack: MobileButtonLayout;
    place: MobileButtonLayout;
    shop: MobileButtonLayout;
    drop: MobileButtonLayout;
  };
  keybinds: {
    forward: string;
    backward: string;
    left: string;
    right: string;
    jump: string;
    sneak: string;
    sprint: string;
    inventory: string;
    drop: string;
  };
  audio: {
    master: number;
    sfx: number;
    hits: number;
    bedBreak: number;
    voice: number;
    voiceEnabled: boolean;
  };
}

export interface LeaderboardEntry {
  id: string;
  name: string;
  elo: number;
  rank: RankTier;
  bedsBroken: number;
  finalKills: number;
  wins: number;
  losses: number;
  winStreak: number;
  isFriend?: boolean;
  updatedAt: number;
}

export interface PartyMember {
  id: string;
  name: string;
  isHost: boolean;
  team?: TeamColor;
  skinId?: SkinId;
}

export interface PartyRoomState {
  code: string;
  hostId: string;
  map: MapId;
  mode: GameMode;
  generatorSpeed: GeneratorSpeed;
  botDifficulty: BotDifficulty;
  fillBots: boolean;
  members: PartyMember[];
  started: boolean;
}

export interface MatchSummary {
  victory: boolean;
  winnerTeam: TeamColor | null;
  kills: number;
  finalKills: number;
  bedsBroken: number;
  durationSeconds: number;
  eloDelta: number;
  newElo: number;
  rank: RankTier;
  practiceBestMs?: number;
  practiceCurrentMs?: number;
}

export type ChatChannel = 'team' | 'shout';

export interface TeamChatMessage {
  id: string;
  roomCode: string;
  team: TeamColor;
  channel: ChatChannel;
  sender: string;
  text: string;
  timestamp: number;
}

