// Deterministic ?shot= staging scenes for make.fun screenshots (cover, bridge, bed, win)
import { BLOCK, MID_Y } from './world.js';

function buildShowcaseBridge(world) {
  // Dramatic rising red-wool sky staircase from Red Castle (z=13) across Y=14 up to inverted Blue Citadel (z=-17)
  for (let i = 0; i < 26; i++) {
    const z = 13 - i;
    const y = 4 + Math.min(22, Math.floor(i * 0.90));
    world.setBlock(0, y, z, BLOCK.WOOL_RED, false);
    if (i % 2 === 0) world.setBlock(1, y, z, BLOCK.WOOL_RED, false);
  }
  for (let z = -13; z >= -18; z--) {
    world.setBlock(0, 27, z, BLOCK.WOOL_RED, false);
  }
  for (let i = 0; i < 6; i++) {
    world.setBlock(-4, 26 - i, -15 + i, BLOCK.WOOL_BLUE, false);
  }
}

export function applyShot(shotName, ctx) {
  const { world, player, bots, hud, camera, setMode, burst, spawnDamageNumber } = ctx;

  if (shotName === 'cover') {
    buildShowcaseBridge(world);
    setMode('title');
    player.handGroup.visible = false;
    // Wide sunlit angle showcasing Red Castle below, inverted Blue Citadel above, arched Diamond Temples & sky bridge
    camera.position.set(40, 16.0, 38);
    camera.rotation.order = 'YXZ';
    camera.lookAt(-9, MID_Y - 0.5, 4);
    return true;
  }

  if (shotName === 'bridge') {
    buildShowcaseBridge(world);
    world.setBlock(2, 10, 7, BLOCK.WOOL_RED, false);
    world.setBlock(2, 10, 6, BLOCK.WOOL_RED, false);
    setMode('playing');
    player.handGroup.visible = true;
    player.selectedSlot = 1; // Holding textured Red Wool block
    player.bag = { iron: 18, gold: 5, diamond: 2 };
    player.kills = 1;
    player.pos.set(2.5, 11.88, 7.2);
    player.gravDir = -1;
    player.roll = 0;
    player.yaw = 0.20;
    player.pitch = 0.26;
    player.syncCamera(1);
    hud.clearKillFeed();
    hud.pushKillFeed('You slain CobaltBreaker', 'red', 99);
    hud.showToast('CROSS Y=14 GRAVITY FLIP LINE TO INVERT ONTO BLUE BASE!', '#22d3ee', 99);
    hud.update(0, player, world, bots, 47);
    return true;
  }

  if (shotName === 'bed') {
    buildShowcaseBridge(world);
    setMode('playing');
    player.handGroup.visible = true;
    player.swordTier = 2;
    player.swordDmg = 6.5;
    player.slots[0].name = 'IRON SWORD';
    player.slots[0].color = '#e2e8f0';
    player.armorTier = 1;
    player.armorDurability = 76;
    player.selectedSlot = 0; // Holding stepped 3D pixel Iron Sword
    player.bag = { iron: 24, gold: 9, diamond: 4 };
    player.kills = 2;
    // Standing upside-down on Blue Citadel plaza facing the Blue Bed, AzureDefender warrior & medieval Forge Keep!
    player.pos.set(-2.4, 27.12, -17.6);
    player.gravDir = 1;
    player.roll = Math.PI;
    player.yaw = -0.44;
    player.pitch = 0.10;
    player.mining = { key: '0,27,-22', x: 0, y: 27, z: -22, progress: 0.42, total: 0.55 };
    player.syncCamera(1);

    // Pose AzureDefender mid-stride facing the player right beside the Blue Bed so pixel face, armor & voxel sword shine!
    const def = bots.bots.find((b) => b.name === 'AzureDefender');
    if (def) {
      def.pos.set(1.9, 27.12, -21.0);
      def.gravDir = 1;
      def.roll = Math.PI;
      def.hp = 12;
      def.rig.tag.redraw(['[B] AzureDefender', '12 ♥']);
      def.rig.root.position.copy(def.pos);
      def.rig.body.rotation.z = Math.PI;
      // Rotate to face player at (-2.4, -17.6): face is on -Z side of bot!
      def.rig.root.rotation.y = Math.atan2(-(player.pos.x - def.pos.x), -(player.pos.z - def.pos.z));
      def.rig.legL.rotation.x = 0.35;
      def.rig.legR.rotation.x = -0.35;
      def.rig.armR.rotation.x = -0.75;
      def.rig.tag.sprite.position.y = -1.45;
    }

    const brk = bots.bots.find((b) => b.name === 'CobaltBreaker');
    if (brk) {
      brk.pos.set(-2.8, 27.12, -24.5);
      brk.gravDir = 1;
      brk.roll = Math.PI;
      brk.rig.root.position.copy(brk.pos);
      brk.rig.body.rotation.z = Math.PI;
      brk.rig.root.rotation.y = Math.atan2(-(player.pos.x - brk.pos.x), -(player.pos.z - brk.pos.z));
      brk.rig.legL.rotation.x = -0.3;
      brk.rig.legR.rotation.x = 0.3;
      brk.rig.tag.sprite.position.y = -1.45;
    }

    burst(0.5, 27.4, -21.5, 0x3b82f6, 26);
    spawnDamageNumber?.(2.6, 26.2, -20.5, 8.1, true);
    hud.clearKillFeed();
    hud.pushKillFeed('You slain CobaltBreaker', 'red', 99);
    hud.pushKillFeed('CrimsonGuard defended Red Bed', 'gold', 99);
    hud.showToast('▲ GRAVITY INVERTED! SHATTERING BLUE BED!', '#22d3ee', 99);
    hud.update(0, player, world, bots, 86);
    return true;
  }

  if (shotName === 'win') {
    buildShowcaseBridge(world);
    world.destroyBed('blue');
    for (const b of bots.bots) {
      if (b.team === 'blue') {
        b.alive = false;
        b.eliminated = true;
        b.rig.root.visible = false;
      }
    }
    player.handGroup.visible = false;
    player.kills = 4;
    player.bedsBroken = 1;
    camera.position.set(24, 19, -5);
    camera.rotation.order = 'YXZ';
    camera.lookAt(0, 23, -20);
    burst(0.5, 26.8, -21.5, 0xfacc15, 34);
    hud.showEndModal(
      true,
      'You flipped gravity, shattered the inverted Blue Bed, and eliminated Blue Team!',
      player,
      114,
      false,
    );
    return true;
  }

  return false;
}
