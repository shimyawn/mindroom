// 갈림길: 두 선택지 중 하나를 고르고, 선택 뒤에 공개되는 숨은 규칙으로 승점을 얻는 게임 + 사각형 세기 미니 라운드
import { rng, fail, log, rankByScore, finish, deadlineIn, range } from './_util.js';

const CHOICE_SEC = 25, MINI_SEC = 45;
const RULES = [
  { key: 'minority', text: '소수파 승리: 더 적은 쪽을 고른 사람은 +3, 많은 쪽은 0. 동수면 모두 +1.',
    score: (c, a, b) => a === b ? 1 : ((c === 'A' ? a : b) < (c === 'A' ? b : a) ? 3 : 0) },
  { key: 'majority', text: '다수파 승리: 더 많은 쪽은 +2, 적은 쪽은 −1. 동수면 모두 0.',
    score: (c, a, b) => a === b ? 0 : ((c === 'A' ? a : b) > (c === 'A' ? b : a) ? 2 : -1) },
  { key: 'unanimous', text: '만장일치: 모두 같은 쪽이면 전원 +3. 아니면 A를 고른 사람만 +1.',
    score: (c, a, b) => (a === 0 || b === 0) ? 3 : (c === 'A' ? 1 : 0) },
  { key: 'odd', text: '홀수 승리: 인원수가 홀수인 쪽은 +2, 짝수인 쪽은 0.',
    score: (c, a, b) => ((c === 'A' ? a : b) % 2 === 1 ? 2 : 0) },
  { key: 'exactly2', text: '딱 둘: B를 정확히 2명이 골랐다면 그 둘은 +5. 아니면 A를 고른 사람이 +1.',
    score: (c, a, b) => b === 2 ? (c === 'B' ? 5 : 0) : (c === 'A' ? 1 : 0) },
  { key: 'greedy', text: '욕심: B는 +4이지만 B가 절반을 넘으면 B는 −2. A는 항상 +1.',
    score: (c, a, b) => c === 'A' ? 1 : (b > (a + b) / 2 ? -2 : 4) },
  { key: 'alone', text: '단독: 혼자 고른 쪽이 있으면 그 사람은 +6. 아니면 모두 +1.',
    score: (c, a, b) => (a === 1 && c === 'A') || (b === 1 && c === 'B') ? 6 : ((a === 1 || b === 1) ? 0 : 1) },
  { key: 'half', text: '반반: 두 쪽 인원 차이가 1 이하면 전원 +2. 아니면 적은 쪽만 +1.',
    score: (c, a, b) => Math.abs(a - b) <= 1 ? 2 : ((c === 'A' ? a : b) < (c === 'A' ? b : a) ? 1 : 0) },
  { key: 'safe', text: '안전지대: A는 무조건 +2. B는 B 인원이 2명 이하일 때만 +5.',
    score: (c, a, b) => c === 'A' ? 2 : (b <= 2 ? 5 : 0) },
  { key: 'mirror', text: '거울: 인원이 적은 쪽이 +2, 많은 쪽이 +1. 동수면 B만 +2.',
    score: (c, a, b) => a === b ? (c === 'B' ? 2 : 0) : ((c === 'A' ? a : b) < (c === 'A' ? b : a) ? 2 : 1) },
];
const LABELS = [['빨강', '파랑'], ['왼쪽 문', '오른쪽 문'], ['해', '달'], ['불', '물'], ['동전', '카드'], ['산', '바다'], ['고양이', '강아지'], ['커피', '차'], ['열쇠', '자물쇠'], ['북', '남'], ['낮', '밤'], ['종이', '가위']];

function makeRectPuzzle() {
  const N = 4;
  const grid = range(N).map(() => range(N).map(() => rng.int(1, 9)));
  // 가능한 모든 직사각형 합 계산
  const sums = new Map();
  for (let r1 = 0; r1 < N; r1++) for (let r2 = r1; r2 < N; r2++) for (let c1 = 0; c1 < N; c1++) for (let c2 = c1; c2 < N; c2++) {
    let s = 0; for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) s += grid[r][c];
    sums.set(s, (sums.get(s) || 0) + 1);
  }
  const cands = [...sums.entries()].filter(([s, n]) => n >= 2 && n <= 7 && s >= 10);
  const [target, answer] = cands.length ? rng.pick(cands) : rng.pick([...sums.entries()]);
  return { grid, target, answer };
}

function schedule() {
  // 12라운드: 선택 10 + 미니 2 (4, 9번째)
  const rules = rng.shuffle(RULES).slice(0, 10);
  const labels = rng.shuffle(LABELS);
  const rounds = [];
  let ri = 0;
  for (let i = 0; i < 12; i++) {
    if (i === 3 || i === 8) rounds.push({ kind: 'mini' });
    else { rounds.push({ kind: 'choice', rule: rules[ri].key, labels: labels[ri] }); ri++; }
  }
  return rounds;
}

function startRound(state) {
  state.round++;
  const r = state.rounds[state.round - 1];
  state.submissions = {};
  state.reveal = null;
  if (r.kind === 'choice') { state.phase = 'choice'; state.deadline = deadlineIn(CHOICE_SEC); }
  else { state.phase = 'mini'; state.puzzle = makeRectPuzzle(); state.miniStart = Date.now(); state.deadline = deadlineIn(MINI_SEC); }
}

