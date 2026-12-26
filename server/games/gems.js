// 밀수 보석상: 보석 카드를 몰래 주고받아 같은 종류를 모은다. 비밀 후원 대상(마니또)이 상위권이면 보너스.
import { rng, fail, log, rankByScore, finish, deadlineIn } from './_util.js';
const ROUNDS = 6, TRADE_SEC = 40, HAND = 5;
const GEMS = [
  { key: 'ruby', name: '루비', value: 5 }, { key: 'sapphire', name: '사파이어', value: 4 }, { key: 'emerald', name: '에메랄드', value: 3 },
  { key: 'amber', name: '호박', value: 2 }, { key: 'quartz', name: '수정', value: 1 },
];
function scoreHand(hand) {
  const cnt = {}; hand.forEach(g => cnt[g] = (cnt[g] || 0) + 1);
  let s = 0; for (const [g, c] of Object.entries(cnt)) if (c >= 2) s += GEMS.find(x => x.key === g).value * c;
  return s;
}
function resolve(state, ctx) {
  const ids = ctx.players.map(p => p.id);
  const gives = [];
  for (const id of ids) {
    const o = state.orders[id];
    if (!o) continue;
    const hand = state.hands[id]; const i = hand.indexOf(o.gem);
    if (i < 0 || !ids.includes(o.to) || o.to === id) continue;
    hand.splice(i, 1); gives.push({ from: id, to: o.to, gem: o.gem });
  }
  for (const g of gives) state.hands[g.to].push(g.gem);
  state.lastRound = { round: state.round, received: Object.fromEntries(ids.map(id => [id, gives.filter(g => g.to === id).map(g => g.gem)])), sentCount: Object.fromEntries(ids.map(id => [id, gives.filter(g => g.from === id).length])) };
  log(state, `${state.round}라운드 거래 ${gives.length}건 체결`);
  if (state.round >= ROUNDS) {
    const base = Object.fromEntries(ids.map(id => [id, scoreHand(state.hands[id])]));
    const order = ids.slice().sort((a, b) => base[b] - base[a]);
    const topHalf = new Set(order.slice(0, Math.ceil(ids.length / 2)));
    const total = {}; const bonus = {};
    for (const id of ids) { bonus[id] = topHalf.has(state.manito[id]) ? 5 : 0; total[id] = base[id] + bonus[id]; }
    state.final = { base, bonus, hands: state.hands, manito: state.manito };
    const ranking = rankByScore(ctx.players, id => total[id]);
    finish(state, ranking, `${ranking[0].name} ${ranking[0].score}점`);
    return;
  }
  state.round++; state.orders = {}; state.deadline = deadlineIn(TRADE_SEC);
}
export default {
  id: 'gems', name: '밀수 보석상', icon: '💎', kind: 'main',
  tagline: '보석을 몰래 건네라. 누가 누구를 밀어주는지는 아무도 모른다.',
  origin: '3일차 메인매치 형식(보석 암시장)에서 영감을 받은 오리지널 게임',
  players: { min: 3, max: 8 },
  rules: [
    '보석은 5종(루비 5, 사파이어 4, 에메랄드 3, 호박 2, 수정 1). 각자 보석 카드 5장과 비밀 후원 대상 1명을 받습니다.',
    '6라운드 동안 라운드마다 내 카드 1장을 골라 다른 플레이어 1명에게 몰래 건넵니다. 모든 거래는 동시에 처리되며, 내가 받은 카드만 알 수 있습니다.',
    '종료 시 같은 종류가 2장 이상이면 (보석값 × 장수) 점수를 얻습니다. 1장뿐인 종류는 0점.',
    '내 비밀 후원 대상이 기본 점수 상위 절반 안에 들면 나는 +5 보너스를 받습니다.',
    '총점이 높은 순서로 순위가 정해집니다. 제한 시간 안에 건네지 않으면 그 라운드는 거래하지 않습니다.',
  ],
  setup(ctx) {
    const ids = ctx.players.map(p => p.id);
    let deck = []; GEMS.forEach(g => { for (let i = 0; i < Math.max(4, Math.ceil(ids.length * HAND / 5)); i++) deck.push(g.key); });
    deck = rng.shuffle(deck);
    const hands = Object.fromEntries(ids.map(id => [id, deck.splice(0, HAND)]));
    // 마니또: 자기 자신이 아닌 순열
    let perm;
    do { perm = rng.shuffle(ids); } while (perm.some((x, i) => x === ids[i]));
    const manito = Object.fromEntries(ids.map((id, i) => [id, perm[i]]));
    return { phase: 'trade', round: 1, hands, manito, orders: {}, lastRound: null, final: null, deadline: deadlineIn(TRADE_SEC) };
  },
  action(state, pid, act, ctx) {
    if (act.type !== 'give') fail('알 수 없는 행동입니다.');
    if (!state.hands[pid].includes(act.gem)) fail('손에 없는 보석입니다.');
    const to = Number(act.to); if (to === pid || !ctx.players.some(p => p.id === to)) fail('받을 사람을 고르세요.');
    state.orders[pid] = { gem: act.gem, to };
    if (ctx.players.every(p => state.orders[p.id])) resolve(state, ctx);
  },
  timeout(state, ctx) { resolve(state, ctx); },
  leave(state, pid, ctx) { state.orders[pid] = { gem: null, to: null }; if (ctx.players.every(p => state.orders[p.id])) resolve(state, ctx); },
  view(state, pid, ctx) {
    return {
      game: 'gems', phase: state.phase, round: state.round, total: ROUNDS, gems: GEMS,
      hand: state.hands[pid], manito: state.manito[pid], submitted: Object.keys(state.orders).map(Number), myOrder: state.orders[pid] || null,
      handCounts: Object.fromEntries(ctx.players.map(p => [p.id, state.hands[p.id].length])),
      lastRound: state.lastRound ? { round: state.lastRound.round, received: state.lastRound.received[pid], sentCount: state.lastRound.sentCount } : null,
      currentScore: scoreHand(state.hands[pid]), final: state.final,
    };
  },
};
