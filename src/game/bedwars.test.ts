import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendTeamChatMessageIdempotent,
  applyDeathToolDegrade,
  ARMOR_MAX_DURABILITY,
  calculateEloDelta,
  computeMotionBlurIntensity,
  computeSafeBotBridgeY,
  computeSpatialVolume,
  computeVoidPostProcessIntensity,
  createEmptyChestStorage,
  createKillFeedEntry,
  cycleSpectatorTarget,
  degradeArmorDurability,
  filterVisibleChatMessages,
  formatFloatingDamageText,
  formatGeneratorCountdown,
  getArmorDamageMultiplier,
  getBlockBreakTimeSeconds,
  getForgeIntervals,
  getNextTimelineEvent,
  getRankTier,
  purchaseShopItem,
  purchaseTeamUpgrade,
  PlayerPurchaseState,
  QUICK_TEAM_CALLOUTS,
  resolveBotSkillForDifficulty,
  sanitizeTeamChatMessage,
  SpectatorTarget,
  transferCurrencyFromChest,
  transferCurrencyToChest,
  transferSlotBetweenStorage,
} from './bedwars';
import { BlockType, InventorySlot, TeamUpgradesState } from './types';

function emptyInventory(): InventorySlot[] {
  return Array.from({ length: 9 }, () => ({ itemId: null, count: 0 }));
}

test('shop purchases deduct currency and upgrade sword/armor/tools properly', () => {
  const state: PlayerPurchaseState = {
    bag: { iron: 60, gold: 10, diamond: 0, emerald: 4 },
    inventory: emptyInventory(),
    armorTier: 'leather',
    pickaxeTier: 0,
    axeTier: 0,
    hasShears: false,
  };
  state.inventory[0] = { itemId: 'wood_sword', count: 1 };

  // Buy stone sword (replaces wood sword)
  const r1 = purchaseShopItem(state, 'stone_sword');
  assert.equal(r1.ok, true);
  assert.equal(state.bag.iron, 50);
  assert.equal(state.inventory[0].itemId, 'stone_sword');

  // Buy wool (4 iron -> 16 wool)
  const r2 = purchaseShopItem(state, 'wool');
  assert.equal(r2.ok, true);
  assert.equal(state.bag.iron, 46);
  assert.equal(state.inventory[1].itemId, 'wool');
  assert.equal(state.inventory[1].count, 16);

  // Buy chainmail armor (40 iron)
  const r3 = purchaseShopItem(state, 'chainmail_armor');
  assert.equal(r3.ok, true);
  assert.equal(state.armorTier, 'chainmail');
  assert.equal(state.bag.iron, 6);

  // Cannot downgrade or rebuy same armor
  const r4 = purchaseShopItem(state, 'chainmail_armor');
  assert.equal(r4.ok, false);

  // Pickaxe tiered upgrade: 0 -> 1 (10 iron) should fail with 6 iron
  const r5 = purchaseShopItem(state, 'pickaxe');
  assert.equal(r5.ok, false);

  state.bag.iron = 20;
  assert.equal(purchaseShopItem(state, 'pickaxe').ok, true);
  assert.equal(state.pickaxeTier, 1);
  assert.equal(purchaseShopItem(state, 'pickaxe').ok, true);
  assert.equal(state.pickaxeTier, 2);
});

test('tool degradation reduces tier by 1 down to tier 1 minimum', () => {
  assert.equal(applyDeathToolDegrade(0), 0);
  assert.equal(applyDeathToolDegrade(1), 1);
  assert.equal(applyDeathToolDegrade(2), 1);
  assert.equal(applyDeathToolDegrade(4), 3);
});

test('team upgrades and trap queue enforce diamond costs and max tiers', () => {
  const bag = { iron: 0, gold: 0, diamond: 10, emerald: 0 };
  const upgrades: TeamUpgradesState = {
    sharpness: 0,
    protection: 0,
    haste: 0,
    forge: 0,
    healPool: 0,
    traps: [],
  };

  assert.equal(purchaseTeamUpgrade(bag, upgrades, 'sharpness').ok, true);
  assert.equal(upgrades.sharpness, 1);
  assert.equal(bag.diamond, 6);
  // Sharpness max tier = 1
  assert.equal(purchaseTeamUpgrade(bag, upgrades, 'sharpness').ok, false);

  // Trap queue costs 1, 2, 3
  assert.equal(purchaseTeamUpgrade(bag, upgrades, 'trap_blindness').ok, true);
  assert.equal(bag.diamond, 5);
  assert.equal(purchaseTeamUpgrade(bag, upgrades, 'trap_alarm').ok, true);
  assert.equal(bag.diamond, 3);
  assert.equal(purchaseTeamUpgrade(bag, upgrades, 'trap_counter').ok, true);
  assert.equal(bag.diamond, 0);
  // Queue max 3
  bag.diamond = 5;
  assert.equal(purchaseTeamUpgrade(bag, upgrades, 'trap_blindness').ok, false);
});

