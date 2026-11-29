import {
  ArmorTier,
  BlockType,
  BotDifficulty,
  BotSkillTier,
  ChatChannel,
  ChestStorageState,
  CurrencyBag,
  CurrencyType,
  GameMode,
  GeneratorSpeed,
  InventorySlot,
  ItemId,
  RankTier,
  ShopItemDef,
  TeamChatMessage,
  TeamColor,
  TeamUpgradeDef,
  TeamUpgradesState,
  TimelineEvent,
  ToolTier,
  UpgradeId,
} from './types';

export const TEAM_META: Record<
  TeamColor,
  { name: string; hex: string; int: number; code: string }
> = {
  red: { name: 'Red', hex: '#CC2929', int: 0xcc2929, code: 'R' },
  blue: { name: 'Blue', hex: '#334CB2', int: 0x334cb2, code: 'B' },
  green: { name: 'Green', hex: '#55CC33', int: 0x55cc33, code: 'G' },
  yellow: { name: 'Yellow', hex: '#E5CC22', int: 0xe5cc22, code: 'Y' },
  aqua: { name: 'Aqua', hex: '#44B8CC', int: 0x44b8cc, code: 'A' },
  white: { name: 'White', hex: '#EAEAEA', int: 0xeaeaea, code: 'W' },
  pink: { name: 'Pink', hex: '#E56699', int: 0xe56699, code: 'P' },
  gray: { name: 'Gray', hex: '#555555', int: 0x555555, code: 'S' },
};

export function getTeamsForMode(mode: GameMode): TeamColor[] {
  if (mode === '4v4v4v4') {
    return ['red', 'blue', 'green', 'yellow'];
  }
  return ['red', 'blue', 'green', 'yellow', 'aqua', 'white', 'pink', 'gray'];
}

export function getTeamSizeForMode(mode: GameMode): number {
  if (mode === 'solos') return 1;
  if (mode === 'doubles') return 2;
  return 4;
}

