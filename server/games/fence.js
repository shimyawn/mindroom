// 담장 영토: 7×7 판에서 말을 옮기고 담장을 세워, 내 말만 있는 영역을 넓힌다.
import { rng, fail, log, finish, deadlineIn, nameOf } from './_util.js';
const N = 7, TURN_SEC = 60, PIECES = 2;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function wallKey(r, c, dr, dc) { // 칸 (r,c)에서 방향(dr,dc)으로 나가는 변
  if (dr === 1) return `h:${r}:${c}`; if (dr === -1) return `h:${r - 1}:${c}`;
  if (dc === 1) return `v:${r}:${c}`; return `v:${r}:${c - 1}`;
}
function blocked(state, r, c, dr, dc) {
  const nr = r + dr, nc = c + dc;
  if (nr < 0 || nr >= N || nc < 0 || nc >= N) return true;
  return state.walls.includes(wallKey(r, c, dr, dc));
}
function pieceAt(state, r, c) { for (const [pid, ps] of Object.entries(state.pieces)) for (const p of ps) if (p.r === r && p.c === c) return Number(pid); return null; }
function reachable(state, r, c) { // 0~2칸, 경로의 칸은 비어 있어야 함
  const out = new Map(); out.set(`${r},${c}`, { r, c, d: 0 });
  let frontier = [{ r, c }];
  for (let d = 1; d <= 2; d++) {
    const next = [];
    for (const f of frontier) for (const [dr, dc] of DIRS) {
      if (blocked(state, f.r, f.c, dr, dc)) continue;
      const nr = f.r + dr, nc = f.c + dc;
      if (pieceAt(state, nr, nc) !== null) continue;
      const k = `${nr},${nc}`; if (out.has(k)) continue;
      out.set(k, { r: nr, c: nc, d }); next.push({ r: nr, c: nc });
    }
    frontier = next;
  }
  return [...out.values()];
}
function wallOptions(state, r, c) {
  return DIRS.filter(([dr, dc]) => { const nr = r + dr, nc = c + dc; return nr >= 0 && nr < N && nc >= 0 && nc < N && !state.walls.includes(wallKey(r, c, dr, dc)); }).map(([dr, dc]) => wallKey(r, c, dr, dc));
}
function regions(state) {
  const seen = Array.from({ length: N }, () => Array(N).fill(-1)); const regs = [];
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    if (seen[r][c] >= 0) continue;
    const id = regs.length; const cells = []; const stack = [[r, c]]; seen[r][c] = id; const owners = new Set();
    while (stack.length) {
      const [cr, cc] = stack.pop(); cells.push([cr, cc]);
      const o = pieceAt(state, cr, cc); if (o !== null) owners.add(o);
      for (const [dr, dc] of DIRS) { if (blocked(state, cr, cc, dr, dc)) continue; const nr = cr + dr, nc = cc + dc; if (seen[nr][nc] < 0) { seen[nr][nc] = id; stack.push([nr, nc]); } }
    }
    regs.push({ cells, owners: [...owners] });
  }
  return { regs, map: seen };
}
function scores(state, ctx) {
  const { regs } = regions(state);
  const out = Object.fromEntries(ctx.players.map(p => [p.id, { total: 0, largest: 0 }]));
  for (const rg of regs) if (rg.owners.length === 1 && out[rg.owners[0]]) { out[rg.owners[0]].total += rg.cells.length; out[rg.owners[0]].largest = Math.max(out[rg.owners[0]].largest, rg.cells.length); }
  return out;
}
function settled(state) { return regions(state).regs.every(rg => rg.owners.length <= 1); }
function canMove(state, pid) { return state.pieces[pid].some(p => reachable(state, p.r, p.c).some(x => wallOptions(state, x.r, x.c).length > 0)); }
function nextTurn(state, ctx) {
  const ids = ctx.players.map(p => p.id);
  for (let k = 1; k <= ids.length; k++) {
    const cand = ids[(state.turnIdx + k) % ids.length];
    if (!state.left[cand] && canMove(state, cand)) { state.turnIdx = (state.turnIdx + k) % ids.length; state.turn = cand; state.deadline = deadlineIn(TURN_SEC); state.sel = null; return true; }
  }
  return false;
}
function end(state, ctx) {
  const sc = scores(state, ctx);
  const arr = ctx.players.map(p => ({ id: p.id, name: p.name, score: sc[p.id].total, largest: sc[p.id].largest, left: !!state.left[p.id] }));
  arr.sort((a, b) => (a.left - b.left) || (b.score - a.score) || (b.largest - a.largest));
  let rank = 0; arr.forEach((r, i) => { if (i === 0 || r.left !== arr[i - 1].left || r.score !== arr[i - 1].score || r.largest !== arr[i - 1].largest) rank = i + 1; r.rank = rank; r.detail = `${r.score}칸 (최대 영역 ${r.largest})`; });
  finish(state, arr, `${arr[0].name} ${arr[0].score}칸`);
}
export default {
  id: 'fence', name: '담장 영토', icon: '🧱', kind: 'prison',
  tagline: '말을 옮기고 담장을 세워라. 내 말만 남은 땅이 내 땅이다.',
  origin: '4일차 감옥매치 형식(벽바둑 II)에서 영감을 받은 오리지널 게임',
  players: { min: 2, max: 4 },
  rules: [
    '7×7 판. 각자 말 2개를 번갈아 빈칸에 놓으며 시작합니다.',
    '자기 차례: 내 말 하나를 상하좌우로 0~2칸 움직입니다(꺾어도 되고, 담장이나 다른 말은 지나갈 수 없음). 그런 다음 도착한 칸의 네 변 중 하나에 담장을 세웁니다(판 바깥쪽 변 제외). 담장은 반드시 세워야 합니다.',
    '담장으로 나뉜 모든 영역에 한 사람의 말만 남으면(또는 아무 말도 없으면) 게임이 끝납니다. 움직일 수 있는 말이 없는 사람은 차례를 건너뜁니다.',
    '점수 = 내 말만 있는 영역들의 칸 수 합. 동점이면 가장 큰 영역이 큰 쪽이 이깁니다.',
    '제한 시간(60초)을 넘기면 무작위로 둡니다.',
  ],
  setup(ctx) {
    const ids = ctx.players.map(p => p.id);
    return { phase: 'place', walls: [], pieces: Object.fromEntries(ids.map(id => [id, []])), turnIdx: 0, turn: ids[0], deadline: deadlineIn(TURN_SEC), sel: null, left: {}, lastMove: null, moveCount: 0 };
  },
  action(state, pid, act, ctx) {
    if (state.turn !== pid) fail('내 차례가 아닙니다.');
    const ids = ctx.players.map(p => p.id);
    if (state.phase === 'place') {
      if (act.type !== 'place') fail('말을 놓으세요.');
      const r = Number(act.r), c = Number(act.c);
      if (!(r >= 0 && r < N && c >= 0 && c < N) || pieceAt(state, r, c) !== null) fail('빈칸을 고르세요.');
      state.pieces[pid].push({ r, c });
      if (ids.every(id => state.pieces[id].length >= PIECES)) { state.phase = 'move'; state.turnIdx = ids.length - 1; nextTurn(state, ctx); return; }
      state.turnIdx = (state.turnIdx + 1) % ids.length; state.turn = ids[state.turnIdx]; state.deadline = deadlineIn(TURN_SEC);
      return;
    }
    if (state.phase === 'move') {
      if (act.type !== 'move') fail('말을 움직이고 담장을 고르세요.');
      const from = state.pieces[pid][Number(act.piece)];
      if (!from) fail('내 말을 고르세요.');
      const r = Number(act.r), c = Number(act.c);
      const dest = reachable(state, from.r, from.c).find(x => x.r === r && x.c === c);
      if (!dest) fail('그 칸으로는 갈 수 없습니다.');
      const opts = wallOptions(state, r, c);
      if (!opts.includes(act.wall)) fail('세울 수 있는 담장을 고르세요.');
      from.r = r; from.c = c;
      state.walls.push(act.wall);
      state.lastMove = { pid, r, c, wall: act.wall };
      state.moveCount++;
      log(state, `${nameOf(ctx, pid)}: (${r + 1},${c + 1})로 이동 후 담장`);
      if (settled(state) || !nextTurn(state, ctx)) end(state, ctx);
      return;
    }
    fail('지금은 할 수 없는 행동입니다.');
  },
  timeout(state, ctx) {
    const pid = state.turn; if (!pid) return;
    if (state.phase === 'place') {
      const empties = []; for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (pieceAt(state, r, c) === null) empties.push([r, c]);
      const [r, c] = rng.pick(empties); this.action(state, pid, { type: 'place', r, c }, ctx); return;
    }
    const moves = [];
    state.pieces[pid].forEach((p, i) => reachable(state, p.r, p.c).forEach(x => wallOptions(state, x.r, x.c).forEach(w => moves.push({ type: 'move', piece: i, r: x.r, c: x.c, wall: w }))));
    if (!moves.length) { if (!nextTurn(state, ctx)) end(state, ctx); return; }
    this.action(state, pid, rng.pick(moves), ctx);
  },
  leave(state, pid, ctx) { state.left[pid] = true; if (state.turn === pid) { if (state.phase === 'place') { state.phase = 'move'; } if (!nextTurn(state, ctx)) end(state, ctx); } },
  view(state, pid, ctx) {
    const sc = state.phase === 'move' || state.over ? scores(state, ctx) : null;
    const { map } = regions(state);
    const mine = state.pieces[pid] || [];
    return {
      game: 'fence', phase: state.phase, n: N, walls: state.walls, pieces: state.pieces, turn: state.turn, lastMove: state.lastMove,
      scores: sc, regionMap: map, order: ctx.players.map(p => p.id),
      moves: state.turn === pid && state.phase === 'move' ? mine.map((p, i) => ({ piece: i, cells: reachable(state, p.r, p.c).map(x => ({ r: x.r, c: x.c, walls: wallOptions(state, x.r, x.c) })) })) : null,
    };
  },
};
