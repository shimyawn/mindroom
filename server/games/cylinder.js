// 실린더: 6개 약실 중 2개에 탄이 있다. 크레딧으로 조사·회전·조작을 하고, 발사 때 탄을 맞지 않으면 생존.
import { rng, fail, log, finish, deadlineIn, nameOf } from './_util.js';
const TURN_SEC = 40, CREDITS = 16, CHAMBERS = 6, BULLETS = 2;
const COST = { inspect: 1, pinspect: 2, rotate1: 3, rotate2: 4 };

function seatsOf(ctx) { return ctx.players.map(p => p.id); }
function alive(state, ctx) { return seatsOf(ctx).filter(id => !state.left[id]); }
function nextTurn(state, ctx) {
  const ids = seatsOf(ctx);
  for (let k = 1; k <= ids.length; k++) {
    const cand = ids[(state.turnIdx + k) % ids.length];
    if (!state.left[cand] && state.credits[cand] > 0) { state.turnIdx = (state.turnIdx + k) % ids.length; state.turn = cand; state.deadline = deadlineIn(TURN_SEC); return true; }
  }
  return false;
}
function shouldFire(state, ctx) {
  const ids = alive(state, ctx);
  const broke = ids.filter(id => state.credits[id] <= 0).length;
  return broke >= Math.min(3, ids.length) || ids.every(id => state.credits[id] <= 0) || state.passStreak >= ids.filter(id => state.credits[id] > 0).length;
}
function fire(state, ctx) {
  // 약실 k는 좌석 (muzzle + k) 를 향해 발사. 좌석 수가 6 미만이면 한 바퀴 돌며 중복 가능.
  const ids = seatsOf(ctx);
  const n = ids.length;
  const hits = [];
  for (let k = 0; k < CHAMBERS; k++) {
    const seat = (state.muzzle + k) % n;
    const target = ids[seat];
    const chamber = (state.offset + k) % CHAMBERS;
    const bullet = state.bullets.includes(chamber);
    hits.push({ seat, target, chamber, bullet });
    if (bullet && !state.left[target]) state.dead[target] = true;
  }
  state.firing = hits;
  const survivors = ids.filter(id => !state.dead[id] && !state.left[id]);
  const dead = ids.filter(id => state.dead[id] || state.left[id]);
  const rankS = survivors.map(id => ({ id, score: state.credits[id] })).sort((a, b) => b.score - a.score);
  const ranking = [];
  rankS.forEach((r, i) => ranking.push({ id: r.id, name: nameOf(ctx, r.id), score: r.score, rank: i + 1 }));
  dead.forEach(id => ranking.push({ id, name: nameOf(ctx, id), score: -1, rank: survivors.length + 1 }));
  log(state, `발사! 탄에 맞은 사람: ${dead.length ? dead.map(id => nameOf(ctx, id)).join(', ') : '없음'}`);
  finish(state, ranking, `생존자 ${survivors.length}명`);
}
function spend(state, pid, cost) { if (state.credits[pid] < cost) fail('크레딧이 부족합니다.'); state.credits[pid] -= cost; }
function pairInfo(state, i) { const a = state.bullets.includes(i % CHAMBERS) ? 1 : 0, b = state.bullets.includes((i + 1) % CHAMBERS) ? 1 : 0; return a + b; }