export const SHOP_ITEMS: Record<ItemId, ShopItemDef> = {
  wool: {
    id: 'wool',
    name: 'Wool',
    category: 'blocks',
    cost: 4,
    currency: 'iron',
    amount: 16,
    description: 'Great for bridging across islands.',
    isBlock: true,
    blockType: BlockType.WOOL,
  },
  terracotta: {
    id: 'terracotta',
    name: 'Hardened Clay',
    category: 'blocks',
    cost: 12,
    currency: 'iron',
    amount: 16,
    description: 'Basic bed defense block.',
    isBlock: true,
    blockType: BlockType.TERRACOTTA,
  },
  glass: {
    id: 'glass',
    name: 'Blast-Proof Glass',
    category: 'blocks',
    cost: 12,
    currency: 'iron',
    amount: 4,
    description: 'Blocks TNT and Fireball explosions.',
    isBlock: true,
    blockType: BlockType.GLASS,
  },
  end_stone: {
    id: 'end_stone',
    name: 'End Stone',
    category: 'blocks',
    cost: 24,
    currency: 'iron',
    amount: 12,
    description: 'Solid block requiring a pickaxe.',
    isBlock: true,
    blockType: BlockType.END_STONE,
  },
  oak_planks: {
    id: 'oak_planks',
    name: 'Oak Wood Planks',
    category: 'blocks',
    cost: 4,
    currency: 'gold',
    amount: 16,
    description: 'Strong against pickaxes; weak to axes.',
    isBlock: true,
    blockType: BlockType.OAK_PLANKS,
  },
  obsidian: {
    id: 'obsidian',
    name: 'Obsidian',
    category: 'blocks',
    cost: 4,
    currency: 'emerald',
    amount: 4,
    description: 'Ultimate blast-proof bed defense.',
    isBlock: true,
    blockType: BlockType.OBSIDIAN,
  },
  ladder: {
    id: 'ladder',
    name: 'Ladders',
    category: 'blocks',
    cost: 4,
    currency: 'iron',
    amount: 8,
    description: 'Climb walls and clutch safely.',
    isBlock: true,
    blockType: BlockType.LADDER,
  },
  sponge: {
    id: 'sponge',
    name: 'Sponge',
    category: 'blocks',
    cost: 3,
    currency: 'gold',
    amount: 4,
    description: 'Emits a smoke cloud & absorbs water on placement.',
    isBlock: true,
    blockType: BlockType.SPONGE,
  },
  wood_sword: {
    id: 'wood_sword',
    name: 'Wood Sword',
    category: 'melee',
    cost: 0,
    currency: 'iron',
    amount: 1,
    description: 'Default melee weapon.',
    damage: 4,
  },
  stone_sword: {
    id: 'stone_sword',
    name: 'Stone Sword',
    category: 'melee',
    cost: 10,
    currency: 'iron',
    amount: 1,
    description: 'Fast early-game upgrade.',
    damage: 5,
  },
  iron_sword: {
    id: 'iron_sword',
    name: 'Iron Sword',
    category: 'melee',
    cost: 7,
    currency: 'gold',
    amount: 1,
    description: 'Reliable mid-game PvP sword.',
    damage: 6,
  },
  diamond_sword: {
    id: 'diamond_sword',
    name: 'Diamond Sword',
    category: 'melee',
    cost: 4,
    currency: 'emerald',
    amount: 1,
    description: 'Maximum melee damage.',
    damage: 7,
  },
  kb_stick: {
    id: 'kb_stick',
    name: 'Knockback Stick',
    category: 'melee',
    cost: 5,
    currency: 'gold',
    amount: 1,
    description: 'Launches opponents off bridges.',
    damage: 2,
  },
  chainmail_armor: {
    id: 'chainmail_armor',
    name: 'Chainmail Armor',
    category: 'armor',
    cost: 40,
    currency: 'iron',
    amount: 1,
    description: 'Permanent Chainmail leggings & boots.',
    isPermanent: true,
  },
  iron_armor: {
    id: 'iron_armor',
    name: 'Iron Armor',
    category: 'armor',
    cost: 12,
    currency: 'gold',
    amount: 1,
    description: 'Permanent Iron leggings & boots.',
    isPermanent: true,
  },
  diamond_armor: {
    id: 'diamond_armor',
    name: 'Diamond Armor',
    category: 'armor',
    cost: 6,
    currency: 'emerald',
    amount: 1,
    description: 'Permanent Diamond leggings & boots.',
    isPermanent: true,
  },
  pickaxe: {
    id: 'pickaxe',
    name: 'Pickaxe (Tiered)',
    category: 'tools',
    cost: 10,
    currency: 'iron',
    amount: 1,
    description: 'Upgrades Wood -> Iron -> Gold -> Diamond.',
    isTool: true,
  },
  axe: {
    id: 'axe',
    name: 'Axe (Tiered)',
    category: 'tools',
    cost: 10,
    currency: 'iron',
    amount: 1,
    description: 'Upgrades Wood -> Stone -> Iron -> Diamond.',
    isTool: true,
  },
  shears: {
    id: 'shears',
    name: 'Permanent Shears',
    category: 'tools',
    cost: 20,
    currency: 'iron',
    amount: 1,
    description: 'Instantly shreds wool defenses.',
    isPermanent: true,
    isTool: true,
  },
  bow: {
    id: 'bow',
    name: 'Bow',
    category: 'ranged',
    cost: 12,
    currency: 'gold',
    amount: 1,
    description: 'Standard ranged bow.',
  },
  bow_power: {
    id: 'bow_power',
    name: 'Bow (Power I)',
    category: 'ranged',
    cost: 24,
    currency: 'gold',
    amount: 1,
    description: 'Increased arrow damage.',
  },
  bow_punch: {
    id: 'bow_punch',
    name: 'Bow (Power I, Punch I)',
    category: 'ranged',
    cost: 6,
    currency: 'emerald',
    amount: 1,
    description: 'Heavy knockback arrows.',
  },
  arrow: {
    id: 'arrow',
    name: 'Arrows',
    category: 'ranged',
    cost: 2,
    currency: 'gold',
    amount: 8,
    description: 'Ammunition for bows.',
  },
  speed_pot: {
    id: 'speed_pot',
    name: 'Speed II Potion (45s)',
    category: 'potions',
    cost: 1,
    currency: 'emerald',
    amount: 1,
    description: '+40% movement speed for 45 seconds.',
  },
  jump_pot: {
    id: 'jump_pot',
    name: 'Jump V Potion (45s)',
    category: 'potions',
    cost: 1,
    currency: 'emerald',
    amount: 1,
    description: 'High jump boost for rushing bases.',
  },
  invis_pot: {
    id: 'invis_pot',
    name: 'Invisibility Potion (30s)',
    category: 'potions',
    cost: 2,
    currency: 'emerald',
    amount: 1,
    description: 'Hides player body for stealth rushes.',
  },
  gapple: {
    id: 'gapple',
    name: 'Golden Apple',
    category: 'utility',
    cost: 3,
    currency: 'gold',
    amount: 1,
    description: 'Restores 8 HP + 4 Absorption hearts.',
  },
  fireball: {
    id: 'fireball',
    name: 'Fireball',
    category: 'utility',
    cost: 40,
    currency: 'iron',
    amount: 1,
    description: 'Exploding projectile (0.5s cooldown) for fireball jumping!',
  },
  tnt: {
    id: 'tnt',
    name: 'TNT',
    category: 'utility',
    cost: 4,
    currency: 'gold',
    amount: 1,
    description: 'Auto-ignites on placement to breach defenses.',
  },
  ender_pearl: {
    id: 'ender_pearl',
    name: 'Ender Pearl',
    category: 'utility',
    cost: 4,
    currency: 'emerald',
    amount: 1,
    description: 'Teleport instantly where it lands (0.5s cooldown).',
  },
  water_bucket: {
    id: 'water_bucket',
    name: 'Water Bucket',
    category: 'utility',
    cost: 3,
    currency: 'gold',
    amount: 1,
    description: 'Dampens explosions & prevents fall damage.',
  },
  bridge_egg: {
    id: 'bridge_egg',
    name: 'Bridge Egg',
    category: 'utility',
    cost: 1,
    currency: 'emerald',
    amount: 1,
    description: 'Spawns a wool bridge trail mid-air.',
  },
  pop_up_tower: {
    id: 'pop_up_tower',
    name: 'Compact Pop-Up Tower',
    category: 'utility',
    cost: 24,
    currency: 'iron',
    amount: 1,
    description: 'Instantly constructs a 3x3x5 team wool fortress with ladder!',
  },
  bedbug_snowball: {
    id: 'bedbug_snowball',
    name: 'Bedbug Snowball',
    category: 'utility',
    cost: 40,
    currency: 'iron',
    amount: 1,
    description: 'Throws a high-velocity snowball that knocks back enemies!',
  },
};

