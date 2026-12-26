// 인증: scrypt 비밀번호 해시, 세션 토큰(httpOnly 쿠키 + 소켓 인증용 토큰), 간단한 속도 제한
import crypto from 'node:crypto';
import { users, sessions } from './db.js';

const SESSION_TTL = 30 * 24 * 3600 * 1000; // 30일
const COOKIE = 'mr_sid';

export function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash, salt };
}
export function verifyPassword(password, hash, salt) {
  if (!hash || !salt) return false;
  const h = Buffer.from(crypto.scryptSync(password, salt, 64).toString('hex'));
  const g = Buffer.from(hash);
  return h.length === g.length && crypto.timingSafeEqual(h, g);
}

export function parseCookies(header = '') {
  const out = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

export function issueSession(res, userId, ua) {
  const token = crypto.randomBytes(32).toString('hex');
  sessions.create(userId, token, SESSION_TTL, ua);
  const secure = process.env.COOKIE_SECURE === '1' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_TTL / 1000}${secure}`);
  return token;
}
export function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}

export function tokenFromRequest(req) {
  const auth = req.headers['authorization'];
  if (auth && auth.startsWith('Bearer ')) return auth.slice(7);
  return parseCookies(req.headers.cookie)[COOKIE] || null;
}

// 미들웨어: req.user 채우기 (없으면 null)
export function attachUser(req, _res, next) {
  const token = tokenFromRequest(req);
  const s = token ? sessions.get(token) : null;
  req.user = s ? { id: s.id, username: s.username, nickname: s.nickname, role: s.role, isGuest: !!s.is_guest } : null;
  req.sessionToken = s ? token : null;
  if (s) users.touch(s.id);
  next();
}
export function requireUser(req, res, next) {
  if (!req.user) return res.status(401).json({ error: '로그인이 필요합니다.' });
  next();
}
export function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') return res.status(403).json({ error: '관리자만 사용할 수 있습니다.' });
  next();
}

// 소켓 핸드셰이크용
export function userFromSocket(socket) {
  const token = socket.handshake.auth?.token || parseCookies(socket.handshake.headers.cookie)[COOKIE];
  const s = token ? sessions.get(token) : null;
  if (!s) return null;
  return { id: s.id, username: s.username, nickname: s.nickname, role: s.role, isGuest: !!s.is_guest };
}

// 아주 단순한 IP 기반 속도 제한 (인증 엔드포인트용)
const hits = new Map();
export function rateLimit({ windowMs = 60_000, max = 20 } = {}) {
  return (req, res, next) => {
    const key = req.ip + ':' + req.path;
    const now = Date.now();
    const arr = (hits.get(key) || []).filter(t => now - t < windowMs);
    if (arr.length >= max) return res.status(429).json({ error: '요청이 너무 많습니다. 잠시 후 다시 시도하세요.' });
    arr.push(now); hits.set(key, arr);
    if (hits.size > 5000) for (const [k, v] of hits) if (!v.length || now - v[v.length - 1] > windowMs) hits.delete(k);
    next();
  };
}

export const USERNAME_RE = /^[a-z0-9_]{3,20}$/;
export function validNickname(n) { return typeof n === 'string' && n.trim().length >= 1 && n.trim().length <= 12; }
