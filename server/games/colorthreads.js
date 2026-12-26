// 색실 잇기: 같은 색 말 두 개를 서로 겹치지 않는 길(6칸 이상)로 모두 이을 수 있어야 한다. 불가능하다고 보면 선언하고, 상대가 증명한다.
import { rng, fail, log, finish, deadlineIn, nameOf } from './_util.js';
const SIZE = 7, COLORS = 14, PLACE_SEC = 180, PROOF_SEC = 300, MIN_LEN = 6, TARGET = 3, MAX_ROUNDS = 5;
const LETTERS = 'ABCDEFGHIJKLMN';
function emptyBoard() { return Array.from({ length: SIZE }, () => Array(SIZE).fill(null)); }
function makeWalls() { const w = []; const n = rng.int(2, 5); while (w.length < n) { const r = rng.int(0, SIZE - 1), c = rng.int(0, SIZE - 1); if (!w.some(x => x.r === r && x.c === c)) w.push({ r, c }); } return w; }
function startRound(state, ctx) {
  state.roundNo++;
  state.board = emptyBoard(); state.walls = makeWalls();
  for (const w of state.walls) state.board[w.r][w.c] = 'W';
  state.placedCount = 0; state.lastPlacer = null; state.phase = 'place'; state.turn = state.firstOf; state.deadline = deadlineIn(PLACE_SEC); state.caller = null; state.prover = null; state.proofResult = null;
}
function countColor(state, k) { let n = 0; for (const row of state.board) for (const x of row) if (x === k) n++; return n; }
function endRound(state, ctx, winner, why) {
  state.scores[winner]++;
  const loser = ctx.players.find(p => p.id !== winner).id;
  log(state, `${state.roundNo}라운드: ${nameOf(ctx, winner)} +1 (${why})`);
  if (state.scores[winner] >= TARGET || state.roundNo >= MAX_ROUNDS) {
    const w = state.scores[winner] >= state.scores[loser] ? winner : loser; const l = w === winner ? loser : winner;
    finish(state, [{ id: w, name: nameOf(ctx, w), score: state.scores[w], rank: 1 }, { id: l, name: nameOf(ctx, l), score: state.scores[l], rank: state.scores[w] === state.scores[l] ? 1 : 2 }], `${state.scores[w]}:${state.scores[l]}`);
    return;
  }
  state.phase = 'between'; state.roundLoser = loser; state.deadline = deadlineIn(30); // 진 쪽이 다음 선/후공 선택
}
// 증명 검증: paths = { K: [[r,c],...] } 각 색에 대해
function verify(state, paths) {
  const used = new Set();
  const colors = LETTERS.split('').filter(k => countColor(state, k) > 0);
  for (const k of colors) {
    const path = paths?.[k];
    if (!Array.isArray(path) || path.length < MIN_LEN) return `${k}색 길이 없거나 ${MIN_LEN}칸보다 짧습니다.`;
    const cells = path.map(p => [Number(p[0]), Number(p[1])]);
    for (const [r, c] of cells) { if (!(r >= 0 && r < SIZE && c >= 0 && c < SIZE)) return `${k}색 길이 판을 벗어납니다.`; }
    for (let i = 1; i < cells.length; i++) { const [a, b] = cells[i - 1], [c, d] = cells[i]; if (Math.abs(a - c) + Math.abs(b - d) !== 1) return `${k}색 길이 끊겨 있습니다.`; }
    const first = state.board[cells[0][0]][cells[0][1]], last = state.board[cells[cells.length - 1][0]][cells[cells.length - 1][1]];
    const n = countColor(state, k);
    if (first !== k) return `${k}색 길은 ${k} 말에서 시작해야 합니다.`;
    if (n === 2 && last !== k) return `${k}색 길이 짝에 닿지 않았습니다.`;
    if (n === 1 && last !== null) return `${k}색 짝은 빈칸에 놓아야 합니다.`;
    for (let i = 1; i < cells.length - 1; i++) if (state.board[cells[i][0]][cells[i][1]] !== null) return `${k}색 길이 다른 말이나 벽을 지나갑니다.`;
    for (const [r, c] of cells) { const key = `${r},${c}`; if (used.has(key)) return `${k}색 길이 다른 길과 겹칩니다.`; used.add(key); }
  }
  return null;
}
export default {
  id: 'colorthreads', name: '색실 잇기', icon: '🧵', kind: 'final',
  tagline: '모든 색을 겹치지 않게 이을 수 있는가? 아니라고 보면 선언하라.',
  origin: '결승 2회전 형식(컬러 링크)에서 영감을 받은 오리지널 2인 게임',
  players: { min: 2, max: 2 },
  rules: [
    '7×7 판에 벽 칸 몇 개가 있습니다. 색은 14가지(A~N), 색마다 말이 2개씩이며 두 사람이 함께 씁니다.',
    '선공은 첫 차례에 말 1개를 놓고, 그 뒤로는 차례마다 서로 다른 색 말 2개를 빈칸에 놓습니다.',
    '판은 항상 "모든 같은 색 말 두 개를 상하좌우로 이어지는 길로 이을 수 있고, 길끼리 겹치거나 다른 말·벽을 지나지 않으며, 길은 양 끝을 포함해 6칸 이상"이어야 합니다. 짝이 아직 없는 색은 짝을 어딘가 빈칸에 놓는다고 가정해 같은 조건을 만족해야 합니다.',
    '자기 차례에 말을 놓는 대신 불가능을 선언할 수 있습니다. 그러면 직전에 말을 놓은 사람이 5분 안에 모든 색의 길을 그려 증명합니다. 증명 성공 시 증명한 쪽 1점, 실패·포기 시 선언한 쪽 1점.',
    '먼저 3점을 얻으면 승리(최대 5라운드). 라운드마다 벽 배치가 달라지고, 진 쪽이 다음 라운드의 선공·후공을 고릅니다. 차례 3분을 넘기면 그 라운드를 집니다.',
  ],
  setup(ctx) { const [a, b] = ctx.players.map(p => p.id); const state = { roundNo: 0, scores: { [a]: 0, [b]: 0 }, firstOf: rng.pick([a, b]), roundLoser: null }; startRound(state, ctx); return state; },
  action(state, pid, act, ctx) {
    const other = ctx.players.find(p => p.id !== pid).id;
    if (state.phase === 'place') {
      if (state.turn !== pid) fail('내 차례가 아닙니다.');
      if (act.type === 'impossible') {
        if (!state.lastPlacer) fail('아직 놓인 말이 없습니다.');
        state.caller = pid; state.prover = state.lastPlacer; state.phase = 'proof'; state.deadline = deadlineIn(PROOF_SEC);
        log(state, `${nameOf(ctx, pid)} 불가능 선언 → ${nameOf(ctx, state.prover)} 증명`);
        return;
      }
      if (act.type !== 'place') fail('말을 놓거나 불가능을 선언하세요.');
      const need = state.placedCount === 0 ? 1 : 2;
      const ps = Array.isArray(act.pieces) ? act.pieces.slice(0, need) : [];
      if (ps.length !== need) fail(`말 ${need}개를 놓으세요.`);
      const seen = new Set();
      for (const p of ps) {
        const k = String(p.color || ''), r = Number(p.r), c = Number(p.c);
        if (!LETTERS.includes(k) || k.length !== 1) fail('색을 고르세요.');
        if (seen.has(k)) fail('서로 다른 색이어야 합니다.'); seen.add(k);
        if (countColor(state, k) >= 2) fail(`${k}색 말은 모두 놓였습니다.`);
        if (!(r >= 0 && r < SIZE && c >= 0 && c < SIZE) || state.board[r][c] !== null) fail('빈칸을 고르세요.');
        if (ps.some(q => q !== p && Number(q.r) === r && Number(q.c) === c)) fail('같은 칸에 둘 수 없습니다.');
      }
      for (const p of ps) state.board[Number(p.r)][Number(p.c)] = p.color;
      state.placedCount += ps.length; state.lastPlacer = pid; state.turn = other; state.deadline = deadlineIn(PLACE_SEC);
      if (state.placedCount >= COLORS * 2) { // 모두 놓임: 다음 차례 사람이 증명
        state.caller = pid; state.prover = other; state.phase = 'proof'; state.deadline = deadlineIn(PROOF_SEC);
        log(state, '말 28개가 모두 놓여 다음 차례가 증명합니다.');
      }
      return;
    }
    if (state.phase === 'proof') {
      if (pid !== state.prover) fail('증명하는 사람이 아닙니다.');
      if (act.type === 'giveup') { state.proofResult = { ok: false, reason: '포기' }; endRound(state, ctx, state.caller, '증명 포기'); return; }
      if (act.type !== 'prove') fail('길을 제출하세요.');
      const err = verify(state, act.paths);
      state.proofResult = { ok: !err, reason: err, paths: err ? null : act.paths };
      if (err) endRound(state, ctx, state.caller, err); else endRound(state, ctx, state.prover, '증명 성공');
      return;
    }
    if (state.phase === 'between') {
      if (act.type !== 'choose') fail('선공/후공을 고르세요.');
      if (pid !== state.roundLoser) fail('진 쪽이 고릅니다.');
      state.firstOf = act.first ? pid : other; startRound(state, ctx); return;
    }
    fail('지금은 할 수 없는 행동입니다.');
  },
  timeout(state, ctx) {
    if (state.phase === 'place') { const loser = state.turn; endRound(state, ctx, ctx.players.find(p => p.id !== loser).id, '시간 초과'); return; }
    if (state.phase === 'proof') { state.proofResult = { ok: false, reason: '시간 초과' }; endRound(state, ctx, state.caller, '증명 시간 초과'); return; }
    if (state.phase === 'between') { state.firstOf = state.roundLoser; startRound(state, ctx); }
  },
  leave(state, pid, ctx) { const other = ctx.players.find(p => p.id !== pid); finish(state, [{ id: other.id, name: other.name, score: TARGET, rank: 1 }, { id: pid, name: nameOf(ctx, pid), score: state.scores[pid], rank: 2 }], '기권'); },
  view(state, pid, ctx) {
    const counts = Object.fromEntries(LETTERS.split('').map(k => [k, countColor(state, k)]));
    return { game: 'colorthreads', phase: state.phase, roundNo: state.roundNo, scores: state.scores, board: state.board, size: SIZE, letters: LETTERS, counts, turn: state.turn, need: state.placedCount === 0 ? 1 : 2, caller: state.caller, prover: state.prover, proofResult: state.proofResult, roundLoser: state.roundLoser, minLen: MIN_LEN, lastPlacer: state.lastPlacer, order: ctx.players.map(p => p.id) };
  },
};
