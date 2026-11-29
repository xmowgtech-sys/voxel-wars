import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChestModal } from './components/ChestModal';
import { GameHud } from './components/GameHud';
import { InventoryModal } from './components/InventoryModal';
import { SettingsModal } from './components/SettingsModal';
import { ShopOverlay } from './components/ShopOverlay';
import {
  LeaderboardModal,
  MatchOverModal,
  PartyLobbyModal,
  TitleScreen,
} from './components/TitleAndLobby';
import { soundEngine } from './game/audio';
import { purchaseShopItem, purchaseTeamUpgrade } from './game/bedwars';
import { loadSettings, saveSettings } from './game/controls';
import { BedwarsEngine, HudSnapshot } from './game/engine';
import {
  loadLocalProfile,
  LocalProfile,
  networkManager,
  saveLocalProfile,
} from './game/network';
import {
  BotDifficulty,
  GameMode,
  GameSettings,
  GeneratorSpeed,
  ItemId,
  MapId,
  MatchSummary,
  PartyRoomState,
  PracticeMode,
  TeamChatMessage,
  UpgradeId,
} from './game/types';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BedwarsEngine | null>(null);

  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [profile, setProfile] = useState(() => loadLocalProfile());
  const [mapId, setMapId] = useState<MapId>('lighthouse');
  const [mode, setMode] = useState<GameMode>('solos');
  const [botDifficulty, setBotDifficulty] = useState<BotDifficulty>('random');
  const [generatorSpeed, setGeneratorSpeed] = useState<GeneratorSpeed>('normal');

  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [shopOpen, setShopOpen] = useState<'shop' | 'upgrades' | null>(null);
  const [chestOpen, setChestOpen] = useState<'team' | 'ender' | null>(null);
  const [inventoryOpen, setInventoryOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [partyOpen, setPartyOpen] = useState(false);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [partyRoom, setPartyRoom] = useState<PartyRoomState | null>(null);
  const [matchSummary, setMatchSummary] = useState<MatchSummary | null>(null);
  const [chatMessages, setChatMessages] = useState<TeamChatMessage[]>(
    () => networkManager.chatMessages,
  );

  const overlayOpenRef = useRef(false);
  overlayOpenRef.current = Boolean(
    shopOpen ||
      chestOpen ||
      inventoryOpen ||
      settingsOpen ||
      partyOpen ||
      leaderboardOpen ||
      matchSummary,
  );

  const startMatchFromConfig = useCallback(
    (overrides?: {
      mapId?: MapId;
      mode?: GameMode;
      generatorSpeed?: GeneratorSpeed;
      botDifficulty?: BotDifficulty;
      fillBots?: boolean;
      practiceMode?: PracticeMode;
    }) => {
      const engine = engineRef.current;
      if (!engine) return;
      setMatchSummary(null);
      setShopOpen(null);
      setChestOpen(null);
      setInventoryOpen(false);
      setSettingsOpen(false);
      setPartyOpen(false);
      setLeaderboardOpen(false);
      (document.activeElement as HTMLElement | null)?.blur?.();

      engine.startMatch({
        mapId: overrides?.mapId ?? mapId,
        mode: overrides?.mode ?? mode,
        generatorSpeed: overrides?.generatorSpeed ?? generatorSpeed,
        botDifficulty: overrides?.botDifficulty ?? botDifficulty,
        fillBots: overrides?.fillBots ?? true,
        practiceMode: overrides?.practiceMode ?? 'none',
      });
    },
    [mapId, mode, generatorSpeed, botDifficulty],
  );

  // Mount Three.js engine once
  useEffect(() => {
    if (!canvasMountRef.current) return;
    const engine = new BedwarsEngine(canvasMountRef.current, settings);
    engineRef.current = engine;

    soundEngine.setVolumes(settings.audio);
    engine.isOverlayOpen = () => overlayOpenRef.current;
    engine.onHudUpdate = (snap) => setHud(snap);
    engine.onOpenShop = (tab) => {
      engine.input.exitPointerLock();
      setShopOpen(tab);
    };
    engine.onOpenChest = (kind) => {
      engine.input.exitPointerLock();
      setChestOpen(kind);
    };
    engine.onRequestPause = () => {
      engine.setPaused(true);
      setSettingsOpen(true);
    };
    engine.onMatchEnd = (summary) => {
      setMatchSummary(summary);
      setProfile(loadLocalProfile());
    };
    engine.setPlayerSkin(loadLocalProfile().skin ?? 'steve');
    engine.emitHudSnapshot();

    // Connect Socket.io & handle ?room= and ?autostart=1
    networkManager.connect();
    networkManager.onPartyUpdate = (room) => setPartyRoom(room);
    networkManager.onTeamChatUpdate = (msgs) => setChatMessages([...msgs]);
    networkManager.onGameStart = (payload) => {
      const myId = networkManager.getSocketId() || 'local_host';
      setChestOpen(null);
      setShopOpen(null);
      setInventoryOpen(false);
      engine.startMatch({
        mapId: payload.map,
        mode: payload.mode,
        generatorSpeed: payload.generatorSpeed,
        botDifficulty: payload.botDifficulty,
        fillBots: payload.fillBots,
        practiceMode: 'none',
        playerTeam: payload.teamAssignments[myId] || 'red',
        isMultiplayer: true,
        partyMembers: payload.members,
      });
      setPartyOpen(false);
    };
    networkManager.onRemoteBlockPlace = (data) => {
      engine.placeBlockWorld(data.x, data.y, data.z, data.block, data.teamColor, true);
    };
    networkManager.onRemoteBlockBreak = (data) => {
      engine.breakBlockWorld(data.x, data.y, data.z, 'Remote', null, false, true);
    };
    networkManager.onRemoteBedDestroy = (data) => {
      engine.destroyTeamBed(data.team, data.destroyerName, false, true);
    };
    networkManager.onRemotePlayerAttack = (payload) => {
      engine.handleRemotePlayerAttack(payload);
    };
    networkManager.onRemoteChestUpdate = (data) => {
      engine.applyRemoteChestUpdate(data.team, data.storage);
    };

    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    if (roomParam) {
      setPartyOpen(true);
      void networkManager.joinParty(roomParam, loadLocalProfile().name);
    } else if (params.get('autostart') === '1') {
      engine.startMatch({
        mapId: 'lighthouse',
        mode: 'solos',
        generatorSpeed: 'normal',
        botDifficulty: 'random',
        fillBots: true,
        practiceMode: 'none',
      });
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keyboard Enter/Space on Title Screen + Esc for closing overlays
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (
        hud?.lifecycle === 'title' &&
        !overlayOpenRef.current &&
        (e.code === 'Enter' || e.code === 'Space')
      ) {
        e.preventDefault();
        startMatchFromConfig({ fillBots: true });
        return;
      }

      const invBind = settings.keybinds.inventory || 'KeyE';
      const invKeyChar = invBind.startsWith('Key')
        ? invBind.slice(3).toLowerCase()
        : invBind.toLowerCase();
      if (e.code === invBind || e.key?.toLowerCase() === invKeyChar) {
        if (chestOpen) {
          e.preventDefault();
          soundEngine.playChestClose();
          setChestOpen(null);
          engineRef.current?.input.requestPointerLock();
          engineRef.current?.emitHudSnapshot();
          return;
        }
        if (shopOpen) {
          e.preventDefault();
          setShopOpen(null);
          engineRef.current?.input.requestPointerLock();
          engineRef.current?.emitHudSnapshot();
          return;
        }
        if (inventoryOpen) {
          e.preventDefault();
          setInventoryOpen(false);
          engineRef.current?.input.requestPointerLock();
          engineRef.current?.emitHudSnapshot();
          return;
        }
        if (hud?.lifecycle === 'playing' && !hud?.isSpectating && !overlayOpenRef.current) {
          e.preventDefault();
          engineRef.current?.input.exitPointerLock();
          setInventoryOpen(true);
          engineRef.current?.emitHudSnapshot();
          return;
        }
      }

      if (e.code === 'Escape') {
        if (chestOpen) {
          soundEngine.playChestClose();
          setChestOpen(null);
          engineRef.current?.emitHudSnapshot();
        } else if (shopOpen) {
          setShopOpen(null);
          engineRef.current?.emitHudSnapshot();
        } else if (inventoryOpen) {
          setInventoryOpen(false);
          engineRef.current?.emitHudSnapshot();
        } else if (settingsOpen && hud?.lifecycle === 'paused') {
          setSettingsOpen(false);
          engineRef.current?.setPaused(false);
        } else if (settingsOpen) {
          setSettingsOpen(false);
        } else if (partyOpen) {
          setPartyOpen(false);
        } else if (leaderboardOpen) {
          setLeaderboardOpen(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    hud?.lifecycle,
    hud?.isSpectating,
    chestOpen,
    shopOpen,
    inventoryOpen,
    settingsOpen,
    partyOpen,
    leaderboardOpen,
    settings.keybinds.inventory,
    startMatchFromConfig,
  ]);

  const handleSettingsChange = (next: GameSettings) => {
    setSettings(next);
    saveSettings(next);
    engineRef.current?.applySettings(next);
  };

  const handleMapSelect = (m: MapId) => {
    setMapId(m);
    if (hud?.lifecycle === 'title') {
      engineRef.current?.loadTitleShowcase(m, mode);
    }
  };

  const handleModeSelect = (m: GameMode) => {
    setMode(m);
    if (hud?.lifecycle === 'title') {
      engineRef.current?.loadTitleShowcase(mapId, m);
    }
  };

  const handleProfileUpdate = (updated: LocalProfile) => {
    setProfile(updated);
    saveLocalProfile(updated);
    if (updated.skin) {
      engineRef.current?.setPlayerSkin(updated.skin);
    }
  };

  const handleBuyItem = (itemId: ItemId) => {
    const eng = engineRef.current;
    if (!eng) return;
    const res = purchaseShopItem(eng, itemId);
    if (res.ok) {
      soundEngine.playPurchase();
      eng.refreshViewModel();
      eng.emitHudSnapshot();
    } else {
      soundEngine.playError();
    }
  };

  const handleBuyUpgrade = (upgradeId: UpgradeId) => {
    const eng = engineRef.current;
    if (!eng) return;
    const upgrades = eng.getOwnTeamUpgrades();
    if (!upgrades) return;
    const res = purchaseTeamUpgrade(eng.bag, upgrades, upgradeId);
    if (res.ok) {
      soundEngine.playPurchase();
      eng.emitHudSnapshot();
    } else {
      soundEngine.playError();
    }
  };

  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 720,
  }));

  useEffect(() => {
    const onResize = () =>
      setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Enforce a true 16:9 (854x480 scaled) widescreen stage when viewed on narrow/portrait mobile preview
  const isPortraitMobile = viewport.w < viewport.h && viewport.w <= 900;
  const stageScale = isPortraitMobile
    ? Math.min(viewport.w / 854, viewport.h / 480)
    : 1;

  return (
    <div className="relative w-full h-full overflow-hidden bg-black flex flex-col items-center justify-center">
      {isPortraitMobile && (
        <div className="text-[10px] font-pixel text-[#AAAAAA] pb-2 select-none tracking-wider">
          BEDWARS 16:9 MOBILE PREVIEW
        </div>
      )}

      <div
        id="game-stage"
        style={
          isPortraitMobile
            ? {
                width: '854px',
                height: '480px',
                transform: `scale(${stageScale})`,
                transformOrigin: 'center center',
                flexShrink: 0,
              }
            : undefined
        }
        className={
          isPortraitMobile
            ? 'relative overflow-hidden border-2 border-[#333333] shadow-2xl'
            : 'relative w-full h-full overflow-hidden'
        }
      >
        {/* Isolated WebGL Mount Container */}
        <div
          ref={canvasMountRef}
          data-testid="voxel-canvas-container"
          className="absolute inset-0 z-0"
        />

        {/* Title Screen */}
        {hud?.lifecycle === 'title' && (
          <TitleScreen
            mapId={mapId}
            mode={mode}
            botDifficulty={botDifficulty}
            generatorSpeed={generatorSpeed}
            profile={profile}
            onChangeMap={handleMapSelect}
            onChangeMode={handleModeSelect}
            onChangeDifficulty={setBotDifficulty}
            onChangeSpeed={setGeneratorSpeed}
            onProfileUpdate={handleProfileUpdate}
            onPlayVsBots={() => startMatchFromConfig({ fillBots: true })}
            onStartPractice={(p) => startMatchFromConfig({ practiceMode: p })}
            onOpenParty={() => setPartyOpen(true)}
            onOpenLeaderboard={() => setLeaderboardOpen(true)}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        )}

        {/* Active Gameplay HUD */}
        {hud && (hud.lifecycle === 'playing' || hud.lifecycle === 'paused') && engineRef.current && (
          <GameHud
            hud={hud}
            settings={settings}
            input={engineRef.current.input}
            chatMessages={chatMessages}
            playerName={profile.name}
            onSelectSlot={(idx) => {
              engineRef.current?.selectHotbarSlot(idx);
              engineRef.current?.emitHudSnapshot();
            }}
            onOpenShop={(tab) => {
              engineRef.current?.input.exitPointerLock();
              setShopOpen(tab);
            }}
            onOpenInventory={() => {
              engineRef.current?.input.exitPointerLock();
              setInventoryOpen(true);
            }}
            onPause={() => {
              engineRef.current?.setPaused(true);
              setSettingsOpen(true);
            }}
            onResetPractice={() => engineRef.current?.resetPractice()}
            onSendTeamChat={(text, channel) => {
              networkManager.sendTeamChat({
                sender: profile.name,
                team: hud.playerTeam,
                text,
                channel,
              });
            }}
            onFocusChat={() => {
              engineRef.current?.input.exitPointerLock();
            }}
            onSpectateNext={() => engineRef.current?.spectateNextPlayer(1)}
            onSpectatePrev={() => engineRef.current?.spectateNextPlayer(-1)}
            onSpectateTarget={(id) => engineRef.current?.spectatePlayerById(id)}
            onSpectateFreeFly={() => engineRef.current?.setSpectatorFreeFly()}
            onSpectateTogglePov={() => engineRef.current?.toggleSpectatorPerspective()}
            onFinishSpectating={() => engineRef.current?.finishSpectating()}
          />
        )}

        {/* Minecraft 1.8.9 Player Inventory Modal (Opened via Inventory Keybind 'E') */}
        {inventoryOpen && hud && (
          <InventoryModal
            inventory={hud.inventory}
            hotbarIndex={hud.hotbarIndex}
            playerTeam={hud.playerTeam}
            playerSkin={hud.playerSkin}
            armorTier={hud.armorTier}
            pickaxeTier={hud.pickaxeTier}
            axeTier={hud.axeTier}
            hasShears={hud.hasShears}
            bag={hud.bag}
            onSwapSlots={(fromIdx, toIdx) => {
              engineRef.current?.swapInventorySlots(fromIdx, toIdx);
            }}
            onSelectHotbar={(idx) => {
              engineRef.current?.selectHotbarSlot(idx);
              engineRef.current?.emitHudSnapshot();
            }}
            onDropSlot={(slotIdx) => {
              engineRef.current?.dropInventorySlot(slotIdx);
            }}
            onClose={() => {
              setInventoryOpen(false);
              engineRef.current?.input.requestPointerLock();
            }}
          />
        )}

        {/* Item Shop & Team Upgrades (Accessible ONLY via Villager NPCs) */}
        {shopOpen && hud && (
          <ShopOverlay
            initialTab={shopOpen}
            bag={hud.bag}
            playerTeam={hud.playerTeam}
            pickaxeTier={hud.pickaxeTier}
            axeTier={hud.axeTier}
            inventory={hud.inventory}
            hotbarIndex={hud.hotbarIndex}
            teamUpgrades={engineRef.current?.getOwnTeamUpgrades() ?? null}
            onBuyItem={handleBuyItem}
            onBuyUpgrade={handleBuyUpgrade}
            onClose={() => {
              setShopOpen(null);
              engineRef.current?.input.requestPointerLock();
            }}
          />
        )}

        {/* Team Chest & Ender Chest Modal (Gold, Iron, Diamond, Emerald & Item Storage) */}
        {chestOpen && hud && engineRef.current && (
          <ChestModal
            kind={chestOpen}
            chest={engineRef.current.getChestStorage(chestOpen)}
            bag={hud.bag}
            inventory={hud.inventory}
            playerTeam={hud.playerTeam}
            onDepositCurrency={(currency, amount) => {
              engineRef.current?.depositCurrencyToChest(chestOpen, currency, amount);
            }}
            onWithdrawCurrency={(currency, amount) => {
              engineRef.current?.withdrawCurrencyFromChest(chestOpen, currency, amount);
            }}
            onDepositSlot={(invIdx) => {
              engineRef.current?.depositSlotToChest(chestOpen, invIdx);
            }}
            onWithdrawSlot={(chestIdx) => {
              engineRef.current?.withdrawSlotFromChest(chestOpen, chestIdx);
            }}
            onClose={() => {
              soundEngine.playChestClose();
              setChestOpen(null);
              engineRef.current?.input.requestPointerLock();
            }}
          />
        )}

        {/* Pause & Settings Modal */}
        {settingsOpen && (
          <SettingsModal
            settings={settings}
            onChange={handleSettingsChange}
            inMatch={hud?.lifecycle === 'playing' || hud?.lifecycle === 'paused'}
            onResume={() => {
              setSettingsOpen(false);
              engineRef.current?.setPaused(false);
            }}
            onLeaveMatch={() => {
              setSettingsOpen(false);
              setShopOpen(null);
              setChestOpen(null);
              setInventoryOpen(false);
              engineRef.current?.loadTitleShowcase(mapId, mode);
              document.body.dataset.state = 'title';
            }}
            onClose={() => {
              setSettingsOpen(false);
              if (hud?.lifecycle === 'paused') {
                engineRef.current?.setPaused(false);
              }
            }}
          />
        )}

        {/* Private Party Lobby */}
        {partyOpen && (
          <PartyLobbyModal
            room={partyRoom}
            playerName={profile.name}
            defaultConfig={{ map: mapId, mode, generatorSpeed, botDifficulty }}
            onClose={() => setPartyOpen(false)}
          />
        )}

        {/* Global & Friends Leaderboards */}
        {leaderboardOpen && (
          <LeaderboardModal onClose={() => setLeaderboardOpen(false)} />
        )}

        {/* Victory / Defeat Match Over Modal */}
        {matchSummary && (
          <MatchOverModal
            summary={matchSummary}
            onPlayAgain={() => startMatchFromConfig({ fillBots: true })}
            onReturnTitle={() => {
              setMatchSummary(null);
              engineRef.current?.loadTitleShowcase(mapId, mode);
              document.body.dataset.state = 'title';
            }}
          />
        )}
      </div>

      {isPortraitMobile && (
        <div className="text-[9px] font-pixel text-[#777777] pt-2 select-none">
          Rotate device horizontally for fullscreen 16:9
        </div>
      )}
    </div>
  );
}
