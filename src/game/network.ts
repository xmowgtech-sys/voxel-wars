import { io, Socket } from 'socket.io-client';
import {
  auth,
  loadCloudUserProfile,
  saveCloudUserProfile,
  signInWithGoogleAccount,
} from '../firebase';
import {
  appendTeamChatMessageIdempotent,
  calculateEloDelta,
  getRankTier,
  sanitizeTeamChatMessage,
} from './bedwars';
import {
  ArmorTier,
  BlockType,
  BotDifficulty,
  ChatChannel,
  ChestStorageState,
  GameMode,
  GeneratorSpeed,
  LeaderboardEntry,
  MapId,
  PartyMember,
  PartyRoomState,
  SkinId,
  TeamChatMessage,
  TeamColor,
} from './types';

export interface RemotePlayerState {
  id: string;
  name: string;
  team: TeamColor;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  hp: number;
  crouching: boolean;
  swinging: boolean;
  heldItem: string | null;
  skinId?: SkinId;
  armorTier?: ArmorTier;
}

export interface RemotePlayerAttackPayload {
  attackerId?: string;
  targetId: string;
  damage: number;
  attackerName: string;
  attackerTeam: TeamColor;
  attackerX: number;
  attackerZ: number;
  attackerYaw: number;
  attackerVx: number;
  attackerVz: number;
  attackerSprinting: boolean;
  knockbackLevel: number;
  weaponLabel?: string;
}

const PROFILE_KEY = 'voxelwars_profile_v1';
const LOCAL_LEADERBOARD_KEY = 'voxelwars_leaderboard_v1';

const SEED_LEADERBOARD: LeaderboardEntry[] = [
  {
    id: 'seed_1',
    name: 'TechnoBridge',
    elo: 2340,
    rank: 'Bedwars Master',
    bedsBroken: 412,
    finalKills: 685,
    wins: 290,
    losses: 64,
    winStreak: 14,
    isFriend: true,
    updatedAt: Date.now() - 1000 * 60 * 30,
  },
  {
    id: 'seed_2',
    name: 'NinjaBridger99',
    elo: 2015,
    rank: 'Diamond',
    bedsBroken: 298,
    finalKills: 470,
    wins: 210,
    losses: 88,
    winStreak: 7,
    isFriend: true,
    updatedAt: Date.now() - 1000 * 60 * 120,
  },
  {
    id: 'seed_3',
    name: 'VoidClutch',
    elo: 1840,
    rank: 'Diamond',
    bedsBroken: 230,
    finalKills: 342,
    wins: 165,
    losses: 95,
    winStreak: 4,
    isFriend: false,
    updatedAt: Date.now() - 1000 * 3600 * 5,
  },
  {
    id: 'seed_4',
    name: 'FireballJumper',
    elo: 1580,
    rank: 'Gold',
    bedsBroken: 154,
    finalKills: 229,
    wins: 118,
    losses: 92,
    winStreak: 3,
    isFriend: true,
    updatedAt: Date.now() - 1000 * 3600 * 24,
  },
  {
    id: 'seed_5',
    name: 'ObsidianWall',
    elo: 1320,
    rank: 'Silver',
    bedsBroken: 89,
    finalKills: 141,
    wins: 72,
    losses: 70,
    winStreak: 2,
    isFriend: false,
    updatedAt: Date.now() - 1000 * 3600 * 72,
  },
];

export interface LocalProfile {
  id: string;
  name: string;
  email?: string;
  uid?: string;
  skin?: SkinId;
  elo: number;
  bedsBroken: number;
  finalKills: number;
  kills?: number;
  wins: number;
  losses: number;
  winStreak: number;
  bestBridgeMs?: number;
}

