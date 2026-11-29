// Deterministic ?shot= staging scenes for make.fun screenshots (cover, bridge, bed, win)
import { BLOCK, MID_Y } from './world.js';

function buildShowcaseBridge(world) {
  // Dramatic rising red-wool sky staircase from Red Base across the glowing Y=14 Gravity Mid-Line to inverted Blue Base!
  for (let i = 0; i < 24; i++) {
    const z = 12 - i;
    const y = 4 + Math.min(22, Math.floor(i * 0.95));
    world.setBlock(0, y, z, BLOCK.WOOL_RED, false);
    if (i % 2 === 0) {
      world.setBlock(1, y, z, BLOCK.WOOL_RED, false);
    }
  }
  // Connect top of bridge cleanly up into Blue's inverted landing lip
  for (let z = -12; z >= -16; z--) {
    world.setBlock(0, 27, z, BLOCK.WOOL_RED, false);
  }
  // Add a few blue counter-bridge blocks descending from Blue Base
  for (let i = 0; i < 6; i++) {
    world.setBlock(-4, 26 - i, -14 + i, BLOCK.WOOL_BLUE, false);
  }
}

export function applyShot(shotName, ctx) {
  const { world, player, bots, hud, camera, setMode, burst } = ctx;

  if (shotName === 'cover') {
    buildShowcaseBridge(world);
    setMode('title');
    player.handGroup.visible = false;
    // Frame all 4 islands + rising red sky-bridge cleanly to the right of the left title card
    camera.position.set(36, 15.5, 34);
    camera.rotation.order = 'YXZ';
    camera.lookAt(-9, MID_Y - 0.5, 4);
    return true;
  }

  if (shotName === 'bridge') {
    buildShowcaseBridge(world);
    // Add a side platform at (2, 10, 6) so the player stands clearly overlooking the rising staircase & Y=14 Gravity Flip Line!
    world.setBlock(2, 10, 6, BLOCK.WOOL_RED, false);
    world.setBlock(2, 10, 5, BLOCK.WOOL_RED, false);
    setMode('playing');
    player.handGroup.visible = true;
    player.selectedSlot = 1; // Holding Red Wool block
    player.bag = { iron: 18, gold: 5, diamond: 2 };
    player.kills = 1;
    player.pos.set(2.5, 11.88, 6.2);
    player.gravDir = -1;
    player.roll = 0;
    player.yaw = 0.20;
    player.pitch = 0.28; // Clear unobstructed view of the red sky staircase crossing Y=14 up to the inverted Blue Base!
    player.syncCamera(1);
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
    player.selectedSlot = 0;
    player.bag = { iron: 24, gold: 9, diamond: 4 };
    player.kills = 2;
    // Standing UPSIDE-DOWN on Blue Base ceiling-deck facing the Blue Bed (away from the shop sprite)
    player.pos.set(-2.3, 27.12, -16.8);
    player.gravDir = 1;
    player.roll = Math.PI;
    player.yaw = -0.46;
    player.pitch = 0.10;
    player.mining = { key: '0,27,-21', x: 0, y: 27, z: -21, progress: 0.42, total: 0.55 };
    player.syncCamera(1);

    // Position Blue Defender right beside the bed for intense combat framing
    const def = bots.bots.find((b) => b.name === 'AzureDefender');
    if (def) {
      def.pos.set(1.8, 27.12, -21.2);
      def.gravDir = 1;
      def.roll = Math.PI;
      def.rig.root.position.copy(def.pos);
      def.rig.body.rotation.z = Math.PI;
      def.rig.root.rotation.y = 0.55;
      def.rig.tag.sprite.position.y = -1.45;
    }

    burst(0.5, 27.4, -20.5, 0x3b82f6, 24);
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
    // Bright triumphant wide angle showing the victorious red sky-bridge & shattered inverted Blue Citadel
    camera.position.set(22, 19, -4);
    camera.rotation.order = 'YXZ';
    camera.lookAt(0, 23, -18);
    burst(0.5, 26.8, -20.5, 0xfacc15, 32);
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
