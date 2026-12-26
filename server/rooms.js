// 방 관리: 코드 생성, 입장/퇴장/재접속, 게임 시작, 액션 전달, 플레이어별 뷰 전송, 마감 타이머
import { GAMES } from './games/index.js';
import { GameError } from './games/_util.js';
import { matches } from './db.js';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 혼동 문자(I,O,0,1) 제외
const rooms = new Map();

function newCode() {
  for (;;) {
    let c = '';
    for (let i = 0; i < 6; i++) c += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    if (!rooms.has(c)) return c;
  }
}

export class Room {
  constructor(io, host, gameId) {
    this.io = io;
    this.code = newCode();
    this.hostId = host.id;
    this.gameId = gameId;
    this.players = [{ id: host.id, name: host.nickname, connected: true, sockets: new Set() }];
    this.status = 'waiting';
    this.state = null;
    this.opts = {};
    this.startedAt = null;
    this.createdAt = Date.now();
    this.chat = [];
    this.lastActivity = Date.now();
    rooms.set(this.code, this);
  }
  get game() { return GAMES[this.gameId]; }
  player(id) { return this.players.find(p => p.id === id); }
  publicInfo() {
    return {
      code: this.code, gameId: this.gameId, hostId: this.hostId, status: this.status,
      players: this.players.map(p => ({ id: p.id, name: p.name, connected: p.connected })),
      game: this.game ? { id: this.game.id, name: this.game.name, min: this.game.players.min, max: this.game.players.max } : null,
      opts: this.opts,
    };
  }
  join(user) {
    const p = this.player(user.id);
    if (p) { p.connected = true; p.name = user.nickname; return p; }
    if (this.status !== 'waiting') throw new GameError('이미 게임이 진행 중인 방입니다.');
    if (this.players.length >= this.game.players.max) throw new GameError('방이 가득 찼습니다.');
    const np = { id: user.id, name: user.nickname, connected: true, sockets: new Set() };
    this.players.push(np);
    return np;
  }
  attach(socket, user) {
    const p = this.join(user);
    p.sockets.add(socket.id);
    p.connected = true;
    socket.join(this.code);
    socket.data.roomCode = this.code;
    this.touch();
    this.broadcast();
    this.sendView(user.id);
    socket.emit('chat:history', this.chat.slice(-30));
  }
  detach(socket) {
    const p = this.players.find(p => p.sockets.has(socket.id));
    if (!p) return;
    p.sockets.delete(socket.id);
    if (p.sockets.size === 0) p.connected = false;
    socket.leave(this.code);
    if (this.status === 'waiting' && !p.connected) {
      // 대기 중 접속 끊기면 바로 제거 (재접속 시 다시 참가)
      this.players = this.players.filter(x => x !== p);
      if (this.hostId === p.id && this.players.length) this.hostId = this.players[0].id;
    }
    if (this.players.length === 0) { rooms.delete(this.code); return; }
    this.broadcast();
  }
  leave(userId) {
    const p = this.player(userId);
    if (!p) return;
    for (const sid of p.sockets) { const s = this.io.sockets.sockets.get(sid); if (s) { s.leave(this.code); s.data.roomCode = null; } }
    if (this.status === 'playing' && this.state && !this.state.over) {
      // 진행 중 나가면 엔진에 알려 기권 처리
      try { this.game.leave?.(this.state, userId, this.ctx()); } catch { /* ignore */ }
      p.connected = false; p.left = true;
      this.afterChange();
    } else {
      this.players = this.players.filter(x => x !== p);
    }
    if (this.hostId === userId && this.players.length) this.hostId = (this.players.find(x => x.connected && !x.left) || this.players[0]).id;
    if (this.players.length === 0 || this.players.every(x => x.left)) { rooms.delete(this.code); return; }
    this.broadcast();
  }
  kick(hostId, targetId) {
    if (hostId !== this.hostId) throw new GameError('방장만 할 수 있습니다.');
    if (this.status !== 'waiting') throw new GameError('대기 중에만 내보낼 수 있습니다.');
    const p = this.player(targetId);
    if (!p) return;
    for (const sid of p.sockets) this.io.to(sid).emit('room:kicked');
    this.leave(targetId);
  }
  setGame(userId, gameId) {
    if (userId !== this.hostId) throw new GameError('방장만 바꿀 수 있습니다.');
    if (this.status !== 'waiting') throw new GameError('대기 중에만 바꿀 수 있습니다.');
    if (!GAMES[gameId]) throw new GameError('없는 게임입니다.');
    this.gameId = gameId;
    this.broadcast();
  }
  ctx() {
    return {
      players: this.players.filter(p => !p.left).map(p => ({ id: p.id, name: p.name })),
      allPlayers: this.players.map(p => ({ id: p.id, name: p.name })),
      opts: this.opts,
    };
  }
  start(userId, opts = {}) {
    if (userId !== this.hostId) throw new GameError('방장만 시작할 수 있습니다.');
    if (this.status === 'playing') throw new GameError('이미 진행 중입니다.');
    const g = this.game;
    const n = this.players.length;
    if (n < g.players.min) throw new GameError(`최소 ${g.players.min}명이 필요합니다.`);
    if (n > g.players.max) throw new GameError(`최대 ${g.players.max}명까지입니다.`);
    this.players.forEach(p => { p.left = false; });
    this.opts = opts || {};
    this.state = g.setup(this.ctx());
    this.state.log = this.state.log || [];
    this.status = 'playing';
    this.startedAt = Date.now();
    this.touch();
    this.broadcast();
    this.sendAllViews();
  }
  action(userId, act) {
    if (this.status !== 'playing' || !this.state || this.state.over) throw new GameError('진행 중인 게임이 없습니다.');
    const p = this.player(userId);
    if (!p || p.left) throw new GameError('이 방의 플레이어가 아닙니다.');
    if (!act || typeof act.type !== 'string') throw new GameError('잘못된 행동입니다.');
    this.game.action(this.state, userId, act, this.ctx());
    this.touch();
    this.afterChange();
  }
  forceAdvance(userId) {
    if (userId !== this.hostId) throw new GameError('방장만 할 수 있습니다.');
    if (this.status !== 'playing' || !this.state || this.state.over) return;
    if (!this.game.timeout) throw new GameError('이 게임은 강제 진행을 지원하지 않습니다.');
    this.game.timeout(this.state, this.ctx());
    this.afterChange();
  }
  tick(now) {
    if (this.status !== 'playing' || !this.state || this.state.over) return;
    if (this.state.deadline && now >= this.state.deadline && this.game.timeout) {
      try { this.game.timeout(this.state, this.ctx()); } catch (e) { console.error('timeout error', this.gameId, e); this.state.deadline = null; }
      this.afterChange();
    }
  }
  afterChange() {
    if (this.state.over && this.status === 'playing') {
      this.status = 'ended';
      try {
        const ranking = (this.state.result?.ranking || []).filter(r => this.player(r.id));
        if (ranking.length) matches.record({ roomCode: this.code, gameId: this.gameId, startedAt: this.startedAt, ranking, summary: this.state.result?.summary });
      } catch (e) { console.error('record error', e); }
      this.broadcast();
    }
    this.sendAllViews();
  }
  reset(userId) {
    if (userId !== this.hostId) throw new GameError('방장만 할 수 있습니다.');
    if (this.status === 'playing' && this.state && !this.state.over) throw new GameError('진행 중에는 되돌릴 수 없습니다.');
    this.players = this.players.filter(p => !p.left && p.connected);
    this.status = 'waiting';
    this.state = null;
    this.broadcast();
    this.io.to(this.code).emit('game:view', null);
  }
  sendView(userId) {
    const p = this.player(userId);
    if (!p || !this.state) return;
    let view;
    try { view = this.game.view(this.state, userId, this.ctx()); }
    catch (e) { console.error('view error', this.gameId, e); return; }
    view.log = this.state.log?.slice(-12) || [];
    view.deadline = this.state.deadline || null;
    view.over = !!this.state.over;
    view.result = this.state.over ? this.state.result : null;
    view.serverNow = Date.now();
    for (const sid of p.sockets) this.io.to(sid).emit('game:view', view);
  }
  sendAllViews() { for (const p of this.players) this.sendView(p.id); }
  broadcast() { this.io.to(this.code).emit('room:state', this.publicInfo()); }
  chatMessage(user, text) {
    const msg = { id: user.id, name: user.nickname, text: String(text).slice(0, 200), t: Date.now() };
    this.chat.push(msg); if (this.chat.length > 100) this.chat.shift();
    this.io.to(this.code).emit('chat:msg', msg);
  }
  touch() { this.lastActivity = Date.now(); }
}

export const Rooms = {
  get: (code) => rooms.get(String(code || '').toUpperCase().trim()) || null,
  create: (io, host, gameId) => { if (!GAMES[gameId]) throw new GameError('없는 게임입니다.'); return new Room(io, host, gameId); },
  all: () => [...rooms.values()],
  publicList: () => [...rooms.values()].filter(r => r.status === 'waiting').map(r => r.publicInfo()),
  tickAll() {
    const now = Date.now();
    for (const r of rooms.values()) {
      r.tick(now);
      // 6시간 비활성 방 정리
      if (now - r.lastActivity > 6 * 3600 * 1000) { r.io.to(r.code).emit('room:closed'); rooms.delete(r.code); }
    }
  },
  findByUser: (userId) => [...rooms.values()].find(r => r.player(userId)) || null,
};