export const DEFAULT_QUICK_BUY: ItemId[] = [
  'wool',
  'stone_sword',
  'iron_sword',
  'chainmail_armor',
  'iron_armor',
  'pickaxe',
  'axe',
  'shears',
  'tnt',
  'fireball',
  'gapple',
  'ender_pearl',
  'end_stone',
  'oak_planks',
  'pop_up_tower',
  'speed_pot',
  'jump_pot',
  'invis_pot',
  'kb_stick',
  'bridge_egg',
  'bedbug_snowball',
];

export const TEAM_UPGRADES: TeamUpgradeDef[] = [
  {
    id: 'sharpness',
    name: 'Sharpened Swords',
    description: 'Permanent +1.5 melee damage on all swords.',
    maxTier: 1,
    costs: [4],
  },
  {
    id: 'protection',
    name: 'Reinforced Armor',
    description: 'Protection I-IV damage reduction for your team.',
    maxTier: 4,
    costs: [2, 4, 8, 16],
  },
  {
    id: 'haste',
    name: 'Maniac Miner',
    description: 'Permanent Haste I-II faster block breaking.',
    maxTier: 2,
    costs: [2, 4],
  },
  {
    id: 'forge',
    name: 'Iron / Molten Forge',
    description: 'Boosts base forge spawn rates & adds Emeralds at Tier III+.',
    maxTier: 4,
    costs: [2, 4, 6, 8],
  },
  {
    id: 'heal_pool',
    name: 'Heal Pool',
    description: 'Regenerates health slowly near your base island.',
    maxTier: 1,
    costs: [1],
  },
  {
    id: 'trap_blindness',
    name: "It's a Trap!",
    description: 'Inflicts Blindness & Slowness when enemies enter base.',
    maxTier: 1,
    costs: [1],
    isTrap: true,
  },
  {
    id: 'trap_counter',
    name: 'Counter-Offensive Trap',
    description: 'Grants Speed II & Jump II to defenders when triggered.',
    maxTier: 1,
    costs: [1],
    isTrap: true,
  },
  {
    id: 'trap_alarm',
    name: 'Alarm Trap',
    description: 'Reveals invisible enemies & sounds an alert.',
    maxTier: 1,
    costs: [1],
    isTrap: true,
  },
];

export const TIMELINE_EVENTS: TimelineEvent[] = [
  { id: 'diamond_2', label: 'Diamond II', timeSeconds: 360 },
  { id: 'emerald_2', label: 'Emerald II', timeSeconds: 720 },
  { id: 'diamond_3', label: 'Diamond III', timeSeconds: 1080 },
  { id: 'emerald_3', label: 'Emerald III', timeSeconds: 1440 },
  { id: 'bed_destruction', label: 'Bed Destruction', timeSeconds: 1800 },
  { id: 'sudden_death', label: 'Sudden Death', timeSeconds: 2400 },
  { id: 'game_end', label: 'Game End', timeSeconds: 3000 },
];

export function getNextTimelineEvent(elapsedSeconds: number): {
  event: TimelineEvent;
  remainingSeconds: number;
  diamondTier: 1 | 2 | 3;
  emeraldTier: 1 | 2 | 3;
  bedsAutoDestroyed: boolean;
  suddenDeath: boolean;
} {
  let diamondTier: 1 | 2 | 3 = 1;
  let emeraldTier: 1 | 2 | 3 = 1;
  if (elapsedSeconds >= 360) diamondTier = 2;
  if (elapsedSeconds >= 1080) diamondTier = 3;
  if (elapsedSeconds >= 720) emeraldTier = 2;
  if (elapsedSeconds >= 1440) emeraldTier = 3;

  const bedsAutoDestroyed = elapsedSeconds >= 1800;
  const suddenDeath = elapsedSeconds >= 2400;

  let next = TIMELINE_EVENTS[TIMELINE_EVENTS.length - 1];
  for (const ev of TIMELINE_EVENTS) {
    if (elapsedSeconds < ev.timeSeconds) {
      next = ev;
      break;
    }
  }
  return {
    event: next,
    remainingSeconds: Math.max(0, Math.ceil(next.timeSeconds - elapsedSeconds)),
    diamondTier,
    emeraldTier,
    bedsAutoDestroyed,
    suddenDeath,
  };
}

export function getForgeIntervals(
  forgeTier: number,
  speed: GeneratorSpeed,
): { ironInterval: number; goldInterval: number; emeraldInterval: number | null } {
  const speedMult = speed === 'rush' ? 0.35 : speed === 'fast_iron' ? 0.5 : 1.0;
  const tierFactor =
    forgeTier === 0 ? 1.0 : forgeTier === 1 ? 0.67 : forgeTier === 2 ? 0.5 : forgeTier === 3 ? 0.5 : 0.35;
  return {
    ironInterval: 1.4 * speedMult * tierFactor,
    goldInterval: 5.5 * speedMult * tierFactor,
    emeraldInterval: forgeTier >= 3 ? (forgeTier === 4 ? 12 : 20) * speedMult : null,
  };
}

