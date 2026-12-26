import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import { users, matches, maintenance } from './db.js';
import { hashPassword, verifyPassword, issueSession, clearSessionCookie, attachUser, requireUser, requireAdmin, userFromSocket, rateLimit, USERNAME_RE, validNickname } from './auth.js';
import { GAMES, GAME_LIST } from './games/index.js';
import { Rooms } from './rooms.js';
import { GameError } from './games/_util.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const app = express();
if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY));
app.disable('x-powered-by');
app.use(express.json({ limit: '32kb' }));
app.use(attachUser);
app.use((req, res, next) => { res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'same-origin'); next(); });

const pub = path.join(__dirname, '..', 'public');
app.use(express.static(pub, { maxAge: process.env.NODE_ENV === 'production' ? '1h' : 0, etag: true }));

const ok = (res, data) => res.json({ ok: true, ...data });
const bad = (res, code, msg) => res.status(code).json({ error: msg });
const userPayload = (u) => ({ id: u.id, username: u.username, nickname: u.nickname, role: u.role, isGuest: !!u.isGuest || !!u.is_guest });

// ---------- 인증 ----------
app.post('/api/auth/register', rateLimit({ max: 10 }), (req, res) => {
  const { username, password, nickname } = req.body || {};
  const un = String(username || '').toLowerCase().trim();
  if (!USERNAME_RE.test(un)) return bad(res, 400, '아이디는 영문 소문자/숫자/밑줄 3~20자입니다.');
  if (typeof password !== 'string' || password.length < 6 || password.length > 72) return bad(res, 400, '비밀번호는 6자 이상이어야 합니다.');
  if (!validNickname(nickname)) return bad(res, 400, '닉네임은 1~12자입니다.');
  if (users.byUsername(un)) return bad(res, 409, '이미 사용 중인 아이디입니다.');
  const { hash, salt } = hashPassword(password);
  const u = users.create({ username: un, nickname: nickname.trim(), passHash: hash, salt });
  const token = issueSession(res, u.id, req.headers['user-agent']);
  ok(res, { user: userPayload(u), token });
});
app.post('/api/auth/login', rateLimit({ max: 15 }), (req, res) => {
  const { username, password } = req.body || {};
  const u = users.byUsername(String(username || '').toLowerCase().trim());
  if (!u || !verifyPassword(String(password || ''), u.pass_hash, u.salt)) return bad(res, 401, '아이디 또는 비밀번호가 틀렸습니다.');
  const token = issueSession(res, u.id, req.headers['user-agent']);
  ok(res, { user: userPayload(u), token });
});
app.post('/api/auth/guest', rateLimit({ max: 20 }), (req, res) => {
  const { nickname } = req.body || {};
  if (!validNickname(nickname)) return bad(res, 400, '닉네임은 1~12자입니다.');
  const u = users.create({ nickname: nickname.trim(), isGuest: true });
  const token = issueSession(res, u.id, req.headers['user-agent']);
  ok(res, { user: userPayload(u), token });
});
app.post('/api/auth/logout', (req, res) => {
  if (req.sessionToken) import('./db.js').then(m => m.sessions.remove(req.sessionToken));
  clearSessionCookie(res);
  ok(res, {});
});
app.get('/api/me', (req, res) => {
  if (!req.user) return ok(res, { user: null });
  const room = Rooms.findByUser(req.user.id);
  ok(res, { user: userPayload(req.user), token: req.sessionToken, roomCode: room ? room.code : null });
});
app.patch('/api/me', requireUser, (req, res) => {
  const { nickname, password, currentPassword } = req.body || {};
  if (nickname !== undefined) { if (!validNickname(nickname)) return bad(res, 400, '닉네임은 1~12자입니다.'); users.setNickname(req.user.id, nickname.trim()); }
  if (password !== undefined) {
    if (req.user.isGuest) return bad(res, 400, '게스트는 비밀번호를 설정할 수 없습니다. 회원가입을 이용하세요.');
    const full = users.byUsername(req.user.username);
    if (!verifyPassword(String(currentPassword || ''), full.pass_hash, full.salt)) return bad(res, 401, '현재 비밀번호가 틀렸습니다.');
    if (typeof password !== 'string' || password.length < 6) return bad(res, 400, '비밀번호는 6자 이상이어야 합니다.');
    const { hash, salt } = hashPassword(password); users.setPassword(req.user.id, hash, salt);
  }
  ok(res, { user: userPayload(users.byId(req.user.id)) });
});
// 게스트 → 정식 회원 전환 (전적 유지)
app.post('/api/auth/upgrade', requireUser, rateLimit({ max: 10 }), (req, res) => {
  if (!req.user.isGuest) return bad(res, 400, '이미 정식 회원입니다.');
  const { username, password } = req.body || {};
  const un = String(username || '').toLowerCase().trim();
  if (!USERNAME_RE.test(un)) return bad(res, 400, '아이디는 영문 소문자/숫자/밑줄 3~20자입니다.');
  if (typeof password !== 'string' || password.length < 6) return bad(res, 400, '비밀번호는 6자 이상이어야 합니다.');
  if (users.byUsername(un)) return bad(res, 409, '이미 사용 중인 아이디입니다.');
  const { hash, salt } = hashPassword(password);
  import('./db.js').then(({ db }) => {
    db.prepare('UPDATE users SET username = ?, pass_hash = ?, salt = ?, is_guest = 0 WHERE id = ?').run(un, hash, salt, req.user.id);
    ok(res, { user: userPayload(users.byId(req.user.id)) });
  });
});

