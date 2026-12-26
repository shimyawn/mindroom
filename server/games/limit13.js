// 한계 13: 세 개의 받침대에 숫자 카드를 올린다. 합이 13 이상이 되게 만든 사람이 그 받침대의 카드 수만큼 벌점.
import { rng, fail, log, rankByScore, finish, deadlineIn, nameOf } from './_util.js';
const TURN_SEC = 30, LIMIT = 13, HAND = 8;

function nextTurn(state, ctx) {
  const ids = ctx.players.map(p => p.id);
  for (let k = 1; k <= ids.length; k++) {
    const cand = ids[(state.turnIdx + k) % ids.length];
    if (state.hands[cand].length) { state.turnIdx = (state.turnIdx + k) % ids.length; state.turn = cand; state.deadline = deadlineIn(TURN_SEC); return true; }
  }
  return false;
}
function play(state, pid, card, stand, ctx) {
  const hand = state.hands[pid];
  const i = hand.indexOf(card);
  if (i < 0) fail('손에 없는 카드입니다.');
  if (![0, 1, 2].includes(stand)) fail('받침대를 고르세요.');
  hand.splice(i, 1);
  const st = state.stands[stand];
  st.cards.push({ v: card, by: pid });
  st.sum += card;
  let msg = `${nameOf(ctx, pid)}: ${card}를 ${stand + 1}번 받침대에 (합 ${st.sum})`;
  if (st.sum >= LIMIT) {
    const pen = st.cards.length;
    state.penalty[pid] += pen;
    msg += ` → 무너짐! 벌점 +${pen}`;
    state.stands[stand] = { cards: [], sum: 0 };
    state.lastCollapse = { stand, by: pid, pen, cards: st.cards };
  }
  log(state, msg);
  state.history.push({ pid, card, stand, sum: st.sum });
  if (!nextTurn(state, ctx)) {
    const ranking = rankByScore(ctx.players, id => state.penalty[id], { asc: true });
    finish(state, ranking, `${ranking[0].name} 최소 벌점 ${ranking[0].score}`);
  }
}
export default {
  id: 'limit13', name: '한계 13', icon: '⚖', kind: 'prison',
  tagline: '합이 13을 넘기면 그 받침대의 카드를 모두 떠안는다.',
  origin: '1일차 감옥매치 형식(무거운 13)에서 영감을 받은 오리지널 게임',
  players: { min: 2, max: 8 },
  rules: [
    '각자 1~6 숫자 카드 8장을 받습니다. 받침대는 3개, 처음엔 모두 비어 있습니다.',
    '자기 차례에 카드 1장을 골라 받침대 하나에 올립니다. 받침대의 숫자 합이 13 이상이 되면 그 받침대는 무너지고, 올린 사람이 받침대에 있던 카드 수만큼 벌점을 받습니다.',
    '모든 카드를 다 쓰면 게임이 끝나고, 벌점이 적은 순서로 순위가 정해집니다.',
    '제한 시간(30초) 안에 내지 않으면 무작위로 카드가 나갑니다.',
  ],
  setup(ctx) {
    const n = ctx.players.length;
    let deck = [];
    for (let v = 1; v <= 6; v++) for (let k = 0; k < Math.ceil(n * HAND / 6); k++) deck.push(v);
    deck = rng.shuffle(deck);
    const hands = {}, penalty = {};
    ctx.players.forEach(p => { hands[p.id] = deck.splice(0, HAND).sort((a, b) => a - b); penalty[p.id] = 0; });
    const state = { phase: 'play', stands: [0, 1, 2].map(() => ({ cards: [], sum: 0 })), hands, penalty, turnIdx: -1, turn: null, history: [], lastCollapse: null };
    nextTurn(state, ctx);
    return state;
  },
  action(state, pid, act, ctx) {
    if (act.type !== 'play') fail('알 수 없는 행동입니다.');
    if (state.turn !== pid) fail('내 차례가 아닙니다.');
    play(state, pid, Number(act.card), Number(act.stand), ctx);
  },
  timeout(state, ctx) {
    const pid = state.turn; const hand = state.hands[pid];
    if (!hand?.length) { if (!nextTurn(state, ctx)) finish(state, rankByScore(ctx.players, id => state.penalty[id], { asc: true }), '종료'); return; }
    // 무작위지만 가능하면 무너지지 않는 수 선택
    const safe = [];
    hand.forEach(c => [0, 1, 2].forEach(s => { if (state.stands[s].sum + c < LIMIT) safe.push([c, s]); }));
    const [c, s] = safe.length ? rng.pick(safe) : [rng.pick(hand), rng.int(0, 2)];
    play(state, pid, c, s, ctx);
  },
  leave(state, pid, ctx) { state.hands[pid] = []; if (state.turn === pid && !nextTurn(state, ctx)) finish(state, rankByScore(ctx.players, id => state.penalty[id], { asc: true }), '종료'); },
  view(state, pid, ctx) {
    return {
      game: 'limit13', phase: state.phase, stands: state.stands, turn: state.turn, penalty: state.penalty,
      hand: state.hands[pid] || [], handCounts: Object.fromEntries(ctx.players.map(p => [p.id, state.hands[p.id].length])),
      lastCollapse: state.lastCollapse, limit: LIMIT,
    };
  },
};
