// 마인드룸 클라이언트 셸: 인증 → 로비 → 방 → 게임. 해시 라우팅, 소켓 재접속, 토스트.
import { GAME_UI } from './games/index.js';

export const h = (tag, attrs = {}, ...children) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'html') el.innerHTML = v;
    else if (k in el && typeof v !== 'string' && k !== 'value') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat(Infinity)) { if (c === null || c === undefined || c === false) continue; el.append(c instanceof Node ? c : document.createTextNode(String(c))); }
  return el;
};

const S = { user: null, token: null, games: [], room: null, view: null, socket: null, chat: [], unread: 0, chatOpen: false, showLog: false, rulesOpen: false, local: {}, route: '' };
const $app = document.getElementById('app');

export function toast(text, type = 'info') {
  const box = document.getElementById('toasts');
  if ([...box.children].some(el => el.textContent === text)) return; // 같은 내용은 겹치지 않게
  while (box.children.length >= 3) box.firstChild.remove();
  const t = h('div', { class: `toast ${type}` }, text);
  document.getElementById('toasts').append(t);
  setTimeout(() => t.remove(), 2600);
}
async function api(path, method = 'GET', body) {
  const res = await fetch(path, { method, headers: { 'Content-Type': 'application/json', ...(S.token ? { Authorization: `Bearer ${S.token}` } : {}) }, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `오류 (${res.status})`);
  return data;
}
const nav = (hash) => { location.hash = hash; };
const pendingJoin = () => new URLSearchParams(location.search).get('join') || (location.hash.match(/^#\/join\/([A-Z0-9]+)/i) || [])[1] || null;

// ---------- 소켓 ----------
function connectSocket() {
  if (S.socket) S.socket.disconnect();
  const socket = io({ auth: { token: S.token }, transports: ['websocket', 'polling'] });
  S.socket = socket;
  socket.on('connect', () => { const j = pendingJoin(); if (j) { joinRoom(j); history.replaceState(null, '', '/'); } });
  socket.on('connect_error', (e) => { if (e.message === 'unauthorized') { S.user = null; S.token = null; localStorage.removeItem('mr_token'); render(); } });
  socket.on('room:state', (room) => { S.room = room; if (!location.hash.startsWith('#/room')) nav('#/room'); render(); });
  socket.on('game:view', (view) => { S.view = view; render(); });
  socket.on('chat:history', (msgs) => { S.chat = msgs; });
  socket.on('chat:msg', (m) => { S.chat.push(m); if (!S.chatOpen && m.id !== S.user.id) S.unread++; render(); });
  socket.on('toast', (t) => toast(t.text, t.type));
  socket.on('room:kicked', () => { toast('방에서 내보내졌습니다.', 'error'); S.room = null; S.view = null; nav('#/lobby'); });
  socket.on('room:closed', () => { toast('방이 닫혔습니다.'); S.room = null; S.view = null; nav('#/lobby'); });
}
const emit = (ev, payload = {}) => new Promise((resolve) => S.socket.emit(ev, payload, (res) => resolve(res || {})));
export const send = (act) => emit('game:action', act);
function resetRoomUi() { S.chat = []; S.unread = 0; S.chatOpen = false; S.showLog = false; S.rulesOpen = false; }
function joinRoom(code) { resetRoomUi(); emit('room:join', { code: String(code).toUpperCase().trim() }).then(r => { if (r.error) toast(r.error, 'error'); }); }
function leaveRoom() { emit('room:leave').then(() => { S.room = null; S.view = null; resetRoomUi(); nav('#/lobby'); }); }

// ---------- 인증 ----------
async function boot() {
  S.token = localStorage.getItem('mr_token');
  try { const me = await api('/api/me'); S.user = me.user; if (me.token) S.token = me.token; } catch { S.user = null; }
  try { S.games = (await api('/api/games')).games; } catch { S.games = []; }
  if (S.user) connectSocket();
  if (!location.hash || location.hash === '#/') nav(S.user ? '#/lobby' : '#/auth');
  render();
}
async function doAuth(kind, form) {
  try {
    const r = await api(`/api/auth/${kind}`, 'POST', form);
    S.user = r.user; S.token = r.token; localStorage.setItem('mr_token', r.token);
    connectSocket(); toast(`${r.user.nickname}님, 환영합니다!`); nav('#/lobby');
  } catch (e) { toast(e.message, 'error'); }
}
async function logout() { await api('/api/auth/logout', 'POST').catch(() => {}); localStorage.removeItem('mr_token'); S.user = null; S.token = null; S.room = null; S.view = null; if (S.socket) S.socket.disconnect(); nav('#/auth'); }

// ---------- 라우팅 ----------
window.addEventListener('hashchange', () => render());
let timerId = null;

function render() {
  clearInterval(timerId); timerId = null;
  const hash = location.hash || '#/';
  $app.replaceChildren();
  if (!S.user) { $app.append(viewAuth()); return; }
  if (hash.startsWith('#/room')) { if (S.room) { $app.append(S.room.status === 'waiting' ? viewRoom() : viewGame()); return; } nav('#/lobby'); return; }
  if (hash.startsWith('#/profile')) { $app.append(topbar(), viewProfile(Number(hash.split('/')[2]) || S.user.id)); return; }
  if (hash.startsWith('#/leaderboard')) { $app.append(topbar(), viewLeaderboard()); return; }
  if (hash.startsWith('#/admin')) { $app.append(topbar(), viewAdmin()); return; }
  if (hash.startsWith('#/game/')) { $app.append(topbar(), viewGameInfo(hash.split('/')[2])); return; }
  $app.append(topbar(), viewLobby());
}

function topbar() {
  return h('div', { class: 'topbar' },
    h('a', { class: 'brand', href: '#/lobby', style: { textDecoration: 'none', color: 'inherit' } }, h('span', { class: 'logo' }), '마인드룸'),
    h('div', { class: 'grow' }),
    S.room ? h('button', { class: 'sm teal', onClick: () => nav('#/room') }, `방 ${S.room.code}`) : null,
    h('button', { class: 'sm ghost', onClick: () => nav('#/leaderboard') }, '🏆'),
    h('button', { class: 'sm ghost', onClick: () => nav(`#/profile/${S.user.id}`) }, S.user.nickname),
  );
}

// ---------- 화면: 인증 ----------
function viewAuth() {
  let mode = S.authMode || 'guest';
  const f = { username: '', password: '', nickname: '' };
  const wrap = h('div', { class: 'page fade' });
  const draw = () => {
    wrap.replaceChildren(
      h('div', { class: 'hero' }, h('h1', {}, h('span', { class: 'logo', style: { width: '34px', height: '34px', verticalAlign: '-6px', marginRight: '8px' } }), '마인드룸'), h('p', {}, '6자리 코드로 모여서 즐기는 두뇌 보드게임 17종')),
      h('div', { class: 'tabs', style: { justifyContent: 'center' } },
        ...[['guest', '게스트로 시작'], ['login', '로그인'], ['register', '회원가입']].map(([k, label]) => h('button', { class: mode === k ? 'on' : '', onClick: () => { mode = k; S.authMode = k; draw(); } }, label))),
      h('form', { class: 'card col', onSubmit: (e) => { e.preventDefault(); doAuth(mode, mode === 'guest' ? { nickname: f.nickname } : mode === 'login' ? { username: f.username, password: f.password } : f); } },
        mode !== 'guest' ? h('input', { placeholder: '아이디 (영문 소문자·숫자 3~20자)', autocomplete: 'username', value: f.username, onInput: e => f.username = e.target.value }) : null,
        mode !== 'guest' ? h('input', { type: 'password', placeholder: '비밀번호 (6자 이상)', autocomplete: mode === 'login' ? 'current-password' : 'new-password', value: f.password, onInput: e => f.password = e.target.value }) : null,
        mode !== 'login' ? h('input', { placeholder: '닉네임 (1~12자)', maxlength: 12, value: f.nickname, onInput: e => f.nickname = e.target.value }) : null,
        h('button', { class: 'primary block', type: 'submit' }, mode === 'guest' ? '바로 시작' : mode === 'login' ? '로그인' : '가입하고 시작'),
        h('p', { class: 'muted small center', style: { margin: 0 } }, mode === 'guest' ? '게스트는 전적이 7일간 보관되며, 나중에 회원으로 전환할 수 있습니다.' : '전적과 순위가 계정에 저장됩니다.'),
      ),
      pendingJoin() ? h('div', { class: 'status alert' }, `로그인하면 방 ${pendingJoin().toUpperCase()}에 바로 참가합니다.`) : null,
      h('div', { class: 'card tight' }, h('h3', {}, '어떤 게임이 있나요?'), h('div', { class: 'row wrap' }, ...S.games.map(g => h('span', { class: 'badge' }, `${g.icon} ${g.name}`)))),
    );
  };
  draw();
  return wrap;
}

// ---------- 화면: 로비 ----------
const KINDS = [['all', '전체'], ['main', '메인 매치형'], ['prison', '감옥 매치형'], ['final', '결승형(2인)'], ['exile', '레이스']];
const KIND_LABEL = { main: '메인', prison: '감옥', final: '결승', exile: '레이스' };
function viewLobby() {
  const filter = S.lobbyFilter || 'all';
  let code = '';
  const list = S.games.filter(g => filter === 'all' || g.kind === filter);
  const page = h('div', { class: 'page fade' },
    h('div', { class: 'card' },
      h('h2', {}, '코드로 참가'),
      h('form', { class: 'row', onSubmit: (e) => { e.preventDefault(); if (code.length >= 4) joinRoom(code); } },
        h('input', { class: 'code', placeholder: 'ABC123', maxlength: 6, autocapitalize: 'characters', autocomplete: 'off', onInput: e => code = e.target.value.toUpperCase() }),
        h('button', { class: 'teal', type: 'submit' }, '참가')),
      h('p', { class: 'muted small', style: { margin: '8px 0 0' } }, '친구가 알려준 6자리 방 코드를 입력하세요. 방장이 보낸 링크로도 참가할 수 있습니다.'),
    ),
    h('div', {}, h('h2', {}, '방 만들기'), h('p', { class: 'muted small', style: { margin: '0 0 10px' } }, '게임을 고르면 방이 만들어지고 코드가 발급됩니다. 방 안에서 게임을 바꿀 수도 있어요.'),
      h('div', { class: 'tabs' }, ...KINDS.map(([k, label]) => h('button', { class: filter === k ? 'on' : '', onClick: () => { S.lobbyFilter = k; render(); } }, label))),
    ),
    h('div', { class: 'games' }, ...list.map(g => h('div', { class: 'gcard', onClick: () => createRoom(g.id) },
      h('span', { class: `tag kind-${g.kind}` }, KIND_LABEL[g.kind]),
      h('div', { class: 'icon' }, g.icon), h('b', {}, g.name), h('span', { class: 'muted small' }, g.tagline),
      h('div', { class: 'row', style: { marginTop: 'auto' } }, h('span', { class: 'tiny muted' }, `${g.players.min}${g.players.max > g.players.min ? `~${g.players.max}` : ''}명`), h('div', { class: 'grow' }), h('button', { class: 'sm ghost', onClick: (e) => { e.stopPropagation(); nav(`#/game/${g.id}`); } }, '규칙')),
    ))),
    h('p', { class: 'tiny muted center' }, '이 사이트의 게임들은 TV 두뇌 서바이벌 예능의 게임 형식에서 영감을 받아 새로 만든 오리지널 게임입니다. 특정 방송사·제작진과 관계가 없습니다.'),
  );
  return page;
}
async function createRoom(gameId) { resetRoomUi(); const r = await emit('room:create', { gameId }); if (r.error) toast(r.error, 'error'); }

function viewGameInfo(id) {
  const g = S.games.find(x => x.id === id);
  if (!g) return h('div', { class: 'page' }, '없는 게임입니다.');
  return h('div', { class: 'page fade' },
    h('div', { class: 'card' }, h('div', { class: 'row' }, h('span', { style: { fontSize: '34px' } }, g.icon), h('div', {}, h('h1', {}, g.name), h('div', { class: 'muted' }, g.tagline))),
      h('p', { class: 'small muted' }, `${g.players.min}${g.players.max > g.players.min ? `~${g.players.max}` : ''}명 · ${g.origin}`),
      h('h3', {}, '규칙'), h('ol', { class: 'rules' }, ...g.rules.map(r => h('li', {}, r))),
      h('div', { class: 'row', style: { marginTop: '12px' } }, h('button', { class: 'primary grow', onClick: () => createRoom(g.id) }, '이 게임으로 방 만들기'), h('button', { onClick: () => nav('#/lobby') }, '뒤로'))),
  );
}

// ---------- 화면: 방 대기 ----------
function viewRoom() {
  const r = S.room; const me = S.user.id; const isHost = r.hostId === me;
  const g = S.games.find(x => x.id === r.gameId);
  const link = `${location.origin}/?join=${r.code}`;
  const n = r.players.length, can = n >= r.game.min && n <= r.game.max;
  return h('div', { class: 'fade', style: { display: 'flex', flexDirection: 'column', flex: 1 } }, topbar(), h('div', { class: 'page' },
    h('div', { class: 'card center' }, h('div', { class: 'muted small' }, '방 코드'), h('div', { class: 'codebox' }, r.code),
      h('div', { class: 'row', style: { justifyContent: 'center' } },
        h('button', { class: 'sm', onClick: () => copy(r.code, '코드를 복사했습니다') }, '코드 복사'),
        h('button', { class: 'sm', onClick: () => share(link) }, '초대 링크 공유')),
    ),
    h('div', { class: 'card' },
      h('div', { class: 'row' }, h('span', { style: { fontSize: '30px' } }, g?.icon), h('div', { class: 'grow' }, h('h2', { style: { margin: 0 } }, r.game.name), h('div', { class: 'muted small' }, g?.tagline)), h('button', { class: 'sm ghost', onClick: () => { S.rulesOpen = !S.rulesOpen; render(); } }, S.rulesOpen ? '규칙 접기' : '규칙 보기')),
      S.rulesOpen ? h('ol', { class: 'rules', style: { marginTop: '10px' } }, ...(g?.rules || []).map(x => h('li', {}, x))) : null,
      isHost ? h('div', { class: 'row', style: { marginTop: '10px' } }, h('select', { onChange: (e) => emit('room:setGame', { gameId: e.target.value }).then(x => x.error && toast(x.error, 'error')) }, ...S.games.map(x => h('option', { value: x.id, selected: x.id === r.gameId }, `${x.icon} ${x.name} (${x.players.min}${x.players.max > x.players.min ? `~${x.players.max}` : ''}명)`)))) : null,
    ),
    h('div', { class: 'card' }, h('h3', {}, `참가자 ${n}/${r.game.max}`, h('span', { class: 'muted small' }, ` · 최소 ${r.game.min}명`)),
      h('div', { class: 'players' }, ...r.players.map(p => h('span', { class: `chip ${p.id === me ? 'me' : ''} ${p.connected ? '' : 'off'}` }, h('i', { class: 'dot' }), p.name, p.id === r.hostId ? h('span', { class: 'host' }, '방장') : null,
        isHost && p.id !== me ? h('button', { class: 'sm ghost', style: { minHeight: '24px', padding: '0 6px' }, onClick: () => emit('room:kick', { userId: p.id }) }, '✕') : null)))),
    isHost
      ? h('button', { class: 'primary block', disabled: !can, onClick: () => emit('room:start').then(x => x.error && toast(x.error, 'error')) }, can ? '게임 시작' : `${r.game.min}명 이상 모이면 시작할 수 있어요`)
      : h('div', { class: 'status wait pulse' }, '방장이 게임을 시작하길 기다리는 중…'),
    h('button', { class: 'danger block', onClick: leaveRoom }, '방 나가기'),
  ));
}
function copy(text, msg) { (navigator.clipboard?.writeText(text) || Promise.reject()).then(() => toast(msg)).catch(() => { prompt('복사하세요', text); }); }
function share(link) { if (navigator.share) navigator.share({ title: '마인드룸 초대', text: '같이 게임하자! 링크를 열면 바로 참가돼요.', url: link }).catch(() => {}); else copy(link, '초대 링크를 복사했습니다'); }

// ---------- 화면: 게임 ----------
function viewGame() {
  const r = S.room; const v = S.view; const g = S.games.find(x => x.id === r.gameId);
  const me = S.user.id;
  const root = h('div', { style: { display: 'flex', flexDirection: 'column', flex: 1 } });
  const timerEl = h('span', { class: 'timer mono' }, '');
  root.append(h('div', { class: 'gamebar' },
    h('div', { class: 'row' }, h('span', {}, g?.icon), h('b', {}, g?.name), h('span', { class: 'muted small mono' }, r.code)),
    h('div', { class: 'row' }, h('button', { class: 'sm ghost', onClick: () => { S.showLog = !S.showLog; render(); } }, '기록'), h('button', { class: 'sm ghost', onClick: () => { S.rulesOpen = !S.rulesOpen; render(); } }, '규칙'), timerEl)));
  const area = h('div', { class: 'gamearea' });
  root.append(area);
  if (S.rulesOpen) area.append(h('div', { class: 'card tight' }, h('ol', { class: 'rules', style: { margin: 0 } }, ...(g?.rules || []).map(x => h('li', {}, x)))));
  if (!v) area.append(h('div', { class: 'status wait pulse' }, '게임 상태를 불러오는 중…'));
  else if (v.over) area.append(viewResult(v));
  else {
    const ui = GAME_UI[v.game];
    const ctx = { me, players: r.players, nameOf: (id) => r.players.find(p => p.id === id)?.name || `#${id}`, isMe: (id) => id === me, send, h, toast, local: (S.local[r.code] ||= {}), isHost: r.hostId === me };
    try { ui ? ui.render(area, v, ctx) : area.append(h('div', { class: 'status' }, `이 게임의 화면이 없습니다: ${v.game}`)); }
    catch (e) { console.error(e); area.append(h('div', { class: 'status alert' }, '화면 그리기 오류: ' + e.message)); }
    if (r.hostId === me) area.append(h('div', { class: 'row', style: { justifyContent: 'flex-end' } }, h('button', { class: 'sm ghost muted', onClick: () => emit('room:force').then(x => x.error && toast(x.error, 'error')) }, '⏭ 강제 진행(방장)')));
  }
  if (v && S.showLog) area.append(h('div', { class: 'log' }, ...(v.log || []).map(l => h('div', {}, l.text))));
  // 채팅
  root.append(h('button', { class: 'fab', onClick: () => { S.chatOpen = !S.chatOpen; S.unread = 0; render(); } }, '💬', S.unread ? h('span', { class: 'n' }, S.unread) : null));
  if (S.chatOpen) root.append(chatDrawer());
  // 타이머
  if (v?.deadline) {
    const skew = Date.now() - (v.serverNow || Date.now());
    const tick = () => { const left = Math.max(0, Math.ceil((v.deadline - (Date.now() - skew)) / 1000)); timerEl.textContent = `${left}s`; timerEl.classList.toggle('low', left <= 10); };
    tick(); timerId = setInterval(tick, 500);
  }
  return root;
}
function chatDrawer() {
  let text = '';
  const log = h('div', { class: 'chatlog' }, ...S.chat.map(m => h('div', {}, h('b', {}, m.name + ' '), m.text)));
  setTimeout(() => { log.scrollTop = log.scrollHeight; }, 0);
  const input = h('input', { placeholder: '메시지…', maxlength: 200, onInput: e => text = e.target.value });
  return h('div', { class: 'drawer' }, h('div', { class: 'row' }, h('b', {}, '채팅'), h('div', { class: 'grow' }), h('button', { class: 'sm ghost', onClick: () => { S.chatOpen = false; render(); } }, '닫기')), log,
    h('form', { class: 'row', onSubmit: (e) => { e.preventDefault(); if (!text.trim()) return; emit('chat:send', { text }); text = ''; input.value = ''; } }, input, h('button', { class: 'teal', type: 'submit' }, '보내기')));
}
function viewResult(v) {
  const r = S.room; const isHost = r.hostId === S.user.id;
  const ranking = v.result?.ranking || [];
  return h('div', { class: 'card fade' }, h('h2', {}, '게임 종료'), v.result?.summary ? h('p', { class: 'muted' }, v.result.summary) : null,
    h('ol', { class: 'result' }, ...ranking.map(x => h('li', { class: x.rank === 1 ? 'first' : '' }, h('span', { class: 'rank' }, x.rank === 1 ? '🥇' : x.rank === 2 ? '🥈' : x.rank === 3 ? '🥉' : `${x.rank}위`), h('span', { class: 'grow' }, x.name, x.id === S.user.id ? h('span', { class: 'muted small' }, ' (나)') : null), h('b', { class: 'mono' }, x.detail ?? x.score)))),
    h('div', { class: 'row', style: { marginTop: '12px' } }, isHost ? h('button', { class: 'primary grow', onClick: () => emit('room:reset') }, '같은 방에서 다시') : h('div', { class: 'muted small grow' }, '방장이 다시 시작할 수 있어요'), h('button', { onClick: leaveRoom }, '로비로')),
    h('div', { class: 'log', style: { marginTop: '10px' } }, ...(v.log || []).map(l => h('div', {}, l.text))));
}

// ---------- 화면: 프로필 / 순위 / 관리자 ----------
function viewProfile(id) {
  const wrap = h('div', { class: 'page fade' }, h('div', { class: 'status wait' }, '불러오는 중…'));
  api(`/api/users/${id}/profile`).then(d => {
    const mine = d.user.id === S.user.id;
    wrap.replaceChildren(
      h('div', { class: 'card' }, h('h1', {}, d.user.nickname, d.user.isGuest ? h('span', { class: 'badge', style: { marginLeft: '8px' } }, '게스트') : null), h('div', { class: 'muted small' }, `가입 ${new Date(d.user.createdAt).toLocaleDateString('ko-KR')}`),
        mine ? h('div', { class: 'row wrap', style: { marginTop: '10px' } }, h('button', { class: 'sm', onClick: () => editNickname() }, '닉네임 변경'), d.user.isGuest ? h('button', { class: 'sm teal', onClick: () => upgrade() }, '회원으로 전환(전적 유지)') : h('button', { class: 'sm', onClick: () => changePassword() }, '비밀번호 변경'), S.user.role === 'admin' ? h('button', { class: 'sm', onClick: () => nav('#/admin') }, '관리자') : null, h('button', { class: 'sm danger', onClick: logout }, '로그아웃')) : null),
      h('div', { class: 'card' }, h('h3', {}, '게임별 전적'), d.stats.length ? h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, h('th', {}, '게임'), h('th', { class: 'num' }, '판'), h('th', { class: 'num' }, '1위'), h('th', { class: 'num' }, '승률'))), h('tbody', {}, ...d.stats.map(s => h('tr', {}, h('td', {}, s.gameName), h('td', { class: 'num' }, s.plays), h('td', { class: 'num' }, s.wins), h('td', { class: 'num' }, `${Math.round(100 * s.wins / s.plays)}%`))))) : h('p', { class: 'muted small' }, '아직 전적이 없습니다.')),
      h('div', { class: 'card' }, h('h3', {}, '최근 경기'), d.recent.length ? h('div', { class: 'col' }, ...d.recent.map(m => h('div', { class: 'row small' }, h('span', { class: 'badge ' + (m.rank === 1 ? 'amber' : '') }, `${m.rank}위/${m.n}`), h('span', { class: 'grow' }, m.gameName), h('span', { class: 'muted' }, new Date(m.ended_at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }))))) : h('p', { class: 'muted small' }, '—')),
      h('button', { class: 'block', onClick: () => nav('#/lobby') }, '로비로'),
    );
  }).catch(e => wrap.replaceChildren(h('div', { class: 'status alert' }, e.message)));
  return wrap;
}
function editNickname() { const n = prompt('새 닉네임 (1~12자)', S.user.nickname); if (!n) return; api('/api/me', 'PATCH', { nickname: n }).then(r => { S.user = r.user; toast('닉네임을 바꿨습니다. 다음 방부터 적용됩니다.'); render(); }).catch(e => toast(e.message, 'error')); }
function changePassword() { const cur = prompt('현재 비밀번호'); if (cur === null) return; const nw = prompt('새 비밀번호 (6자 이상)'); if (!nw) return; api('/api/me', 'PATCH', { currentPassword: cur, password: nw }).then(() => toast('비밀번호를 바꿨습니다.')).catch(e => toast(e.message, 'error')); }
function upgrade() { const u = prompt('사용할 아이디 (영문 소문자·숫자 3~20자)'); if (!u) return; const p = prompt('비밀번호 (6자 이상)'); if (!p) return; api('/api/auth/upgrade', 'POST', { username: u, password: p }).then(r => { S.user = r.user; toast('정식 회원으로 전환했습니다.'); render(); }).catch(e => toast(e.message, 'error')); }
function viewLeaderboard() {
  const wrap = h('div', { class: 'page fade' }, h('h1', {}, '🏆 순위표'), h('div', { class: 'status wait' }, '불러오는 중…'));
  api('/api/leaderboard').then(d => {
    wrap.replaceChildren(h('h1', {}, '🏆 순위표'), h('p', { class: 'muted small' }, '1위 횟수 → 플레이 수 → 평균 순위 순으로 정렬'),
      d.rows.length ? h('div', { class: 'card tight' }, h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, h('th', {}, '#'), h('th', {}, '플레이어'), h('th', { class: 'num' }, '1위'), h('th', { class: 'num' }, '판'), h('th', { class: 'num' }, '평균'))), h('tbody', {}, ...d.rows.map((r, i) => h('tr', { onClick: () => nav(`#/profile/${r.id}`), style: { cursor: 'pointer' } }, h('td', {}, i + 1), h('td', {}, r.nickname, r.is_guest ? h('span', { class: 'tiny muted' }, ' (게스트)') : null), h('td', { class: 'num' }, r.wins), h('td', { class: 'num' }, r.plays), h('td', { class: 'num' }, r.avg_rank)))))) : h('div', { class: 'card muted' }, '아직 기록된 경기가 없습니다.'),
      h('button', { class: 'block', onClick: () => nav('#/lobby') }, '로비로'));
  });
  return wrap;
}
function viewAdmin() {
  const wrap = h('div', { class: 'page fade' }, h('h1', {}, '관리자'), h('div', { class: 'status wait' }, '불러오는 중…'));
  api('/api/admin/overview').then(d => {
    wrap.replaceChildren(h('h1', {}, '관리자'),
      h('div', { class: 'card tight' }, h('h3', {}, `열린 방 ${d.rooms.length}`), ...d.rooms.map(r => h('div', { class: 'small row' }, h('b', { class: 'mono' }, r.code), h('span', {}, r.game?.name), h('span', { class: 'badge' }, r.status), h('span', { class: 'muted' }, `${r.players.length}명`)))),
      h('div', { class: 'card tight' }, h('h3', {}, `사용자 ${d.users.length}`), h('table', { class: 'tbl' }, h('tbody', {}, ...d.users.map(u => h('tr', {}, h('td', {}, u.id), h('td', {}, u.nickname, u.is_guest ? ' (게스트)' : ` @${u.username}`), h('td', {}, u.role), h('td', { class: 'muted tiny' }, new Date(u.last_seen).toLocaleString('ko-KR')), h('td', {}, u.id !== S.user.id ? h('button', { class: 'sm ghost', onClick: () => api(`/api/admin/users/${u.id}/role`, 'POST', { role: u.role === 'admin' ? 'user' : 'admin' }).then(() => render()) }, u.role === 'admin' ? '관리자 해제' : '관리자 지정') : null)))))),
      h('div', { class: 'card tight' }, h('h3', {}, `최근 경기 ${d.matches.length}`), ...d.matches.slice(0, 30).map(m => h('div', { class: 'small row' }, h('span', { class: 'mono' }, m.room_code), h('span', {}, m.game_id), h('span', { class: 'muted grow' }, m.summary || ''), h('span', { class: 'muted tiny' }, new Date(m.ended_at).toLocaleString('ko-KR'))))),
      h('button', { class: 'block', onClick: () => nav('#/lobby') }, '로비로'));
  }).catch(e => wrap.replaceChildren(h('div', { class: 'status alert' }, e.message)));
  return wrap;
}

// 공용 위젯 (게임 화면에서 씀)
export function scoreboard(ctx, scoresById, { turn = null, fmt = (x) => x, extra = null } = {}) {
  return h('div', { class: 'scoreboard' }, ...ctx.players.map(p => h('div', { class: `score ${ctx.isMe(p.id) ? 'me' : ''} ${turn === p.id ? 'turn' : ''}` }, h('span', {}, p.name, extra ? extra(p.id) : null), h('b', { class: 'mono' }, fmt(scoresById?.[p.id] ?? 0)))));
}
export function status(text, kind = '') { return h('div', { class: `status ${kind}` }, text); }
export function stepper(value, min, max, onChange) {
  const span = h('span', {}, value);
  const set = (v) => { value = Math.max(min, Math.min(max, v)); span.textContent = value; onChange(value); };
  return h('div', { class: 'stepper' }, h('button', { type: 'button', onClick: () => set(value - 1) }, '−'), span, h('button', { type: 'button', onClick: () => set(value + 1) }, '+'));
}

// 테스트/디버그 훅 (QA 스크립트가 사용)
window.__mr = { send, view: () => S.view, room: () => S.room, user: () => S.user, emit };
boot();
