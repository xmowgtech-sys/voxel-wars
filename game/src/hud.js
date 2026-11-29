// HUD, Kill Feed, Armor Durability, Void FX, Shop modal, End screen & localStorage leaderboard controller
import { SHOP_CATALOG, UPGRADE_CATALOG } from './player.js';

const PROFILE_KEY = 'voxelwars_profile_v2';
const LB_KEY = 'voxelwars_lb_v2';

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

export function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export class HudController {
  constructor(actions) {
    this.actions = actions;
    this.profile = loadJson(PROFILE_KEY, { name: 'SkyBreaker', wins: 0, beds: 0, kills: 0 });
    this.leaderboard = loadJson(LB_KEY, [
      { name: 'NovaPilot', result: 'WIN', kills: 5, beds: 1, time: 118 },
      { name: 'ApexVoxel', result: 'WIN', kills: 4, beds: 1, time: 142 },
    ]);
    this.killFeed = [];

    this.el = {
      title: document.getElementById('title-screen'),
      hud: document.getElementById('hud'),
      voidFx: document.getElementById('void-fx'),
      hurtFx: document.getElementById('hurt-fx'),
      respawn: document.getElementById('respawn-overlay'),
      respawnText: document.getElementById('respawn-text'),
      shop: document.getElementById('shop-modal'),
      end: document.getElementById('end-modal'),
      nameInput: document.getElementById('player-name'),
      saveNameBtn: document.getElementById('save-name-btn'),
      playBtn: document.getElementById('play-btn'),
      statWins: document.getElementById('stat-wins'),
      statBeds: document.getElementById('stat-beds'),
      statKills: document.getElementById('stat-kills'),
      resIron: document.getElementById('res-iron'),
      resGold: document.getElementById('res-gold'),
      resDia: document.getElementById('res-dia'),
      gravBadge: document.getElementById('grav-badge'),
      goalBanner: document.getElementById('goal-banner'),
      redStatus: document.getElementById('red-status'),
      blueStatus: document.getElementById('blue-status'),
      hudKills: document.getElementById('hud-kills'),
      hudBeds: document.getElementById('hud-beds'),
      hudTime: document.getElementById('hud-time'),
      killFeed: document.getElementById('kill-feed'),
      mineWrap: document.getElementById('mine-wrap'),
      mineFill: document.getElementById('mine-fill'),
      toast: document.getElementById('toast'),
      promptHint: document.getElementById('prompt-hint'),
      hearts: document.getElementById('hearts'),
      armorReadout: document.getElementById('armor-readout'),
      armorBarWrap: document.getElementById('armor-bar-wrap'),
      armorBarFill: document.getElementById('armor-bar-fill'),
      hotbar: document.getElementById('hotbar'),
      shopIron: document.getElementById('shop-iron'),
      shopGold: document.getElementById('shop-gold'),
      shopDia: document.getElementById('shop-dia'),
      shopItems: document.getElementById('shop-items'),
      shopUpgrades: document.getElementById('shop-upgrades'),
      openShopBtn: document.getElementById('open-shop-btn'),
      closeShopBtn: document.getElementById('close-shop-btn'),
      restartHudBtn: document.getElementById('restart-hud-btn'),
      endTitle: document.getElementById('end-title'),
      endSubtitle: document.getElementById('end-subtitle'),
      endKills: document.getElementById('end-kills'),
      endBeds: document.getElementById('end-beds'),
      endTime: document.getElementById('end-time'),
      endLb: document.getElementById('end-leaderboard'),
      endTitleBtn: document.getElementById('end-title-btn'),
      endRestartBtn: document.getElementById('end-restart-btn'),
    };

    this.toastTimer = 0;
    this.el.nameInput.value = this.profile.name;
    this.refreshTitleStats();

    this.el.saveNameBtn.addEventListener('click', () => {
      const cleaned = this.el.nameInput.value.trim().slice(0, 16) || 'SkyBreaker';
      this.profile.name = cleaned;
      this.el.nameInput.value = cleaned;
      saveJson(PROFILE_KEY, this.profile);
    });
    this.el.playBtn.addEventListener('click', () => this.actions.onStart());
    this.el.openShopBtn.addEventListener('click', () => this.actions.onToggleShop());
    this.el.closeShopBtn.addEventListener('click', () => this.actions.onCloseShop());
    this.el.restartHudBtn.addEventListener('click', () => this.actions.onRestart());
    this.el.endTitleBtn.addEventListener('click', () => this.actions.onBackToTitle());
    this.el.endRestartBtn.addEventListener('click', () => this.actions.onRestart());
  }

  refreshTitleStats() {
    this.el.statWins.textContent = String(this.profile.wins);
    this.el.statBeds.textContent = String(this.profile.beds);
    this.el.statKills.textContent = String(this.profile.kills);
  }

  setMode(mode) {
    document.body.dataset.state = mode;
    this.el.title.classList.toggle('hidden', mode !== 'title');
    this.el.hud.classList.toggle('hidden', mode !== 'playing');
    this.el.end.classList.toggle('hidden', mode !== 'victory' && mode !== 'defeat');
    if (mode !== 'playing') {
      this.el.shop.classList.add('hidden');
      this.el.voidFx.style.opacity = '0';
      this.el.hurtFx.style.opacity = '0';
    }
  }

  setShopOpen(open, player, world) {
    this.el.shop.classList.toggle('hidden', !open);
    if (open) this.renderShop(player, world);
  }

  isShopOpen() {
    return !this.el.shop.classList.contains('hidden');
  }

  clearKillFeed() {
    this.killFeed = [];
    this.el.killFeed.innerHTML = '';
  }

  pushKillFeed(text, tone = 'gold', ttl = 6.5) {
    this.killFeed.unshift({ text, tone, ttl });
    this.killFeed = this.killFeed.slice(0, 4);
    this.renderKillFeed();
  }

  renderKillFeed() {
    const html = this.killFeed
      .map((k) => `<div class="kf-item kf-${k.tone}">${k.text}</div>`)
      .join('');
    if (this.lastKfHtml !== html) {
      this.lastKfHtml = html;
      this.el.killFeed.innerHTML = html;
    }
  }

  showToast(text, borderColor = '#facc15', dur = 2.6) {
    this.el.toast.textContent = text;
    this.el.toast.style.borderColor = borderColor;
    this.el.toast.classList.remove('hidden');
    this.toastTimer = dur;
  }

  renderHotbar(player) {
    const html = player.slots
      .map((s, idx) => {
        const active = idx === player.selectedSlot ? ' active' : '';
        const countStr = s.kind === 'sword' || (s.kind === 'pickaxe' && s.count > 0) ? '' : String(s.count);
        const dim = s.count <= 0 && s.kind !== 'sword' ? ' style="opacity:0.45"' : '';
        const label = s.kind === 'sword' ? 'SWORD' : s.name.split(' ')[0];
        return `<div class="slot${active}" data-slot="${idx}"${dim}>
          <span class="slot-key">${idx + 1}</span>
          <span class="slot-swatch" style="background:${s.color}"></span>
          <span>${label}</span>
          <span class="slot-count">${countStr}</span>
        </div>`;
      })
      .join('');
    if (this.lastHotbarHtml !== html) {
      this.lastHotbarHtml = html;
      this.el.hotbar.innerHTML = html;
      this.el.hotbar.querySelectorAll('.slot').forEach((node) => {
        node.addEventListener('click', () => this.actions.onSelectSlot(Number(node.dataset.slot)));
      });
    }
  }

  renderShop(player, world) {
    this.el.shopIron.textContent = String(player.bag.iron);
    this.el.shopGold.textContent = String(player.bag.gold);
    this.el.shopDia.textContent = String(player.bag.diamond);

    const colorFor = (c) => (c === 'diamond' ? '#22d3ee' : c === 'gold' ? '#facc15' : '#e2e8f0');

    this.el.shopItems.innerHTML = SHOP_CATALOG.map((item) => {
      const owned =
        (item.kind === 'sword' && player.swordTier >= item.tier) ||
        (item.kind === 'pickaxe' && player.hasPickaxe) ||
        (item.kind === 'armor' && player.armorTier >= 1 && player.armorDurability >= 90);
      const afford = (player.bag[item.currency] || 0) >= item.cost;
      const disabled = owned || !afford ? ' disabled' : '';
      return `<button type="button" class="shop-item" data-buy="${item.id}"${disabled}>
        <div><strong>${item.name}</strong><small>${item.desc}</small></div>
        <span class="cost-pill" style="color:${owned ? '#4ade80' : colorFor(item.currency)}">
          ${owned ? 'OWNED' : `${item.cost} ${item.currency.toUpperCase()}`}
        </span>
      </button>`;
    }).join('');

    this.el.shopItems.querySelectorAll('[data-buy]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = player.buyItem(btn.dataset.buy);
        this.showToast(res.msg, res.ok ? '#4ade80' : '#f87171', 1.6);
        this.renderShop(player, world);
      });
    });

    const redUp = world.teams.red.upgrades;
    this.el.shopUpgrades.innerHTML = UPGRADE_CATALOG.map((u) => {
      const active = redUp[u.id] > 0;
      const afford = (player.bag.diamond || 0) >= u.cost;
      const disabled = active || !afford ? ' disabled' : '';
      return `<button type="button" class="shop-item" data-upg="${u.id}"${disabled}>
        <div><strong>${u.name}</strong><small>${u.desc}</small></div>
        <span class="cost-pill" style="color:${active ? '#4ade80' : '#22d3ee'}">
          ${active ? 'ACTIVE' : `${u.cost} DIAMOND`}
        </span>
      </button>`;
    }).join('');

    this.el.shopUpgrades.querySelectorAll('[data-upg]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = player.buyUpgrade(btn.dataset.upg);
        this.showToast(res.msg, res.ok ? '#22d3ee' : '#f87171', 1.8);
        this.renderShop(player, world);
      });
    });
  }

  recordMatch(won, player, elapsedSec) {
    if (won) this.profile.wins += 1;
    this.profile.beds += player.bedsBroken;
    this.profile.kills += player.kills;
    saveJson(PROFILE_KEY, this.profile);
    this.refreshTitleStats();

    this.leaderboard.unshift({
      name: this.profile.name,
      result: won ? 'WIN' : 'LOSS',
      kills: player.kills,
      beds: player.bedsBroken,
      time: Math.floor(elapsedSec),
    });
    this.leaderboard = this.leaderboard.slice(0, 5);
    saveJson(LB_KEY, this.leaderboard);
  }

  showEndModal(won, subtitle, player, elapsedSec, saveRecord = true) {
    if (saveRecord) this.recordMatch(won, player, elapsedSec);
    this.setMode(won ? 'victory' : 'defeat');
    this.el.endTitle.textContent = won ? 'VICTORY!' : 'DEFEAT';
    this.el.endTitle.style.color = won ? '#4ade80' : '#f87171';
    this.el.endSubtitle.textContent = subtitle;
    this.el.endKills.textContent = String(player.kills);
    this.el.endBeds.textContent = String(player.bedsBroken);
    this.el.endTime.textContent = formatTime(elapsedSec);

    this.el.endLb.innerHTML = this.leaderboard
      .map(
        (r, i) => `<div class="lb-row">
          <span>#${i + 1} ${r.name} <strong style="color:${r.result === 'WIN' ? '#4ade80' : '#f87171'}">${r.result}</strong></span>
          <span>${r.kills}K · ${r.beds}B · ${formatTime(r.time)}</span>
        </div>`,
      )
      .join('');
  }

  update(dt, player, world, bots, elapsedSec) {
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.el.toast.classList.add('hidden');
    }

    if (this.killFeed.length > 0 && dt > 0) {
      for (let i = this.killFeed.length - 1; i >= 0; i--) {
        this.killFeed[i].ttl -= dt;
        if (this.killFeed[i].ttl <= 0) this.killFeed.splice(i, 1);
      }
      this.renderKillFeed();
    }

    // Void purple desaturation + Hurt flash
    this.el.voidFx.style.opacity = String(player.voidFactor.toFixed(2));
    this.el.hurtFx.style.opacity = String(Math.min(1, player.hurtFlash * 3.2).toFixed(2));

    this.el.resIron.textContent = String(player.bag.iron);
    this.el.resGold.textContent = String(player.bag.gold);
    this.el.resDia.textContent = String(player.bag.diamond);

    const inverted = player.gravDir === 1;
    this.el.gravBadge.textContent = inverted
      ? '▲ GRAVITY: INVERTED (BLUE SKY ZONE)'
      : '▼ GRAVITY: DOWN (RED ZONE)';
    this.el.gravBadge.classList.toggle('inverted', inverted);

    if (world.teams.blue.bedAlive) {
      this.el.goalBanner.textContent = inverted
        ? 'GRAVITY INVERTED! Smash the BLUE BED on this inverted base!'
        : 'GOAL: Bridge UP past Y=14 to invert onto BLUE BASE & smash their Bed!';
    } else {
      const rem = bots.aliveCount('blue');
      this.el.goalBanner.textContent = `BLUE BED DESTROYED! Eliminate ${rem} remaining Blue defender${rem === 1 ? '' : 's'}!`;
    }

    const redPlayers = (player.alive || world.teams.red.bedAlive ? 1 : 0) + bots.aliveCount('red');
    const bluePlayers = bots.aliveCount('blue');
    this.el.redStatus.innerHTML = world.teams.red.bedAlive
      ? `<span class="bed-ok">✓</span> ${redPlayers}`
      : `<span class="bed-gone">✗</span> ${redPlayers}`;
    this.el.blueStatus.innerHTML = world.teams.blue.bedAlive
      ? `<span class="bed-ok">✓</span> ${bluePlayers}`
      : `<span class="bed-gone">✗</span> ${bluePlayers}`;
    this.el.hudKills.textContent = String(player.kills);
    this.el.hudBeds.textContent = String(player.bedsBroken);
    this.el.hudTime.textContent = formatTime(elapsedSec);

    const full = Math.max(0, Math.ceil(player.hp / 2));
    this.el.hearts.textContent = '♥'.repeat(full) + '♡'.repeat(Math.max(0, 10 - full));

    const ward = world.teams.red.upgrades.armor > 0 ? ' + WARD' : '';
    if (player.armorTier >= 1 && player.armorDurability > 0) {
      this.el.armorReadout.textContent = `IRON MAIL (${player.armorDurability}%)${ward}`;
      this.el.armorBarWrap.classList.remove('hidden');
      this.el.armorBarFill.style.width = `${player.armorDurability}%`;
      this.el.armorBarFill.style.background = player.armorDurability > 40 ? '#38bdf8' : '#f87171';
    } else {
      this.el.armorReadout.textContent = `TUNIC${ward}`;
      this.el.armorBarWrap.classList.add('hidden');
    }

    if (player.mining) {
      this.el.mineWrap.classList.remove('hidden');
      const pct = Math.min(100, Math.round((player.mining.progress / player.mining.total) * 100));
      this.el.mineFill.style.width = `${pct}%`;
    } else {
      this.el.mineWrap.classList.add('hidden');
    }

    const nearShop = player.alive && player.pos.distanceTo(world.teams.red.shopPos) < 4.8 && !this.isShopOpen();
    if (nearShop) {
      this.el.promptHint.textContent = 'Press [B] or Right-Click Shopkeeper to buy Wool, Swords & Upgrades';
      this.el.promptHint.classList.remove('hidden');
    } else {
      this.el.promptHint.classList.add('hidden');
    }

    const showRespawn = !player.alive && world.teams.red.bedAlive;
    this.el.respawn.classList.toggle('hidden', !showRespawn);
    if (showRespawn) {
      this.el.respawnText.textContent = `Respawning in ${player.respawnTimer.toFixed(1)}s...`;
    }

    this.renderHotbar(player);
  }
}
