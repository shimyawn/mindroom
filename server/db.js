// SQLite(내장 node:sqlite) 기반 영속 계층: 사용자, 세션, 매치 기록, 통계
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

const DB_PATH = process.env.DB_PATH || './data/mindroom.db';
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL');
db.exec('PRAGMA foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE,
  nickname TEXT NOT NULL,
  pass_hash TEXT,
  salt TEXT,
  role TEXT NOT NULL DEFAULT 'user',
  is_guest INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  last_seen INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  user_agent TEXT
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE TABLE IF NOT EXISTS matches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room_code TEXT NOT NULL,
  game_id TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  ended_at INTEGER NOT NULL,
  summary TEXT
);
CREATE TABLE IF NOT EXISTS match_players (
  match_id INTEGER NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rank INTEGER NOT NULL,
  score REAL,
  PRIMARY KEY (match_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_mp_user ON match_players(user_id);
`);

const q = {
  userById: db.prepare('SELECT id, username, nickname, role, is_guest, created_at, last_seen FROM users WHERE id = ?'),
  userByName: db.prepare('SELECT * FROM users WHERE username = ?'),
  insertUser: db.prepare('INSERT INTO users (username, nickname, pass_hash, salt, role, is_guest, created_at, last_seen) VALUES (?,?,?,?,?,?,?,?)'),
  touch: db.prepare('UPDATE users SET last_seen = ? WHERE id = ?'),
  setNick: db.prepare('UPDATE users SET nickname = ? WHERE id = ?'),
  setPass: db.prepare('UPDATE users SET pass_hash = ?, salt = ? WHERE id = ?'),
  countUsers: db.prepare('SELECT COUNT(*) AS n FROM users'),
  insertSession: db.prepare('INSERT INTO sessions (token, user_id, created_at, expires_at, user_agent) VALUES (?,?,?,?,?)'),
  session: db.prepare('SELECT s.token, s.expires_at, u.id, u.username, u.nickname, u.role, u.is_guest FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?'),
  delSession: db.prepare('DELETE FROM sessions WHERE token = ?'),
  delUserSessions: db.prepare('DELETE FROM sessions WHERE user_id = ?'),
  purgeSessions: db.prepare('DELETE FROM sessions WHERE expires_at < ?'),
  purgeGuests: db.prepare(`DELETE FROM users WHERE is_guest = 1 AND last_seen < ? AND id NOT IN (SELECT user_id FROM match_players)`),
  insertMatch: db.prepare('INSERT INTO matches (room_code, game_id, started_at, ended_at, summary) VALUES (?,?,?,?,?)'),
  insertMP: db.prepare('INSERT INTO match_players (match_id, user_id, rank, score) VALUES (?,?,?,?)'),
  statsForUser: db.prepare(`
    SELECT m.game_id, COUNT(*) AS plays, SUM(CASE WHEN mp.rank = 1 THEN 1 ELSE 0 END) AS wins
    FROM match_players mp JOIN matches m ON m.id = mp.match_id WHERE mp.user_id = ? GROUP BY m.game_id`),
  recentForUser: db.prepare(`
    SELECT m.id, m.game_id, m.ended_at, mp.rank, mp.score,
      (SELECT COUNT(*) FROM match_players x WHERE x.match_id = m.id) AS n
    FROM match_players mp JOIN matches m ON m.id = mp.match_id
    WHERE mp.user_id = ? ORDER BY m.ended_at DESC LIMIT 20`),
  leaderboard: db.prepare(`
    SELECT u.id, u.nickname, u.is_guest, COUNT(*) AS plays,
      SUM(CASE WHEN mp.rank = 1 THEN 1 ELSE 0 END) AS wins,
      ROUND(AVG(mp.rank), 2) AS avg_rank
    FROM match_players mp JOIN users u ON u.id = mp.user_id
    GROUP BY u.id HAVING plays >= 1
    ORDER BY wins DESC, plays DESC, avg_rank ASC LIMIT 50`),
  adminUsers: db.prepare('SELECT id, username, nickname, role, is_guest, created_at, last_seen FROM users ORDER BY id DESC LIMIT 200'),
  adminMatches: db.prepare('SELECT * FROM matches ORDER BY ended_at DESC LIMIT 100'),
  setRole: db.prepare('UPDATE users SET role = ? WHERE id = ?'),
};

export const users = {
  byId: (id) => q.userById.get(id) || null,
  byUsername: (u) => q.userByName.get(u) || null,
  create({ username = null, nickname, passHash = null, salt = null, isGuest = false }) {
    const now = Date.now();
    const first = q.countUsers.get().n === 0;
    const role = (!isGuest && first && process.env.FIRST_USER_ADMIN !== '0') ? 'admin' : 'user';
    const r = q.insertUser.run(username, nickname, passHash, salt, role, isGuest ? 1 : 0, now, now);
    return users.byId(Number(r.lastInsertRowid));
  },
  touch: (id) => q.touch.run(Date.now(), id),
  setNickname: (id, nick) => q.setNick.run(nick, id),
  setPassword: (id, hash, salt) => q.setPass.run(hash, salt, id),
  setRole: (id, role) => q.setRole.run(role, id),
  stats: (id) => q.statsForUser.all(id),
  recent: (id) => q.recentForUser.all(id),
  leaderboard: () => q.leaderboard.all(),
  adminList: () => q.adminUsers.all(),
};

export const sessions = {
  create(userId, token, ttlMs, ua) {
    const now = Date.now();
    q.insertSession.run(token, userId, now, now + ttlMs, (ua || '').slice(0, 200));
  },
  get(token) {
    const s = q.session.get(token);
    if (!s) return null;
    if (s.expires_at < Date.now()) { q.delSession.run(token); return null; }
    return s;
  },
  remove: (token) => q.delSession.run(token),
  removeAllForUser: (uid) => q.delUserSessions.run(uid),
  purge: () => q.purgeSessions.run(Date.now()),
};

export const matches = {
  record({ roomCode, gameId, startedAt, ranking, summary }) {
    const tx = db.prepare('BEGIN'); tx.run();
    try {
      const r = q.insertMatch.run(roomCode, gameId, startedAt, Date.now(), summary || null);
      const mid = Number(r.lastInsertRowid);
      for (const p of ranking) q.insertMP.run(mid, p.id, p.rank, p.score ?? null);
      db.prepare('COMMIT').run();
      return mid;
    } catch (e) { db.prepare('ROLLBACK').run(); throw e; }
  },
  adminList: () => q.adminMatches.all(),
};

export function maintenance() {
  sessions.purge();
  // 7일 이상 활동 없고 전적도 없는 게스트 정리
  q.purgeGuests.run(Date.now() - 7 * 24 * 3600 * 1000);
}
