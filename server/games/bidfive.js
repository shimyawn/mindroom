// 입찰 오목: 매 턴 두 사람이 몰래 칸과 포인트를 고른다. 같은 칸이면 더 많이 건 쪽이 차지한다. 정확히 5목 완성 시 승리.
import { rng, fail, log, finish, deadlineIn, nameOf } from './_util.js';
const N = 13, TURN_SEC = 45, INCOME = 10, MAX_TURNS = 80;
function linesOf(board, who) {
  let count = 0;
  const dirs = [[0, 1], [1, 0], [1, 1], [1, -1]];
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    if (board[r][c] !== who) continue;
    for (const [dr, dc] of dirs) {
      const pr = r - dr, pc = c - dc;
      if (pr >= 0 && pr < N && pc >= 0 && pc < N && board[pr][pc] === who) continue; // 시작점만
      let len = 0, rr = r, cc = c;
      while (rr >= 0 && rr < N && cc >= 0 && cc < N && board[rr][cc] === who) { len++; rr += dr; cc += dc; }
      if (len === 5) count++;
    }
  }
  return count;
}
function resolve(state, ctx) {
  const [a, b] = ctx.players.map(p => p.id);
  const A = state.bids[a] || { r: -1, c: -1, pts: 0 }, B = state.bids[b] || { r: -1, c: -1, pts: 0 };
  const placed = [];
  const put = (id, r, c) => { if (r >= 0 && state.board[r][c] === 0) { state.board[r][c] = id; placed.push({ id, r, c }); } };
  if (A.r === B.r && A.c === B.c && A.r >= 0) {
    if (A.pts > B.pts) put(a, A.r, A.c); else if (B.pts > A.pts) put(b, B.r, B.c);
  } else { put(a, A.r, A.c); put(b, B.r, B.c); }
  for (const id of [a, b]) { const bid = state.bids[id]?.pts || 0; const left = state.points[id] - bid; state.points[id] = Math.floor(left / 2) + INCOME; }
  state.lastTurn = { turn: state.turnNo, bids: { [a]: A, [b]: B }, placed };
  const la = linesOf(state.board, a), lb = linesOf(state.board, b);
  log(state, `${state.turnNo}턴: ${ctx.players[0].name} ${A.pts}p / ${ctx.players[1].name} ${B.pts}p`);
  if (la || lb) {
    const winner = la > lb ? a : lb > la ? b : null;
    if (winner) { const rank = [{ id: winner, name: nameOf(ctx, winner), score: 1, rank: 1 }, { id: winner === a ? b : a, name: nameOf(ctx, (winner === a ? b : a)), score: 0, rank: 2 }]; finish(state, rank, `${rank[0].name} 5목 완성`); return; }
  }
  state.turnNo++;
  if (state.turnNo > MAX_TURNS || !state.board.some(row => row.includes(0))) {
    const ca = state.board.flat().filter(x => x === a).length, cb = state.board.flat().filter(x => x === b).length;
    const rank = [{ id: a, name: ctx.players[0].name, score: ca }, { id: b, name: ctx.players[1].name, score: cb }].sort((x, y) => y.score - x.score);
    rank.forEach((r, i) => r.rank = (i > 0 && r.score === rank[0].score) ? 1 : i + 1);
    finish(state, rank, '돌 수로 판정'); return;
  }
  state.bids = {}; state.deadline = deadlineIn(TURN_SEC);
}
export default {
  id: 'bidfive', name: '입찰 오목', icon: '⚫', kind: 'prison',
  tagline: '돌을 놓을 자리에 포인트를 건다. 같은 자리면 더 많이 건 쪽이 이긴다.',
  origin: '6일차 최후의 대결 형식(포인트 오목)에서 영감을 받은 오리지널 2인 게임',
  players: { min: 2, max: 2 },
  rules: [
    '13×13 판. 매 턴 두 사람이 동시에 빈칸 하나와 걸 포인트를 몰래 정합니다.',
    '서로 다른 칸이면 둘 다 돌을 놓습니다. 같은 칸이면 더 많은 포인트를 건 쪽만 놓고, 같은 포인트면 아무도 놓지 못합니다.',
    '건 포인트는 사라집니다. 남은 포인트는 절반(소수점 버림)만 다음 턴으로 넘어가고, 매 턴 10포인트를 새로 받습니다. 시작 포인트는 10.',
    '정확히 5개를 한 줄(가로·세로·대각선)로 만들면 승리. 6개 이상은 인정하지 않습니다. 같은 턴에 둘 다 만들면 더 많은 줄을 만든 쪽이 이기고, 같으면 계속합니다.',
    '제한 시간(45초)을 넘기면 0포인트로 무작위 빈칸에 둡니다. 80턴이 지나면 돌 수로 판정합니다.',
  ],
  setup(ctx) {
    return { phase: 'bid', board: Array.from({ length: N }, () => Array(N).fill(0)), points: Object.fromEntries(ctx.players.map(p => [p.id, INCOME])), bids: {}, turnNo: 1, lastTurn: null, deadline: deadlineIn(TURN_SEC), n: N };
  },
  action(state, pid, act, ctx) {
    if (act.type !== 'bid') fail('알 수 없는 행동입니다.');
    const r = Number(act.r), c = Number(act.c), pts = Math.trunc(Number(act.pts) || 0);
    if (!(r >= 0 && r < N && c >= 0 && c < N) || state.board[r][c] !== 0) fail('빈칸을 고르세요.');
    if (pts < 0 || pts > state.points[pid]) fail('가진 포인트 범위에서 거세요.');
    state.bids[pid] = { r, c, pts };
    if (ctx.players.every(p => state.bids[p.id])) resolve(state, ctx);
  },
  timeout(state, ctx) {
    const empties = []; for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (!state.board[r][c]) empties.push([r, c]);
    for (const p of ctx.players) if (!state.bids[p.id]) { const [r, c] = rng.pick(empties); state.bids[p.id] = { r, c, pts: 0 }; }
    resolve(state, ctx);
  },
  leave(state, pid, ctx) { const other = ctx.players.find(p => p.id !== pid); finish(state, [{ id: other.id, name: other.name, score: 1, rank: 1 }, { id: pid, name: nameOf(ctx, pid), score: 0, rank: 2 }], '기권'); },
  view(state, pid, ctx) {
    return { game: 'bidfive', phase: state.phase, board: state.board, points: state.points, myBid: state.bids[pid] || null, submitted: Object.keys(state.bids).map(Number), turnNo: state.turnNo, lastTurn: state.lastTurn, n: N, order: ctx.players.map(p => p.id) };
  },
};
