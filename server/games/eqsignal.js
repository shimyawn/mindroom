// 수식 신호: 9칸 등식을 몰래 만들고, 초록/노랑/빨강 신호로 상대 수식을 먼저 맞히는 쪽이 이긴다.
import { fail, log, finish, deadlineIn, validEquation, nameOf } from './_util.js';
const LEN = 9, MAKE_SEC = 180, GUESS_SEC = 120, MAX_TURNS = 12;
const ALLOWED = /^[0-9+\-×÷^=]{9}$/;
function feedback(secret, guess) {
  const res = Array(LEN).fill('red'); const remain = {};
  for (let i = 0; i < LEN; i++) { if (guess[i] === secret[i]) res[i] = 'green'; else remain[secret[i]] = (remain[secret[i]] || 0) + 1; }
  for (let i = 0; i < LEN; i++) { if (res[i] === 'green') continue; const ch = guess[i]; if (remain[ch] > 0) { res[i] = 'yellow'; remain[ch]--; } }
  return res;
}
function check(s) { if (!ALLOWED.test(s)) return '숫자 0~9와 + − × ÷ ^ = 로 정확히 9칸을 채우세요.'; if (!validEquation(s)) return '올바른 등식이 아닙니다 (양변 값이 같아야 하고, ÷는 나누어떨어져야 함).'; return null; }
function newRound(state, ctx) { state.roundNo++; state.secret = {}; state.guesses = Object.fromEntries(ctx.players.map(p => [p.id, []])); state.pending = {}; state.turnNo = 0; state.phase = 'make'; state.deadline = deadlineIn(MAKE_SEC); state.solved = {}; }
function resolveTurn(state, ctx) {
  const [a, b] = ctx.players.map(p => p.id);
  state.turnNo++;
  for (const id of [a, b]) {
    const other = id === a ? b : a; const g = state.pending[id];
    if (!g) { state.guesses[id].push({ guess: null, fb: null }); continue; }
    const fb = feedback(state.secret[other], g); state.guesses[id].push({ guess: g, fb }); if (fb.every(x => x === 'green')) state.solved[id] = true;
  }
  state.pending = {};
  const sa = !!state.solved[a], sb = !!state.solved[b];
  if (sa !== sb) { const w = sa ? a : b, l = sa ? b : a; finish(state, [{ id: w, name: nameOf(ctx, w), score: state.turnNo, rank: 1 }, { id: l, name: nameOf(ctx, l), score: 0, rank: 2 }], `${state.turnNo}번째 추리에서 적중`); return; }
  if (sa && sb) { log(state, '같은 차례에 둘 다 맞혀 새 수식으로 다시 겨룹니다.'); newRound(state, ctx); return; }
  if (state.turnNo >= MAX_TURNS) { // 초록 수로 판정
    const score = id => { const last = state.guesses[id].filter(g => g.fb).map(g => g.fb.filter(x => x === 'green').length); return last.length ? Math.max(...last) : 0; };
    const ra = score(a), rb = score(b);
    const arr = [{ id: a, name: ctx.players[0].name, score: ra }, { id: b, name: ctx.players[1].name, score: rb }].sort((x, y) => y.score - x.score);
    arr.forEach((r, i) => r.rank = (i === 1 && r.score === arr[0].score) ? 1 : i + 1);
    finish(state, arr, '최대 초록 칸 수로 판정'); return;
  }
  state.deadline = deadlineIn(GUESS_SEC);
}
export default {
  id: 'eqsignal', name: '수식 신호', icon: '🚦', kind: 'final',
  tagline: '색 신호만 보고 숨은 등식을 먼저 맞혀라.',
  origin: '결승 3회전 형식(수식 신호등)에서 영감을 받은 오리지널 2인 게임',
  players: { min: 2, max: 2 },
  rules: [
    '각자 9칸짜리 올바른 등식을 몰래 만듭니다. 쓸 수 있는 것은 숫자 0~9와 + − × ÷ ^(거듭제곱) =. ÷는 나누어떨어져야 하고 =는 한 번만 씁니다. 예) 12+34=46, 2^3×4=32',
    '두 사람이 동시에 상대 수식을 추리해 9칸짜리 올바른 등식을 제출합니다. 칸마다 신호가 켜집니다: 초록(글자와 자리 모두 맞음), 노랑(수식에 있지만 다른 자리), 빨강(수식에 없음).',
    '먼저 9칸을 모두 초록으로 만든 쪽이 승리. 같은 차례에 둘 다 맞히면 새 수식으로 다시 겨룹니다.',
    '12번의 추리 안에 아무도 못 맞히면 초록 칸을 가장 많이 맞힌 쪽이 이깁니다. 수식 작성 3분, 추리 2분을 넘기면 자동으로 넘어갑니다.',
  ],
  setup(ctx) { const state = { roundNo: 0 }; newRound(state, ctx); return state; },
  action(state, pid, act, ctx) {
    if (state.phase === 'make') {
      if (act.type !== 'make') fail('수식을 만드세요.');
      if (state.secret[pid]) fail('이미 만들었습니다.');
      const s = String(act.eq || '').replace(/\*/g, '×').replace(/\//g, '÷').replace(/-/g, '-');
      const err = check(s); if (err) fail(err);
      state.secret[pid] = s;
      if (ctx.players.every(p => state.secret[p.id])) { state.phase = 'guess'; state.deadline = deadlineIn(GUESS_SEC); }
      return;
    }
    if (state.phase === 'guess') {
      if (act.type !== 'guess') fail('추리를 제출하세요.');
      if (state.pending[pid]) fail('이미 제출했습니다.');
      const s = String(act.eq || '').replace(/\*/g, '×').replace(/\//g, '÷');
      const err = check(s); if (err) fail(err);
      state.pending[pid] = s;
      if (ctx.players.every(p => state.pending[p.id])) resolveTurn(state, ctx);
      return;
    }
    fail('지금은 할 수 없는 행동입니다.');
  },
  timeout(state, ctx) {
    if (state.phase === 'make') { for (const p of ctx.players) if (!state.secret[p.id]) state.secret[p.id] = '12×3+4=40'; state.phase = 'guess'; state.deadline = deadlineIn(GUESS_SEC); return; }
    if (state.phase === 'guess') resolveTurn(state, ctx);
  },
  leave(state, pid, ctx) { const other = ctx.players.find(p => p.id !== pid); finish(state, [{ id: other.id, name: other.name, score: 1, rank: 1 }, { id: pid, name: nameOf(ctx, pid), score: 0, rank: 2 }], '기권'); },
  view(state, pid, ctx) {
    const other = ctx.players.find(p => p.id !== pid)?.id;
    return { game: 'eqsignal', phase: state.phase, roundNo: state.roundNo, turnNo: state.turnNo, maxTurns: MAX_TURNS, len: LEN, mySecret: state.secret[pid] || null, made: Object.keys(state.secret).map(Number), myGuesses: state.guesses[pid], otherGuesses: (state.guesses[other] || []).map(g => ({ fb: g.fb })), pendingMine: !!state.pending[pid], pending: Object.keys(state.pending).map(Number), otherSecret: state.over ? state.secret[other] : null, order: ctx.players.map(p => p.id) };
  },
};
