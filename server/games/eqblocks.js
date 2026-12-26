// 수식 블록: 섞인 블록을 몇 번 맞바꾸면 올바른 등식이 되는지 적게 부른 사람이 도전한다. 7점 선취 시 종료.
import { rng, fail, log, rankByScore, finish, deadlineIn, validEquation, nameOf } from './_util.js';
const BID_SEC = 30, SOLVE_SEC = 90, TARGET = 7, MAX_ROUNDS = 14;
const OPS = ['+', '-', '×', '÷'];

function makeEquation() {
  for (let tries = 0; tries < 500; tries++) {
    const len = rng.pick([5, 7, 7, 9]);
    let toks;
    if (len === 5) { const a = rng.int(0, 9), b = rng.int(0, 9); const op = rng.pick(OPS); const v = evalPair(a, op, b); if (v === null || v < 0 || v > 9) continue; toks = [String(a), op, String(b), '=', String(v)]; }
    else if (len === 7) {
      const a = rng.int(0, 9), b = rng.int(0, 9), c = rng.int(0, 9); const o1 = rng.pick(OPS), o2 = rng.pick(OPS);
      const left = `${a}${o1}${b}${o2}${c}`;
      const right = rng.int(0, 99);
      const s = `${left}=${right}`;
      if (!validEquation(s)) continue;
      toks = [...left, ...String(right)]; toks = [...left.split(''), '=', ...String(right).split('')];
      if (toks.length !== 7 && toks.length !== 8) continue;
      if (toks.length === 8) continue;
    } else {
      const a = rng.int(1, 9), b = rng.int(1, 9), c = rng.int(1, 9), d = rng.int(1, 9); const o1 = rng.pick(OPS), o2 = rng.pick(OPS), o3 = rng.pick(OPS);
      const left = `${a}${o1}${b}${o2}${c}${o3}${d}`; const right = rng.int(0, 99);
      if (!validEquation(`${left}=${right}`)) continue;
      toks = [...left.split(''), '=', ...String(right).split('')];
      if (toks.length !== 9) continue;
    }
    return toks;
  }
  return ['1', '+', '2', '=', '3'];
}
function evalPair(a, op, b) { if (op === '+') return a + b; if (op === '-') return a - b; if (op === '×') return a * b; if (b === 0 || a % b) return null; return a / b; }
function scramble(toks) {
  for (let t = 0; t < 50; t++) {
    const arr = toks.slice(); const k = rng.int(2, 4);
    for (let i = 0; i < k; i++) { const x = rng.int(0, arr.length - 1), y = rng.int(0, arr.length - 1); [arr[x], arr[y]] = [arr[y], arr[x]]; }
    if (!validEquation(arr.join('')) && arr.join('') !== toks.join('')) return { arr, k };
  }
  const arr = toks.slice(); [arr[0], arr[arr.length - 1]] = [arr[arr.length - 1], arr[0]]; return { arr, k: 1 };
}
function startRound(state) {
  state.round++;
  const sol = makeEquation(); const { arr, k } = scramble(sol);
  state.puzzle = arr; state.par = k; state.solution = sol;
  state.bids = {}; state.firstBidder = null; state.challenger = null; state.phase = 'bid'; state.deadline = deadlineIn(BID_SEC); state.lastResult = null;
}
function pickChallenger(state, ctx) {
  const entries = Object.entries(state.bids).map(([id, b]) => ({ id: Number(id), bid: b.n, t: b.t })).filter(e => !state.left[e.id]);
  if (!entries.length) { log(state, `${state.round}라운드: 아무도 제시하지 않음`); state.lastResult = { none: true, solution: state.solution }; state.phase = 'reveal'; state.deadline = deadlineIn(6); return; }
  entries.sort((a, b) => a.bid - b.bid || a.t - b.t);
  state.challenger = entries[0].id; state.bid = entries[0].bid;
  state.phase = 'solve'; state.deadline = deadlineIn(SOLVE_SEC);
  log(state, `${nameOf(ctx, state.challenger)}이(가) ${state.bid}번으로 도전`);
}
function judge(state, ctx, swaps) {
  const arr = state.puzzle.slice();
  let used = 0; let okSwaps = true;
  for (const [x, y] of swaps || []) { if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= arr.length || y >= arr.length) { okSwaps = false; break; } if (x !== y) { [arr[x], arr[y]] = [arr[y], arr[x]]; used++; } }
  const success = okSwaps && used <= state.bid && validEquation(arr.join(''));
  const weight = state.challenger === state.firstBidder ? 1 : 2;
  state.scores[state.challenger] += success ? weight : -weight;
  const name = nameOf(ctx, state.challenger);
  log(state, `${name} ${success ? '성공' : '실패'} (${success ? '+' : '−'}${weight})`);
  state.lastResult = { challenger: state.challenger, success, weight, result: arr, used, solution: state.solution };
  state.phase = 'reveal'; state.deadline = deadlineIn(7);
}
function maybeEnd(state, ctx) {
  const ids = ctx.players.map(p => p.id);
  if (ids.some(id => state.scores[id] >= TARGET) || state.round >= MAX_ROUNDS) {
    const ranking = rankByScore(ctx.players, id => state.scores[id]);
    finish(state, ranking, `${ranking[0].name} ${ranking[0].score}점`);
    return true;
  }
  return false;
}
export default {
  id: 'eqblocks', name: '수식 블록', icon: '🧮', kind: 'prison',
  tagline: '몇 번만 바꾸면 등식이 될까? 적게 부른 사람이 증명한다.',
  origin: '5일차 감옥매치 형식(수식의 탑)에서 영감을 받은 오리지널 게임',
  players: { min: 2, max: 6 },
  rules: [
    '라운드마다 숫자·연산자·= 블록이 섞인 틀린 식이 공개됩니다. 블록 두 개의 자리를 맞바꾸는 것을 1회로 셉니다.',
    '입찰(30초): 몇 회 안에 올바른 등식으로 만들 수 있는지 제시합니다. 더 낮은 수로 다시 제시할 수 있습니다. 가장 낮은 수(동점이면 먼저 낸 사람)가 도전자가 됩니다.',
    '도전(90초): 제시한 횟수 이하로 맞바꿔 올바른 등식을 만들면 성공. 성공 시 +점, 실패 시 −점.',
    '라운드에서 가장 먼저 제시한 사람이 도전하면 ±1, 그 뒤에 더 낮게 불러 도전권을 가져간 사람은 ±2입니다.',
    '누군가 7점에 도달하거나 14라운드가 끝나면 종료. 점수가 높은 순서로 순위가 정해집니다. ÷는 나누어떨어져야 하고, 숫자 두 개가 붙으면 두 자리 수입니다(선행 0 불가).',
  ],
  setup(ctx) {
    const state = { round: 0, scores: Object.fromEntries(ctx.players.map(p => [p.id, 0])), left: {} };
    startRound(state); return state;
  },
  action(state, pid, act, ctx) {
    if (state.phase === 'bid' && act.type === 'bid') {
      const n = Math.trunc(Number(act.n));
      if (!(n >= 1 && n <= 9)) fail('1~9 사이의 횟수를 제시하세요.');
      const cur = Object.values(state.bids).map(b => b.n);
      if (cur.length && n >= Math.min(...cur)) fail('현재 최저 제시보다 낮아야 합니다.');
      if (!state.firstBidder) state.firstBidder = pid;
      state.bids[pid] = { n, t: Date.now() };
      state.deadline = deadlineIn(Math.min(BID_SEC, 15)); // 새 제시 후 15초 추가 대기
      log(state, `${nameOf(ctx, pid)}: ${n}회 제시`);
      return;
    }
    if (state.phase === 'solve' && act.type === 'solve') {
      if (pid !== state.challenger) fail('도전자만 제출할 수 있습니다.');
      judge(state, ctx, Array.isArray(act.swaps) ? act.swaps.slice(0, 20).map(p => [Number(p[0]), Number(p[1])]) : []);
      return;
    }
    if (state.phase === 'solve' && act.type === 'giveup' && pid === state.challenger) { judge(state, ctx, []); return; }
    if (state.phase === 'reveal' && act.type === 'next') { this.timeout(state, ctx); return; }
    fail('지금은 할 수 없는 행동입니다.');
  },
  timeout(state, ctx) {
    if (state.phase === 'bid') { pickChallenger(state, ctx); return; }
    if (state.phase === 'solve') { judge(state, ctx, []); return; }
    if (state.phase === 'reveal') { if (!maybeEnd(state, ctx)) startRound(state); }
  },
  leave(state, pid, ctx) { state.left[pid] = true; if (state.phase === 'solve' && state.challenger === pid) judge(state, ctx, []); },
  view(state, pid, ctx) {
    return {
      game: 'eqblocks', phase: state.phase, round: state.round, target: TARGET, puzzle: state.puzzle, scores: state.scores,
      bids: Object.fromEntries(Object.entries(state.bids).map(([k, v]) => [k, v.n])), firstBidder: state.firstBidder,
      challenger: state.challenger, bid: state.bid, lastResult: state.lastResult, isChallenger: state.challenger === pid,
    };
  },
};
