// 밀봉 경매 빙고: 공개된 도형을 비밀 입찰로 낙찰받아 내 3×3 빙고판의 해당 칸을 채운다.
import { rng, fail, log, rankByScore, finish, deadlineIn, nameOf } from './_util.js';
const SHAPES = ['●', '■', '▲', '◆', '★', '♥', '✚', '⬟', '☾'];
const ROUNDS = 15, BID_SEC = 30, CREDITS = 30;

function lines(board) {
  const L = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
  return L.filter(l => l.every(i => board.filled[i])).length;
}
function scoreOf(state, id) { const b = state.boards[id]; const n = lines(b); const full = b.filled.every(Boolean) ? 4 : 0; return n + full; }
function startRound(state) {
  state.round++;
  state.shape = state.queue[state.round - 1];
  state.bids = {};
  state.deadline = deadlineIn(BID_SEC);
  state.phase = 'bid';
}
function resolve(state, ctx) {
  const ids = ctx.players.map(p => p.id);
  const start = (state.round - 1) % ids.length;
  let best = null;
  for (let k = 0; k < ids.length; k++) {
    const id = ids[(start + k) % ids.length];
    const b = Math.min(state.bids[id] ?? 0, state.credits[id]);
    if (b > 0 && (best === null || b > best.bid)) best = { id, bid: b };
  }
  const shape = state.shape;
  if (best) {
    state.credits[best.id] -= best.bid;
    const board = state.boards[best.id];
    const idx = board.layout.indexOf(shape);
    board.filled[idx] = true;
    log(state, `${state.round}R ${shape}: ${nameOf(ctx, best.id)} ${best.bid}크레딧에 낙찰`);
  } else log(state, `${state.round}R ${shape}: 유찰`);
  state.lastResult = { round: state.round, shape, winner: best?.id ?? null, bid: best?.bid ?? 0, bids: Object.fromEntries(ids.map(id => [id, Math.min(state.bids[id] ?? 0, state.credits[id] + (best?.id === id ? best.bid : 0))])) };
  state.phase = 'reveal';
  state.deadline = deadlineIn(6);
}
export default {
  id: 'sealedbingo', name: '밀봉 경매 빙고', icon: '🔔', kind: 'main',
  tagline: '도형은 공개, 입찰은 비밀. 내 빙고판을 채워라.',
  origin: '4일차 메인매치 형식(경매 빙고)에서 영감을 받은 오리지널 게임',
  players: { min: 2, max: 8 },
  rules: [
    '도형은 9종. 각자 9종이 서로 다른 순서로 배치된 3×3 빙고판과 크레딧 30을 받습니다.',
    '15라운드 동안 매 라운드 도형 하나가 공개되고, 모두 비밀 입찰합니다. 가장 높은 금액을 쓴 사람이 낙찰받아 자기 빙고판에서 그 도형이 있는 칸을 채웁니다. 동점이면 그 라운드의 기준 좌석에서 가까운 사람이 이깁니다.',
    '입찰 0은 불참입니다. 낙찰자는 입찰액만큼 크레딧을 잃고, 나머지는 잃지 않습니다.',
    '종료 시 완성한 줄(가로·세로·대각선) 하나당 1점, 9칸을 모두 채우면 +4. 동점이면 남은 크레딧이 많은 쪽이 앞섭니다.',
  ],
  setup(ctx) {
    const ids = ctx.players.map(p => p.id);
    const queue = rng.shuffle([...SHAPES, ...rng.shuffle(SHAPES).slice(0, ROUNDS - SHAPES.length)]);
    const boards = Object.fromEntries(ids.map(id => [id, { layout: rng.shuffle(SHAPES), filled: Array(9).fill(false) }]));
    const state = { phase: 'bid', round: 0, queue, shape: null, boards, credits: Object.fromEntries(ids.map(id => [id, CREDITS])), bids: {}, lastResult: null };
    startRound(state);
    return state;
  },
  action(state, pid, act, ctx) {
    if (state.phase === 'bid' && act.type === 'bid') {
      const b = Math.trunc(Number(act.amount) || 0);
      if (b < 0 || b > state.credits[pid]) fail('가진 크레딧 범위에서 입찰하세요.');
      state.bids[pid] = b;
      if (ctx.players.every(p => state.bids[p.id] !== undefined)) resolve(state, ctx);
      return;
    }
    if (state.phase === 'reveal' && act.type === 'next') { this.timeout(state, ctx); return; }
    fail('지금은 할 수 없는 행동입니다.');
  },
  timeout(state, ctx) {
    if (state.phase === 'bid') { resolve(state, ctx); return; }
    if (state.round >= ROUNDS) {
      const ranking = rankByScore(ctx.players, id => scoreOf(state, id) * 1000 + state.credits[id]);
      ranking.forEach(r => { r.detail = `${scoreOf(state, r.id)}점 · 크레딧 ${state.credits[r.id]}`; r.score = scoreOf(state, r.id); });
      finish(state, ranking, `${ranking[0].name} ${ranking[0].score}점`);
    } else startRound(state);
  },
  leave(state, pid, ctx) { state.bids[pid] = 0; if (state.phase === 'bid' && ctx.players.every(p => state.bids[p.id] !== undefined)) resolve(state, ctx); },
  view(state, pid, ctx) {
    return {
      game: 'sealedbingo', phase: state.phase, round: state.round, total: ROUNDS, shape: state.shape, shapes: SHAPES,
      board: state.boards[pid], credits: state.credits, myBid: state.bids[pid] ?? null, submitted: Object.keys(state.bids).map(Number),
      others: Object.fromEntries(ctx.players.filter(p => p.id !== pid).map(p => [p.id, { filled: state.boards[p.id].filled.filter(Boolean).length, lines: lines(state.boards[p.id]) }])),
      lastResult: state.lastResult, myLines: lines(state.boards[pid]), upcoming: state.queue.slice(state.round, state.round + 3),
      baseSeat: ctx.players[(state.round - 1) % ctx.players.length]?.id,
    };
  },
};
