// 카드 행마: 5장의 행마 카드 순서를 몰래 정하고, 공개된 카드의 움직임으로만 말을 움직인다. 3판 2선승.
import { rng, fail, log, finish, deadlineIn, nameOf } from './_util.js';
const ROWS = 6, COLS = 5, ARRANGE_SEC = 90, MOVE_SEC = 60;
const CARDS = {
  rat: { name: '쥐', desc: '상하좌우 1칸' }, monkey: { name: '원숭이', desc: '주변 8칸 중 1칸' }, elephant: { name: '코끼리', desc: '대각선 1~2칸 (중간이 막히면 불가)' },
  giraffe: { name: '기린', desc: '상하좌우 정확히 2칸 (뛰어넘기 가능)' }, horse: { name: '말', desc: '나이트 이동 (뛰어넘기 가능)' },
};
const KEYS = Object.keys(CARDS);
function inB(r, c) { return r >= 0 && r < ROWS && c >= 0 && c < COLS; }
function at(state, r, c) { for (const [pid, ps] of Object.entries(state.pieces)) for (const p of ps) if (p.alive && p.r === r && p.c === c) return { pid: Number(pid), p }; return null; }
function movesFor(state, pid, piece, card) {
  const out = [];
  const tryTo = (r, c) => { if (!inB(r, c)) return; const o = at(state, r, c); if (o && o.pid === pid) return; out.push({ r, c }); };
  const { r, c } = piece;
  if (card === 'rat') [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dr, dc]) => tryTo(r + dr, c + dc));
  if (card === 'monkey') for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if (dr || dc) tryTo(r + dr, c + dc);
  if (card === 'elephant') [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([dr, dc]) => { tryTo(r + dr, c + dc); if (inB(r + dr, c + dc) && !at(state, r + dr, c + dc)) tryTo(r + 2 * dr, c + 2 * dc); });
  if (card === 'giraffe') [[2, 0], [-2, 0], [0, 2], [0, -2]].forEach(([dr, dc]) => tryTo(r + dr, c + dc));
  if (card === 'horse') [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]].forEach(([dr, dc]) => tryTo(r + dr, c + dc));
  return out;
}
function allMoves(state, pid) { const card = state.open[pid]; if (!card) return []; const out = []; state.pieces[pid].forEach((p, i) => { if (p.alive) movesFor(state, pid, p, card).forEach(m => out.push({ piece: i, ...m })); }); return out; }
function startRound(state, ctx) {
  const [a, b] = ctx.players.map(p => p.id);
  state.roundNo++;
  const first = state.roundNo === 1 ? rng.pick([a, b]) : (state.firstOf === a ? b : a);
  state.firstOf = first;
  state.pieces = {
    [a]: [{ r: 0, c: 2, big: true, alive: true }, { r: 0, c: 1, big: false, alive: true }, { r: 0, c: 3, big: false, alive: true }, { r: 1, c: 2, big: false, alive: true }],
    [b]: [{ r: 5, c: 2, big: true, alive: true }, { r: 5, c: 1, big: false, alive: true }, { r: 5, c: 3, big: false, alive: true }, { r: 4, c: 2, big: false, alive: true }],
  };
  state.goal = { [a]: { r: 5, c: 2 }, [b]: { r: 0, c: 2 } };
  state.queue = { [a]: [], [b]: [] }; state.open = { [a]: null, [b]: null }; state.used = { [a]: 0, [b]: 0 };
  state.phase = 'arrange'; state.need = [a, b]; state.turn = null; state.deadline = deadlineIn(ARRANGE_SEC); state.roundWinner = null; state.lastMove = null;
}
function revealNext(state, pid) { const q = state.queue[pid]; state.open[pid] = q.length ? q.shift() : null; }
function beginPlay(state) { state.phase = 'move'; state.turn = state.firstOf; state.deadline = deadlineIn(MOVE_SEC); }
function endRound(state, ctx, winner, why) {
  state.wins[winner]++;
  const loser = ctx.players.find(p => p.id !== winner).id;
  log(state, `${state.roundNo}라운드: ${nameOf(ctx, winner)} 승 (${why})`);
  if (state.wins[winner] >= 2) {
    finish(state, [{ id: winner, name: nameOf(ctx, winner), score: state.wins[winner], rank: 1 }, { id: loser, name: nameOf(ctx, loser), score: state.wins[loser], rank: 2 }], `${state.wins[winner]}:${state.wins[loser]}`);
    return;
  }
  state.phase = 'between'; state.roundWinner = winner; state.deadline = deadlineIn(8);
}
function afterMove(state, ctx, pid) {
  const other = ctx.players.find(p => p.id !== pid).id;
  const big = state.pieces[pid].find(p => p.big);
  if (!state.pieces[other].find(p => p.big).alive) return endRound(state, ctx, pid, '큰 말 포획');
  if (big.alive && big.r === state.goal[pid].r && big.c === state.goal[pid].c) return endRound(state, ctx, pid, '진영 도달');
  state.used[pid]++;
  revealNext(state, pid);
  if (!state.open[pid] && state.queue[pid].length === 0) { // 5장 소진 → 재배치 요청 (상대는 계속 둘 수 있게 턴만 넘김)
    state.phase = 'arrange'; state.need = [pid]; state.deadline = deadlineIn(ARRANGE_SEC); state.pendingTurn = other; return;
  }
  state.turn = other; state.deadline = deadlineIn(MOVE_SEC);
}
export default {
  id: 'movecard', name: '카드 행마', icon: '♟️', kind: 'final',
  tagline: '다섯 장의 카드 순서가 전략이다. 공개된 움직임으로만 말을 둬라.',
  origin: '결승 1회전 형식(카드 장기)에서 영감을 받은 오리지널 2인 게임',
  players: { min: 2, max: 2 },
  rules: [
    '가로 5칸, 세로 6칸. 각자 큰 말 1개와 작은 말 3개로 시작합니다. 큰 말의 시작 칸이 상대의 목표 칸입니다.',
    '행마 카드 5종(쥐·원숭이·코끼리·기린·말)의 순서를 몰래 정합니다. 첫 카드만 공개되며, 자기 차례에는 공개된 카드의 움직임으로 내 말 하나를 옮깁니다. 옮기면 다음 카드가 공개됩니다.',
    '상대 말이 있는 칸으로 가면 잡습니다. 상대 큰 말을 잡거나, 내 큰 말이 상대 큰 말의 시작 칸에 들어가면 그 라운드를 이깁니다.',
    '5장을 다 쓰면 다시 5장의 순서를 정합니다. 공개된 카드로 움직일 수 있는 말이 없으면 그 카드는 버리고 넘어갑니다.',
    '3판 2선승. 선공은 1라운드에 무작위로 정하고 라운드마다 바뀝니다. 배치 90초, 한 수 60초를 넘기면 자동으로 처리됩니다.',
  ],
  setup(ctx) { const state = { roundNo: 0, wins: Object.fromEntries(ctx.players.map(p => [p.id, 0])), firstOf: null, pendingTurn: null }; startRound(state, ctx); return state; },
  action(state, pid, act, ctx) {
    if (state.phase === 'arrange') {
      if (act.type !== 'arrange') fail('카드 순서를 정하세요.');
      if (!state.need.includes(pid)) fail('이미 배치했습니다.');
      const order = Array.isArray(act.order) ? act.order : [];
      if (order.length !== 5 || KEYS.some(k => !order.includes(k))) fail('5장을 모두 한 번씩 배치하세요.');
      state.queue[pid] = order.slice(); revealNext(state, pid);
      state.need = state.need.filter(x => x !== pid);
      if (!state.need.length) {
        if (state.pendingTurn) { state.phase = 'move'; state.turn = state.pendingTurn; state.pendingTurn = null; state.deadline = deadlineIn(MOVE_SEC); }
        else beginPlay(state);
      }
      return;
    }
    if (state.phase === 'move') {
      if (state.turn !== pid) fail('내 차례가 아닙니다.');
      if (act.type === 'pass') { if (allMoves(state, pid).length) fail('움직일 수 있는 말이 있습니다.'); log(state, `${nameOf(ctx, pid)} 패스 (${CARDS[state.open[pid]].name})`); afterMove(state, ctx, pid); return; }
      if (act.type !== 'move') fail('말을 움직이세요.');
      const mv = allMoves(state, pid).find(m => m.piece === Number(act.piece) && m.r === Number(act.r) && m.c === Number(act.c));
      if (!mv) fail('그 카드로는 그렇게 움직일 수 없습니다.');
      const piece = state.pieces[pid][mv.piece];
      const target = at(state, mv.r, mv.c);
      if (target) { target.p.alive = false; }
      state.lastMove = { pid, from: { r: piece.r, c: piece.c }, to: { r: mv.r, c: mv.c }, card: state.open[pid], captured: !!target };
      piece.r = mv.r; piece.c = mv.c;
      afterMove(state, ctx, pid);
      return;
    }
    if (state.phase === 'between' && act.type === 'next') { startRound(state, ctx); return; }
    fail('지금은 할 수 없는 행동입니다.');
  },
  timeout(state, ctx) {
    if (state.phase === 'arrange') { for (const pid of state.need.slice()) this.action(state, pid, { type: 'arrange', order: rng.shuffle(KEYS) }, ctx); return; }
    if (state.phase === 'move') { const ms = allMoves(state, state.turn); if (ms.length) this.action(state, state.turn, { type: 'move', ...rng.pick(ms) }, ctx); else this.action(state, state.turn, { type: 'pass' }, ctx); return; }
    if (state.phase === 'between') startRound(state, ctx);
  },
  leave(state, pid, ctx) { const other = ctx.players.find(p => p.id !== pid); finish(state, [{ id: other.id, name: other.name, score: 2, rank: 1 }, { id: pid, name: nameOf(ctx, pid), score: state.wins[pid], rank: 2 }], '기권'); },
  view(state, pid, ctx) {
    return {
      game: 'movecard', phase: state.phase, roundNo: state.roundNo, wins: state.wins, rows: ROWS, cols: COLS, pieces: state.pieces, goal: state.goal, turn: state.turn, firstOf: state.firstOf,
      cards: CARDS, open: state.open, myQueue: state.queue[pid] || [], remaining: Object.fromEntries(ctx.players.map(p => [p.id, (state.queue[p.id] || []).length + (state.open[p.id] ? 1 : 0)])),
      needArrange: state.phase === 'arrange' && state.need.includes(pid), waitingFor: state.phase === 'arrange' ? state.need : [],
      moves: state.phase === 'move' && state.turn === pid ? allMoves(state, pid) : [], lastMove: state.lastMove, roundWinner: state.roundWinner, order: ctx.players.map(p => p.id),
    };
  },
};