export default {
  id: 'cylinder', name: '실린더', icon: '🎯', kind: 'prison',
  tagline: '6개 약실, 2발의 탄. 정보를 사고, 총구를 돌리고, 몰래 바꿔라.',
  origin: '2일차 감옥매치 형식(러시안 룰렛)에서 영감을 받은 오리지널 추리 게임',
  players: { min: 3, max: 8 },
  rules: [
    '약실 6개(0~5) 중 2개에 탄이 들어 있습니다. 총구는 처음에 1번 좌석을 향합니다. 각자 비밀 크레딧 16을 가집니다.',
    '차례마다 행동 하나: 공개 조사(1크레딧, 이웃한 약실 두 개의 탄 개수를 모두에게 공개), 비밀 조사(2, 나만 봄), 총구 1칸 회전(3), 2칸 회전(4), 조작 적립(1~3을 공용 조작함에 몰래 넣기), 패스.',
    '조작함이 6 이상이 되는 순간, 넣은 사람이 고른 이웃 약실 두 개의 내용물이 몰래 뒤바뀌고 조작함은 비워집니다.',
    '발사: 크레딧이 바닥난 사람이 3명이 되거나, 크레딧이 남은 모두가 연속으로 패스하면 발사됩니다. 약실 0은 총구가 향한 좌석, 약실 1은 그 다음 좌석… 순서로 6발이 시계 방향으로 나갑니다.',
    '탄에 맞은 사람은 공동 최하위. 생존자는 남은 크레딧이 많은 순으로 순위가 정해집니다.',
  ],
  setup(ctx) {
    const ids = seatsOf(ctx);
    const bullets = rng.shuffle([0, 1, 2, 3, 4, 5]).slice(0, BULLETS);
    const state = { phase: 'play', bullets, offset: 0, muzzle: 0, credits: Object.fromEntries(ids.map(id => [id, CREDITS])), pool: 0, poolHidden: true,
      turnIdx: -1, turn: null, publicInfo: [], privateInfo: Object.fromEntries(ids.map(id => [id, []])), passStreak: 0, left: {}, dead: {}, firing: null, actions: [] };
    nextTurn(state, ctx);
    return state;
  },
  action(state, pid, act, ctx) {
    if (state.turn !== pid) fail('내 차례가 아닙니다.');
    const name = nameOf(ctx, pid);
    const t = act.type;
    if (t === 'pass') { state.passStreak++; log(state, `${name} 패스`); }
    else if (t === 'inspect' || t === 'pinspect') {
      const i = Number(act.chamber); if (!Number.isInteger(i) || i < 0 || i >= CHAMBERS) fail('약실 번호를 고르세요.');
      spend(state, pid, COST[t]); state.passStreak = 0;
      const n = pairInfo(state, i);
      if (t === 'inspect') { state.publicInfo.push({ by: pid, pair: [i, (i + 1) % CHAMBERS], n, at: state.actions.length }); log(state, `${name} 공개 조사: 약실 ${i}·${(i + 1) % CHAMBERS}에 탄 ${n}발`); }
      else { state.privateInfo[pid].push({ pair: [i, (i + 1) % CHAMBERS], n, at: state.actions.length }); log(state, `${name} 비밀 조사`); }
    }
    else if (t === 'rotate') {
      const k = Number(act.steps) === 2 ? 2 : 1;
      spend(state, pid, k === 1 ? COST.rotate1 : COST.rotate2); state.passStreak = 0;
      state.muzzle = (state.muzzle + k) % ctx.players.length;
      log(state, `${name} 총구를 ${k}칸 회전 → 이제 ${ctx.players[state.muzzle].name} 좌석을 향함`);
    }
    else if (t === 'manip') {
      const amt = Math.max(1, Math.min(3, Math.trunc(Number(act.amount) || 1)));
      const i = Number(act.chamber); if (!Number.isInteger(i) || i < 0 || i >= CHAMBERS) fail('바꿀 약실 쌍을 고르세요.');
      spend(state, pid, amt); state.passStreak = 0;
      state.pool += amt;
      log(state, `${name} 조작함에 적립`);
      if (state.pool >= 6) {
        const a = i % CHAMBERS, b = (i + 1) % CHAMBERS;
        const ia = state.bullets.indexOf(a), ib = state.bullets.indexOf(b);
        if (ia >= 0 && ib < 0) state.bullets[ia] = b; else if (ib >= 0 && ia < 0) state.bullets[ib] = a;
        state.pool = 0;
        state.privateInfo[pid].push({ swap: [a, b], at: state.actions.length });
        log(state, `조작함이 가득 차 약실 두 개가 몰래 뒤바뀌었습니다!`);
      }
    }
    else fail('알 수 없는 행동입니다.');
    state.actions.push({ pid, type: t });
    if (shouldFire(state, ctx)) { fire(state, ctx); return; }
    if (!nextTurn(state, ctx)) fire(state, ctx);
  },
  timeout(state, ctx) { if (state.turn) { state.passStreak++; state.actions.push({ pid: state.turn, type: 'pass' }); log(state, `${nameOf(ctx, state.turn)} 시간 초과 → 패스`); if (shouldFire(state, ctx) || !nextTurn(state, ctx)) fire(state, ctx); } },
  leave(state, pid, ctx) { state.left[pid] = true; state.credits[pid] = 0; if (state.turn === pid) { if (shouldFire(state, ctx) || !nextTurn(state, ctx)) fire(state, ctx); } },
  view(state, pid, ctx) {
    return {
      game: 'cylinder', phase: state.phase, turn: state.turn, muzzle: state.muzzle, chambers: CHAMBERS,
      myCredits: state.credits[pid], broke: Object.fromEntries(Object.entries(state.credits).map(([k, v]) => [k, v <= 0])),
      publicInfo: state.publicInfo, privateInfo: state.privateInfo[pid] || [], actions: state.actions.slice(-10),
      costs: COST, firing: state.firing, bullets: state.over ? state.bullets : null, offset: state.offset, seats: ctx.players.map(p => p.id),
    };
  },
};
