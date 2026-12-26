// 한계 숫자: 8면체 주사위가 정한 한계에 가장 가깝게 카드를 뽑아라. 칩을 걸고, 다 잃으면 탈락.
import { rng, fail, log, finish, deadlineIn, nameOf } from './_util.js';
const ACT_SEC = 30, CHIPS = 20, MAX_ROUNDS = 16, FINAL_N = 3;
function newDeck() { const d = []; for (let v = 1; v <= 7; v++) for (let i = 0; i < 8 - v; i++) d.push(v); for (let i = 0; i < 7; i++) d.push(-1); return rng.shuffle(d); }
function alive(state, ctx) { return ctx.players.map(p => p.id).filter(id => state.chips[id] > 0 && !state.left[id]); }
function draw(state) { if (state.deck.length < 8) state.deck = newDeck(); return state.deck.pop(); }
function total(h) { return h.reduce((a, b) => a + b, 0); }
function nextActor(state, list, fromIdx, pred) { for (let k = 1; k <= list.length; k++) { const id = list[(fromIdx + k) % list.length]; if (pred(id)) return id; } return null; }

function startRound(state, ctx) {
  const ids = alive(state, ctx);
  state.round++;
  state.limit = rng.int(1, 8) + 6;
  state.dealerIdx = (state.dealerIdx + 1) % ids.length;
  state.inHand = ids.slice();
  state.hands = {}; state.folded = {}; state.stayed = {}; state.busted = {}; state.bets = {}; state.pot = 0;
  for (const id of ids) { state.chips[id] -= 1; state.pot += 1; state.bets[id] = 1; state.hands[id] = [draw(state), draw(state)]; }
  state.currentBet = 1; state.raises = 0; state.actedSince = [];
  state.phase = 'bet';
  state.turn = nextActor(state, ids, state.dealerIdx, () => true);
  state.deadline = deadlineIn(ACT_SEC);
  state.lastResult = null;
  log(state, `${state.round}라운드 시작 · 한계 ${state.limit}`);
}
function activeInBet(state) { return state.inHand.filter(id => !state.folded[id]); }
function advanceBet(state, ctx) {
  const act = activeInBet(state);
  if (act.length <= 1) { showdown(state, ctx); return; }
  const need = act.filter(id => state.bets[id] < state.currentBet || !state.actedSince.includes(id));
  const idx = state.inHand.indexOf(state.turn);
  const nxt = nextActor(state, state.inHand, idx, id => !state.folded[id] && (state.bets[id] < state.currentBet || !state.actedSince.includes(id)) && state.chips[id] >= 0);
  if (!need.length || !nxt) { // 베팅 종료 → 드로우 단계
    state.phase = 'draw'; state.turn = nextActor(state, state.inHand, state.dealerIdx, id => !state.folded[id]); state.deadline = deadlineIn(ACT_SEC); return;
  }
  state.turn = nxt; state.deadline = deadlineIn(ACT_SEC);
}
function advanceDraw(state, ctx) {
  const idx = state.inHand.indexOf(state.turn);
  const nxt = nextActor(state, state.inHand, idx, id => !state.folded[id] && !state.stayed[id] && !state.busted[id]);
  if (!nxt) { showdown(state, ctx); return; }
  state.turn = nxt; state.deadline = deadlineIn(ACT_SEC);
}
function showdown(state, ctx) {
  const contenders = state.inHand.filter(id => !state.folded[id] && !state.busted[id]);
  let winners = [];
  if (contenders.length) {
    const best = Math.max(...contenders.map(id => total(state.hands[id])));
    winners = contenders.filter(id => total(state.hands[id]) === best);
  } else {
    // 전원 버스트: 한계와 가장 가까운(초과분 최소) 사람
    const nb = state.inHand.filter(id => !state.folded[id]);
    const bestOver = Math.min(...nb.map(id => total(state.hands[id]) - state.limit));
    winners = nb.filter(id => total(state.hands[id]) - state.limit === bestOver);
  }
  const share = Math.floor(state.pot / winners.length); let rem = state.pot - share * winners.length;
  for (const w of winners) { state.chips[w] += share + (rem > 0 ? 1 : 0); if (rem > 0) rem--; }
  state.lastResult = { round: state.round, limit: state.limit, winners, pot: state.pot, hands: Object.fromEntries(state.inHand.map(id => [id, state.hands[id]])), folded: { ...state.folded } };
  log(state, `승자: ${winners.map(id => nameOf(ctx, id)).join(', ')} (+${share})`);
  for (const id of state.inHand) if (state.chips[id] <= 0 && !state.elimOrder.includes(id)) { state.elimOrder.push(id); log(state, `${nameOf(ctx, id)} 칩 소진으로 탈락`); }
  state.phase = 'reveal'; state.turn = null; state.deadline = deadlineIn(8);
}
function maybeEnd(state, ctx) {
  const ids = alive(state, ctx);
  if (ids.length <= FINAL_N || ids.length <= 1 || state.round >= MAX_ROUNDS) {
    const survivors = ids.slice().sort((a, b) => state.chips[b] - state.chips[a]);
    const ranking = [];
    let rank = 0; survivors.forEach((id, i) => { if (i === 0 || state.chips[id] !== state.chips[survivors[i - 1]]) rank = i + 1; ranking.push({ id, name: nameOf(ctx, id), score: state.chips[id], rank }); });
    const elim = state.elimOrder.slice().reverse(); // 늦게 탈락할수록 상위
    const leftIds = ctx.players.map(p => p.id).filter(id => state.left[id] && !elim.includes(id));
    [...elim, ...leftIds].forEach(id => ranking.push({ id, name: nameOf(ctx, id), score: 0, rank: ranking.length + 1 }));
    finish(state, ranking, `${ranking[0].name} 칩 ${ranking[0].score}`);
    return true;
  }
  return false;
}
export default {
  id: 'limitdraw', name: '한계 숫자', icon: '🃏', kind: 'main',
  tagline: '한계는 라운드마다 바뀐다. 넘기지 말고 가장 가까이.',
  origin: '6일차 메인매치 형식(HIT, STAY)에서 영감을 받은 오리지널 게임',
  players: { min: 3, max: 8 },
  rules: [
    '덱 35장: 1이 7장, 2가 6장, 3이 5장, 4가 4장, 5가 3장, 6이 2장, 7이 1장, 그리고 −1이 7장. 각자 칩 20개로 시작합니다.',
    '라운드 시작: 8면체 주사위(1~8)+6이 그 라운드의 한계(7~14)가 됩니다. 모두 칩 1개를 내고 카드 2장을 받습니다. 첫 장은 나만, 둘째 장은 모두가 봅니다.',
    '베팅: 딜러 다음 사람부터 콜/레이즈(+1~+3, 라운드당 최대 3회)/폴드. 모두 같은 금액을 맞추면 드로우로 넘어갑니다.',
    '드로우: 차례대로 히트(한 장 더, 공개) 또는 스테이. 합이 한계를 넘으면 버스트. 모두 마치면 한계를 넘지 않은 사람 중 합이 가장 큰 사람이 판돈을 가져갑니다(동점 분배). 전원 버스트면 초과가 가장 적은 사람이 가져갑니다.',
    '칩이 0이 되면 탈락. 생존자가 3명이 되거나 16라운드가 끝나면 종료하며 칩이 많은 순으로 순위, 탈락자는 늦게 탈락한 순으로 그 뒤를 잇습니다.',
  ],
  setup(ctx) {
    const state = { round: 0, deck: newDeck(), chips: Object.fromEntries(ctx.players.map(p => [p.id, CHIPS])), dealerIdx: -1, elimOrder: [], left: {} };
    startRound(state, ctx); return state;
  },
  action(state, pid, act, ctx) {
    if (state.phase === 'reveal') { if (act.type === 'next') { this.timeout(state, ctx); return; } fail('결과 확인 중입니다.'); }
    if (state.turn !== pid) fail('내 차례가 아닙니다.');
    const name = nameOf(ctx, pid);
    if (state.phase === 'bet') {
      if (act.type === 'fold') { state.folded[pid] = true; log(state, `${name} 폴드`); }
      else if (act.type === 'call') { const need = Math.min(state.currentBet - state.bets[pid], state.chips[pid]); state.chips[pid] -= need; state.bets[pid] += need; state.pot += need; }
      else if (act.type === 'raise') {
        if (state.raises >= 3) fail('이 라운드의 레이즈 횟수를 다 썼습니다.');
        const inc = Math.max(1, Math.min(3, Math.trunc(Number(act.amount) || 1)));
        const need = state.currentBet + inc - state.bets[pid];
        if (need > state.chips[pid]) fail('칩이 부족합니다.');
        state.chips[pid] -= need; state.bets[pid] += need; state.pot += need; state.currentBet += inc; state.raises++; state.actedSince = [];
        log(state, `${name} 레이즈 → ${state.currentBet}`);
      } else fail('콜/레이즈/폴드 중 고르세요.');
      state.actedSince.push(pid);
      advanceBet(state, ctx); return;
    }
    if (state.phase === 'draw') {
      if (act.type === 'hit') { const c = draw(state); state.hands[pid].push(c); const t = total(state.hands[pid]); log(state, `${name} 히트 → ${c > 0 ? '+' : ''}${c}`); if (t > state.limit) { state.busted[pid] = true; log(state, `${name} 버스트 (${t})`); } else { state.deadline = deadlineIn(ACT_SEC); return; } }
      else if (act.type === 'stay') { state.stayed[pid] = true; log(state, `${name} 스테이`); }
      else fail('히트 또는 스테이.');
      advanceDraw(state, ctx); return;
    }
  },
  timeout(state, ctx) {
    if (state.phase === 'reveal') { if (!maybeEnd(state, ctx)) startRound(state, ctx); return; }
    const pid = state.turn; if (!pid) return;
    if (state.phase === 'bet') { if (state.bets[pid] >= state.currentBet) this.action(state, pid, { type: 'call' }, ctx); else this.action(state, pid, { type: 'fold' }, ctx); }
    else if (state.phase === 'draw') this.action(state, pid, { type: 'stay' }, ctx);
  },
  leave(state, pid, ctx) {
    state.left[pid] = true; state.folded[pid] = true; state.stayed[pid] = true;
    if (state.turn === pid) { if (state.phase === 'bet') advanceBet(state, ctx); else if (state.phase === 'draw') advanceDraw(state, ctx); }
  },
  view(state, pid, ctx) {
    const ids = ctx.players.map(p => p.id);
    return {
      game: 'limitdraw', phase: state.phase, round: state.round, limit: state.limit, pot: state.pot, turn: state.turn, currentBet: state.currentBet, raises: state.raises,
      chips: state.chips, bets: state.bets, folded: state.folded, stayed: state.stayed, busted: state.busted, inHand: state.inHand,
      hands: Object.fromEntries(ids.filter(id => state.hands[id]).map(id => [id, id === pid || state.phase === 'reveal' ? state.hands[id] : [null, ...state.hands[id].slice(1)]])),
      myTotal: state.hands[pid] ? total(state.hands[pid]) : null, lastResult: state.lastResult, elimOrder: state.elimOrder, dealer: alive(state, ctx)[state.dealerIdx] ?? null,
    };
  },
};
