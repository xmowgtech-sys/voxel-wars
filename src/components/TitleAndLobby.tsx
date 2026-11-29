import React, { useEffect, useRef, useState } from 'react';
import skyPreviewImg from '../assets/images/mc_bedwars_sky_bg_1794581406764.jpg';
import { getRankTier, getTeamsForMode, TEAM_META } from '../game/bedwars';
import { LocalProfile, networkManager } from '../game/network';
import { drawSkinAvatarCanvas } from '../game/textures';
import {
  BotDifficulty,
  GameMode,
  GeneratorSpeed,
  LeaderboardEntry,
  MapId,
  MatchSummary,
  PartyRoomState,
  PracticeMode,
  SKIN_CATALOG,
  SkinId,
  TeamColor,
} from '../game/types';

function SkinAvatarPreview({
  skinId,
  size = 24,
}: {
  skinId: SkinId;
  size?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    if (canvasRef.current) {
      drawSkinAvatarCanvas(canvasRef.current, skinId, '#CC2929');
    }
  }, [skinId]);
  return (
    <canvas
      ref={canvasRef}
      width={16}
      height={20}
      style={{ width: size, height: Math.round(size * 1.25), imageRendering: 'pixelated' }}
      className="shrink-0"
    />
  );
}

const MAPS: { id: MapId; name: string; style: string }[] = [
  { id: 'lighthouse', name: 'Lighthouse', style: 'Fast-rush vertical tower' },
  { id: 'airshow', name: 'Airshow', style: 'Hot-air balloons & pearl plays' },
  { id: 'speedway', name: 'Speedway', style: 'Wide flat PvP track' },
  { id: 'void_temple', name: 'Void Temple', style: 'Multi-tiered zen pagoda' },
];