export function getToolCostAndTier(
  tool: 'pickaxe' | 'axe',
  currentTier: ToolTier,
): { nextTier: ToolTier; cost: number; currency: CurrencyType; name: string } | null {
  if (currentTier >= 4) return null;
  const nextTier = (currentTier + 1) as ToolTier;
  if (tool === 'pickaxe') {
    if (nextTier === 1) return { nextTier, cost: 10, currency: 'iron', name: 'Wooden Pickaxe' };
    if (nextTier === 2) return { nextTier, cost: 10, currency: 'iron', name: 'Iron Pickaxe' };
    if (nextTier === 3) return { nextTier, cost: 3, currency: 'gold', name: 'Gold Pickaxe' };
    return { nextTier, cost: 6, currency: 'gold', name: 'Diamond Pickaxe' };
  }
  if (nextTier === 1) return { nextTier, cost: 10, currency: 'iron', name: 'Wooden Axe' };
  if (nextTier === 2) return { nextTier, cost: 10, currency: 'iron', name: 'Stone Axe' };
  if (nextTier === 3) return { nextTier, cost: 3, currency: 'gold', name: 'Iron Axe' };
  return { nextTier, cost: 6, currency: 'gold', name: 'Diamond Axe' };
}

export function canAfford(
  bag: CurrencyBag,
  cost: number,
  currency: CurrencyType,
): boolean {
  return bag[currency] >= cost;
}

export interface PlayerPurchaseState {
  bag: CurrencyBag;
  inventory: InventorySlot[];
  armorTier: ArmorTier;
  armorDurability?: number;
  armorMaxDurability?: number;
  pickaxeTier: ToolTier;
  axeTier: ToolTier;
  hasShears: boolean;
}

const ARMOR_RANK: Record<ArmorTier, number> = {
  leather: 0,
  chainmail: 1,
  iron: 2,
  diamond: 3,
};

export const ARMOR_MAX_DURABILITY: Record<ArmorTier, number> = {
  leather: 80,
  chainmail: 160,
  iron: 240,
  diamond: 360,
};

export function getArmorMaxDurability(tier: ArmorTier): number {
  return ARMOR_MAX_DURABILITY[tier] ?? 80;
}

export interface ArmorDurabilityState {
  armorTier: ArmorTier;
  armorDurability: number;
  armorMaxDurability: number;
}

/**
 * Degrades armor durability on incoming combat damage.
 * When durability hits 0, upgraded armor pieces break and revert to broken leather armor (0 durability),
 * or leather armor breaks down to 0 durability until repaired/replaced or respawned.
 */
export function degradeArmorDurability(
  state: ArmorDurabilityState,
  rawDamage: number,
): {
  broke: boolean;
  previousTier: ArmorTier;
  newTier: ArmorTier;
  durability: number;
  maxDurability: number;
} {
  const previousTier = state.armorTier;
  const wear = Math.max(1, Math.round(Math.max(0.5, rawDamage) * 2.4));
  const wasPositive = state.armorDurability > 0;
  const nextDur = Math.max(0, state.armorDurability - wear);

  if (nextDur <= 0 && wasPositive) {
    if (state.armorTier !== 'leather') {
      state.armorTier = 'leather';
      state.armorMaxDurability = ARMOR_MAX_DURABILITY.leather;
      state.armorDurability = 0;
      return {
        broke: true,
        previousTier,
        newTier: 'leather',
        durability: 0,
        maxDurability: ARMOR_MAX_DURABILITY.leather,
      };
    }
    state.armorDurability = 0;
    return {
      broke: true,
      previousTier,
      newTier: 'leather',
      durability: 0,
      maxDurability: state.armorMaxDurability,
    };
  }

  state.armorDurability = nextDur;
  return {
    broke: false,
    previousTier,
    newTier: state.armorTier,
    durability: state.armorDurability,
    maxDurability: state.armorMaxDurability,
  };
}

export function addItemToInventory(
  inventory: InventorySlot[],
  itemId: ItemId,
  amount: number,
): boolean {
  // Replace wood sword if upgrading to better sword
  if (itemId === 'stone_sword' || itemId === 'iron_sword' || itemId === 'diamond_sword') {
    const woodIdx = inventory.findIndex((s) => s.itemId === 'wood_sword');
    if (woodIdx !== -1) {
      inventory[woodIdx] = { itemId, count: 1 };
      return true;
    }
  }
  // Stackable items
  const def = SHOP_ITEMS[itemId];
  const stackable =
    def.isBlock ||
    itemId === 'arrow' ||
    itemId === 'gapple' ||
    itemId === 'fireball' ||
    itemId === 'tnt' ||
    itemId === 'ender_pearl' ||
    itemId === 'bridge_egg' ||
    itemId === 'pop_up_tower' ||
    itemId === 'bedbug_snowball';
  if (stackable) {
    for (const slot of inventory) {
      if (slot.itemId === itemId && slot.count < 64) {
        const add = Math.min(amount, 64 - slot.count);
        slot.count += add;
        amount -= add;
        if (amount <= 0) return true;
      }
    }
  }
  while (amount > 0) {
    const emptyIdx = inventory.findIndex((s) => s.itemId === null);
    if (emptyIdx === -1) return false;
    const add = stackable ? Math.min(amount, 64) : 1;
    inventory[emptyIdx] = { itemId, count: add };
    amount -= add;
  }
  return true;
}