function resolve(state, ctx) {
  const r = state.rounds[state.round - 1];
  const ids = ctx.players.map(p => p.id);
  if (r.kind === 'choice') {
    for (const id of ids) if (!state.submissions[id]) state.submissions[id] = rng.pick(['A', 'B']);
    const a = ids.filter(id => state.submissions[id] === 'A').length, b = ids.length - a;
    const rule = RULES.find(x => x.key === r.rule);
    const gains = {};
    for (const id of ids) { gains[id] = rule.score(state.submissions[id], a, b); state.scores[id] += gains[id]; }
    state.reveal = { kind: 'choice', ruleText: rule.text, a, b, picks: { ...state.submissions }, gains };
    log(state, `${state.round}라운드 규칙: ${rule.text} (${r.labels[0]} ${a}명 / ${r.labels[1]} ${b}명)`);
  } else {
    const correct = ids.filter(id => state.submissions[id] && state.submissions[id].value === state.puzzle.answer)
      .sort((x, y) => state.submissions[x].t - state.submissions[y].t);
    const gains = {}; ids.forEach(id => gains[id] = 0);
    correct.forEach((id, i) => { gains[id] = [4, 3, 2][i] ?? 1; state.scores[id] += gains[id]; });
    state.reveal = { kind: 'mini', answer: state.puzzle.answer, gains, answers: Object.fromEntries(ids.map(id => [id, state.submissions[id]?.value ?? null])) };
    log(state, `미니 라운드 정답 ${state.puzzle.answer}개. 맞힌 사람 ${correct.length}명`);
  }
  state.phase = 'reveal';
  state.deadline = deadlineIn(8);
}

export default {
  id: 'fork', name: '갈림길', icon: '⚖️', kind: 'main',
  tagline: '둘 중 하나를 고른다. 규칙은 고른 뒤에 공개된다.',
  origin: '1일차 메인매치 형식(양자택일 + 미니게임)에서 영감을 받은 오리지널 게임',
  players: { min: 3, max: 16 },
  rules: [
    '총 12라운드. 선택 라운드 10번과 미니 라운드(사각형 세기) 2번으로 구성됩니다.',
    '선택 라운드: 두 선택지 중 하나를 고릅니다. 모두 고른 뒤에 그 라운드의 숨은 규칙이 공개되고 승점이 정산됩니다.',
    '규칙은 소수파 승리, 다수파 승리, 만장일치, 홀수 승리 등 10가지 중에서 매 라운드 다르게 나옵니다.',
    '미니 라운드: 4×4 숫자판에서 합이 목표값인 직사각형이 몇 개인지 셉니다. 빨리 맞힌 순서대로 +4, +3, +2, 나머지 정답자 +1.',
    '제한 시간 안에 고르지 않으면 무작위로 선택됩니다. 최종 승점이 높은 순서로 순위가 정해집니다.',
  ],
  setup(ctx) {
    const state = { round: 0, rounds: schedule(), scores: Object.fromEntries(ctx.players.map(p => [p.id, 0])), submissions: {}, reveal: null, puzzle: null };
    startRound(state);
    return state;
  },
  action(state, pid, act, ctx) {
    if (state.phase === 'choice' && act.type === 'choose') {
      if (act.choice !== 'A' && act.choice !== 'B') fail('A 또는 B를 고르세요.');
      state.submissions[pid] = act.choice;
      if (ctx.players.every(p => state.submissions[p.id])) resolve(state, ctx);
      return;
    }
    if (state.phase === 'mini' && act.type === 'answer') {
      if (state.submissions[pid]) fail('이미 답을 냈습니다.');
      const v = Number(act.value);
      if (!Number.isInteger(v) || v < 0 || v > 200) fail('0 이상의 정수를 입력하세요.');
      state.submissions[pid] = { value: v, t: Date.now() };
      if (ctx.players.every(p => state.submissions[p.id])) resolve(state, ctx);
      return;
    }
    if (state.phase === 'reveal' && act.type === 'next') { this.timeout(state, ctx); return; }
    fail('지금은 할 수 없는 행동입니다.');
  },
  timeout(state, ctx) {
    if (state.phase === 'choice' || state.phase === 'mini') { resolve(state, ctx); return; }
    if (state.phase === 'reveal') {
      if (state.round >= state.rounds.length) {
        const ranking = rankByScore(ctx.players, id => state.scores[id]);
        finish(state, ranking, `${ranking[0].name} 1위 (${ranking[0].score}점)`);
      } else startRound(state);
    }
  },
  leave(state, pid, ctx) { if (state.phase === 'choice') state.submissions[pid] = state.submissions[pid] || 'A'; if (ctx.players.every(p => state.submissions[p.id])) resolve(state, ctx); },
  view(state, pid) {
    const r = state.rounds[state.round - 1];
    return {
      game: 'fork', phase: state.phase, round: state.round, total: state.rounds.length, scores: state.scores,
      kind: r.kind, labels: r.labels || null,
      submitted: Object.keys(state.submissions).map(Number),
      mine: state.submissions[pid] ?? null,
      puzzle: r.kind === 'mini' && state.phase !== 'reveal' ? { grid: state.puzzle.grid, target: state.puzzle.target } : (r.kind === 'mini' ? { grid: state.puzzle.grid, target: state.puzzle.target } : null),
      reveal: state.reveal,
    };
  },
};