test('timeline events, forge intervals, block break times, and ELO math', () => {
  const t0 = getNextTimelineEvent(10);
  assert.equal(t0.event.id, 'diamond_2');
  assert.equal(t0.diamondTier, 1);
  assert.equal(t0.bedsAutoDestroyed, false);

  const t1900 = getNextTimelineEvent(1900);
  assert.equal(t1900.diamondTier, 3);
  assert.equal(t1900.emeraldTier, 3);
  assert.equal(t1900.bedsAutoDestroyed, true);
  assert.equal(t1900.suddenDeath, false);

  const t2500 = getNextTimelineEvent(2500);
  assert.equal(t2500.suddenDeath, true);

  const forge0 = getForgeIntervals(0, 'normal');
  const forge4 = getForgeIntervals(4, 'rush');
  assert.ok(forge4.ironInterval < forge0.ironInterval);
  assert.ok(forge4.emeraldInterval !== null);

  const woolHand = getBlockBreakTimeSeconds(BlockType.WOOL, null, 0, 0, false, 0);
  const woolShears = getBlockBreakTimeSeconds(BlockType.WOOL, 'shears', 0, 0, true, 0);
  assert.ok(woolShears < woolHand);

  assert.equal(getRankTier(1000), 'Bronze');
  assert.equal(getRankTier(1500), 'Gold');
  assert.equal(getRankTier(2300), 'Bedwars Master');

  const eloGain = calculateEloDelta({
    victory: true,
    bedsBroken: 2,
    finalKills: 3,
    kills: 4,
    currentElo: 1200,
  });
  assert.ok(eloGain > 40);
});

test('team chat sanitizes messages, supports /shout prefix, deduplicates idempotently, and filters by team', () => {
  assert.ok(QUICK_TEAM_CALLOUTS.length >= 4);

  // Empty or whitespace messages are rejected
  assert.equal(sanitizeTeamChatMessage({ text: '   ' }), null);
  assert.equal(sanitizeTeamChatMessage({ text: '/shout   ' }), null);

  // Normal team message
  const msgRed = sanitizeTeamChatMessage({
    id: 'msg_1',
    roomCode: 'abc12',
    team: 'red',
    channel: 'team',
    sender: 'StevePvP',
    text: 'Defend our bed with End Stone!',
    timestamp: 1000,
  });
  assert.ok(msgRed !== null);
  assert.equal(msgRed.roomCode, 'ABC12');
  assert.equal(msgRed.channel, 'team');
  assert.equal(msgRed.team, 'red');
  assert.equal(msgRed.text, 'Defend our bed with End Stone!');

  // /shout prefix upgrades channel to 'shout'
  const msgBlueTeam = sanitizeTeamChatMessage({
    id: 'msg_2',
    roomCode: 'ABC12',
    team: 'blue',
    channel: 'team',
    sender: 'BlueTeammate',
    text: 'I have 8 Emeralds',
    timestamp: 2000,
  })!;
  const msgBlueShout = sanitizeTeamChatMessage({
    id: 'msg_3',
    roomCode: 'ABC12',
    team: 'blue',
    channel: 'team',
    sender: 'BlueRusher',
    text: '/shout GG WP everyone!',
    timestamp: 3000,
  })!;
  assert.equal(msgBlueShout.channel, 'shout');
  assert.equal(msgBlueShout.text, 'GG WP everyone!');

  // Idempotent append prevents duplicate IDs (e.g. optimistic local + Socket.io broadcast)
  let log = appendTeamChatMessageIdempotent([], msgRed);
  log = appendTeamChatMessageIdempotent(log, msgRed);
  assert.equal(log.length, 1);

  log = appendTeamChatMessageIdempotent(log, msgBlueTeam);
  log = appendTeamChatMessageIdempotent(log, msgBlueShout);
  assert.equal(log.length, 3);

  // Red team viewer only sees Red team chat + Shout messages (never Blue private team chat)
  const redVisible = filterVisibleChatMessages(log, 'red');
  assert.equal(redVisible.length, 2);
  assert.deepEqual(
    redVisible.map((m) => m.id),
    ['msg_1', 'msg_3'],
  );
});