export function purchaseShopItem(
  state: PlayerPurchaseState,
  itemId: ItemId,
): { ok: boolean; reason?: string } {
  const def = SHOP_ITEMS[itemId];
  if (!def) return { ok: false, reason: 'Unknown item' };

  if (itemId === 'chainmail_armor' || itemId === 'iron_armor' || itemId === 'diamond_armor') {
    const target: ArmorTier =
      itemId === 'chainmail_armor'
        ? 'chainmail'
        : itemId === 'iron_armor'
          ? 'iron'
          : 'diamond';
    const targetMaxDur = getArmorMaxDurability(target);
    const currentRank = ARMOR_RANK[state.armorTier];
    const targetRank = ARMOR_RANK[target];
    const needsRepair =
      state.armorTier === target &&
      state.armorDurability !== undefined &&
      state.armorDurability < targetMaxDur;
    if (currentRank > targetRank || (currentRank === targetRank && !needsRepair)) {
      return { ok: false, reason: 'Already own equal or better armor' };
    }
    if (!canAfford(state.bag, def.cost, def.currency)) {
      return { ok: false, reason: `Need ${def.cost} ${def.currency}` };
    }
    state.bag[def.currency] -= def.cost;
    state.armorTier = target;
    state.armorMaxDurability = targetMaxDur;
    state.armorDurability = targetMaxDur;
    return { ok: true };
  }

  if (itemId === 'pickaxe' || itemId === 'axe') {
    const cur = itemId === 'pickaxe' ? state.pickaxeTier : state.axeTier;
    const next = getToolCostAndTier(itemId, cur);
    if (!next) return { ok: false, reason: 'Max tier reached' };
    if (!canAfford(state.bag, next.cost, next.currency)) {
      return { ok: false, reason: `Need ${next.cost} ${next.currency}` };
    }
    state.bag[next.currency] -= next.cost;
    if (itemId === 'pickaxe') state.pickaxeTier = next.nextTier;
    else state.axeTier = next.nextTier;
    // Put/update tool in inventory
    const existing = state.inventory.find((s) => s.itemId === itemId);
    if (!existing) addItemToInventory(state.inventory, itemId, 1);
    return { ok: true };
  }

  if (itemId === 'shears') {
    if (state.hasShears) return { ok: false, reason: 'Already own shears' };
    if (!canAfford(state.bag, def.cost, def.currency)) {
      return { ok: false, reason: `Need ${def.cost} ${def.currency}` };
    }
    state.bag[def.currency] -= def.cost;
    state.hasShears = true;
    addItemToInventory(state.inventory, 'shears', 1);
    return { ok: true };
  }

  if (!canAfford(state.bag, def.cost, def.currency)) {
    return { ok: false, reason: `Need ${def.cost} ${def.currency}` };
  }
  const cloned = state.inventory.map((s) => ({ ...s }));
  if (!addItemToInventory(cloned, itemId, def.amount)) {
    return { ok: false, reason: 'Inventory full' };
  }
  state.bag[def.currency] -= def.cost;
  state.inventory.splice(0, state.inventory.length, ...cloned);
  return { ok: true };
}

export function purchaseTeamUpgrade(
  bag: CurrencyBag,
  upgrades: TeamUpgradesState,
  upgradeId: UpgradeId,
): { ok: boolean; reason?: string } {
  const def = TEAM_UPGRADES.find((u) => u.id === upgradeId);
  if (!def) return { ok: false, reason: 'Unknown upgrade' };

  if (def.isTrap) {
    if (upgrades.traps.length >= 3) {
      return { ok: false, reason: 'Trap queue full (max 3)' };
    }
    const cost = upgrades.traps.length + 1; // 1, 2, 3 diamonds in queue
    if (bag.diamond < cost) {
      return { ok: false, reason: `Need ${cost} Diamond${cost > 1 ? 's' : ''}` };
    }
    bag.diamond -= cost;
    upgrades.traps.push(upgradeId as 'trap_blindness' | 'trap_counter' | 'trap_alarm');
    return { ok: true };
  }

  let currentTier = 0;
  if (upgradeId === 'sharpness') currentTier = upgrades.sharpness;
  else if (upgradeId === 'protection') currentTier = upgrades.protection;
  else if (upgradeId === 'haste') currentTier = upgrades.haste;
  else if (upgradeId === 'forge') currentTier = upgrades.forge;
  else if (upgradeId === 'heal_pool') currentTier = upgrades.healPool;

  if (currentTier >= def.maxTier) {
    return { ok: false, reason: 'Max tier reached' };
  }
  const cost = def.costs[currentTier];
  if (bag.diamond < cost) {
    return { ok: false, reason: `Need ${cost} Diamonds` };
  }
  bag.diamond -= cost;
  if (upgradeId === 'sharpness') upgrades.sharpness = currentTier + 1;
  else if (upgradeId === 'protection') upgrades.protection = currentTier + 1;
  else if (upgradeId === 'haste') upgrades.haste = currentTier + 1;
  else if (upgradeId === 'forge') upgrades.forge = currentTier + 1;
  else if (upgradeId === 'heal_pool') upgrades.healPool = currentTier + 1;
  return { ok: true };
}

export function applyDeathToolDegrade(tier: ToolTier): ToolTier {
  if (tier <= 1) return tier;
  return (tier - 1) as ToolTier;
}

export function getRankTier(elo: number): RankTier {
  if (elo >= 2200) return 'Bedwars Master';
  if (elo >= 1750) return 'Diamond';
  if (elo >= 1400) return 'Gold';
  if (elo >= 1100) return 'Silver';
  return 'Bronze';
}

export function calculateEloDelta(params: {
  victory: boolean;
  bedsBroken: number;
  finalKills: number;
  kills: number;
  currentElo: number;
}): number {
  const base = params.victory ? 28 : -16;
  const performance = params.bedsBroken * 8 + params.finalKills * 6 + params.kills * 2;
  const scaling = params.currentElo > 1800 && params.victory ? 0.75 : 1.0;
  return Math.round((base + performance) * scaling);
}

