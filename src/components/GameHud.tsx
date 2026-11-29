import React, { useRef } from 'react';
import { SHOP_ITEMS, TEAM_META } from '../game/bedwars';
import { InputHub, isTouchDevice } from '../game/controls';
import { HudSnapshot } from '../game/engine';
import { ChatChannel, GameSettings, TeamChatMessage } from '../game/types';
import { ArmorIcon, CurrencyIcon, HeartIcon, ItemIcon } from './ItemIcon';
import { TeamChatHud } from './TeamChatHud';

function formatClock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = Math.floor(totalSeconds % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function GameHud({
  hud,
  settings,
  input,
  chatMessages,
  playerName,
  onSelectSlot,
  onOpenShop,
  onOpenInventory,
  onPause,
  onDropItem,
  onResetPractice,
  onSendTeamChat,
  onFocusChat,
  onSpectateNext,
  onSpectatePrev,
  onSpectateTarget,
  onSpectateFreeFly,
  onSpectateTogglePov,
  onFinishSpectating,
}: {
  hud: HudSnapshot;
  settings: GameSettings;
  input: InputHub;
  chatMessages: TeamChatMessage[];
  playerName: string;
  onSelectSlot: (idx: number) => void;
  onOpenShop: (tab: 'shop' | 'upgrades') => void;
  onOpenInventory: () => void;
  onPause: () => void;
  onDropItem?: () => void;
  onResetPractice: () => void;
  onSendTeamChat: (text: string, channel: ChatChannel) => void;
  onFocusChat?: () => void;
  onSpectateNext?: () => void;
  onSpectatePrev?: () => void;
  onSpectateTarget?: (targetId: string) => void;
  onSpectateFreeFly?: () => void;
  onSpectateTogglePov?: () => void;
  onFinishSpectating?: () => void;
}) {
  const showMobile =
    settings.mobileControls === 'on' ||
    (settings.mobileControls === 'auto' && isTouchDevice());

  // 10 hearts (20 HP)
  const hearts: ('full' | 'half' | 'empty')[] = [];
  for (let i = 0; i < 10; i++) {
    const threshold = (i + 1) * 2;
    if (hud.hp >= threshold) hearts.push('full');
    else if (hud.hp >= threshold - 1) hearts.push('half');
    else hearts.push('empty');
  }

  const absHearts = Math.ceil(hud.absorption / 2);

  // 10 armor icons based on permanent Bedwars armor tier
  const armorDurabilityPct = Math.max(
    0,
    Math.min(
      100,
      Math.round((hud.armorDurability / Math.max(1, hud.armorMaxDurability)) * 100),
    ),
  );
  const armorPoints =
    hud.armorDurability <= 0
      ? 0
      : hud.armorTier === 'diamond'
        ? 10
        : hud.armorTier === 'iron'
          ? 8
          : hud.armorTier === 'chainmail'
            ? 6
            : 4;
  const armorDurabilityColor =
    armorDurabilityPct <= 0
      ? '#FF5555'
      : armorDurabilityPct <= 25
        ? '#FF5555'
        : armorDurabilityPct <= 55
          ? '#FFFF55'
          : '#55FF55';

  // Mobile floating joystick state
  const joyOrigin = useRef<{ x: number; y: number } | null>(null);
  const joyKnobRef = useRef<HTMLDivElement | null>(null);
  const lookTouch = useRef<{ id: number; x: number; y: number } | null>(null);

  const onJoyTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const t = e.changedTouches[0];
    if (!t) return;
    const rect = e.currentTarget.getBoundingClientRect();
    joyOrigin.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
  };

  const onJoyTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!joyOrigin.current) return;
    const t = e.changedTouches[0];
    if (!t) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const scaleX = rect.width / (e.currentTarget.offsetWidth || rect.width) || 1;
    const maxR = 46 * scaleX;
    const dx = t.clientX - joyOrigin.current.x;
    const dy = t.clientY - joyOrigin.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(maxR, dist);
    const nx = dist > 1 ? dx / dist : 0;
    const ny = dist > 1 ? dy / dist : 0;
    input.mobileMoveX = (nx * clamped) / maxR;
    input.mobileMoveY = (ny * clamped) / maxR;
    input.mobileSprintLock = dist > maxR * 0.78 && input.mobileMoveY < -0.35;

    if (joyKnobRef.current) {
      const localMove = clamped / scaleX;
      joyKnobRef.current.style.transform = `translate(${nx * localMove}px, ${ny * localMove}px)`;
    }
  };

  const onJoyTouchEnd = () => {
    joyOrigin.current = null;
    input.mobileMoveX = 0;
    input.mobileMoveY = 0;
    input.mobileSprintLock = false;
    if (joyKnobRef.current) {
      joyKnobRef.current.style.transform = 'translate(0px, 0px)';
    }
  };

  const onLookTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const t = e.changedTouches[0];
    if (!t) return;
    lookTouch.current = { id: t.identifier, x: t.clientX, y: t.clientY };
  };
  const onLookTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!lookTouch.current) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === lookTouch.current.id) {
        input.lookDeltaX += (t.clientX - lookTouch.current.x) * 1.6;
        input.lookDeltaY += (t.clientY - lookTouch.current.y) * 1.6;
        lookTouch.current.x = t.clientX;
        lookTouch.current.y = t.clientY;
      }
    }
  };
  const onLookTouchEnd = () => {
    lookTouch.current = null;
  };

  const selectedItem = hud.inventory[hud.hotbarIndex]?.itemId;
  const selectedItemLabel = selectedItem ? SHOP_ITEMS[selectedItem]?.name : '';
  const invKeyShort = settings.keybinds.inventory.replace('Key', '');
  const hudScale = Math.max(0.8, Math.min(1.2, settings.hud?.hudScale ?? 1));
  const showBotRoles = settings.hud?.showBotRoles === true;
  const showKillFeed = settings.hud?.showKillFeed !== false;
  const showScoreboard = settings.hud?.showScoreboard !== false;
  const showChat = settings.hud?.showChat !== false;

  return (
    <div className="absolute inset-0 z-20 pointer-events-none select-none overflow-hidden">
      {/* 1.8.9 Void Fall Post-Processing Effect (Pure RGBA Purple Vignette — Canvas filter handles desaturation with zero backdrop-filter over WebGL) */}
      {hud.voidFadeIntensity > 0 && (
        <div
          data-testid="void-post-process-overlay"
          data-intensity={hud.voidFadeIntensity.toFixed(2)}
          style={{
            opacity: Math.min(1, hud.voidFadeIntensity * 0.95),
            background: `radial-gradient(circle at 50% 50%, rgba(88, 28, 135, ${(hud.voidFadeIntensity * 0.28).toFixed(3)}) 15%, rgba(59, 7, 100, ${(hud.voidFadeIntensity * 0.62).toFixed(3)}) 75%, rgba(24, 4, 46, ${(hud.voidFadeIntensity * 0.82).toFixed(3)}) 100%)`,
          }}
          className="absolute inset-0 pointer-events-none z-10 transition-opacity duration-75"
        />
      )}

      {/* 1.8.9 Floating Damage Numbers Overlay (Pixelated Font Above Damaged Entities) */}
      {hud.floatingDamages.length > 0 && (
        <div
          data-testid="floating-damage-numbers"
          className="absolute inset-0 pointer-events-none z-20 overflow-hidden"
        >
          {hud.floatingDamages.map((dmg) => (
            <div
              key={dmg.id}
              data-testid="floating-damage-item"
              style={{
                left: `${dmg.screenX}%`,
                top: `${dmg.screenY}%`,
                color: dmg.colorHex,
                opacity: dmg.opacity,
                transform: `translate(-50%, -50%) scale(${dmg.scale})`,
              }}
              className="absolute font-pixel text-xs sm:text-sm font-bold pixel-shadow whitespace-nowrap px-1.5 py-0.5 bg-black/55 border border-black/80"
            >
              {dmg.text}
            </div>
          ))}
        </div>
      )}

      {/* 1.8.9 PvP Damage Indicator Target HUD Card */}
      {hud.damageIndicatorTarget && !hud.isSpectating && (
        <div
          data-testid="hud-damage-indicator"
          className={`absolute ${
            hud.isBedBroken ? 'top-16' : 'top-2.5'
          } left-1/2 -translate-x-1/2 pointer-events-none z-30 font-pixel`}
        >
          <div className="mc-scoreboard px-3 py-1.5 border-2 border-[#FF5555] flex flex-col gap-1 min-w-[208px] shadow-lg">
            <div className="flex items-center justify-between gap-2 text-[10px] sm:text-[11px]">
              <span className="flex items-center gap-1 truncate">
                <span
                  style={{ color: hud.damageIndicatorTarget.teamHex }}
                  className="font-bold"
                >
                  [{TEAM_META[hud.damageIndicatorTarget.team].code}]
                </span>
                <span className="text-white font-bold truncate">
                  {hud.damageIndicatorTarget.name}
                </span>
              </span>
              <span
                data-testid="hud-damage-indicator-last-hit"
                className="text-[#FFFF55] font-bold"
              >
                -{hud.damageIndicatorTarget.lastDamage.toFixed(1)} ❤
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex-1 h-2 bg-black/85 border border-[#555555] overflow-hidden">
                <div
                  style={{
                    width: `${Math.max(
                      0,
                      Math.min(
                        100,
                        (hud.damageIndicatorTarget.hp /
                          Math.max(1, hud.damageIndicatorTarget.maxHp)) *
                          100,
                      ),
                    )}%`,
                  }}
                  className="h-full bg-[#FF5555] transition-all duration-75"
                />
              </div>
              <span
                data-testid="hud-damage-indicator-hp"
                className="text-[9px] text-[#FF5555] font-bold shrink-0"
              >
                {hud.damageIndicatorTarget.hp.toFixed(1)}❤
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Right-Screen Look Zone */}
      {showMobile && (
        <div
          className="absolute inset-y-0 right-0 w-1/2 pointer-events-auto"
          onTouchStart={onLookTouchStart}
          onTouchMove={onLookTouchMove}
          onTouchEnd={onLookTouchEnd}
        />
      )}

      {/* Authentic Minecraft 1.8.9 Inverted Crosshair */}
      <div
        className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none flex items-center justify-center"
        aria-hidden="true"
      >
        <div
          style={{
            width: `${settings.crosshairSize}px`,
            height: `${settings.crosshairSize}px`,
          }}
          className={`relative flex items-center justify-center ${
            settings.crosshairColor.toLowerCase() === '#ffffff' ? 'mix-blend-difference' : ''
          }`}
        >
          <div
            style={{ backgroundColor: settings.crosshairColor }}
            className="w-full h-[2px]"
          />
          <div
            style={{ backgroundColor: settings.crosshairColor }}
            className="absolute h-full w-[2px]"
          />
        </div>
        {hud.breakProgress > 0 && (
          <div className="absolute top-5 w-16 h-2 bg-black/80 border border-[#555555]">
            <div
              style={{ width: `${Math.min(100, Math.round(hud.breakProgress * 100))}%` }}
              className="h-full bg-[#55FF55]"
            />
          </div>
        )}
      </div>

      {/* Top-Center: Visual Respawn Countdown Timer on HUD when Player's Bed is Broken (hidden once eliminated into Spectator Mode) */}
      {hud.isBedBroken && !hud.isSpectating && (
        <div
          data-testid="bed-broken-respawn-timer"
          className="absolute top-2 left-1/2 -translate-x-1/2 flex flex-col items-center pointer-events-none z-30 font-pixel"
        >
          <div className="mc-scoreboard px-3.5 py-1.5 border-2 border-[#FF5555] flex flex-col items-center gap-1 min-w-[230px] shadow-lg">
            <div className="flex items-center justify-between w-full gap-3 text-[10px] sm:text-xs">
              <span className="text-[#FF5555] font-bold pixel-shadow">
                ⚠ BED BROKEN
              </span>
              <span className="text-white pixel-shadow">
                NEXT SPAWN:{' '}
                <span
                  data-testid="bed-broken-respawn-seconds"
                  className="text-[#FFFF55] font-bold"
                >
                  {hud.bedBrokenSpawnTimer.toFixed(1)}s
                </span>
              </span>
            </div>
            <div className="w-full h-1.5 bg-black/80 border border-[#555555] overflow-hidden">
              <div
                style={{
                  width: `${Math.max(
                    0,
                    Math.min(100, (hud.bedBrokenSpawnTimer / 10.0) * 100),
                  )}%`,
                }}
                className="h-full bg-[#FF5555]"
              />
            </div>
          </div>
        </div>
      )}

      {/* Top-Left: Minecraft 1.8.9 PvP Client HUD (Currencies, FPS, Keystrokes) */}
      <div
        className="absolute top-2 left-2 flex flex-col gap-1.5 max-w-xs origin-top-left"
        style={{ transform: `scale(${hudScale})` }}
      >
        <div className="mc-scoreboard px-2.5 py-1.5 flex items-center gap-2.5 text-[11px] sm:text-xs font-pixel">
          <span className="flex items-center gap-1 text-[#FFFFFF]">
            <CurrencyIcon type="iron" size={14} />
            {Math.floor(hud.bag.iron)}
          </span>
          <span className="flex items-center gap-1 text-[#FFFF55]">
            <CurrencyIcon type="gold" size={14} />
            {Math.floor(hud.bag.gold)}
          </span>
          <span className="flex items-center gap-1 text-[#55FFFF]">
            <CurrencyIcon type="diamond" size={14} />
            {Math.floor(hud.bag.diamond)}
          </span>
          <span className="flex items-center gap-1 text-[#55FF55]">
            <CurrencyIcon type="emerald" size={14} />
            {Math.floor(hud.bag.emerald)}
          </span>
          {settings.fpsCounter && (
            <span className="text-[#AAAAAA] pl-1">
              [{hud.fps} FPS]
            </span>
          )}
        </div>

        {/* Default 1.8.9 PvP CPS HUD (LMB | RMB Clicks Per Second, enabled by default & toggleable in Settings) */}
        {settings.showCps !== false && (
          <div
            data-testid="hud-cps-counter"
            className="mc-scoreboard px-2.5 py-1 flex items-center justify-between gap-2.5 text-[10px] sm:text-[11px] font-pixel w-fit"
          >
            <span className="text-[#FFFF55] font-bold">CPS</span>
            <span
              data-testid="hud-cps-lmb"
              className={
                input.mouseLeftHeld || hud.cps.lmb > 0
                  ? 'text-[#55FF55] font-bold'
                  : 'text-white'
              }
            >
              LMB: {hud.cps.lmb}
            </span>
            <span className="text-[#555555]">|</span>
            <span
              data-testid="hud-cps-rmb"
              className={
                input.mouseRightHeld || hud.cps.rmb > 0
                  ? 'text-[#55FFFF] font-bold'
                  : 'text-white'
              }
            >
              RMB: {hud.cps.rmb}
            </span>
            {(hud.cps.lmb >= 12 || hud.cps.rmb >= 12) && (
              <span className="text-[#FF55FF] text-[9px] font-bold">
                [DRAG/BUTTERFLY]
              </span>
            )}
          </div>
        )}

        {/* Practice Mode Stopwatch */}
        {hud.practiceMode !== 'none' && (
          <div className="mc-scoreboard px-2.5 py-1.5 flex items-center justify-between gap-3 pointer-events-auto border border-[#FFFF55]">
            <div className="text-[11px]">
              <div className="text-[#FFFF55]">
                {hud.practiceMode === 'bridging' ? 'BRIDGING PRACTICE' : 'TNT / FIREBALL SANDBOX'}
              </div>
              {hud.practiceMode === 'bridging' && (
                <div className="text-white mt-0.5">
                  {(hud.practiceTimerMs / 1000).toFixed(2)}s
                  {hud.practiceBestMs !== null && (
                    <span className="text-[#55FF55] ml-2">
                      PB {(hud.practiceBestMs / 1000).toFixed(2)}s
                    </span>
                  )}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={onResetPractice}
              aria-label="Reset Practice Run"
              className="mc-btn px-2 py-1 text-[10px]"
            >
              Reset
            </button>
          </div>
        )}

        {/* Classic 1.8.9 Keystrokes & CPS Mod */}
        {settings.showKeystrokes && (
          <div className="w-36 text-[10px] font-pixel space-y-1">
            <div className="grid grid-cols-3 gap-1 text-center">
              <div />
              <div
                className={`py-1.5 ${
                  input.keysHeld.has(settings.keybinds.forward)
                    ? 'bg-white/85 text-black'
                    : 'mc-scoreboard text-white'
                }`}
              >
                W
              </div>
              <div />
              <div
                className={`py-1.5 ${
                  input.keysHeld.has(settings.keybinds.left)
                    ? 'bg-white/85 text-black'
                    : 'mc-scoreboard text-white'
                }`}
              >
                A
              </div>
              <div
                className={`py-1.5 ${
                  input.keysHeld.has(settings.keybinds.backward)
                    ? 'bg-white/85 text-black'
                    : 'mc-scoreboard text-white'
                }`}
              >
                S
              </div>
              <div
                className={`py-1.5 ${
                  input.keysHeld.has(settings.keybinds.right)
                    ? 'bg-white/85 text-black'
                    : 'mc-scoreboard text-white'
                }`}
              >
                D
              </div>
            </div>
            <div className="grid grid-cols-2 gap-1 text-center">
              <div
                className={`py-1 ${
                  input.mouseLeftHeld
                    ? 'bg-white/85 text-black'
                    : 'mc-scoreboard text-white'
                }`}
              >
                LMB {hud.cps.lmb}
              </div>
              <div
                className={`py-1 ${
                  input.mouseRightHeld
                    ? 'bg-white/85 text-black'
                    : 'mc-scoreboard text-white'
                }`}
              >
                RMB {hud.cps.rmb}
              </div>
            </div>
            <div
              className={`py-1 px-1.5 text-center text-[9px] ${
                hud.wTapActive
                  ? 'bg-[#55FF55] text-black font-bold'
                  : hud.sprintResetReady
                    ? 'mc-scoreboard text-[#55FFFF]'
                    : 'mc-scoreboard text-[#AAAAAA]'
              }`}
            >
              {hud.wTapActive
                ? '[W-TAP BOOST!]'
                : hud.sprintResetReady
                  ? '[SPRINT: ARMED]'
                  : '[SPRINT: RESET W]'}
            </div>
          </div>
        )}

        {/* Optional AI Tactical Roles Readout (Off by default for a clean HUD; toggleable in Settings -> Controls & HUD) */}
        {showBotRoles && hud.botRoles.length > 0 && (
          <div
            data-testid="hud-bot-roles"
            className="mc-scoreboard px-2 py-1 text-[8.5px] font-pixel space-y-0.5 w-[224px]"
          >
            <div className="text-[#FFFF55] font-bold flex items-center justify-between border-b border-[#444444]/70 pb-0.5 mb-0.5">
              <span>BOTS</span>
              <span className="text-[#AAAAAA] text-[8px]">{hud.botRoles.length} ACTIVE</span>
            </div>
            {hud.botRoles.slice(0, 3).map((b) => {
              const roleColor =
                b.role === 'Defender'
                  ? '#55FFFF'
                  : b.role === 'Mid-Rusher'
                    ? '#55FF55'
                    : b.role === 'Builder'
                      ? '#FFFF55'
                      : '#FF5555';
              const cleanObj = b.objective.replace(/^(Defender|Mid-Rusher|Builder|Bed-Breaker):\s*/i, '');
              return (
                <div
                  key={b.id}
                  data-testid={`hud-bot-role-${b.role.toLowerCase()}`}
                  className="flex items-center justify-between gap-1.5"
                >
                  <span className="flex items-center gap-1 shrink-0">
                    <span
                      style={{ color: TEAM_META[b.team].hex }}
                      className="font-bold"
                    >
                      [{TEAM_META[b.team].code}]
                    </span>
                    <span
                      style={{ color: roleColor }}
                      className="font-bold"
                    >
                      {b.role}
                    </span>
                  </span>
                  <span className="text-[#CCCCCC] text-[8px] truncate text-right">
                    {b.alive ? `${b.skillLabel} · ${cleanObj}` : 'RESPAWN'}
                  </span>
                </div>
              );
            })}
          </div>
        )}

      </div>

      {/* Top-Right: 1.8.9 Kill Feed Overlay & Hypixel Bedwars Sidebar Scoreboard */}
      <div
        className="absolute top-2 right-2 flex flex-col items-end gap-1.5 z-30 origin-top-right"
        style={{ transform: `scale(${hudScale})` }}
      >
        <div className="flex items-center gap-1.5 pointer-events-auto">
          <button
            type="button"
            onClick={onOpenInventory}
            aria-label="Open Inventory"
            className="mc-btn px-2.5 py-1 text-[10px] sm:text-[11px]"
          >
            Inv [{invKeyShort}]
          </button>
          <button
            type="button"
            onClick={onPause}
            aria-label="Pause and Settings"
            className="mc-btn px-2.5 py-1 text-[10px] sm:text-[11px]"
          >
            Menu [Esc]
          </button>
        </div>

        {/* Top-Right 1.8.9 Kill Feed Overlay (Color-Coded Teammates #55FF55 vs Opponents #FF5555) */}
        {showKillFeed && (
          <div
            data-testid="hud-kill-feed-overlay"
            className="flex flex-col items-end gap-1 w-64 sm:w-72 pointer-events-none font-pixel"
          >
          {hud.killFeed.map((kf) => (
            <div
              key={kf.id}
              data-testid="hud-kill-feed-entry"
              className="mc-scoreboard px-2 py-1 text-[9.5px] sm:text-[10px] border-r-2 flex flex-wrap items-center justify-end gap-1 text-right leading-tight pixel-shadow w-fit max-w-full"
              style={{
                borderRightColor: kf.isBedDestruction
                  ? '#FFFF55'
                  : kf.killerRelation === 'teammate'
                    ? '#55FF55'
                    : '#FF5555',
              }}
            >
              {kf.isBedDestruction ? (
                <>
                  <span className="text-[#FFFF55] font-bold">[BED]</span>
                  <span
                    data-testid="kill-feed-killer"
                    style={{ color: kf.killerColorHex }}
                    className="font-bold"
                  >
                    {kf.killerName ?? 'Enemy'}
                  </span>
                  <span className="text-[#CCCCCC]">destroyed</span>
                  <span
                    data-testid="kill-feed-victim"
                    style={{ color: kf.victimColorHex }}
                    className="font-bold"
                  >
                    {kf.victimName}
                  </span>
                </>
              ) : (
                <>
                  <span
                    data-testid="kill-feed-victim"
                    data-relation={kf.victimRelation}
                    style={{ color: kf.victimColorHex }}
                    className="font-bold"
                  >
                    {kf.victimRelation === 'teammate' ? '[ALLY] ' : '[OPP] '}
                    {kf.victimName}
                  </span>
                  <span className="text-[#CCCCCC]">{kf.actionText}</span>
                  {kf.killerName && (
                    <span
                      data-testid="kill-feed-killer"
                      data-relation={kf.killerRelation}
                      style={{ color: kf.killerColorHex }}
                      className="font-bold"
                    >
                      {kf.killerRelation === 'teammate' ? '[ALLY] ' : '[OPP] '}
                      {kf.killerName}
                    </span>
                  )}
                  <span className="text-[#AAAAAA] text-[8.5px]">
                    [{kf.weaponLabel}]
                  </span>
                  {kf.isFinalKill && (
                    <span className="text-[#55FFFF] font-bold">FINAL KILL!</span>
                  )}
                </>
              )}
            </div>
          ))}
          </div>
        )}

        {showScoreboard && hud.practiceMode === 'none' && (
          <div className="mc-scoreboard w-40 sm:w-48 px-2 py-1.5 text-[9.5px] sm:text-[11px] font-pixel leading-tight">
            <div className="text-[#FFFF55] font-bold text-center pb-1">
              BED WARS
            </div>
            <div className="text-[#AAAAAA] text-[10px] pb-1">
              11/13/26  m189A
            </div>
            <div className="pb-1.5">
              <div className="text-white">{hud.nextEventLabel} in:</div>
              <div className="text-[#55FF55]">{formatClock(hud.nextEventSeconds)}</div>
            </div>

            <div className="space-y-0.5 py-1">
              {hud.teams.map((t, idx) => {
                const isSelf = t.color === hud.playerTeam;
                const code = TEAM_META[t.color].code;
                return (
                  <div
                    key={t.color}
                    className="flex items-center justify-between"
                  >
                    <span className="flex items-center gap-1 truncate">
                      <span style={{ color: t.hex }} className="font-bold">
                        {code}
                      </span>
                      <span className={t.eliminated ? 'text-[#AAAAAA] line-through' : 'text-white'}>
                        {t.name}:
                      </span>
                      {t.bedAlive ? (
                        <span className="text-[#55FF55]">✓</span>
                      ) : t.eliminated ? (
                        <span className="text-[#FF5555]">✗</span>
                      ) : (
                        <span className="text-[#55FF55]">{t.aliveCount}</span>
                      )}
                      {isSelf && <span className="text-[#AAAAAA] text-[9px]">YOU</span>}
                    </span>
                    <span className="text-[#FF5555] text-[10px] ml-2">
                      {hud.teams.length - idx + 4}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Real-Time In-Game HUD Scoreboard Kills Stat Tracker */}
            <div
              data-testid="hud-kills-tracker"
              className="mt-1 pt-1.5 border-t border-[#444444] space-y-0.5 text-[10px]"
            >
              <div className="flex justify-between items-center bg-black/45 px-1 py-0.5 border-l-2 border-[#55FF55]">
                <span className="text-white font-bold">
                  Kills:{' '}
                  <span
                    data-testid="hud-kills-value"
                    className="text-[#55FF55] font-bold"
                  >
                    {hud.kills}
                  </span>
                </span>
                <span className="text-[#FF5555]">5</span>
              </div>
              <div className="flex justify-between items-center px-1">
                <span>
                  Final Kills:{' '}
                  <span
                    data-testid="hud-final-kills-value"
                    className="text-[#55FFFF] font-bold"
                  >
                    {hud.finalKills}
                  </span>
                </span>
                <span className="text-[#FF5555]">4</span>
              </div>
              <div className="flex justify-between items-center px-1">
                <span>
                  Kill Streak:{' '}
                  <span
                    data-testid="hud-kill-streak-value"
                    className="text-[#FFFF55] font-bold"
                  >
                    {hud.killStreak}
                  </span>
                </span>
                <span className="text-[#FF5555]">3</span>
              </div>
              <div className="flex justify-between items-center px-1">
                <span>
                  Beds Broken:{' '}
                  <span
                    data-testid="hud-beds-broken-value"
                    className="text-[#55FF55] font-bold"
                  >
                    {hud.bedsBroken}
                  </span>
                </span>
                <span className="text-[#FF5555]">2</span>
              </div>
            </div>

            <div className="pt-1.5 flex justify-between items-center text-[10px]">
              <span className="text-[#FFFF55]">www.voxelwars.net</span>
              <span className="text-[#FF5555]">1</span>
            </div>
          </div>
        )}
      </div>

      {/* Combo Counter & 1.8.9 W-Tap Sprint Reset Indicator */}
      {(hud.combo >= 2 || hud.wTapActive) && !hud.isSpectating && (
        <div className="absolute top-[55%] left-1/2 -translate-x-1/2 flex flex-col items-center gap-1 font-pixel pixel-shadow pointer-events-none">
          {hud.combo >= 2 && (
            <div className="text-[#FFFF55] text-sm sm:text-base">
              {hud.combo} HIT COMBO!
            </div>
          )}
          {hud.wTapActive && (
            <div className="text-[#55FF55] text-xs">
              +W-TAP SPRINT RESET!
            </div>
          )}
        </div>
      )}

      {/* Real-Time Kill Confirm Banner */}
      {hud.recentKillBanner && (
        <div
          data-testid="hud-kill-popup"
          className="absolute inset-x-0 top-14 sm:top-16 flex flex-col items-center pointer-events-none font-pixel"
        >
          <div className="mc-scoreboard px-3 py-1 border border-[#55FF55] flex items-center gap-2 text-xs sm:text-sm pixel-shadow">
            <span className="text-[#55FF55] font-bold">
              {hud.recentKillBanner.isFinal ? '+1 FINAL KILL!' : '+1 KILL!'}
            </span>
            <span style={{ color: hud.recentKillBanner.teamHex }}>
              {hud.recentKillBanner.victimName}
            </span>
            {hud.recentKillBanner.streak >= 2 && (
              <span className="text-[#FFFF55] text-[10px]">
                [{hud.recentKillBanner.streak}x STREAK]
              </span>
            )}
          </div>
        </div>
      )}

      {/* Center Titles: BED DESTROYED, Trap Alert, Respawn Countdown */}
      {hud.bedDestroyedTitle && !hud.isSpectating && (
        <div className="absolute inset-x-0 top-16 sm:top-20 flex flex-col items-center pointer-events-none">
          <div className="font-pixel text-2xl sm:text-4xl text-[#FF5555] pixel-shadow">
            BED DESTROYED!
          </div>
          <div className="text-xs sm:text-sm text-white pixel-shadow mt-1">
            <span style={{ color: hud.bedDestroyedTitle.teamHex }}>
              {hud.bedDestroyedTitle.teamName} Bed
            </span>{' '}
            was broken!
          </div>
        </div>
      )}

      {hud.trapAlert && (
        <div className="absolute inset-x-0 top-28 sm:top-36 flex justify-center pointer-events-none">
          <div className="mc-scoreboard px-4 py-1.5 border border-[#FF5555] text-[#FF5555] font-pixel text-xs">
            {hud.trapAlert}
          </div>
        </div>
      )}

      {hud.armorBrokenAlert && !hud.isSpectating && (
        <div
          data-testid="hud-armor-broken-alert"
          className="absolute inset-x-0 top-36 sm:top-44 flex justify-center pointer-events-none z-30"
        >
          <div className="mc-scoreboard px-3.5 py-1 border-2 border-[#FF5555] text-[#FF5555] font-pixel text-xs pixel-shadow">
            ⚠ {hud.armorBrokenAlert}
          </div>
        </div>
      )}

      {hud.respawnTimer > 0 && (
        <div
          className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none"
          style={{ backgroundColor: 'rgba(80, 0, 0, 0.45)' }}
        >
          <div className="font-pixel text-3xl text-[#FF5555] pixel-shadow">YOU DIED!</div>
          <div className="text-sm text-[#FFFF55] mt-2 font-pixel pixel-shadow">
            Next Spawn in {hud.respawnTimer.toFixed(1)}s...
          </div>
        </div>
      )}

      {hud.nearNpc && hud.respawnTimer <= 0 && !hud.isSpectating && (
        <div className="absolute bottom-28 sm:bottom-24 inset-x-0 flex justify-center pointer-events-none px-4">
          <div className="mc-scoreboard px-3 py-1 text-[11px] text-[#FFFF55] text-center">
            [Right-Click] Villager NPC to open{' '}
            {hud.nearNpc === 'shop' ? 'ITEM SHOP' : 'TEAM UPGRADES'}
          </div>
        </div>
      )}

      {!hud.nearNpc && hud.nearChest && hud.respawnTimer <= 0 && !hud.isSpectating && (
        <div
          data-testid="hud-chest-prompt"
          className="absolute bottom-28 sm:bottom-24 inset-x-0 flex justify-center pointer-events-none px-4"
        >
          <div className="mc-scoreboard px-3 py-1 text-[11px] text-[#FFFF55] text-center border border-[#AA8800]">
            [Right-Click] Open{' '}
            {hud.nearChest === 'ender' ? (
              <span className="text-[#55FFFF]">ENDER CHEST</span>
            ) : (
              <span className="text-[#FFAA00]">TEAM CHEST</span>
            )}{' '}
            <span className="text-[#CCCCCC]">
              (Gold Stored:{' '}
              {hud.nearChest === 'ender' ? hud.enderChestGold : hud.teamChestGold})
            </span>
          </div>
        </div>
      )}

      {/* Spectator Mode HUD Banner & Interactive Player Switcher (Activates when Bed is Destroyed & Player is Eliminated) */}
      {hud.isSpectating ? (
        <div
          data-testid="spectator-hud"
          className="absolute inset-x-0 top-2 bottom-2 flex flex-col justify-between items-center pointer-events-none z-30 font-pixel px-2"
        >
          {/* Top Spectator Status Banner */}
          <div className="mc-scoreboard px-4 py-2 border-2 border-[#55FFFF] flex flex-col items-center gap-1 shadow-xl max-w-lg text-center">
            <div className="text-xs sm:text-sm text-[#55FFFF] font-bold pixel-shadow">
              SPECTATOR MODE — YOU WERE ELIMINATED
            </div>
            <div
              data-testid="spectator-current-target"
              className="text-[10px] sm:text-xs text-white pixel-shadow"
            >
              {hud.spectatorMode === 'follow' && hud.spectatedTarget ? (
                <span>
                  VIEWING:{' '}
                  <span
                    style={{ color: hud.spectatedTarget.teamHex }}
                    className="font-bold"
                  >
                    [{TEAM_META[hud.spectatedTarget.team].code}]{' '}
                    {hud.spectatedTarget.name}
                  </span>{' '}
                  <span className="text-[#FF5555]">
                    ({hud.spectatedTarget.hp}❤)
                  </span>{' '}
                  <span className="text-[#FFFF55]">
                    · {hud.spectatedTarget.kills} Kills
                  </span>{' '}
                  <span className="text-[#AAAAAA]">
                    [
                    {hud.spectatorPerspective === 'first_person'
                      ? '1ST PERSON'
                      : '3RD PERSON'}
                    ]
                  </span>
                </span>
              ) : (
                <span className="text-[#55FF55] font-bold">
                  CAMERA: FREE FLY (NOCLIP) — FLY THROUGH MAP
                </span>
              )}
            </div>
            <div className="text-[9px] text-[#CCCCCC]">
              WASD + Space/Shift to Fly · [ / ] or Click to Cycle Players · [V]
              Free Fly · [C] POV
            </div>
          </div>

          {/* Bottom Interactive Spectator Control Bar */}
          <div className="mc-scoreboard p-2 border-2 border-[#555555] flex flex-col items-center gap-2 pointer-events-auto max-w-2xl w-full sm:w-auto shadow-2xl">
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <button
                type="button"
                data-testid="spectator-prev-player"
                onClick={onSpectatePrev}
                className="mc-btn px-2.5 py-1 text-[10px] sm:text-xs"
              >
                ◀ Prev [
              </button>
              <button
                type="button"
                data-testid="spectator-free-fly"
                onClick={onSpectateFreeFly}
                className={`mc-btn px-2.5 py-1 text-[10px] sm:text-xs ${
                  hud.spectatorMode === 'free' ? 'mc-btn-active' : ''
                }`}
              >
                Free Fly [V]
              </button>
              <button
                type="button"
                data-testid="spectator-toggle-pov"
                onClick={onSpectateTogglePov}
                className={`mc-btn px-2.5 py-1 text-[10px] sm:text-xs ${
                  hud.spectatorMode === 'follow' ? 'mc-btn-active' : ''
                }`}
              >
                POV:{' '}
                {hud.spectatorPerspective === 'first_person' ? '1st' : '3rd'}{' '}
                [C]
              </button>
              <button
                type="button"
                data-testid="spectator-next-player"
                onClick={onSpectateNext}
                className="mc-btn px-2.5 py-1 text-[10px] sm:text-xs"
              >
                Next ▶ ]
              </button>
              <button
                type="button"
                data-testid="spectator-finish-match"
                onClick={onFinishSpectating}
                className="mc-btn px-2.5 py-1 text-[10px] sm:text-xs text-[#FFFF55]"
              >
                Match Summary
              </button>
            </div>

            {/* Direct Player Teleport / View Selector */}
            {hud.spectatorTargets.length > 0 && (
              <div
                data-testid="spectator-player-list"
                className="flex flex-wrap items-center justify-center gap-1 max-w-xl"
              >
                {hud.spectatorTargets.map((t) => {
                  const isSelected =
                    hud.spectatorMode === 'follow' &&
                    hud.spectatedTarget?.id === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      data-testid={`spectator-target-${t.id}`}
                      onClick={() => onSpectateTarget?.(t.id)}
                      className={`px-2 py-0.5 text-[9px] sm:text-[10px] border transition-colors ${
                        isSelected
                          ? 'bg-white/25 border-[#55FFFF] text-white font-bold'
                          : 'bg-black/65 border-[#444444] text-[#CCCCCC] hover:border-white'
                      }`}
                    >
                      <span
                        style={{ color: t.teamHex }}
                        className="font-bold mr-1"
                      >
                        [{TEAM_META[t.team].code}]
                      </span>
                      <span>{t.name}</span>
                      <span className="text-[#FF5555] ml-1">{t.hp}❤</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Bottom-Center: Authentic Minecraft 1.8.9 Hearts, Armor Bar, XP Bar & 9-Slot Hotbar */
        <div className="absolute bottom-1.5 sm:bottom-2 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1 max-w-[98%]">
          {/* Selected Item Name above status row */}
          {selectedItemLabel && (
            <div className="text-[11px] text-white pixel-shadow mb-0.5">
              {selectedItemLabel}
            </div>
          )}

          {/* Hearts (Left) & Armor Chestplates + Durability Mechanic (Right) */}
          <div className="w-full flex items-end justify-between px-0.5 gap-2">
            <div className="flex items-center gap-[1px] scale-90 sm:scale-100 origin-left">
              {hearts.map((state, idx) => (
                <HeartIcon key={idx} state={state} />
              ))}
              {Array.from({ length: absHearts }).map((_, idx) => (
                <HeartIcon key={`abs-${idx}`} state="full" absorption />
              ))}
            </div>

            <div
              data-testid="hud-armor-durability"
              className="flex flex-col items-end gap-0.5 scale-90 sm:scale-100 origin-right"
            >
              <div className="flex items-center gap-1.5 text-[9px] font-pixel pixel-shadow">
                <span className="text-[#CCCCCC] uppercase">
                  {hud.armorDurability <= 0 ? 'BROKEN' : hud.armorTier}
                </span>
                <span
                  data-testid="hud-armor-durability-text"
                  style={{ color: armorDurabilityColor }}
                  className="font-bold"
                >
                  {hud.armorDurability}/{hud.armorMaxDurability} ({armorDurabilityPct}%)
                </span>
              </div>
              <div className="w-24 h-1.5 bg-black/85 border border-[#444444] overflow-hidden">
                <div
                  data-testid="hud-armor-durability-bar"
                  style={{
                    width: `${armorDurabilityPct}%`,
                    backgroundColor: armorDurabilityColor,
                  }}
                  className="h-full transition-all duration-100"
                />
              </div>
              <div className="flex items-center gap-[1px]">
                {Array.from({ length: 10 }).map((_, idx) => (
                  <ArmorIcon key={idx} filled={idx < armorPoints} />
                ))}
              </div>
            </div>
          </div>

          {/* Classic Minecraft Green XP Bar + Centered Bright Green XP Level Number */}
          <div className="w-full relative pt-1">
            {(hud.kills > 0 || hud.bag.iron >= 16) && (
              <div className="mc-xp-level absolute -top-2 left-1/2 -translate-x-1/2 text-[11px] font-pixel font-bold leading-none z-10 pointer-events-none">
                {hud.kills + Math.floor(hud.bag.iron / 16)}
              </div>
            )}
            <div className="w-full h-1.5 bg-[#1B1F19] border border-black relative overflow-hidden">
              <div
                style={{ width: `${Math.min(100, (hud.bag.iron % 16) * 6.25)}%` }}
                className="h-full bg-[#80FF20]"
              />
            </div>
          </div>

          {/* Authentic 9-Slot Bevelled Minecraft Hotbar */}
          <div className="mc-hotbar flex items-center p-0.5 pointer-events-auto">
            {hud.inventory.slice(0, 9).map((slot, idx) => {
              const active = idx === hud.hotbarIndex;
              const itemCd =
                slot.itemId === 'ender_pearl'
                  ? hud.enderPearlCooldown
                  : slot.itemId === 'fireball'
                    ? hud.fireballCooldown
                    : 0;
              const cdPct = itemCd > 0 ? Math.min(100, (itemCd / 0.5) * 100) : 0;

              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onSelectSlot(idx)}
                  aria-label={`Hotbar Slot ${idx + 1}${slot.itemId ? `: ${slot.itemId}` : ''}`}
                  className={`relative w-9 h-9 sm:w-11 sm:h-11 flex items-center justify-center overflow-hidden ${
                    active ? 'mc-slot-active' : 'mc-slot'
                  }`}
                >
                  <span className="absolute top-0.5 left-1 text-[8px] text-[#AAAAAA] z-10">
                    {idx + 1}
                  </span>
                  {slot.itemId && (
                    <ItemIcon itemId={slot.itemId} teamColor={hud.playerTeam} size={26} />
                  )}
                  {slot.itemId && slot.count > 1 && (
                    <span className="absolute bottom-0 right-1 text-[11px] font-pixel text-white pixel-shadow z-10">
                      {slot.count}
                    </span>
                  )}
                  {itemCd > 0 && (
                    <div
                      data-testid={`cooldown-overlay-${slot.itemId}`}
                      style={{ height: `${cdPct}%` }}
                      className="absolute bottom-0 inset-x-0 bg-white/45 flex items-center justify-center pointer-events-none z-20"
                    >
                      <span className="text-[9px] font-pixel text-[#FFFF55] pixel-shadow">
                        {itemCd.toFixed(1)}s
                      </span>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Bottom-Left: Real-Time Socket.io Team Chat HUD */}
      {showChat && (
        <TeamChatHud
          messages={chatMessages}
          playerTeam={hud.playerTeam}
          playerName={playerName}
          onSendMessage={onSendTeamChat}
          onFocusChat={onFocusChat}
        />
      )}

      {/* Mobile Touch Controls */}
      {showMobile && (
        <>
          {/* Left Floating Thumb Joystick */}
          <div
            onTouchStart={onJoyTouchStart}
            onTouchMove={onJoyTouchMove}
            onTouchEnd={onJoyTouchEnd}
            className="absolute left-5 bottom-16 w-24 h-24 sm:w-28 sm:h-28 bg-black/40 border-2 border-[#8B8B8B] flex items-center justify-center pointer-events-auto touch-none"
          >
            <div
              ref={joyKnobRef}
              className="w-10 h-10 sm:w-11 sm:h-11 bg-[#C6C6C6] border-2 border-white"
            />
          </div>

          {/* Customizable Mobile Action Buttons */}
          {(
            [
              {
                key: 'jump',
                label: 'JUMP',
                active: input.mobileJumpHeld,
                onDown: () => (input.mobileJumpHeld = true),
                onUp: () => (input.mobileJumpHeld = false),
              },
              {
                key: 'sneak',
                label: input.mobileSneakToggle ? 'SNEAK*' : 'SNEAK',
                active: input.mobileSneakToggle,
                onDown: () => (input.mobileSneakToggle = !input.mobileSneakToggle),
                onUp: () => {},
              },
              {
                key: 'attack',
                label: 'HIT',
                active: input.mobileAttackHeld,
                onDown: () => {
                  input.mobileAttackHeld = true;
                  input.mobileAttackJustPressed = true;
                  input.recordLmbClick();
                },
                onUp: () => (input.mobileAttackHeld = false),
              },
              {
                key: 'place',
                label: 'USE',
                active: input.mobilePlaceHeld,
                onDown: () => {
                  input.mobilePlaceHeld = true;
                  input.mobilePlaceJustPressed = true;
                  input.recordRmbClick();
                },
                onUp: () => (input.mobilePlaceHeld = false),
              },
              {
                key: 'shop',
                label: hud.nearNpc ? 'NPC' : 'INV',
                active: false,
                onDown: () => {
                  if (hud.nearNpc) {
                    onOpenShop(hud.nearNpc === 'upgrade' ? 'upgrades' : 'shop');
                  } else {
                    onOpenInventory();
                  }
                },
                onUp: () => {},
              },
              {
                key: 'drop',
                label: 'DROP',
                active: false,
                onDown: () => {
                  if (onDropItem) onDropItem();
                  else input.justPressed.add(settings.keybinds.drop);
                },
                onUp: () => {},
              },
            ] as const
          ).map((btn) => {
            const layout = settings.mobileLayout[btn.key];
            return (
              <button
                key={btn.key}
                type="button"
                onTouchStart={(e) => {
                  e.preventDefault();
                  btn.onDown();
                }}
                onTouchEnd={(e) => {
                  e.preventDefault();
                  btn.onUp();
                }}
                style={{
                  left: `${layout.x}%`,
                  top: `${layout.y}%`,
                  width: `${layout.size}px`,
                  height: `${layout.size}px`,
                  transform: 'translate(-50%, -50%)',
                }}
                className={`absolute flex items-center justify-center text-[10px] font-pixel pointer-events-auto touch-none mc-btn ${
                  btn.active ? 'mc-btn-active' : ''
                }`}
              >
                {btn.label}
              </button>
            );
          })}
        </>
      )}
    </div>
  );
}
