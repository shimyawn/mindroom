// 동전 기억: 저금통에 동전이 계속 들어간다. 넘겨받은 사람은 지정된 색 동전이 지금 몇 개인지 20초 안에 답해야 한다.
import { rng, fail, log, finish, deadlineIn, nameOf } from './_util.js';
const ADD_SEC = 20, ANSWER_SEC = 20, LIVES = 2, MAX_TURNS = 60;
function alive(state, ctx) { return ctx.players.map(p => p.id).filter(id => state.lives[id] > 0 && !state.left[id]); }
function nextAlive(state, ctx, fromId) { const ids = ctx.players.map(p => p.id); const i = ids.indexOf(fromId); for (let k = 1; k <= ids.length; k++) { const id = ids[(i + k) % ids.length]; if (state.lives[id] > 0 && !state.left[id]) return id; } return null; }
function maybeEnd(state, ctx) {
  const a = alive(state, ctx);
  if (a.length <= 1 || state.turnNo >= MAX_TURNS) {
    const ranking = [];
    const surv = a.slice().sort((x, y) => state.lives[y] - state.lives[x] || state.correct[y] - state.correct[x]);
    surv.forEach((id, i) => ranking.push({ id, name: nameOf(ctx, id), score: state.correct[id], rank: i + 1 }));
    state.elimOrder.slice().reverse().forEach(id => ranking.push({ id, name: nameOf(ctx, id), score: state.correct[id], rank: ranking.length + 1 }));
    for (const p of ctx.players) if (!ranking.some(r => r.id === p.id)) ranking.push({ id: p.id, name: p.name, score: 0, rank: ranking.length + 1 });
    finish(state, ranking, `${ranking[0].name} 생존`);
    return true;
  }
  return false;
}
function toAnswer(state, ctx, who) { state.phase = 'answer'; state.turn = who; state.askColor = state.askColor === 'black' ? 'white' : 'black'; state.deadline = deadlineIn(ANSWER_SEC); }
export default {
  id: 'coinmemory', name: '동전 기억', icon: '🪙', kind: 'prison',
  tagline: '저금통 속 동전 수를 끝까지 기억하라.',
  origin: '3일차 감옥매치 형식(저금통 동전 세기)에서 영감을 받은 오리지널 게임',
  players: { min: 3, max: 8 },
  rules: [
    '저금통은 처음에 비어 있고, 안은 보이지 않습니다. 동전은 검정과 흰색 두 가지입니다.',
    '차례인 사람은 동전 1~3개를 색을 골라 넣습니다. 무엇을 넣었는지는 모두에게 잠깐 공개됩니다.',
    '그다음 사람은 저금통을 넘겨받으며, 지정된 색(검정·흰색이 번갈아 지정) 동전이 저금통 안에 지금 몇 개인지 20초 안에 답합니다.',
    '틀리거나 시간을 넘기면 목숨 1개를 잃습니다(목숨 2개). 목숨이 0이 되면 탈락합니다. 답을 맞힌 사람이 이어서 동전을 넣습니다.',
    '마지막 1명이 남을 때까지 진행하며, 늦게 탈락할수록 상위입니다. 동률은 정답 횟수로 가립니다.',
  ],
  setup(ctx) {
    const ids = ctx.players.map(p => p.id);
    return { phase: 'add', turn: ids[0], black: 0, white: 0, lives: Object.fromEntries(ids.map(id => [id, LIVES])), correct: Object.fromEntries(ids.map(id => [id, 0])), askColor: 'white', lastAdd: null, lastAnswer: null, turnNo: 0, elimOrder: [], left: {}, deadline: deadlineIn(ADD_SEC) };
  },
  action(state, pid, act, ctx) {
    if (state.turn !== pid) fail('내 차례가 아닙니다.');
    const name = nameOf(ctx, pid);
    if (state.phase === 'add') {
      if (act.type !== 'add') fail('동전을 넣으세요.');
      const b = Math.max(0, Math.min(3, Math.trunc(Number(act.black) || 0))), w = Math.max(0, Math.min(3, Math.trunc(Number(act.white) || 0)));
      if (b + w < 1 || b + w > 3) fail('동전은 1~3개를 넣습니다.');
      state.black += b; state.white += w; state.turnNo++;
      state.lastAdd = { by: pid, black: b, white: w, t: Date.now() };
      log(state, `${name}: 검정 ${b}, 흰색 ${w} 넣음`);
      const nxt = nextAlive(state, ctx, pid); if (!nxt) { maybeEnd(state, ctx); return; }
      toAnswer(state, ctx, nxt); return;
    }
    if (state.phase === 'answer') {
      if (act.type !== 'answer') fail('개수를 답하세요.');
      const n = Math.trunc(Number(act.count)); const truth = state.askColor === 'black' ? state.black : state.white;
      const ok = n === truth;
      state.lastAnswer = { by: pid, color: state.askColor, answer: n, ok, truth: ok ? null : truth };
      if (ok) { state.correct[pid]++; log(state, `${name} 정답! (${state.askColor === 'black' ? '검정' : '흰색'} ${n}개)`); state.phase = 'add'; state.deadline = deadlineIn(ADD_SEC); }
      else {
        state.lives[pid]--; log(state, `${name} 오답 (${n}) → 목숨 ${state.lives[pid]}`);
        if (state.lives[pid] <= 0) { state.elimOrder.push(pid); log(state, `${name} 탈락`); }
        if (maybeEnd(state, ctx)) return;
        // 오답이면 정답은 비공개로 유지하고, 다음 사람이 이어서 같은 저금통에 동전을 넣음
        const nxt = state.lives[pid] > 0 ? pid : nextAlive(state, ctx, pid);
        state.turn = nxt; state.phase = 'add'; state.deadline = deadlineIn(ADD_SEC);
      }
      return;
    }
  },
  timeout(state, ctx) {
    const pid = state.turn; if (!pid) return;
    if (state.phase === 'add') { this.action(state, pid, { type: 'add', black: rng.int(0, 1), white: 1 }, ctx); return; }
    if (state.phase === 'answer') { this.action(state, pid, { type: 'answer', count: -1 }, ctx); }
  },
  leave(state, pid, ctx) { state.left[pid] = true; if (!state.elimOrder.includes(pid)) state.elimOrder.push(pid); if (maybeEnd(state, ctx)) return; if (state.turn === pid) { const nxt = nextAlive(state, ctx, pid); state.turn = nxt; state.phase = 'add'; state.deadline = deadlineIn(ADD_SEC); } },
  view(state, pid, ctx) {
    return { game: 'coinmemory', phase: state.phase, turn: state.turn, lives: state.lives, correct: state.correct, askColor: state.askColor, lastAdd: state.lastAdd, lastAnswer: state.lastAnswer, turnNo: state.turnNo, totals: state.over ? { black: state.black, white: state.white } : null, elimOrder: state.elimOrder };
  },
};
