// 회색 통: 숫자 1~7을 색이 정해진 통 7개에 몰래 넣고, 통의 색 단서만 보고 더 큰 숫자를 내는 7라운드 대결.
import { rng, fail, log, finish, deadlineIn, nameOf } from './_util.js';
const ARRANGE_SEC = 60, PLAY_SEC = 40;
const JARS = ['black', 'grey', 'light', 'white', 'light', 'grey', 'black']; // 통 색 (왼쪽부터)
const JAR_NAME = { black: '검정', grey: '회색', light: '밝은 회색', white: '흰색' };
// 배치 규칙: 검정 통 ← {1,7}, 회색 ← {2,6}, 밝은 회색 ← {3,5}, 흰색 ← 4
function validArrangement(arr) {
  if (!Array.isArray(arr) || arr.length !== 7) return false;
  const nums = arr.map(Number); if (new Set(nums).size !== 7 || nums.some(n => !(n >= 1 && n <= 7))) return false;
  const band = { black: [1, 7], grey: [2, 6], light: [3, 5], white: [4] };
  return nums.every((n, i) => band[JARS[i]].includes(n));
}
function randomArrangement() { const a = [1, 2, 3, 4, 5, 6, 7]; const out = Array(7); const pairs = [[0, 6, [1, 7]], [1, 5, [2, 6]], [2, 4, [3, 5]]]; for (const [i, j, [x, y]] of pairs) { if (rng.chance(0.5)) { out[i] = x; out[j] = y; } else { out[i] = y; out[j] = x; } } out[3] = 4; return out; }
function startPlay(state) { state.phase = 'play'; state.round = 1; state.leader = state.firstLeader; state.turn = state.leader; state.played = {}; state.deadline = deadlineIn(PLAY_SEC); }
export default {
  id: 'greyjars', name: '회색 통', icon: '🫙', kind: 'prison',
  tagline: '통의 색만 보인다. 검정은 1 아니면 7.',
  origin: '6일차 감옥매치 형식(그라데이션)에서 영감을 받은 오리지널 2인 게임',
  players: { min: 2, max: 2 },
  rules: [
    '통 7개가 왼쪽부터 검정·회색·밝은 회색·흰색·밝은 회색·회색·검정 색으로 놓여 있습니다. 숫자 1~7 큐브를 통에 몰래 넣습니다.',
    '단, 검정 통에는 1과 7, 회색 통에는 2와 6, 밝은 회색 통에는 3과 5, 흰색 통에는 4가 들어가야 합니다. 어느 쪽 검정 통에 7을 넣을지 같은 것이 전략입니다.',
    '7라운드. 라운드마다 선이 먼저 통 하나를 냅니다. 상대는 그 통의 색만 보고 자기 통 하나를 냅니다. 둘 다 공개해 큰 숫자를 낸 쪽이 1점, 같으면 무득점. 이긴 쪽이 다음 라운드의 선.',
    '각 통은 한 번씩만 낼 수 있습니다. 7라운드 뒤 점수가 높은 쪽이 승리. 동점이면 새로 배치해 다시 겨룹니다.',
  ],
  setup(ctx) { const [a, b] = ctx.players.map(p => p.id); return { phase: 'arrange', arrangement: {}, used: { [a]: [], [b]: [] }, scores: { [a]: 0, [b]: 0 }, firstLeader: rng.pick([a, b]), leader: null, turn: null, round: 0, played: {}, history: [], deadline: deadlineIn(ARRANGE_SEC), matchNo: 1 }; },
  action(state, pid, act, ctx) {
    const other = ctx.players.find(p => p.id !== pid).id;
    if (state.phase === 'arrange') {
      if (act.type !== 'arrange') fail('큐브를 배치하세요.');
      if (!validArrangement(act.cubes)) fail('통 색에 맞는 숫자를 배치하세요 (검정 1·7, 회색 2·6, 밝은 회색 3·5, 흰색 4).');
      state.arrangement[pid] = act.cubes.map(Number);
      if (ctx.players.every(p => state.arrangement[p.id])) startPlay(state);
      return;
    }
    if (state.phase === 'play') {
      if (state.turn !== pid) fail('내 차례가 아닙니다.');
      if (act.type !== 'play') fail('통을 고르세요.');
      const j = Number(act.jar); if (!(j >= 0 && j < 7) || state.used[pid].includes(j)) fail('아직 내지 않은 통을 고르세요.');
      state.used[pid].push(j); state.played[pid] = j;
      if (pid === state.leader) { state.turn = other; state.deadline = deadlineIn(PLAY_SEC); return; }
      // 둘 다 냈음 → 공개
      const a = state.leader, b = other === state.leader ? pid : other;
      const va = state.arrangement[a][state.played[a]], vb = state.arrangement[b][state.played[b]];
      let winner = null; if (va > vb) winner = a; else if (vb > va) winner = b;
      if (winner) state.scores[winner]++;
      state.history.push({ round: state.round, leader: a, jars: { [a]: state.played[a], [b]: state.played[b] }, values: { [a]: va, [b]: vb }, winner });
      log(state, `${state.round}라운드: ${nameOf(ctx, a)} ${va} vs ${nameOf(ctx, b)} ${vb}`);
      if (state.round >= 7) {
        const [x, y] = ctx.players.map(p => p.id);
        if (state.scores[x] === state.scores[y]) { log(state, '동점! 새로 배치해 다시 겨룹니다.'); state.matchNo++; state.phase = 'arrange'; state.arrangement = {}; state.used = { [x]: [], [y]: [] }; state.scores = { [x]: 0, [y]: 0 }; state.firstLeader = winner || state.firstLeader; state.deadline = deadlineIn(ARRANGE_SEC); return; }
        const w = state.scores[x] > state.scores[y] ? x : y, l = w === x ? y : x;
        finish(state, [{ id: w, name: nameOf(ctx, w), score: state.scores[w], rank: 1 }, { id: l, name: nameOf(ctx, l), score: state.scores[l], rank: 2 }], `${state.scores[w]}:${state.scores[l]}`);
        return;
      }
      state.round++; state.leader = winner || state.leader; state.turn = state.leader; state.played = {}; state.deadline = deadlineIn(PLAY_SEC);
      return;
    }
    fail('지금은 할 수 없는 행동입니다.');
  },
  timeout(state, ctx) {
    if (state.phase === 'arrange') { for (const p of ctx.players) if (!state.arrangement[p.id]) state.arrangement[p.id] = randomArrangement(); startPlay(state); return; }
    if (state.phase === 'play') { const pid = state.turn; const opts = [0, 1, 2, 3, 4, 5, 6].filter(j => !state.used[pid].includes(j)); this.action(state, pid, { type: 'play', jar: rng.pick(opts) }, ctx); }
  },
  leave(state, pid, ctx) { const other = ctx.players.find(p => p.id !== pid); finish(state, [{ id: other.id, name: other.name, score: 7, rank: 1 }, { id: pid, name: nameOf(ctx, pid), score: 0, rank: 2 }], '기권'); },
  view(state, pid, ctx) {
    const other = ctx.players.find(p => p.id !== pid)?.id;
    return { game: 'greyjars', phase: state.phase, jars: JARS, jarName: JAR_NAME, round: state.round, matchNo: state.matchNo, leader: state.leader, turn: state.turn, scores: state.scores,
      mine: state.arrangement[pid] || null, arranged: Object.keys(state.arrangement).map(Number), used: state.used, played: state.played,
      otherPlayedJar: state.played[other] ?? null, history: state.history, order: ctx.players.map(p => p.id) };
  },
};