test('cycleSpectatorTarget cycles forward and backward across active players and skips eliminated ones', () => {
  const targets: SpectatorTarget[] = [
    { id: 'bot_1', name: 'BlueSweat', team: 'blue', teamHex: '#5555FF', role: 'Mid-Rusher', hp: 20, maxHp: 20, kills: 2, x: 10, y: 12, z: -20, yaw: 0, pitch: 0, alive: true },
    { id: 'bot_2', name: 'DeadGreen', team: 'green', teamHex: '#55FF55', role: 'Defender', hp: 0, maxHp: 20, kills: 0, x: 0, y: -30, z: 0, yaw: 0, pitch: 0, alive: false },
    { id: 'bot_3', name: 'YellowBridger', team: 'yellow', teamHex: '#FFFF55', role: 'Builder', hp: 16, maxHp: 20, kills: 1, x: -15, y: 14, z: 18, yaw: 1.2, pitch: -0.2, alive: true },
    { id: 'bot_4', name: 'AquaBreaker', team: 'aqua', teamHex: '#55FFFF', role: 'Bed-Breaker', hp: 20, maxHp: 20, kills: 3, x: 5, y: 12, z: 30, yaw: -0.5, pitch: 0, alive: true },
  ];

  // From null (free flight), cycling +1 picks the first alive target (bot_1)
  const first = cycleSpectatorTarget(targets, null, 1);
  assert.equal(first?.id, 'bot_1');

  // Cycling +1 from bot_1 skips dead bot_2 and selects bot_3
  const second = cycleSpectatorTarget(targets, 'bot_1', 1);
  assert.equal(second?.id, 'bot_3');

  // Cycling +1 from bot_3 selects bot_4, then wraps around to bot_1
  const third = cycleSpectatorTarget(targets, 'bot_3', 1);
  assert.equal(third?.id, 'bot_4');
  const wrappedForward = cycleSpectatorTarget(targets, 'bot_4', 1);
  assert.equal(wrappedForward?.id, 'bot_1');

  // Cycling -1 from bot_1 wraps around backward to bot_4
  const wrappedBackward = cycleSpectatorTarget(targets, 'bot_1', -1);
  assert.equal(wrappedBackward?.id, 'bot_4');
});

test('armor durability degrades on combat hits and breaks armor pieces when reaching zero', () => {
  const armorState = {
    armorTier: 'iron' as const,
    armorDurability: 20,
    armorMaxDurability: ARMOR_MAX_DURABILITY.iron,
  };

  // Hit for 4 damage reduces durability by round(4 * 2.4) = 10 -> 10 remaining
  const step1 = degradeArmorDurability(armorState, 4);
  assert.equal(step1.broke, false);
  assert.equal(armorState.armorTier, 'iron');
  assert.equal(armorState.armorDurability, 10);

  // Another heavy hit (6 damage -> 14 wear) drops durability to 0 and breaks Iron Armor!
  const step2 = degradeArmorDurability(armorState, 6);
  assert.equal(step2.broke, true);
  assert.equal(step2.previousTier, 'iron');
  assert.equal(armorState.armorTier, 'leather');
  assert.equal(armorState.armorDurability, 0);

  // Broken armor (durability 0) provides 0 base armor reduction compared to intact armor
  const intactMult = getArmorDamageMultiplier('iron', 0, 100);
  const brokenMult = getArmorDamageMultiplier('leather', 0, 0);
  assert.equal(intactMult, 0.56);
  assert.equal(brokenMult, 1.0);
});

test('createKillFeedEntry color-codes teammates (#55FF55) vs opponents (#FF5555) and formats 1.8.9 kill feed', () => {
  const allyKill = createKillFeedEntry({
    id: 1,
    killerName: 'You',
    killerTeam: 'red',
    victimName: 'BlueSweat',
    victimTeam: 'blue',
    viewerTeam: 'red',
    weaponLabel: 'SWORD',
    isFinalKill: true,
  });
  assert.equal(allyKill.killerRelation, 'teammate');
  assert.equal(allyKill.killerColorHex, '#55FF55');
  assert.equal(allyKill.victimRelation, 'opponent');
  assert.equal(allyKill.victimColorHex, '#FF5555');
  assert.equal(allyKill.isFinalKill, true);
  assert.ok(allyKill.text.includes('FINAL KILL!'));

  const enemyKill = createKillFeedEntry({
    id: 2,
    killerName: 'GreenRusher',
    killerTeam: 'green',
    victimName: 'You',
    victimTeam: 'red',
    viewerTeam: 'red',
    viaVoid: true,
  });
  assert.equal(enemyKill.killerRelation, 'opponent');
  assert.equal(enemyKill.killerColorHex, '#FF5555');
  assert.equal(enemyKill.victimRelation, 'teammate');
  assert.equal(enemyKill.victimColorHex, '#55FF55');
  assert.equal(enemyKill.actionText, 'knocked into the void by');
});