export function getBlockBreakTimeSeconds(
  block: BlockType,
  heldItem: ItemId | null,
  pickaxeTier: ToolTier,
  axeTier: ToolTier,
  hasShears: boolean,
  hasteTier: number,
): number {
  const hasteMult = hasteTier === 2 ? 1.4 : hasteTier === 1 ? 1.2 : 1.0;
  let base = 1.0;
  let speed = 1.0;

  if (block === BlockType.WOOL) {
    base = 0.75;
    if (heldItem === 'shears' || hasShears) speed = 4.5;
  } else if (block === BlockType.BED_FOOT || block === BlockType.BED_HEAD) {
    base = 0.65;
    if (heldItem === 'axe' && axeTier > 0) speed = 1.4 + axeTier * 0.3;
  } else if (block === BlockType.OAK_PLANKS) {
    base = 2.0;
    if (heldItem === 'axe' && axeTier > 0) speed = 2.0 + axeTier * 0.9;
  } else if (block === BlockType.TERRACOTTA || block === BlockType.END_STONE) {
    base = block === BlockType.END_STONE ? 3.4 : 1.8;
    if (heldItem === 'pickaxe' && pickaxeTier > 0) speed = 2.2 + pickaxeTier * 1.1;
  } else if (block === BlockType.GLASS || block === BlockType.LADDER) {
    base = 0.45;
  } else if (block === BlockType.OBSIDIAN) {
    base = 24.0;
    if (heldItem === 'pickaxe' && pickaxeTier >= 4) speed = 5.5;
    else if (heldItem === 'pickaxe' && pickaxeTier > 0) speed = 1.6 + pickaxeTier * 0.4;
  }
  return Math.max(0.12, base / (speed * hasteMult));
}

export function getArmorDamageMultiplier(
  armorTier: ArmorTier,
  protectionTier: number,
  armorDurability?: number,
): number {
  const isBroken = armorDurability !== undefined && armorDurability <= 0;
  const baseReduction = isBroken
    ? 0
    : armorTier === 'diamond'
      ? 0.58
      : armorTier === 'iron'
        ? 0.44
        : armorTier === 'chainmail'
          ? 0.34
          : 0.2;
  const protBonus = protectionTier * 0.05;
  return Math.max(0.2, 1 - (baseReduction + protBonus));
}

export const QUICK_TEAM_CALLOUTS: readonly {
  id: string;
  label: string;
  text: string;
}[] = [
  { id: 'inc', label: 'INC!', text: 'INC! Enemy rushing our bed!' },
  { id: 'defend', label: 'DEFEND', text: 'Defend the bed! Need wool/wood layers!' },
  { id: 'mid', label: 'RUSH MID', text: 'Bridging to Mid for Emeralds!' },
  { id: 'split', label: 'NEED GEN', text: 'Can someone split Iron/Gold at the forge?' },
];

export function sanitizeTeamChatMessage(input: {
  id?: string;
  roomCode?: string;
  team?: TeamColor;
  channel?: ChatChannel;
  sender?: string;
  text?: string;
  timestamp?: number;
}): TeamChatMessage | null {
  let rawText = String(input.text ?? '').trim();
  if (!rawText) return null;

  let channel: ChatChannel = input.channel === 'shout' ? 'shout' : 'team';
  if (rawText.toLowerCase() === '/shout' || rawText.toLowerCase().startsWith('/shout ')) {
    channel = 'shout';
    rawText = rawText.slice(6).trim();
  } else if (rawText.startsWith('!')) {
    channel = 'shout';
    rawText = rawText.slice(1).trim();
  }

  if (!rawText) return null;

  const validTeams: TeamColor[] = [
    'red',
    'blue',
    'green',
    'yellow',
    'aqua',
    'white',
    'pink',
    'gray',
  ];
  const team: TeamColor =
    input.team && validTeams.includes(input.team) ? input.team : 'red';
  const sender =
    String(input.sender ?? 'Player')
      .replace(/[\r\n\t]/g, '')
      .trim()
      .slice(0, 18) || 'Player';
  const roomCode =
    String(input.roomCode ?? 'GLOBAL')
      .trim()
      .toUpperCase()
      .slice(0, 16) || 'GLOBAL';
  const timestamp =
    typeof input.timestamp === 'number' && Number.isFinite(input.timestamp)
      ? input.timestamp
      : Date.now();
  const id =
    String(input.id ?? '').trim() ||
    `msg_${timestamp}_${Math.random().toString(36).slice(2, 8)}`;

  return {
    id,
    roomCode,
    team,
    channel,
    sender,
    text: rawText.slice(0, 140),
    timestamp,
  };
}

export function appendTeamChatMessageIdempotent(
  existing: TeamChatMessage[],
  incoming: TeamChatMessage,
  maxMessages = 50,
): TeamChatMessage[] {
  if (existing.some((m) => m.id === incoming.id)) {
    return existing;
  }
  const next = [...existing, incoming];
  if (next.length > maxMessages) {
    return next.slice(next.length - maxMessages);
  }
  return next;
}

export function filterVisibleChatMessages(
  messages: TeamChatMessage[],
  viewerTeam: TeamColor,
): TeamChatMessage[] {
  return messages.filter(
    (m) => m.channel === 'shout' || m.team === viewerTeam,
  );
}

export interface SpectatorTarget {
  id: string;
  name: string;
  team: TeamColor;
  teamHex: string;
  role?: string;
  hp: number;
  maxHp: number;
  kills: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  alive: boolean;
}

/**
 * Pure helper to cycle through active spectator targets in forward (+1) or backward (-1) order.
 * Prioritizes currently alive players/bots, falling back to any non-empty target list.
 */