export function TitleScreen({
  mapId,
  mode,
  botDifficulty,
  generatorSpeed,
  profile,
  onChangeMap,
  onChangeMode,
  onChangeDifficulty,
  onChangeSpeed,
  onProfileUpdate,
  onPlayVsBots,
  onStartPractice,
  onOpenParty,
  onOpenLeaderboard,
  onOpenSettings,
}: {
  mapId: MapId;
  mode: GameMode;
  botDifficulty: BotDifficulty;
  generatorSpeed: GeneratorSpeed;
  profile: LocalProfile;
  onChangeMap: (m: MapId) => void;
  onChangeMode: (m: GameMode) => void;
  onChangeDifficulty: (d: BotDifficulty) => void;
  onChangeSpeed: (s: GeneratorSpeed) => void;
  onProfileUpdate: (p: LocalProfile) => void;
  onPlayVsBots: () => void;
  onStartPractice: (p: PracticeMode) => void;
  onOpenParty: () => void;
  onOpenLeaderboard: () => void;
  onOpenSettings: () => void;
}) {
  const [nameInput, setNameInput] = useState(profile.name);
  const [emailInput, setEmailInput] = useState(profile.email ?? '');
  const [accountStatus, setAccountStatus] = useState<string | null>(null);
  const [savingAccount, setSavingAccount] = useState(false);

  useEffect(() => {
    setNameInput(profile.name);
    setEmailInput(profile.email ?? '');
  }, [profile.name, profile.email]);

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAccount(true);
    const res = await networkManager.saveAccountWithEmail(nameInput, emailInput);
    onProfileUpdate(res.profile);
    setAccountStatus(res.message);
    setSavingAccount(false);
    setTimeout(() => setAccountStatus(null), 3500);
  };

  const handleGoogleSignIn = async () => {
    setSavingAccount(true);
    const res = await networkManager.signInWithGoogleCloud();
    onProfileUpdate(res.profile);
    setAccountStatus(res.message);
    setSavingAccount(false);
    setTimeout(() => setAccountStatus(null), 4000);
  };

  return (
    <div className="absolute inset-0 z-30 flex flex-col justify-between p-2.5 sm:p-4 pointer-events-none select-none font-pixel overflow-hidden">
      {/* Top Row: Iconic Minecraft 3D Blocky Stone Logo + Pulsing Yellow Splash Text + Top Buttons */}
      <div className="flex items-start justify-between gap-2">
        <div className="pointer-events-auto relative shrink-0 pt-1 pl-1 flex flex-col items-start gap-3">
          <div className="relative inline-block">
            <h1
              className="text-2xl sm:text-4xl font-bold tracking-widest text-[#DFDFDF] leading-none"
              style={{
                textShadow:
                  '0 2px 0 #9E9E9E, 0 4px 0 #666666, 0 6px 0 #3A3A3A, 0 8px 0 #1A1A1A, 4px 8px 0 #000000',
              }}
            >
              VOXELWARS
            </h1>
            <div className="mc-splash absolute -right-10 sm:-right-14 -bottom-3 text-[10px] sm:text-xs font-bold whitespace-nowrap pointer-events-none">
              1.8.9 Bedwars!
            </div>
          </div>
          <div className="inline-block bg-black/55 border border-[#444444] px-2 py-0.5 text-[8.5px] sm:text-[10px] text-[#FFFF55] pixel-shadow">
            {profile.name} · {getRankTier(profile.elo)} ({profile.elo} ELO)
          </div>
        </div>

        <div className="flex items-center gap-1.5 pointer-events-auto">
          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="mc-btn px-2.5 py-1.5 text-[10px] sm:text-xs whitespace-nowrap"
          >
            Leaderboards
          </button>
          <button
            type="button"
            onClick={onOpenParty}
            className="mc-btn px-2.5 py-1.5 text-[10px] sm:text-xs text-[#55FFFF] whitespace-nowrap"
          >
            Multiplayer Party
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="mc-btn px-2.5 py-1.5 text-[10px] sm:text-xs whitespace-nowrap"
          >
            Options...
          </button>
        </div>
      </div>

      {/* Left-Anchored Minecraft 1.8.9 Menu Panel (compact so the live 3D Minecraft floating islands dominate the right viewport!) */}
      <div className="mc-panel w-full max-w-[408px] p-2.5 sm:p-3 pointer-events-auto space-y-1.5 sm:space-y-2 overflow-y-auto max-h-[76%]">
        {/* Account Section: Username (IGN) + Email / Cloud Sync */}
        <form
          onSubmit={handleSaveAccount}
          className="bg-black/75 border border-[#555555] p-2 space-y-1.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[9px] text-[#FFFF55] truncate">
              ACCOUNT &amp; CLOUD ({profile.wins}W · {profile.bedsBroken} Beds)
            </span>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="submit"
                disabled={savingAccount}
                className="mc-btn px-2 py-0.5 text-[8.5px] text-[#55FF55]"
              >
                {savingAccount ? 'Sync...' : 'Save Account'}
              </button>
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={savingAccount}
                className="mc-btn px-2 py-0.5 text-[8.5px] text-[#55FFFF] whitespace-nowrap"
              >
                Google Sync
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <input
              type="text"
              maxLength={18}
              aria-label="Username (IGN)"
              placeholder="Username (IGN)"
              value={nameInput}
              onChange={(e) => {
                setNameInput(e.target.value);
                onProfileUpdate({ ...profile, name: e.target.value });
              }}
              className="w-full px-2 py-1 bg-black border border-[#555555] text-[10px] text-white focus:outline-none focus:border-[#FFFF55]"
            />
            <input
              type="email"
              aria-label="Email (Save/Load Account)"
              placeholder="Email (you@example.com)"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              className="w-full px-2 py-1 bg-black border border-[#555555] text-[10px] text-white focus:outline-none focus:border-[#FFFF55]"
            />
          </div>
          {accountStatus && (
            <div className="text-[8.5px] text-[#55FF55] truncate">{accountStatus}</div>
          )}
        </form>

        {/* Minecraft 1.8.9 Skin Locker: Classic Steve + 5 Skins */}
        <div
          data-testid="skin-selector-section"
          className="bg-black/75 border border-[#555555] p-1.5 space-y-1"
        >
          <div className="flex items-center justify-between">
            <span className="text-[8.5px] text-[#FFFF55]">
              SKIN LOCKER:{' '}
              <span className="text-white">
                {SKIN_CATALOG.find((s) => s.id === (profile.skin ?? 'steve'))?.name ??
                  'Classic Steve'}
              </span>
            </span>
            <span className="text-[8px] text-[#AAAAAA]">
              {SKIN_CATALOG.find((s) => s.id === (profile.skin ?? 'steve'))?.tag}
            </span>
          </div>
          <div className="grid grid-cols-6 gap-1">
            {SKIN_CATALOG.map((skin) => {
              const active = (profile.skin ?? 'steve') === skin.id;
              return (
                <button
                  key={skin.id}
                  type="button"
                  data-testid={`skin-option-${skin.id}`}
                  onClick={() => onProfileUpdate({ ...profile, skin: skin.id })}
                  className={`mc-btn p-1 flex flex-col items-center justify-center gap-0.5 ${
                    active ? 'mc-btn-active' : ''
                  }`}
                  title={`${skin.name} — ${skin.tag}`}
                >
                  <SkinAvatarPreview skinId={skin.id} size={18} />
                  <span className="text-[7px] leading-none truncate w-full text-center">
                    {skin.id === 'steve'
                      ? 'Steve'
                      : skin.id === 'alex'
                        ? 'Alex'
                        : skin.id === 'techno'
                          ? 'Crown'
                          : skin.id === 'sweat_hoodie'
                            ? 'Sweat'
                            : skin.id === 'diamond_knight'
                              ? 'Knight'
                              : 'Ender'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Map Selector with Authentic Minecraft Sky Preview Banner */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <span className="text-[9px] text-[#AAAAAA]">Map &amp; Mode</span>
            <div className="flex gap-1">
              {(
                [
                  ['solos', '1v1 Solos'],
                  ['doubles', 'Doubles'],
                  ['4v4v4v4', '4v4v4v4'],
                ] as [GameMode, string][]
              ).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => onChangeMode(m)}
                  className={`mc-btn px-2 py-0.5 text-[8.5px] whitespace-nowrap ${
                    mode === m ? 'mc-btn-active' : ''
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-1">
            {MAPS.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onChangeMap(m.id)}
                className={`mc-btn p-1 text-left relative overflow-hidden ${
                  mapId === m.id ? 'mc-btn-active' : ''
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <img
                    src={skyPreviewImg}
                    alt={m.name}
                    referrerPolicy="no-referrer"
                    className="w-5 h-5 object-cover border border-[#222222] shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-[10px] truncate leading-tight">{m.name}</div>
                    <div className="text-[7.5px] text-[#CCCCCC] truncate leading-tight">
                      {m.style}
                    </div>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Bot Difficulty & Generator Speed */}
        <div className="grid grid-cols-2 gap-1.5">
          <div>
            <div className="text-[8.5px] text-[#AAAAAA] mb-0.5">Smart Bot AI</div>
            <div className="grid grid-cols-4 gap-1">
              {(
                [
                  ['random', 'Mix'],
                  ['easy', 'Noob'],
                  ['normal', 'Norm'],
                  ['sweat', 'Sweat'],
                ] as [BotDifficulty, string][]
              ).map(([d, label]) => (
                <button
                  key={d}
                  type="button"
                  data-testid={`bot-diff-${d}`}
                  title={
                    d === 'random'
                      ? 'Random Mix: Some bots are Noobs, some Casual, some Sweats!'
                      : `All bots set to ${label}`
                  }
                  onClick={() => onChangeDifficulty(d)}
                  className={`mc-btn py-0.5 text-[8.5px] ${
                    botDifficulty === d ? 'mc-btn-active' : ''
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-[8.5px] text-[#AAAAAA] mb-0.5">Forge Speed</div>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  ['normal', 'Norm'],
                  ['fast_iron', 'Fast'],
                  ['rush', 'Rush'],
                ] as [GeneratorSpeed, string][]
              ).map(([s, label]) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => onChangeSpeed(s)}
                  className={`mc-btn py-0.5 text-[9px] ${
                    generatorSpeed === s ? 'mc-btn-active' : ''
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Separate Modes: Instant vs Smart Bots (No Queue!) vs Multiplayer Party */}
        <div className="grid grid-cols-2 gap-1.5 pt-0.5">
          <button
            type="button"
            data-start="true"
            onClick={onPlayVsBots}
            className="mc-btn py-2 px-2.5 text-[11px] text-[#55FF55] whitespace-nowrap"
          >
            Play vs Bots (Instant)
          </button>
          <button
            type="button"
            onClick={onOpenParty}
            className="mc-btn py-2 px-2.5 text-[11px] text-[#55FFFF] whitespace-nowrap"
          >
            Multiplayer Room
          </button>
        </div>

        {/* Practice Modes */}
        <div className="pt-1 border-t border-[#444444] flex items-center justify-between gap-2">
          <span className="text-[8.5px] text-[#AAAAAA]">Practice:</span>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => onStartPractice('bridging')}
              className="mc-btn px-2 py-0.5 text-[8.5px] text-[#FFFF55] whitespace-nowrap"
            >
              Bridging Timer
            </button>
            <button
              type="button"
              onClick={() => onStartPractice('sandbox')}
              className="mc-btn px-2 py-0.5 text-[8.5px] text-[#FFAA00] whitespace-nowrap"
            >
              Fireball / TNT Sandbox
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Minecraft Version Footer */}
      <div className="flex items-center justify-between text-[8.5px] sm:text-[10px] text-[#CCCCCC] pixel-shadow gap-2">
        <span>Minecraft 1.8.9 Bedwars Engine (60+ FPS)</span>
        <span className="truncate">WASD Move · Space Jump · Shift Bridge · LMB Hit · RMB Place / NPC</span>
      </div>
    </div>
  );
}

export function PartyLobbyModal({
  room,
  playerName,
  defaultConfig,
  onClose,
}: {
  room: PartyRoomState | null;
  playerName: string;
  defaultConfig: {
    map: MapId;
    mode: GameMode;
    generatorSpeed: GeneratorSpeed;
    botDifficulty: BotDifficulty;
  };
  onClose: () => void;
}) {
  const [joinCode, setJoinCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [isOnline, setIsOnline] = useState(() => networkManager.connected);

  useEffect(() => {
    setIsOnline(networkManager.connected);
    const prev = networkManager.onConnectionChange;
    networkManager.onConnectionChange = (c) => {
      setIsOnline(c);
      prev?.(c);
    };
    return () => {
      networkManager.onConnectionChange = prev;
    };
  }, []);

  const parseCodeOrUrl = (raw: string): string => {
    const trimmed = raw.trim();
    const match = trimmed.match(/[?&]room=([A-Za-z0-9]{4,6})/i);
    if (match) return match[1].toUpperCase();
    return trimmed.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6);
  };

  const handleCreate = async () => {
    setError(null);
    setBusy(true);
    try {
      await networkManager.createParty(playerName, {
        ...defaultConfig,
        fillBots: true,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = parseCodeOrUrl(joinCode);
    if (!code) return;
    setError(null);
    setBusy(true);
    try {
      const res = await networkManager.joinParty(code, playerName);
      if (!res.ok) setError(res.error || 'Could not join party');
    } finally {
      setBusy(false);
    }
  };

  const copyInvite = () => {
    if (!room) return;
    const url = `${window.location.origin}${window.location.pathname}?room=${room.code}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const mySocketId = networkManager.getSocketId() || 'local_host';
  const isHost = room
    ? room.hostId === mySocketId || room.hostId === 'local_host'
    : false;
  const availableTeams: TeamColor[] = room ? getTeamsForMode(room.mode) : [];
  const myMember = room?.members.find((m) => m.id === mySocketId) ?? null;

  return (
    <div
      className="absolute inset-0 z-50 flex items-center justify-center p-3 sm:p-4 font-pixel select-none"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.78)' }}
      role="dialog"
      aria-label="Private Party"
    >
      <div className="mc-panel w-full max-w-xl p-5 text-white space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-[#555555] pb-2.5 gap-2">
          <div className="flex items-center gap-2.5">
            <h2 className="text-base text-[#FFFF55] pixel-shadow">
              Multiplayer Party Lobby
            </h2>
            <span
              className={`text-[9px] px-1.5 py-0.5 border ${
                isOnline
                  ? 'border-[#55FF55] text-[#55FF55] bg-black/70'
                  : 'border-[#FFFF55] text-[#FFFF55] bg-black/70'
              }`}
            >
              {isOnline ? 'ONLINE' : 'CONNECTING...'}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Party Lobby"
            className="mc-btn px-2.5 py-1 text-xs"
          >
            X
          </button>
        </div>

        {!room ? (
          <div className="space-y-4">
            <p className="text-[10px] text-[#CCCCCC] leading-relaxed">
              Create a room and share the 5-letter code or Invite Link with friends. Play on the same team in Doubles / 4v4v4v4 or battle each other in Solos!
            </p>
            <button
              type="button"
              disabled={busy}
              data-testid="party-create-btn"
              onClick={handleCreate}
              className="mc-btn w-full py-3 text-xs text-[#55FF55] disabled:opacity-60"
            >
              {busy ? 'Creating Party...' : 'Create Private Party (Generate 5-Char Code)'}
            </button>

            <form onSubmit={handleJoin} className="flex gap-2">
              <input
                type="text"
                placeholder="Enter Code (e.g. BW7K2) or paste Invite Link"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value)}
                className="flex-1 px-3 py-2 bg-black border-2 border-[#555555] text-xs text-white"
              />
              <button
                type="submit"
                disabled={busy}
                className="mc-btn px-4 py-2 text-xs text-[#55FFFF] disabled:opacity-60"
              >
                {busy ? 'Joining...' : 'Join Room'}
              </button>
            </form>
            {error && <div className="text-xs text-[#FF5555]">{error}</div>}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-black/80 border-2 border-[#555555] p-3">
              <div>
                <div className="text-[10px] text-[#AAAAAA]">Party Room Code (Share With Friends)</div>
                <div
                  data-testid="party-room-code"
                  className="text-2xl text-[#FFFF55] tracking-widest mt-0.5"
                >
                  {room.code}
                </div>
              </div>
              <button
                type="button"
                onClick={copyInvite}
                className="mc-btn px-3 py-2 text-xs text-[#55FFFF]"
              >
                {copied ? 'Copied Invite URL!' : 'Copy Invite Link'}
              </button>
            </div>

            {isHost && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <label className="bg-black/70 p-2 border border-[#555555]">
                  <span className="text-[#AAAAAA] block mb-1 text-[10px]">Map</span>
                  <select
                    value={room.map}
                    onChange={(e) =>
                      networkManager.updateParty({ map: e.target.value as MapId })
                    }
                    className="w-full bg-[#222222] text-white p-1 text-xs border border-[#555555]"
                  >
                    {MAPS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="bg-black/70 p-2 border border-[#555555]">
                  <span className="text-[#AAAAAA] block mb-1 text-[10px]">Mode</span>
                  <select
                    value={room.mode}
                    onChange={(e) =>
                      networkManager.updateParty({ mode: e.target.value as GameMode })
                    }
                    className="w-full bg-[#222222] text-white p-1 text-xs border border-[#555555]"
                  >
                    <option value="solos">Solos</option>
                    <option value="doubles">Doubles</option>
                    <option value="4v4v4v4">4v4v4v4</option>
                  </select>
                </label>

                <label className="bg-black/70 p-2 border border-[#555555]">
                  <span className="text-[#AAAAAA] block mb-1 text-[10px]">Gen Speed</span>
                  <select
                    value={room.generatorSpeed}
                    onChange={(e) =>
                      networkManager.updateParty({
                        generatorSpeed: e.target.value as GeneratorSpeed,
                      })
                    }
                    className="w-full bg-[#222222] text-white p-1 text-xs border border-[#555555]"
                  >
                    <option value="normal">Normal</option>
                    <option value="fast_iron">Fast Iron</option>
                    <option value="rush">Rush Mode</option>
                  </select>
                </label>

                <label className="bg-black/70 p-2 border border-[#555555]">
                  <span className="text-[#AAAAAA] block mb-1 text-[10px]">Bot AI</span>
                  <select
                    value={room.botDifficulty}
                    onChange={(e) =>
                      networkManager.updateParty({
                        botDifficulty: e.target.value as BotDifficulty,
                      })
                    }
                    className="w-full bg-[#222222] text-white p-1 text-xs border border-[#555555]"
                  >
                    <option value="random">Random Mix</option>
                    <option value="easy">Noob</option>
                    <option value="normal">Casual</option>
                    <option value="sweat">Sweat</option>
                  </select>
                </label>
              </div>
            )}

            {/* Pick Your Team Color */}
            <div className="bg-black/70 border border-[#555555] p-2.5 space-y-1.5">
              <div className="flex items-center justify-between text-[10px] text-[#AAAAAA]">
                <span>Pick Your Team (Team Up With Friends!)</span>
                <span className="text-[#FFFF55] uppercase">
                  Current: {myMember?.team ?? 'Auto'}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {availableTeams.map((t) => {
                  const meta = TEAM_META[t];
                  const selected = myMember?.team === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      data-testid={`party-team-${t}`}
                      onClick={() => networkManager.setPartyTeam(t)}
                      className={`mc-btn px-2.5 py-1 text-[10px] flex items-center gap-1.5 ${
                        selected ? 'mc-btn-active' : ''
                      }`}
                    >
                      <span
                        className="inline-block w-2.5 h-2.5 border border-black"
                        style={{ backgroundColor: meta.hex }}
                      />
                      <span>{meta.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[10px] text-[#AAAAAA]">
                <span>Party Members ({room.members.length})</span>
                <button
                  type="button"
                  onClick={() =>
                    isHost &&
                    networkManager.updateParty({ fillBots: !room.fillBots })
                  }
                  className="mc-btn px-2 py-0.5 text-[9px]"
                >
                  {room.fillBots ? 'Bots Fill Empty Slots: ON' : 'Players Only'}
                </button>
              </div>
              <div className="max-h-36 overflow-y-auto space-y-1">
                {room.members.map((m) => (
                  <div
                    key={m.id}
                    className="px-3 py-2 bg-black/70 border border-[#555555] flex items-center justify-between text-xs"
                  >
                    <span className="text-white">
                      {m.isHost ? '[HOST] ' : ''}
                      {m.name}
                    </span>
                    <span
                      className="capitalize font-bold"
                      style={{ color: m.team ? TEAM_META[m.team].hex : '#FFFF55' }}
                    >
                      {m.team || 'Auto'}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => networkManager.leaveParty()}
                className="mc-btn px-4 py-2 text-xs"
              >
                Leave Party
              </button>
              {isHost ? (
                <button
                  type="button"
                  data-testid="party-start-match"
                  onClick={() => networkManager.startPartyMatch()}
                  className="mc-btn flex-1 py-2 text-xs text-[#55FF55]"
                >
                  Start Party Match
                </button>
              ) : (
                <div className="flex-1 flex items-center justify-center text-[10px] text-[#AAAAAA] bg-black/60 border border-[#444444]">
                  Waiting for Host to start match...
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function LeaderboardModal({
  onClose,
}: {
  onClose: () => void;
}) {
  const [tab, setTab] = useState<'all' | 'daily' | 'weekly' | 'friends'>('all');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    networkManager.fetchLeaderboard(tab).then((data) => {
      if (active) {
        setEntries(data);
        setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [tab]);

  return (
    <div
      className="absolute inset-0 z-50 flex items-center justify-center p-3 sm:p-4 font-pixel select-none"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.78)' }}
      role="dialog"
      aria-label="Global Leaderboards"
    >
      <div className="mc-panel w-full max-w-3xl p-5 text-white flex flex-col max-h-[88vh]">
        <div className="flex items-center justify-between pb-2.5 border-b border-[#555555]">
          <h2 className="text-base text-[#FFFF55] pixel-shadow">
            Hypixel Bedwars Leaderboards
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Leaderboards"
            className="mc-btn px-2.5 py-1 text-xs"
          >
            X
          </button>
        </div>

        <div className="flex items-center gap-2 py-3">
          {(
            [
              ['all', 'All-Time'],
              ['daily', 'Daily'],
              ['weekly', 'Weekly'],
              ['friends', 'Friends'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`mc-btn px-3 py-1.5 text-xs ${
                tab === id ? 'mc-btn-active' : ''
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Top 3 Podium */}
        {!loading && entries.length > 0 && (
          <div className="grid grid-cols-3 gap-2 pb-3">
            {entries.slice(0, 3).map((e, idx) => (
              <div
                key={e.id}
                className="bg-black/80 border-2 border-[#555555] p-2.5 text-center"
              >
                <div className="text-[10px] text-[#FFFF55]">
                  #{idx + 1} · {e.rank}
                </div>
                <div className="text-xs text-white truncate mt-0.5">{e.name}</div>
                <div className="text-sm text-[#55FF55] mt-1">{e.elo} ELO</div>
                <div className="text-[10px] text-[#AAAAAA]">
                  {e.bedsBroken} Beds · {e.winStreak} WS
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="flex-1 overflow-y-auto border-2 border-[#555555] bg-black/75">
          {loading ? (
            <div className="p-8 text-center text-xs text-[#AAAAAA]">Loading...</div>
          ) : entries.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#AAAAAA]">No entries yet.</div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-[#222222] text-[#FFFF55] sticky top-0">
                <tr>
                  <th className="py-2 px-3">#</th>
                  <th className="py-2 px-3">Player</th>
                  <th className="py-2 px-3">Division</th>
                  <th className="py-2 px-3 text-right">ELO</th>
                  <th className="py-2 px-3 text-right">Beds</th>
                  <th className="py-2 px-3 text-right">Finals</th>
                  <th className="py-2 px-3 text-right">W/L</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#333333]">
                {entries.map((e, i) => {
                  const ratio =
                    e.losses > 0 ? (e.wins / e.losses).toFixed(2) : e.wins.toFixed(2);
                  return (
                    <tr key={e.id} className="hover:bg-[#222222]">
                      <td className="py-2 px-3 text-[#AAAAAA]">{i + 1}</td>
                      <td className="py-2 px-3 text-white">{e.name}</td>
                      <td className="py-2 px-3 text-[#55FFFF]">{e.rank}</td>
                      <td className="py-2 px-3 text-right text-[#55FF55]">{e.elo}</td>
                      <td className="py-2 px-3 text-right">{e.bedsBroken}</td>
                      <td className="py-2 px-3 text-right">{e.finalKills}</td>
                      <td className="py-2 px-3 text-right">{ratio}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

export function MatchOverModal({
  summary,
  onPlayAgain,
  onReturnTitle,
}: {
  summary: MatchSummary;
  onPlayAgain: () => void;
  onReturnTitle: () => void;
}) {
  return (
    <div
      className="absolute inset-0 z-50 flex items-center justify-center p-3 sm:p-4 font-pixel select-none"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.82)' }}
      role="dialog"
      aria-label="Match Results"
    >
      <div className="mc-panel w-full max-w-md p-6 text-center space-y-5">
        <div>
          <div
            className={`text-3xl pixel-shadow ${
              summary.victory ? 'text-[#FFFF55]' : 'text-[#FF5555]'
            }`}
          >
            {summary.victory ? 'VICTORY!' : 'GAME OVER'}
          </div>
          <div className="text-xs text-[#AAAAAA] mt-1">
            {summary.rank} · {summary.newElo} ELO ({summary.eloDelta >= 0 ? '+' : ''}
            {summary.eloDelta})
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="bg-black/80 border-2 border-[#555555] p-3">
            <div className="text-[10px] text-[#AAAAAA]">Beds</div>
            <div className="text-lg text-white mt-1">{summary.bedsBroken}</div>
          </div>
          <div className="bg-black/80 border-2 border-[#555555] p-3">
            <div className="text-[10px] text-[#AAAAAA]">Finals</div>
            <div className="text-lg text-[#FFFF55] mt-1">{summary.finalKills}</div>
          </div>
          <div className="bg-black/80 border-2 border-[#555555] p-3">
            <div className="text-[10px] text-[#AAAAAA]">Kills</div>
            <div className="text-lg text-[#55FF55] mt-1">{summary.kills}</div>
          </div>
        </div>

        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={onReturnTitle}
            className="mc-btn flex-1 py-2.5 text-xs"
          >
            Title Screen
          </button>
          <button
            type="button"
            data-start="true"
            onClick={onPlayAgain}
            className="mc-btn flex-1 py-2.5 text-xs text-[#55FF55]"
          >
            Play Again
          </button>
        </div>
      </div>
    </div>
  );
}