test('formatFloatingDamageText and computeVoidPostProcessIntensity follow 1.8.9 combat & void specifications', () => {
  const normal = formatFloatingDamageText(3.5, false);
  assert.equal(normal.text, '-3.5 ❤');
  assert.equal(normal.colorHex, '#FF5555');

  const crit = formatFloatingDamageText(6, true);
  assert.equal(crit.text, '★ -6.0 ❤');
  assert.equal(crit.colorHex, '#FFFF55');
  assert.ok(crit.scale > normal.scale);

  // Safe island height (y = 13) has 0 void post-processing intensity
  assert.equal(computeVoidPostProcessIntensity(13, 0), 0);
  // Falling into the void (y = 3 -> >0.5 intensity; y = -2 -> 1.0 max intensity)
  const midVoid = computeVoidPostProcessIntensity(3.0, 0);
  assert.ok(midVoid > 0.5 && midVoid < 1);
  assert.equal(computeVoidPostProcessIntensity(-2.0, 0), 1);
});

test('computeSpatialVolume attenuates distant block sounds cleanly to zero beyond max range', () => {
  assert.equal(computeSpatialVolume(0), 1);
  assert.equal(computeSpatialVolume(2.0), 1);
  const mid = computeSpatialVolume(10, 18);
  assert.ok(mid > 0.1 && mid < 0.5, `expected mid attenuation, got ${mid}`);
  assert.equal(computeSpatialVolume(18, 18), 0);
  assert.equal(computeSpatialVolume(45, 18), 0);
});

test('resolveBotSkillForDifficulty produces a varied Noob/Casual/Sweat mix when set to random', () => {
  assert.equal(resolveBotSkillForDifficulty('sweat', 0), 'sweat');
  assert.equal(resolveBotSkillForDifficulty('easy', 3), 'easy');

  const skills = new Set(
    Array.from({ length: 10 }, (_, i) => resolveBotSkillForDifficulty('random', i)),
  );
  assert.equal(skills.has('easy'), true);
  assert.equal(skills.has('normal'), true);
  assert.equal(skills.has('sweat'), true);
});

test('computeSafeBotBridgeY prevents sky-bridging upward while airborne and clamps to deck elevation', () => {
  // Grounded at y = 13 -> places flat bridge at y = 12
  assert.equal(computeSafeBotBridgeY(13.0, false, 12), 12);
  // Airborne high mid-jump at y = 14.2 -> blocked (null) so bot cannot staircase into the sky!
  assert.equal(computeSafeBotBridgeY(14.2, true, 12), null);
  // Even if grounded slightly high at y = 18 -> clamped to deckY + 1 (13)
  assert.equal(computeSafeBotBridgeY(18.0, false, 12), 13);
});

test('Team/Ender Chest safely stores and withdraws Gold, currencies, and items without losing resources', () => {
  const playerBag = { iron: 48, gold: 14, diamond: 4, emerald: 2 };
  const chest = createEmptyChestStorage(27);

  const depositedGold = transferCurrencyToChest(playerBag, chest, 'gold', 10);
  assert.equal(depositedGold, 10);
  assert.equal(playerBag.gold, 4);
  assert.equal(chest.bag.gold, 10);

  const withdrawnGold = transferCurrencyFromChest(playerBag, chest, 'gold', 6);
  assert.equal(withdrawnGold, 6);
  assert.equal(playerBag.gold, 10);
  assert.equal(chest.bag.gold, 4);

  const inv = emptyInventory();
  inv[0] = { itemId: 'wood_sword', count: 1 };
  inv[1] = { itemId: 'wool', count: 32 };
  // Starter wood sword cannot be deposited into chest
  assert.equal(transferSlotBetweenStorage(inv, 0, chest.slots, true), false);
  // Wool transfers cleanly to chest and back
  assert.equal(transferSlotBetweenStorage(inv, 1, chest.slots, true), true);
  assert.equal(inv[1].itemId, null);
  assert.equal(chest.slots[0].itemId, 'wool');
  assert.equal(chest.slots[0].count, 32);
  assert.equal(transferSlotBetweenStorage(chest.slots, 0, inv, false), true);
  assert.equal(inv[1].itemId, 'wool');
  assert.equal(inv[1].count, 32);
});

test('formatGeneratorCountdown and computeMotionBlurIntensity compute clean HUD & visual values', () => {
  assert.equal(formatGeneratorCountdown(24.2), 'Spawns in 25s');
  assert.equal(formatGeneratorCountdown(0.2), 'Spawns in 1s');

  assert.equal(computeMotionBlurIntensity(false, 80, 10, 6), 0);
  assert.equal(computeMotionBlurIntensity(true, 0, 10, 6), 0);
  const blur = computeMotionBlurIntensity(true, 60, 5.0, 5.6);
  assert.ok(blur > 0.15 && blur <= 0.65, `expected moderate blur, got ${blur}`);
});