export function loadLocalProfile(): LocalProfile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as LocalProfile;
      if (!parsed.skin) parsed.skin = 'steve';
      return parsed;
    }
  } catch {
    // ignore
  }
  const profile: LocalProfile = {
    id: `player_${Math.random().toString(36).slice(2, 8)}`,
    name: 'StevePvP',
    email: '',
    skin: 'steve',
    elo: 1200,
    bedsBroken: 0,
    finalKills: 0,
    kills: 0,
    wins: 0,
    losses: 0,
    winStreak: 0,
  };
  saveLocalProfile(profile);
  return profile;
}

export function saveLocalProfile(profile: LocalProfile) {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // ignore
  }
}

export class NetworkManager {
  private socket: Socket | null = null;
  public connected = false;
  public currentRoom: PartyRoomState | null = null;
  public activeTeam: TeamColor = 'red';
  public remotePlayers = new Map<string, RemotePlayerState>();
  public chatMessages: TeamChatMessage[] = [];

  public onConnectionChange?: (connected: boolean) => void;
  public onPartyUpdate?: (room: PartyRoomState | null) => void;
  public onGameStart?: (payload: {
    map: MapId;
    mode: GameMode;
    generatorSpeed: GeneratorSpeed;
    botDifficulty: BotDifficulty;
    fillBots: boolean;
    teamAssignments: Record<string, TeamColor>;
    members?: PartyMember[];
  }) => void;
  public onRemoteBlockPlace?: (data: {
    x: number;
    y: number;
    z: number;
    block: BlockType;
    teamColor?: TeamColor;
  }) => void;
  public onRemoteBlockBreak?: (data: { x: number; y: number; z: number }) => void;
  public onRemoteBedDestroy?: (data: { team: TeamColor; destroyerName: string }) => void;
  public onRemotePlayerAttack?: (data: RemotePlayerAttackPayload) => void;
  public onRemoteChestUpdate?: (data: { team: TeamColor; storage: ChestStorageState }) => void;
  public onChatMessage?: (data: { sender: string; text: string }) => void;
  public onTeamChatUpdate?: (messages: TeamChatMessage[]) => void;
  public onMatchmakingStatus?: (status: { queued: boolean; mode?: GameMode; count?: number }) => void;

  connect() {
    if (this.socket) return;
    try {
      this.socket = io({
        transports: ['polling', 'websocket'],
        reconnection: true,
        reconnectionAttempts: Infinity,
        reconnectionDelay: 600,
        timeout: 8000,
      });

      this.socket.on('connect', () => {
        this.connected = true;
        this.onConnectionChange?.(true);
        this.socket?.emit('team-chat:join', {
          code: this.currentRoom?.code || 'GLOBAL',
          team: this.activeTeam,
        });
      });

      this.socket.on('disconnect', () => {
        this.connected = false;
        this.onConnectionChange?.(false);
      });

      this.socket.on('party:state', (room: PartyRoomState | null) => {
        this.currentRoom = room;
        this.onPartyUpdate?.(room);
      });

      this.socket.on('game:start', (payload) => {
        this.onGameStart?.(payload);
      });

      this.socket.on('player:state', (state: RemotePlayerState) => {
        if (state.id !== this.socket?.id) {
          this.remotePlayers.set(state.id, state);
        }
      });

      this.socket.on('player:left', (id: string) => {
        this.remotePlayers.delete(id);
      });

      this.socket.on('player:attack', (data: RemotePlayerAttackPayload) => {
        if (!data.targetId || data.targetId === this.socket?.id) {
          this.onRemotePlayerAttack?.(data);
        }
      });

      this.socket.on('chest:update', (data: { team: TeamColor; storage: ChestStorageState }) => {
        this.onRemoteChestUpdate?.(data);
      });

      this.socket.on('block:place', (data) => {
        this.onRemoteBlockPlace?.(data);
      });

      this.socket.on('block:break', (data) => {
        this.onRemoteBlockBreak?.(data);
      });

      this.socket.on('bed:destroy', (data) => {
        this.onRemoteBedDestroy?.(data);
      });

      this.socket.on('team-chat:history', (history: TeamChatMessage[]) => {
        if (!Array.isArray(history)) return;
        let merged = [...this.chatMessages];
        for (const msg of history) {
          const clean = sanitizeTeamChatMessage(msg);
          if (clean) {
            merged = appendTeamChatMessageIdempotent(merged, clean, 50);
          }
        }
        this.chatMessages = merged;
        this.onTeamChatUpdate?.(this.chatMessages);
      });

      this.socket.on('team-chat:message', (msg: TeamChatMessage) => {
        const clean = sanitizeTeamChatMessage(msg);
        if (!clean) return;
        this.chatMessages = appendTeamChatMessageIdempotent(
          this.chatMessages,
          clean,
          50,
        );
        this.onTeamChatUpdate?.(this.chatMessages);
      });

      this.socket.on('chat:message', (data) => {
        this.onChatMessage?.(data);
      });

      this.socket.on('matchmaking:status', (status) => {
        this.onMatchmakingStatus?.(status);
      });
    } catch {
      this.connected = false;
    }
  }

