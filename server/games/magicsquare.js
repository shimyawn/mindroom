// 마방진 레이스: 같은 4×4 마방진 퍼즐(합 34)을 받고 먼저 완성하는 사람이 이긴다.
import { rng, fail, log, finish, deadlineIn, nameOf } from './_util.js';
const N = 4, MAGIC = 34, TIME_SEC = 300, BLANKS = 9, PENALTY_SEC = 15;
const BASE = [[16, 3, 2, 13], [5, 10, 11, 8], [9, 6, 7, 12], [4, 15, 14, 1]];
function transform(sq) {
  let s = sq.map(r => r.slice());
  const rot = m => m[0].map((_, c) => m.map(r => r[c]).reverse());
  for (let k = rng.int(0, 3); k > 0; k--) s = rot(s);
  if (rng.chance(0.5)) s = s.map(r => r.slice().reverse());
  // 행 쌍 바꾸기(1↔2행, 3↔4행 동시) 와 열 쌍 바꾸기는 마방진 성질을 유지함
  if (rng.chance(0.5)) s = [s[1], s[0], s[3], s[2]];
  if (rng.chance(0.5)) s = s.map(r => [r[1], r[0], r[3], r[2]]);
  if (rng.chance(0.5)) s = [s[0], s[1], s[2], s[3]].map(r => [r[2], r[3], r[0], r[1]]) && s.map(r => [r[2], r[3], r[0], r[1]]);
  if (rng.chance(0.5)) s = [s[2], s[3], s[0], s[1]];
  return s;
}
function isMagic(g) {
  const flat = g.flat(); if (new Set(flat).size !== 16 || flat.some(v => !(v >= 1 && v <= 16))) return false;
  for (let i = 0; i < N; i++) { if (g[i].reduce((a, b) => a + b, 0) !== MAGIC) return false; if (g.reduce((a, r) => a + r[i], 0) !== MAGIC) return false; }
  if (g.reduce((a, r, i) => a + r[i], 0) !== MAGIC || g.reduce((a, r, i) => a + r[N - 1 - i], 0) !== MAGIC) return false;
  return true;
}
export default {
  id: 'magicsquare', name: '마방진 레이스', icon: '🔢', kind: 'exile',
  tagline: '같은 퍼즐, 먼저 푸는 사람이 이긴다.',
  origin: '유배지 과제 형식(마방진)에서 영감을 받은 오리지널 레이스 게임',
  players: { min: 2, max: 8 },
  rules: [
    '모두 같은 4×4 마방진 퍼즐을 받습니다. 1~16을 한 번씩 써서 모든 가로·세로·대각선의 합이 34가 되게 해야 합니다.',
    '빈칸 9개를 채워 제출하세요. 틀리면 15초 동안 다시 제출할 수 없습니다.',
    '먼저 완성한 순서대로 순위가 정해집니다. 5분 안에 못 풀면 제출 시각 없이 공동 최하위입니다.',
  ],
  setup(ctx) {
    const sol = transform(BASE);
    const cells = rng.shuffle([...Array(16).keys()]).slice(0, BLANKS);
    const puzzle = sol.map((r, i) => r.map((v, j) => cells.includes(i * N + j) ? null : v));
    return { phase: 'solve', puzzle, solution: sol, solved: [], penaltyUntil: {}, attempts: Object.fromEntries(ctx.players.map(p => [p.id, 0])), startAt: Date.now(), deadline: deadlineIn(TIME_SEC), left: {} };
  },
  action(state, pid, act, ctx) {
    if (act.type !== 'submit') fail('알 수 없는 행동입니다.');
    if (state.solved.some(s => s.id === pid)) fail('이미 완성했습니다.');
    if ((state.penaltyUntil[pid] || 0) > Date.now()) fail('잠시 뒤 다시 제출할 수 있습니다.');
    const g = Array.isArray(act.grid) ? act.grid.map(r => (Array.isArray(r) ? r.map(Number) : [])) : [];
    if (g.length !== N || g.some(r => r.length !== N)) fail('4×4 격자를 제출하세요.');
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if (state.puzzle[i][j] !== null && g[i][j] !== state.puzzle[i][j]) fail('주어진 숫자는 바꿀 수 없습니다.');
    state.attempts[pid]++;
    if (!isMagic(g)) { state.penaltyUntil[pid] = Date.now() + PENALTY_SEC * 1000; log(state, `${nameOf(ctx, pid)} 오답`); return; }
    state.solved.push({ id: pid, t: Date.now() - state.startAt });
    log(state, `${nameOf(ctx, pid)} 완성! (${Math.round((Date.now() - state.startAt) / 1000)}초)`);
    const active = ctx.players.filter(p => !state.left[p.id]);
    if (active.every(p => state.solved.some(s => s.id === p.id))) this.timeout(state, ctx);
  },
  timeout(state, ctx) {
    const ranking = state.solved.map((s, i) => ({ id: s.id, name: nameOf(ctx, s.id), score: Math.round(s.t / 1000), rank: i + 1, detail: `${Math.round(s.t / 1000)}초` }));
    for (const p of ctx.players) if (!ranking.some(r => r.id === p.id)) ranking.push({ id: p.id, name: p.name, score: 0, rank: state.solved.length + 1, detail: '미완성' });
    finish(state, ranking, ranking[0]?.detail ? `${ranking[0].name} ${ranking[0].detail}` : '완성자 없음');
  },
  leave(state, pid, ctx) { state.left[pid] = true; const active = ctx.players.filter(p => !state.left[p.id]); if (active.every(p => state.solved.some(s => s.id === p.id))) this.timeout(state, ctx); },
  view(state, pid) {
    return { game: 'magicsquare', phase: state.phase, puzzle: state.puzzle, magic: MAGIC, n: N, solved: state.solved.map(s => s.id), mySolved: state.solved.some(s => s.id === pid), penaltyUntil: state.penaltyUntil[pid] || 0, attempts: state.attempts, solution: state.over ? state.solution : null, startAt: state.startAt };
  },
};