export function cycleSpectatorTarget(
  targets: SpectatorTarget[],
  currentId: string | null,
  direction: 1 | -1 = 1,
): SpectatorTarget | null {
  if (targets.length === 0) return null;
  const aliveTargets = targets.filter((t) => t.alive);
  const pool = aliveTargets.length > 0 ? aliveTargets : targets;

  const currentIdx = currentId
    ? pool.findIndex((t) => t.id === currentId)
    : -1;
  if (currentIdx === -1) {
    return direction >= 0 ? pool[0] : pool[pool.length - 1];
  }
  const nextIdx = (currentIdx + direction + pool.length) % pool.length;
  return pool[nextIdx] ?? pool[0];
}

export interface FloatingDamageHudItem {
  id: number;
  screenX: number;
  screenY: number;
  text: string;
  colorHex: string;
  isCrit: boolean;
  opacity: number;
  scale: number;
}

export interface DamageIndicatorTarget {
  name: string;
  team: TeamColor;
  teamHex: string;
  hp: number;
  maxHp: number;
  lastDamage: number;
}

export function formatFloatingDamageText(
  damage: number,
  isCrit = false,
): { text: string; colorHex: string; scale: number } {
  const rounded = Math.max(0.5, Math.round(damage * 10) / 10);
  const numStr = Number.isInteger(rounded) ? `${rounded}.0` : `${rounded}`;
  if (isCrit) {
    return {
      text: `★ -${numStr} ❤`,
      colorHex: '#FFFF55',
      scale: 1.22,
    };
  }
  return {
    text: `-${numStr} ❤`,
    colorHex: '#FF5555',
    scale: 1.0,
  };
}

export type KillFeedRelation = 'teammate' | 'opponent' | 'neutral';

export interface KillFeedEntry {
  id: number;
  killerName: string | null;
  killerTeam: TeamColor | null;
  killerRelation: KillFeedRelation;
  killerColorHex: string;
  victimName: string;
  victimTeam: TeamColor;
  victimRelation: KillFeedRelation;
  victimColorHex: string;
  actionText: string;
  weaponLabel: string;
  isFinalKill: boolean;
  isBedDestruction: boolean;
  text: string;
}

/**
 * Formats a 1.8.9-style Kill Feed entry with custom color-coding for teammates (#55FF55) vs opponents (#FF5555).
 */
export function createKillFeedEntry(params: {
  id: number;
  killerName: string | null;
  killerTeam: TeamColor | null;
  victimName: string;
  victimTeam: TeamColor;
  viewerTeam: TeamColor;
  weaponLabel?: string;
  viaVoid?: boolean;
  isFinalKill?: boolean;
  isBedDestruction?: boolean;
}): KillFeedEntry {
  const killerRelation: KillFeedRelation =
    params.killerTeam === null
      ? 'neutral'
      : params.killerTeam === params.viewerTeam
        ? 'teammate'
        : 'opponent';
  const victimRelation: KillFeedRelation =
    params.victimTeam === params.viewerTeam ? 'teammate' : 'opponent';

  const killerColorHex =
    killerRelation === 'teammate'
      ? '#55FF55'
      : killerRelation === 'opponent'
        ? '#FF5555'
        : '#AAAAAA';
  const victimColorHex =
    victimRelation === 'teammate' ? '#55FF55' : '#FF5555';

  const isFinalKill = Boolean(params.isFinalKill);
  const isBedDestruction = Boolean(params.isBedDestruction);

  let actionText = 'slain by';
  if (isBedDestruction) {
    actionText = 'destroyed';
  } else if (params.viaVoid) {
    actionText = params.killerName ? 'knocked into the void by' : 'fell into the void';
  } else if (params.weaponLabel === 'FIREBALL' || params.weaponLabel === 'TNT') {
    actionText = 'blown up by';
  } else if (params.weaponLabel === 'BOW') {
    actionText = 'shot by';
  }

  const weaponLabel = params.weaponLabel ?? (params.viaVoid ? 'VOID' : 'SWORD');
  const finalSuffix = isFinalKill ? ' FINAL KILL!' : '';
  const summaryText = isBedDestruction
    ? `BED DESTRUCTION > ${params.killerName ?? 'Enemy'} destroyed ${params.victimName}!`
    : params.killerName
      ? `${params.victimName} was ${actionText} ${params.killerName}${finalSuffix}`
      : `${params.victimName} ${actionText}${finalSuffix}`;

  return {
    id: params.id,
    killerName: params.killerName,
    killerTeam: params.killerTeam,
    killerRelation,
    killerColorHex,
    victimName: params.victimName,
    victimTeam: params.victimTeam,
    victimRelation,
    victimColorHex,
    actionText,
    weaponLabel,
    isFinalKill,
    isBedDestruction,
    text: summaryText,
  };
}

/**
 * Computes the 0..1 intensity of the 1.8.9 void fall desaturation & purple tint post-processing effect.
 */
export function computeVoidPostProcessIntensity(
  y: number,
  voidEffectTimer = 0,
): number {
  let heightFactor = 0;
  if (y < 9.5) {
    heightFactor = Math.min(1, Math.max(0, (9.5 - y) / 10.5));
  }
  const timerFactor = Math.min(1, Math.max(0, voidEffectTimer / 0.85));
  return Math.round(Math.max(heightFactor, timerFactor) * 1000) / 1000;
}

/**
 * Spatial 3D distance attenuation for Minecraft block place/break/combat audio.
 * Returns 1.0 up close (<= 2.5 blocks), smoothly rolls off quadratically, and returns 0.0 beyond maxDistance.
 */
