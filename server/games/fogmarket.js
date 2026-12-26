// 안개 주식시장: 가격 규칙이 숨겨진 4개 종목을 20라운드 동안 사고판다. 규칙 힌트는 5/10/15라운드에 단계적으로 공개.
import { rng, fail, log, rankByScore, finish, deadlineIn } from './_util.js';
const ROUNDS = 20, ORDER_SEC = 40, START_CASH = 100;
const NAMES = ['오로라', '버들', '청동', '돌고래'];

const RULE_TYPES = {
  momentum: {
    hints: ['사람들의 행동에 반응하는 종목입니다.', '순매수(매수−매도)가 많을수록 오릅니다.', '가격 변동 = 순매수 수량 × 1 (최소 −4, 최대 +4), 거래가 없으면 −1.'],
    step: (s, net) => net === 0 ? -1 : Math.max(-4, Math.min(4, net)),
  },
  contrarian: {
    hints: ['사람들의 행동에 반대로 반응하는 종목입니다.', '많이 살수록 내려가고, 많이 팔수록 오릅니다.', '가격 변동 = −순매수 수량 (최소 −4, 최대 +4), 거래가 없으면 +1.'],
    step: (s, net) => net === 0 ? 1 : Math.max(-4, Math.min(4, -net)),
  },
  cycle: {
    hints: ['사람들과 무관하게 정해진 패턴으로 움직이는 종목입니다.', '4라운드 주기로 오르내립니다.', '라운드마다 +3, +2, −2, −4 순서로 반복됩니다.'],
    step: (s) => [3, 2, -2, -4][(s.round - 1) % 4],
  },
  parity: {
    hints: ['라운드 번호와 관계있는 종목입니다.', '홀수 라운드와 짝수 라운드에 다르게 움직입니다.', '홀수 라운드 +3, 짝수 라운드 −2. 단, 5의 배수 라운드에는 +5.'],
    step: (s) => s.round % 5 === 0 ? 5 : (s.round % 2 === 1 ? 3 : -2),
  },
  crowd: {
    hints: ['보유자 수에 반응하는 종목입니다.', '이 종목을 가진 사람이 많을수록 가격이 흔들립니다.', '보유자 2명 이하 +3, 3~4명 0, 5명 이상 −3.'],
    step: (s, net, holders) => holders <= 2 ? 3 : holders <= 4 ? 0 : -3,
  },
};

function price(s, i) { return s.prices[i]; }
function holdersOf(s, i) { return Object.values(s.port).filter(p => p.hold[i] > 0).length; }

function resolve(state, ctx) {
  const ids = ctx.players.map(p => p.id);
  const net = [0, 0, 0, 0];
  // 주문 적용
  for (const id of ids) {
    const o = state.orders[id] || [0, 0, 0, 0];
    const port = state.port[id];
    for (let i = 0; i < 4; i++) {
      let q = o[i];
      if (q > 0) { const can = Math.floor(port.cash / state.prices[i]); q = Math.min(q, can); }
      if (q < 0) q = -Math.min(-q, port.hold[i]);
      port.cash -= q * state.prices[i]; port.hold[i] += q; net[i] += q;
    }
  }
  const moves = [];
  for (let i = 0; i < 4; i++) {
    const d = RULE_TYPES[state.ruleOf[i]].step(state, net[i], holdersOf(state, i));
    state.prices[i] = Math.max(1, state.prices[i] + d);
    moves.push(d);
  }
  state.history.push({ round: state.round, prices: state.prices.slice(), net, moves });
  log(state, `${state.round}라운드 마감: ` + NAMES.map((n, i) => `${n} ${moves[i] >= 0 ? '+' : ''}${moves[i]}`).join(', '));
  if (state.round >= ROUNDS) {
    const assets = id => state.port[id].cash + state.port[id].hold.reduce((a, h, i) => a + h * state.prices[i], 0);
    const ranking = rankByScore(ctx.players, assets);
    finish(state, ranking, `${ranking[0].name} 총자산 ${ranking[0].score}`);
    return;
  }
  state.round++;
  state.orders = {};
  state.deadline = deadlineIn(ORDER_SEC);
}
function hintLevel(round) { return round > 15 ? 3 : round > 10 ? 2 : round > 5 ? 1 : 0; }

export default {
  id: 'fogmarket', name: '안개 주식시장', icon: '📈', kind: 'main',
  tagline: '가격 규칙은 숨겨져 있다. 거래하며 규칙을 알아내라.',
  origin: '2일차 메인매치 형식(미스터리 거래소)에서 영감을 받은 오리지널 게임',
  players: { min: 2, max: 10 },
  rules: [
    '종목 4개, 20라운드. 시작 자금 100. 모든 종목은 가격 10에서 시작합니다.',
    '라운드마다 종목별 매수/매도 수량을 정해 동시에 제출합니다. 자금이나 보유량이 모자라면 가능한 만큼만 체결됩니다.',
    '종목마다 가격이 움직이는 숨은 규칙이 있습니다(순매수에 반응, 반대로 반응, 정해진 주기, 라운드 홀짝, 보유자 수 등).',
    '규칙 힌트는 6, 11, 16라운드에 단계적으로 공개되어 16라운드부터는 전체 규칙을 볼 수 있습니다.',
    '20라운드 뒤 현금 + 보유 주식 평가액이 가장 큰 사람이 1위입니다.',
  ],
  setup(ctx) {
    const types = rng.shuffle(Object.keys(RULE_TYPES)).slice(0, 4);
    const port = Object.fromEntries(ctx.players.map(p => [p.id, { cash: START_CASH, hold: [0, 0, 0, 0] }]));
    return { phase: 'order', round: 1, prices: [10, 10, 10, 10], ruleOf: types, port, orders: {}, history: [], deadline: deadlineIn(ORDER_SEC), names: NAMES };
  },
  action(state, pid, act, ctx) {
    if (act.type !== 'order') fail('알 수 없는 행동입니다.');
    const q = Array.isArray(act.qty) ? act.qty.slice(0, 4).map(x => Math.max(-99, Math.min(99, Math.trunc(Number(x) || 0)))) : [0, 0, 0, 0];
    while (q.length < 4) q.push(0);
    state.orders[pid] = q;
    if (ctx.players.every(p => state.orders[p.id])) resolve(state, ctx);
  },
  timeout(state, ctx) { resolve(state, ctx); },
  leave(state, pid, ctx) { state.orders[pid] = [0, 0, 0, 0]; if (ctx.players.every(p => state.orders[p.id])) resolve(state, ctx); },
  view(state, pid, ctx) {
    const lvl = hintLevel(state.round);
    const assets = id => state.port[id].cash + state.port[id].hold.reduce((a, h, i) => a + h * state.prices[i], 0);
    return {
      game: 'fogmarket', phase: state.phase, round: state.round, total: ROUNDS, prices: state.prices, names: NAMES,
      hints: state.ruleOf.map(t => RULE_TYPES[t].hints.slice(0, lvl)),
      me: state.port[pid], submitted: Object.keys(state.orders).map(Number), myOrder: state.orders[pid] || null,
      assets: Object.fromEntries(ctx.players.map(p => [p.id, assets(p.id)])),
      history: state.history.slice(-6),
    };
  },
};