// ---------- 프로필/통계 ----------
app.get('/api/users/:id/profile', (req, res) => {
  const u = users.byId(Number(req.params.id));
  if (!u) return bad(res, 404, '없는 사용자입니다.');
  const stats = users.stats(u.id).map(s => ({ ...s, gameName: GAMES[s.game_id]?.name || s.game_id }));
  const recent = users.recent(u.id).map(r => ({ ...r, gameName: GAMES[r.game_id]?.name || r.game_id }));
  ok(res, { user: { id: u.id, nickname: u.nickname, isGuest: !!u.is_guest, createdAt: u.created_at }, stats, recent });
});
app.get('/api/leaderboard', (_req, res) => ok(res, { rows: users.leaderboard() }));
app.get('/api/games', (_req, res) => ok(res, { games: GAME_LIST }));
app.get('/api/rooms', requireUser, (_req, res) => ok(res, { rooms: Rooms.publicList() }));
app.get('/api/rooms/:code', (req, res) => {
  const r = Rooms.get(req.params.code);
  if (!r) return bad(res, 404, '없는 방 코드입니다.');
  ok(res, { room: r.publicInfo() });
});

// ---------- 관리자 ----------
app.get('/api/admin/overview', requireAdmin, (_req, res) => {
  ok(res, {
    users: users.adminList(),
    matches: matches.adminList(),
    rooms: Rooms.all().map(r => ({ ...r.publicInfo(), createdAt: r.createdAt, lastActivity: r.lastActivity })),
  });
});
app.post('/api/admin/users/:id/role', requireAdmin, (req, res) => {
  const role = req.body?.role === 'admin' ? 'admin' : 'user';
  users.setRole(Number(req.params.id), role); ok(res, {});
});
app.get('/healthz', (_req, res) => res.json({ ok: true, rooms: Rooms.all().length, uptime: process.uptime() }));

// SPA 폴백
app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(path.join(pub, 'index.html')));
app.use((err, _req, res, _next) => { console.error(err); res.status(500).json({ error: '서버 오류' }); });

// ---------- 소켓 ----------
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: false }, pingInterval: 10000, pingTimeout: 20000 });

io.use((socket, next) => {
  const u = userFromSocket(socket);
  if (!u) return next(new Error('unauthorized'));
  socket.data.user = u;
  next();
});

io.on('connection', (socket) => {
  const user = socket.data.user;
  const reply = (cb, data) => { if (typeof cb === 'function') cb(data); };
  const guard = (fn) => (payload, cb) => {
    try { fn(payload || {}, cb); }
    catch (e) {
      if (e instanceof GameError) { reply(cb, { error: e.message }); socket.emit('toast', { type: 'error', text: e.message }); }
      else { console.error(e); reply(cb, { error: '서버 오류' }); }
    }
  };
  const currentRoom = () => (socket.data.roomCode ? Rooms.get(socket.data.roomCode) : null);

  // 자동 재접속: 이미 속한 방이 있으면 다시 붙이기
  const existing = Rooms.findByUser(user.id);
  if (existing) existing.attach(socket, user);

  socket.on('room:create', guard(({ gameId }, cb) => {
    const prev = Rooms.findByUser(user.id); if (prev) prev.leave(user.id);
    const r = Rooms.create(io, user, gameId);
    r.attach(socket, user);
    reply(cb, { code: r.code });
  }));
  socket.on('room:join', guard(({ code }, cb) => {
    const r = Rooms.get(code);
    if (!r) throw new GameError('없는 방 코드입니다.');
    const prev = Rooms.findByUser(user.id); if (prev && prev !== r) prev.leave(user.id);
    r.attach(socket, user);
    reply(cb, { code: r.code });
  }));
  socket.on('room:leave', guard((_p, cb) => { const r = currentRoom(); if (r) r.leave(user.id); socket.data.roomCode = null; reply(cb, { ok: true }); }));
  socket.on('room:setGame', guard(({ gameId }, cb) => { const r = currentRoom(); if (!r) throw new GameError('방에 없습니다.'); r.setGame(user.id, gameId); reply(cb, { ok: true }); }));
  socket.on('room:kick', guard(({ userId }, cb) => { const r = currentRoom(); if (!r) throw new GameError('방에 없습니다.'); r.kick(user.id, Number(userId)); reply(cb, { ok: true }); }));
  socket.on('room:start', guard(({ opts }, cb) => { const r = currentRoom(); if (!r) throw new GameError('방에 없습니다.'); r.start(user.id, opts); reply(cb, { ok: true }); }));
  socket.on('room:reset', guard((_p, cb) => { const r = currentRoom(); if (!r) throw new GameError('방에 없습니다.'); r.reset(user.id); reply(cb, { ok: true }); }));
  socket.on('room:force', guard((_p, cb) => { const r = currentRoom(); if (!r) throw new GameError('방에 없습니다.'); r.forceAdvance(user.id); reply(cb, { ok: true }); }));
  socket.on('game:action', guard((act, cb) => { const r = currentRoom(); if (!r) throw new GameError('방에 없습니다.'); r.action(user.id, act); reply(cb, { ok: true }); }));
  socket.on('chat:send', guard(({ text }, cb) => { const r = currentRoom(); if (!r || !text || !String(text).trim()) return; r.chatMessage(user, String(text).trim()); reply(cb, { ok: true }); }));
  socket.on('disconnect', () => { const r = currentRoom(); if (r) r.detach(socket); });
});

setInterval(() => Rooms.tickAll(), 500);
setInterval(() => { try { maintenance(); } catch (e) { console.error(e); } }, 3600 * 1000);

server.listen(PORT, () => console.log(`마인드룸 서버 시작: http://localhost:${PORT}  (게임 ${GAME_LIST.length}종)`));