export function computeSpatialVolume(
  distance: number,
  maxDistance = 18,
): number {
  if (!Number.isFinite(distance) || distance <= 2.5) return 1.0;
  if (distance >= maxDistance) return 0;
  const linear = 1 - (distance - 2.5) / Math.max(1, maxDistance - 2.5);
  return Math.round(linear * linear * 1000) / 1000;
}

/**
 * Resolves an individual bot's skill tier ('easy' = Noob, 'normal' = Casual, 'sweat' = Sweat).
 * When difficulty === 'random', produces a realistic Hypixel-style lobby mix of Noob, Casual, and Sweat players.
 */
export function resolveBotSkillForDifficulty(
  difficulty: BotDifficulty,
  botIndex: number,
): BotSkillTier {
  if (difficulty !== 'random') return difficulty;
  // Balanced realistic lobby mix: ~30% Noobs, ~40% Casuals, ~30% Sweats
  const pattern: BotSkillTier[] = [
    'easy',
    'normal',
    'sweat',
    'normal',
    'easy',
    'sweat',
    'normal',
    'sweat',
    'easy',
    'normal',
  ];
  const idx = ((Math.floor(botIndex) % pattern.length) + pattern.length) % pattern.length;
  return pattern[idx];
}

/**
 * Prevents bots from accidentally sky-bridging upward while jumping and dying to lethal fall damage.
 * Returns null if the bot is airborne above the safe bridge deck envelope, otherwise clamps bridge Y to deck level.
 */
export function computeSafeBotBridgeY(
  botY: number,
  isAirborne: boolean,
  deckY = 12,
): number | null {
  if (isAirborne && botY > deckY + 1.55) {
    return null;
  }
  const rawSupport = Math.floor(botY - 0.05);
  return Math.max(deckY - 1, Math.min(deckY + 1, rawSupport));
}

export function createEmptyChestStorage(slotCount = 27): ChestStorageState {
  return {
    bag: { iron: 0, gold: 0, diamond: 0, emerald: 0 },
    slots: Array.from({ length: slotCount }, () => ({ itemId: null, count: 0 })),
  };
}

/**
 * Deposits up to `amount` of a currency (gold, iron, diamond, emerald) from player bag into a Team/Ender Chest.
 * Returns the exact amount transferred.
 */
export function transferCurrencyToChest(
  playerBag: CurrencyBag,
  chest: ChestStorageState,
  currency: CurrencyType,
  amount: number,
): number {
  const available = Math.floor(Math.max(0, playerBag[currency]));
  const move = Math.min(available, Math.max(0, Math.floor(amount)));
  if (move <= 0) return 0;
  playerBag[currency] = Math.max(0, playerBag[currency] - move);
  chest.bag[currency] += move;
  return move;
}

/**
 * Withdraws up to `amount` of a currency (gold, iron, diamond, emerald) from a Team/Ender Chest into player bag.
 * Returns the exact amount transferred.
 */
export function transferCurrencyFromChest(
  playerBag: CurrencyBag,
  chest: ChestStorageState,
  currency: CurrencyType,
  amount: number,
): number {
  const available = Math.floor(Math.max(0, chest.bag[currency]));
  const move = Math.min(available, Math.max(0, Math.floor(amount)));
  if (move <= 0) return 0;
  chest.bag[currency] = Math.max(0, chest.bag[currency] - move);
  playerBag[currency] += move;
  return move;
}

/**
 * Transfers an entire item slot between player inventory and chest storage, stacking cleanly when possible.
 * Prevents storing permanent starter wood swords or tiered tools.
 */
export function transferSlotBetweenStorage(
  source: InventorySlot[],
  sourceIdx: number,
  dest: InventorySlot[],
  preventTools = false,
): boolean {
  const slot = source[sourceIdx];
  if (!slot || !slot.itemId || slot.count <= 0) return false;
  if (
    preventTools &&
    (slot.itemId === 'wood_sword' ||
      slot.itemId === 'pickaxe' ||
      slot.itemId === 'axe' ||
      slot.itemId === 'shears')
  ) {
    return false;
  }
  const clonedDest = dest.map((s) => ({ ...s }));
  const ok = addItemToInventory(clonedDest, slot.itemId, slot.count);
  if (!ok) return false;
  dest.splice(0, dest.length, ...clonedDest);
  source[sourceIdx] = { itemId: null, count: 0 };
  return true;
}

/**
 * Formats live Diamond / Emerald generator countdown text shown above generators.
 */
export function formatGeneratorCountdown(secondsRemaining: number): string {
  const secs = Math.max(1, Math.ceil(secondsRemaining));
  return `Spawns in ${secs}s`;
}

/**
 * Computes subtle Minecraft PvP client motion blur intensity (0..1) from camera turn rate & sprint speed.
 */
export function computeMotionBlurIntensity(
  enabled: boolean,
  strengthPct: number,
  turnRateRadPerSec: number,
  horizSpeed: number,
): number {
  if (!enabled || strengthPct <= 0) return 0;
  const strength = Math.max(0, Math.min(1, strengthPct / 100));
  const turnFactor = Math.min(1, Math.abs(turnRateRadPerSec) / 9.5);
  const speedFactor = Math.min(0.45, Math.max(0, (horizSpeed - 4.2) / 6.0) * 0.45);
  const raw = Math.min(1, turnFactor * 0.85 + speedFactor) * strength;
  return Math.round(raw * 1000) / 1000;
}