  waitUntilConnected(timeoutMs = 4500): Promise<boolean> {
    if (!this.socket) this.connect();
    if (this.connected && this.socket?.connected) {
      return Promise.resolve(true);
    }
    return new Promise((resolve) => {
      if (!this.socket) {
        resolve(false);
        return;
      }
      let settled = false;
      const onConnect = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(true);
      };
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        this.socket?.off('connect', onConnect);
        resolve(Boolean(this.connected && this.socket?.connected));
      }, timeoutMs);
      this.socket.once('connect', onConnect);
    });
  }

  getSocketId(): string | null {
    return this.socket?.id ?? null;
  }

  async saveAccountWithEmail(
    username: string,
    email: string,
  ): Promise<{ ok: boolean; profile: LocalProfile; message: string }> {
    const cleanName = username.trim().slice(0, 18) || 'StevePvP';
    const cleanEmail = email.trim().toLowerCase();
    const current = loadLocalProfile();
    current.name = cleanName;
    if (cleanEmail) current.email = cleanEmail;
    saveLocalProfile(current);

    if (cleanEmail && cleanEmail.includes('@')) {
      try {
        // First check if an existing account with higher stats exists on server for this email
        const getRes = await fetch(
          `/api/account?email=${encodeURIComponent(cleanEmail)}`,
        );
        if (getRes.ok) {
          const data = await getRes.json();
          if (data.account && data.account.wins > current.wins) {
            const merged: LocalProfile = {
              id: data.account.id || current.id,
              name: cleanName || data.account.username,
              email: cleanEmail,
              elo: Math.max(current.elo, data.account.elo ?? 1200),
              bedsBroken: Math.max(
                current.bedsBroken,
                data.account.bedsBroken ?? 0,
              ),
              finalKills: Math.max(
                current.finalKills,
                data.account.finalKills ?? 0,
              ),
              wins: Math.max(current.wins, data.account.wins ?? 0),
              losses: Math.max(current.losses, data.account.losses ?? 0),
              winStreak: Math.max(
                current.winStreak,
                data.account.winStreak ?? 0,
              ),
            };
            saveLocalProfile(merged);
            await fetch('/api/account', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                ...merged,
                username: merged.name,
              }),
            });
            return {
              ok: true,
              profile: merged,
              message: `Account synced for ${cleanEmail}`,
            };
          }
        }

        const postRes = await fetch('/api/account', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...current,
            username: cleanName,
            email: cleanEmail,
          }),
        });
        if (postRes.ok) {
          if (auth.currentUser) {
            await saveCloudUserProfile({
              username: cleanName,
              email: cleanEmail,
              elo: current.elo,
              bedsBroken: current.bedsBroken,
              finalKills: current.finalKills,
              wins: current.wins,
              losses: current.losses,
              winStreak: current.winStreak,
            });
          }
          return {
            ok: true,
            profile: current,
            message: `Saved ${cleanName} (${cleanEmail})`,
          };
        }
      } catch {
        // fallback to localStorage
      }
    }

    return {
      ok: true,
      profile: current,
      message: cleanEmail
        ? `Saved locally (${cleanName})`
        : `Username updated to ${cleanName}`,
    };
  }

  async signInWithGoogleCloud(): Promise<{
    ok: boolean;
    profile: LocalProfile;
    message: string;
  }> {
    const current = loadLocalProfile();
    const user = await signInWithGoogleAccount();
    if (!user) {
      return {
        ok: false,
        profile: current,
        message: 'Google Sign-In popup closed or blocked',
      };
    }
    const cloud = await loadCloudUserProfile(user.uid);
    const merged: LocalProfile = {
      id: user.uid,
      uid: user.uid,
      name: cloud?.username || current.name || user.displayName?.slice(0, 18) || 'StevePvP',
      email: user.email || cloud?.email || current.email || '',
      elo: Math.max(current.elo, cloud?.elo ?? 1200),
      bedsBroken: Math.max(current.bedsBroken, cloud?.bedsBroken ?? 0),
      finalKills: Math.max(current.finalKills, cloud?.finalKills ?? 0),
      wins: Math.max(current.wins, cloud?.wins ?? 0),
      losses: Math.max(current.losses, cloud?.losses ?? 0),
      winStreak: Math.max(current.winStreak, cloud?.winStreak ?? 0),
    };
    saveLocalProfile(merged);
    await saveCloudUserProfile({
      username: merged.name,
      email: merged.email || '',
      elo: merged.elo,
      bedsBroken: merged.bedsBroken,
      finalKills: merged.finalKills,
      wins: merged.wins,
      losses: merged.losses,
      winStreak: merged.winStreak,
    });
    return {
      ok: true,
      profile: merged,
      message: `Cloud synced (${merged.email || merged.name})`,
    };
  }

  async createParty(
    playerName: string,
    config: {
      map: MapId;
      mode: GameMode;
      generatorSpeed: GeneratorSpeed;
      botDifficulty: BotDifficulty;
      fillBots: boolean;
    },
  ): Promise<PartyRoomState> {
    await this.waitUntilConnected(4000);
    return new Promise((resolve) => {
      if (this.socket && this.connected) {
        this.socket.emit('party:create', { playerName, ...config }, (room: PartyRoomState) => {
          this.currentRoom = room;
          this.onPartyUpdate?.(room);
          resolve(room);
        });
      } else {
        const code = Math.random().toString(36).substring(2, 7).toUpperCase();
        const localRoom: PartyRoomState = {
          code,
          hostId: 'local_host',
          ...config,
          members: [{ id: 'local_host', name: playerName, isHost: true, team: 'red' }],
          started: false,
        };
        this.currentRoom = localRoom;
        this.onPartyUpdate?.(localRoom);
        resolve(localRoom);
      }
    });
  }

  async joinParty(
    code: string,
    playerName: string,
  ): Promise<{ ok: boolean; room?: PartyRoomState; error?: string }> {
    await this.waitUntilConnected(4500);
    return new Promise((resolve) => {
      if (this.socket && this.connected) {
        this.socket.emit(
          'party:join',
          { code: code.toUpperCase().trim(), playerName },
          (res: { ok: boolean; room?: PartyRoomState; error?: string }) => {
            if (res.ok && res.room) {
              this.currentRoom = res.room;
              this.onPartyUpdate?.(res.room);
            }
            resolve(res);
          },
        );
      } else {
        resolve({ ok: false, error: 'Could not reach multiplayer server. Please refresh and retry.' });
      }
    });
  }

  setPartyTeam(team: TeamColor) {
    if (!this.currentRoom) return;
    if (this.socket && this.connected) {
      this.socket.emit('party:set-team', { code: this.currentRoom.code, team });
    } else {
      const me = this.currentRoom.members.find((m) => m.id === 'local_host');
      if (me) me.team = team;
      this.onPartyUpdate?.({ ...this.currentRoom });
    }
  }

  updateParty(patch: Partial<Pick<PartyRoomState, 'map' | 'mode' | 'generatorSpeed' | 'botDifficulty' | 'fillBots'>>) {
    if (this.currentRoom) {
      this.currentRoom = { ...this.currentRoom, ...patch };
      this.onPartyUpdate?.(this.currentRoom);
    }
    if (this.socket && this.connected && this.currentRoom) {
      this.socket.emit('party:update', { code: this.currentRoom.code, patch });
    }
  }

  startPartyMatch() {
    if (this.socket && this.connected && this.currentRoom) {
      this.socket.emit('party:start', { code: this.currentRoom.code });
    } else if (this.currentRoom) {
      this.onGameStart?.({
        map: this.currentRoom.map,
        mode: this.currentRoom.mode,
        generatorSpeed: this.currentRoom.generatorSpeed,
        botDifficulty: this.currentRoom.botDifficulty,
        fillBots: this.currentRoom.fillBots,
        teamAssignments: { local_host: this.currentRoom.members[0]?.team ?? 'red' },
        members: this.currentRoom.members,
      });
    }
  }

  leaveParty() {
    if (this.socket && this.connected && this.currentRoom) {
      this.socket.emit('party:leave', { code: this.currentRoom.code });
    }
    this.currentRoom = null;
    this.remotePlayers.clear();
    this.onPartyUpdate?.(null);
  }

  sendPlayerState(state: Omit<RemotePlayerState, 'id'>) {
    if (this.socket && this.connected && this.currentRoom) {
      this.socket.emit('player:state', { code: this.currentRoom.code, state });
    }
  }

  emitPlayerAttack(payload: Omit<RemotePlayerAttackPayload, 'attackerId'>) {
    if (this.socket && this.connected && this.currentRoom) {
      this.socket.emit('player:attack', {
        code: this.currentRoom.code,
        ...payload,
      });
    }
  }

  emitChestUpdate(team: TeamColor, storage: ChestStorageState) {
    if (this.socket && this.connected && this.currentRoom) {
      this.socket.emit('chest:update', {
        code: this.currentRoom.code,
        team,
        storage,
      });
    }
  }

  emitBlockPlace(x: number, y: number, z: number, block: BlockType, teamColor?: TeamColor) {
    if (this.socket && this.connected && this.currentRoom) {
      this.socket.emit('block:place', { code: this.currentRoom.code, x, y, z, block, teamColor });
    }
  }

  emitBlockBreak(x: number, y: number, z: number) {
    if (this.socket && this.connected && this.currentRoom) {
      this.socket.emit('block:break', { code: this.currentRoom.code, x, y, z });
    }
  }

  emitBedDestroy(team: TeamColor, destroyerName: string) {
    if (this.socket && this.connected && this.currentRoom) {
      this.socket.emit('bed:destroy', { code: this.currentRoom.code, team, destroyerName });
    }
  }

  syncTeamChannel(team: TeamColor) {
    this.activeTeam = team;
    if (this.socket && this.connected) {
      this.socket.emit('team-chat:join', {
        code: this.currentRoom?.code || 'GLOBAL',
        team,
      });
    }
  }

  sendTeamChat(params: {
    sender: string;
    team: TeamColor;
    text: string;
    channel?: ChatChannel;
  }): TeamChatMessage | null {
    const roomCode = this.currentRoom?.code || 'GLOBAL';
    const sanitized = sanitizeTeamChatMessage({
      roomCode,
      team: params.team,
      channel: params.channel ?? 'team',
      sender: params.sender,
      text: params.text,
    });
    if (!sanitized) return null;

    // Optimistic local state update (reconciled idempotently by message ID when broadcast arrives)
    this.chatMessages = appendTeamChatMessageIdempotent(
      this.chatMessages,
      sanitized,
      50,
    );
    this.onTeamChatUpdate?.(this.chatMessages);

    if (this.socket && this.connected) {
      this.socket.emit('team-chat:send', sanitized);
    }
    return sanitized;
  }

  sendChat(sender: string, text: string) {
    this.sendTeamChat({
      sender,
      team: this.activeTeam,
      text,
      channel: 'team',
    });
  }

  async fetchLeaderboard(tab: 'all' | 'daily' | 'weekly' | 'friends'): Promise<LeaderboardEntry[]> {
    try {
      const res = await fetch(`/api/leaderboard?tab=${tab}`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.entries)) {
          return data.entries;
        }
      }
    } catch {
      // fallback below
    }
    return this.getLocalLeaderboard(tab);
  }

  getLocalLeaderboard(tab: 'all' | 'daily' | 'weekly' | 'friends'): LeaderboardEntry[] {
    let entries: LeaderboardEntry[] = [];
    try {
      const raw = localStorage.getItem(LOCAL_LEADERBOARD_KEY);
      entries = raw ? JSON.parse(raw) : [];
    } catch {
      entries = [];
    }
    if (entries.length === 0) entries = [...SEED_LEADERBOARD];

    const prof = loadLocalProfile();
    const idx = entries.findIndex((e) => e.id === prof.id);
    const selfEntry: LeaderboardEntry = {
      id: prof.id,
      name: prof.name,
      elo: prof.elo,
      rank: getRankTier(prof.elo),
      bedsBroken: prof.bedsBroken,
      finalKills: prof.finalKills,
      wins: prof.wins,
      losses: prof.losses,
      winStreak: prof.winStreak,
      isFriend: true,
      updatedAt: Date.now(),
    };
    if (idx >= 0) entries[idx] = selfEntry;
    else entries.push(selfEntry);

    const now = Date.now();
    const filtered = entries.filter((e) => {
      if (tab === 'friends') return e.isFriend || e.id === prof.id;
      if (tab === 'daily') return now - e.updatedAt <= 86400 * 1000;
      if (tab === 'weekly') return now - e.updatedAt <= 7 * 86400 * 1000;
      return true;
    });
    return filtered.sort((a, b) => b.elo - a.elo);
  }

  async recordMatchResult(params: {
    victory: boolean;
    bedsBroken: number;
    finalKills: number;
    kills: number;
  }): Promise<{ eloDelta: number; profile: LocalProfile }> {
    const profile = loadLocalProfile();
    const eloDelta = calculateEloDelta({
      ...params,
      currentElo: profile.elo,
    });
    profile.elo = Math.max(800, profile.elo + eloDelta);
    profile.bedsBroken += params.bedsBroken;
    profile.finalKills += params.finalKills;
    profile.kills = (profile.kills ?? 0) + params.kills;
    if (params.victory) {
      profile.wins += 1;
      profile.winStreak += 1;
    } else {
      profile.losses += 1;
      profile.winStreak = 0;
    }
    saveLocalProfile(profile);

    try {
      await fetch('/api/match-result', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: profile.id,
          name: profile.name,
          elo: profile.elo,
          bedsBroken: profile.bedsBroken,
          finalKills: profile.finalKills,
          wins: profile.wins,
          losses: profile.losses,
          winStreak: profile.winStreak,
        }),
      });
      if (profile.email) {
        await fetch('/api/account', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...profile,
            username: profile.name,
          }),
        });
      }
      if (auth.currentUser) {
        await saveCloudUserProfile({
          username: profile.name,
          email: profile.email || auth.currentUser.email || '',
          elo: profile.elo,
          bedsBroken: profile.bedsBroken,
          finalKills: profile.finalKills,
          wins: profile.wins,
          losses: profile.losses,
          winStreak: profile.winStreak,
        });
      }
    } catch {
      // local profile already saved
    }

    return { eloDelta, profile };
  }
}

export const networkManager = new NetworkManager();
