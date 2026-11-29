import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { Server as SocketIOServer } from 'socket.io';
import { createServer as createViteServer } from 'vite';
import {
  appendTeamChatMessageIdempotent,
  filterVisibleChatMessages,
  getRankTier,
  getTeamsForMode,
  sanitizeTeamChatMessage,
} from './src/game/bedwars';
import {
  BotDifficulty,
  ChatChannel,
  GameMode,
  GeneratorSpeed,
  LeaderboardEntry,
  MapId,
  PartyRoomState,
  TeamChatMessage,
  TeamColor,
} from './src/game/types';

const PORT = 3000;
const DATA_DIR = path.resolve(process.cwd(), '.data');
const LEADERBOARD_FILE = path.join(DATA_DIR, 'leaderboard.json');
const ACCOUNTS_FILE = path.join(DATA_DIR, 'accounts.json');

interface StoredAccount {
  id: string;
  email: string;
  name: string;
  elo: number;
  bedsBroken: number;
  finalKills: number;
  wins: number;
  losses: number;
  winStreak: number;
  updatedAt: number;
}

function loadAccounts(): Record<string, StoredAccount> {
  try {
    if (fs.existsSync(ACCOUNTS_FILE)) {
      const raw = fs.readFileSync(ACCOUNTS_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {
    // ignore
  }
  return {};
}

function saveAccounts(accounts: Record<string, StoredAccount>) {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(ACCOUNTS_FILE, JSON.stringify(accounts, null, 2), 'utf8');
  } catch {
    // ignore
  }
}

let accountsByEmail = loadAccounts();

const SEED_ENTRIES: LeaderboardEntry[] = [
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

function loadLeaderboard(): LeaderboardEntry[] {
  try {
    if (fs.existsSync(LEADERBOARD_FILE)) {
      const raw = fs.readFileSync(LEADERBOARD_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore read error
  }
  return [...SEED_ENTRIES];
}

function saveLeaderboard(entries: LeaderboardEntry[]) {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(LEADERBOARD_FILE, JSON.stringify(entries, null, 2), 'utf8');
  } catch {
    // ignore write error
  }
}

let leaderboard = loadLeaderboard();

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 5; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

const rooms = new Map<string, PartyRoomState>();
const socketToRoom = new Map<string, string>();
const socketTeamMeta = new Map<string, { code: string; team: TeamColor }>();
const roomChatHistory = new Map<string, TeamChatMessage[]>();
const matchmakingQueues = new Map<GameMode, { id: string; name: string }[]>([
  ['solos', []],
  ['doubles', []],
  ['4v4v4v4', []],
]);

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  app.get('/api/account', (req, res) => {
    const email = String(req.query.email || '').trim().toLowerCase();
    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Valid email required' });
      return;
    }
    const found = accountsByEmail[email] || null;
    res.json({ ok: true, account: found });
  });

  app.post('/api/account', (req, res) => {
    const body = req.body || {};
    const email = String(body.email || '').trim().toLowerCase();
    const name = String(body.name || body.username || '')
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 18);
    if (!email || !email.includes('@') || name.length < 2) {
      res.status(400).json({ error: 'Valid email and 2-18 char username required' });
      return;
    }
    const existing = accountsByEmail[email];
    const updated: StoredAccount = {
      id: existing?.id || String(body.id || `acct_${Date.now()}`).slice(0, 48),
      email,
      name,
      elo: Math.max(Number(body.elo) || 1200, existing?.elo || 1200),
      bedsBroken: Math.max(Number(body.bedsBroken) || 0, existing?.bedsBroken || 0),
      finalKills: Math.max(Number(body.finalKills) || 0, existing?.finalKills || 0),
      wins: Math.max(Number(body.wins) || 0, existing?.wins || 0),
      losses: Math.max(Number(body.losses) || 0, existing?.losses || 0),
      winStreak: Math.max(Number(body.winStreak) || 0, existing?.winStreak || 0),
      updatedAt: Date.now(),
    };
    accountsByEmail[email] = updated;
    saveAccounts(accountsByEmail);

    // Also sync to leaderboard
    const entry: LeaderboardEntry = {
      id: updated.id,
      name: updated.name,
      elo: updated.elo,
      rank: getRankTier(updated.elo),
      bedsBroken: updated.bedsBroken,
      finalKills: updated.finalKills,
      wins: updated.wins,
      losses: updated.losses,
      winStreak: updated.winStreak,
      isFriend: true,
      updatedAt: updated.updatedAt,
    };
    const idx = leaderboard.findIndex((e) => e.id === entry.id);
    if (idx >= 0) leaderboard[idx] = entry;
    else leaderboard.push(entry);
    saveLeaderboard(leaderboard);

    res.json({ ok: true, account: updated });
  });

  app.get('/api/leaderboard', (req, res) => {
    const tab = String(req.query.tab || 'all');
    const now = Date.now();
    const filtered = leaderboard.filter((e) => {
      if (tab === 'friends') return e.isFriend;
      if (tab === 'daily') return now - e.updatedAt <= 86400 * 1000;
      if (tab === 'weekly') return now - e.updatedAt <= 7 * 86400 * 1000;
      return true;
    });
    res.json({
      entries: [...filtered].sort((a, b) => b.elo - a.elo).slice(0, 50),
    });
  });

  app.post('/api/match-result', (req, res) => {
    const body = req.body || {};
    if (!body.id || !body.name) {
      res.status(400).json({ error: 'Missing id or name' });
      return;
    }
    const elo = Number(body.elo) || 1200;
    const entry: LeaderboardEntry = {
      id: String(body.id).slice(0, 48),
      name: String(body.name).slice(0, 24),
      elo,
      rank: getRankTier(elo),
      bedsBroken: Number(body.bedsBroken) || 0,
      finalKills: Number(body.finalKills) || 0,
      wins: Number(body.wins) || 0,
      losses: Number(body.losses) || 0,
      winStreak: Number(body.winStreak) || 0,
      isFriend: true,
      updatedAt: Date.now(),
    };
    const idx = leaderboard.findIndex((e) => e.id === entry.id);
    if (idx >= 0) leaderboard[idx] = entry;
    else leaderboard.push(entry);
    saveLeaderboard(leaderboard);

    if (body.email && typeof body.email === 'string') {
      const emailKey = body.email.trim().toLowerCase();
      if (accountsByEmail[emailKey]) {
        accountsByEmail[emailKey] = {
          ...accountsByEmail[emailKey],
          name: entry.name,
          elo: entry.elo,
          bedsBroken: entry.bedsBroken,
          finalKills: entry.finalKills,
          wins: entry.wins,
          losses: entry.losses,
          winStreak: entry.winStreak,
          updatedAt: entry.updatedAt,
        };
        saveAccounts(accountsByEmail);
      }
    }

    res.json({ ok: true, entry });
  });

  const server = http.createServer(app);
  const io = new SocketIOServer(server, {
    cors: { origin: '*' },
  });

  function leaveCurrentRoom(socketId: string) {
    const code = socketToRoom.get(socketId);
    if (!code) return;
    socketToRoom.delete(socketId);
    const room = rooms.get(code);
    if (!room) return;
    room.members = room.members.filter((m) => m.id !== socketId);
    io.to(code).emit('player:left', socketId);
    if (room.members.length === 0) {
      rooms.delete(code);
    } else {
      if (room.hostId === socketId) {
        room.hostId = room.members[0].id;
        room.members[0].isHost = true;
      }
      io.to(code).emit('party:state', room);
    }
  }

  function joinSocketTeamChannel(socket: import('socket.io').Socket, rawCode: string, team: TeamColor) {
    const code = (rawCode || socketToRoom.get(socket.id) || 'GLOBAL').toUpperCase();
    const prev = socketTeamMeta.get(socket.id);
    if (prev) {
      socket.leave(`${prev.code}:team:${prev.team}`);
    }
    socket.join(code);
    socket.join(`${code}:team:${team}`);
    socketTeamMeta.set(socket.id, { code, team });
    const history = roomChatHistory.get(code) ?? [];
    socket.emit('team-chat:history', filterVisibleChatMessages(history, team));
  }

  io.on('connection', (socket) => {
    joinSocketTeamChannel(socket, 'GLOBAL', 'red');

    socket.on(
      'party:create',
      (
        payload: {
          playerName: string;
          map: MapId;
          mode: GameMode;
          generatorSpeed: GeneratorSpeed;
          botDifficulty: BotDifficulty;
          fillBots: boolean;
        },
        ack?: (room: PartyRoomState) => void,
      ) => {
        leaveCurrentRoom(socket.id);
        let code = generateRoomCode();
        while (rooms.has(code)) code = generateRoomCode();
        const room: PartyRoomState = {
          code,
          hostId: socket.id,
          map: payload.map || 'lighthouse',
          mode: payload.mode || 'solos',
          generatorSpeed: payload.generatorSpeed || 'normal',
          botDifficulty: payload.botDifficulty || 'random',
          fillBots: payload.fillBots ?? true,
          members: [
            {
              id: socket.id,
              name: String(payload.playerName || 'Player').slice(0, 18),
              isHost: true,
              team: 'red',
            },
          ],
          started: false,
        };
        rooms.set(code, room);
        socketToRoom.set(socket.id, code);
        joinSocketTeamChannel(socket, code, 'red');
        ack?.(room);
        io.to(code).emit('party:state', room);
      },
    );

    socket.on(
      'party:join',
      (
        payload: { code: string; playerName: string },
        ack?: (res: { ok: boolean; room?: PartyRoomState; error?: string }) => void,
      ) => {
        const code = String(payload.code || '').toUpperCase().trim();
        const room = rooms.get(code);
        if (!room) {
          ack?.({ ok: false, error: 'Room not found. Double-check the 5-letter code.' });
          return;
        }
        leaveCurrentRoom(socket.id);
        const teams = getTeamsForMode(room.mode);
        // In doubles/4v4v4v4, default friends onto the host's team if space remains; otherwise next team
        const teamCap = room.mode === 'solos' ? 1 : room.mode === 'doubles' ? 2 : 4;
        const hostTeam = room.members[0]?.team ?? teams[0];
        const hostTeamCount = room.members.filter((m) => m.team === hostTeam).length;
        const assignedTeam =
          hostTeamCount < teamCap
            ? hostTeam
            : teams[room.members.length % teams.length];
        room.members.push({
          id: socket.id,
          name: String(payload.playerName || 'Player').slice(0, 18),
          isHost: false,
          team: assignedTeam,
        });
        socketToRoom.set(socket.id, code);
        joinSocketTeamChannel(socket, code, assignedTeam);
        ack?.({ ok: true, room });
        io.to(code).emit('party:state', room);
      },
    );

    socket.on(
      'party:set-team',
      (payload: { code: string; team: TeamColor }) => {
        const room = rooms.get(String(payload.code || '').toUpperCase());
        if (!room) return;
        const allowedTeams = getTeamsForMode(room.mode);
        if (!allowedTeams.includes(payload.team)) return;
        const member = room.members.find((m) => m.id === socket.id);
        if (!member) return;
        member.team = payload.team;
        joinSocketTeamChannel(socket, room.code, payload.team);
        io.to(room.code).emit('party:state', room);
      },
    );

    socket.on(
      'party:update',
      (payload: { code: string; patch: Partial<PartyRoomState> }) => {
        const room = rooms.get(payload.code);
        if (!room || room.hostId !== socket.id) return;
        Object.assign(room, payload.patch);
        // Ensure all members are on valid teams if game mode changed
        const validTeams = getTeamsForMode(room.mode);
        room.members.forEach((m, idx) => {
          if (!m.team || !validTeams.includes(m.team)) {
            m.team = validTeams[idx % validTeams.length];
          }
        });
        io.to(room.code).emit('party:state', room);
      },
    );

    socket.on('party:start', (payload: { code: string }) => {
      const room = rooms.get(payload.code);
      if (!room || room.hostId !== socket.id) return;
      room.started = true;
      const teams = getTeamsForMode(room.mode);
      const teamAssignments: Record<string, TeamColor> = {};
      room.members.forEach((m, idx) => {
        const t = m.team ?? teams[idx % teams.length];
        teamAssignments[m.id] = t;
      });
      io.to(room.code).emit('game:start', {
        map: room.map,
        mode: room.mode,
        generatorSpeed: room.generatorSpeed,
        botDifficulty: room.botDifficulty,
        fillBots: room.fillBots,
        teamAssignments,
        members: room.members,
      });
    });

    socket.on('party:leave', () => {
      leaveCurrentRoom(socket.id);
    });

    socket.on(
      'matchmaking:join',
      (payload: { mode: GameMode; playerName: string }) => {
        const mode: GameMode = payload.mode || 'solos';
        const q = matchmakingQueues.get(mode)!;
        if (!q.find((p) => p.id === socket.id)) {
          q.push({ id: socket.id, name: payload.playerName || 'Player' });
        }
        socket.emit('matchmaking:status', { queued: true, mode, count: q.length });

        // Launch match quickly if >= 2 players or after short wait with bot fill
        setTimeout(() => {
          const curQ = matchmakingQueues.get(mode)!;
          if (!curQ.find((p) => p.id === socket.id)) return;
          const batch = curQ.splice(0, 8);
          const code = generateRoomCode();
          const teams = getTeamsForMode(mode);
          const room: PartyRoomState = {
            code,
            hostId: batch[0].id,
            map: 'lighthouse',
            mode,
            generatorSpeed: 'normal',
            botDifficulty: 'random',
            fillBots: true,
            members: batch.map((p, i) => ({
              id: p.id,
              name: p.name,
              isHost: i === 0,
              team: teams[i % teams.length],
            })),
            started: true,
          };
          rooms.set(code, room);
          const teamAssignments: Record<string, TeamColor> = {};
          batch.forEach((p, idx) => {
            const s = io.sockets.sockets.get(p.id);
            if (s) {
              s.join(code);
              socketToRoom.set(p.id, code);
            }
            teamAssignments[p.id] = teams[idx % teams.length];
          });
          io.to(code).emit('party:state', room);
          io.to(code).emit('game:start', {
            map: room.map,
            mode: room.mode,
            generatorSpeed: room.generatorSpeed,
            botDifficulty: room.botDifficulty,
            fillBots: true,
            teamAssignments,
            members: room.members,
          });
        }, 1200);
      },
    );

    socket.on('matchmaking:leave', () => {
      matchmakingQueues.forEach((q) => {
        const idx = q.findIndex((p) => p.id === socket.id);
        if (idx >= 0) q.splice(idx, 1);
      });
      socket.emit('matchmaking:status', { queued: false });
    });

    socket.on('player:state', (payload: { code: string; state: Record<string, unknown> }) => {
      socket.to(payload.code).emit('player:state', {
        id: socket.id,
        ...payload.state,
      });
    });

    socket.on(
      'player:attack',
      (payload: {
        code: string;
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
      }) => {
        const targetSocket = io.sockets.sockets.get(payload.targetId);
        if (targetSocket) {
          targetSocket.emit('player:attack', {
            ...payload,
            attackerId: socket.id,
          });
        } else if (payload.code) {
          socket.to(payload.code).emit('player:attack', {
            ...payload,
            attackerId: socket.id,
          });
        }
      },
    );

    socket.on(
      'chest:update',
      (payload: { code: string; team: TeamColor; storage: unknown }) => {
        if (!payload.code) return;
        socket.to(payload.code).emit('chest:update', {
          team: payload.team,
          storage: payload.storage,
        });
      },
    );

    socket.on('block:place', (payload: { code: string; x: number; y: number; z: number; block: number; teamColor?: TeamColor }) => {
      socket.to(payload.code).emit('block:place', payload);
    });

    socket.on('block:break', (payload: { code: string; x: number; y: number; z: number }) => {
      socket.to(payload.code).emit('block:break', payload);
    });

    socket.on('bed:destroy', (payload: { code: string; team: TeamColor; destroyerName: string }) => {
      socket.to(payload.code).emit('bed:destroy', payload);
    });

    socket.on(
      'team-chat:join',
      (payload: { code?: string; team?: TeamColor }) => {
        const team: TeamColor = payload?.team || 'red';
        const code = payload?.code || socketToRoom.get(socket.id) || 'GLOBAL';
        joinSocketTeamChannel(socket, code, team);
      },
    );

    socket.on(
      'team-chat:send',
      (
        payload: {
          id?: string;
          code?: string;
          roomCode?: string;
          team?: TeamColor;
          channel?: ChatChannel;
          sender?: string;
          text?: string;
          timestamp?: number;
        },
        ack?: (res: { ok: boolean; message?: TeamChatMessage }) => void,
      ) => {
        const meta = socketTeamMeta.get(socket.id);
        const roomCode =
          payload?.roomCode ||
          payload?.code ||
          meta?.code ||
          socketToRoom.get(socket.id) ||
          'GLOBAL';
        const team = payload?.team || meta?.team || 'red';
        joinSocketTeamChannel(socket, roomCode, team);

        const sanitized = sanitizeTeamChatMessage({
          id: payload?.id,
          roomCode,
          team,
          channel: payload?.channel,
          sender: payload?.sender,
          text: payload?.text,
          timestamp: payload?.timestamp,
        });
        if (!sanitized) {
          ack?.({ ok: false });
          return;
        }

        const existing = roomChatHistory.get(sanitized.roomCode) ?? [];
        const updated = appendTeamChatMessageIdempotent(existing, sanitized, 50);
        roomChatHistory.set(sanitized.roomCode, updated);

        if (sanitized.channel === 'shout') {
          io.to(sanitized.roomCode).emit('team-chat:message', sanitized);
        } else {
          io.to(`${sanitized.roomCode}:team:${sanitized.team}`).emit(
            'team-chat:message',
            sanitized,
          );
          socket.emit('team-chat:message', sanitized);
        }
        io.to(sanitized.roomCode).emit('chat:message', {
          sender: sanitized.sender,
          text: sanitized.text,
          team: sanitized.team,
          channel: sanitized.channel,
        });
        ack?.({ ok: true, message: sanitized });
      },
    );

    socket.on('chat:send', (payload: { code?: string; sender: string; text: string; team?: TeamColor; channel?: ChatChannel }) => {
      const meta = socketTeamMeta.get(socket.id);
      const roomCode = payload?.code || meta?.code || socketToRoom.get(socket.id) || 'GLOBAL';
      const team = payload?.team || meta?.team || 'red';
      const sanitized = sanitizeTeamChatMessage({
        roomCode,
        team,
        channel: payload?.channel ?? 'team',
        sender: payload?.sender,
        text: payload?.text,
      });
      if (!sanitized) return;
      const existing = roomChatHistory.get(sanitized.roomCode) ?? [];
      roomChatHistory.set(
        sanitized.roomCode,
        appendTeamChatMessageIdempotent(existing, sanitized, 50),
      );
      if (sanitized.channel === 'shout') {
        io.to(sanitized.roomCode).emit('team-chat:message', sanitized);
      } else {
        io.to(`${sanitized.roomCode}:team:${sanitized.team}`).emit(
          'team-chat:message',
          sanitized,
        );
        socket.emit('team-chat:message', sanitized);
      }
      io.to(sanitized.roomCode).emit('chat:message', {
        sender: sanitized.sender,
        text: sanitized.text,
        team: sanitized.team,
        channel: sanitized.channel,
      });
    });

    socket.on('disconnect', () => {
      socketTeamMeta.delete(socket.id);
      leaveCurrentRoom(socket.id);
      matchmakingQueues.forEach((q) => {
        const idx = q.findIndex((p) => p.id === socket.id);
        if (idx >= 0) q.splice(idx, 1);
      });
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`VoxelWars server listening on http://localhost:${PORT}`);
  });
}

startServer();
