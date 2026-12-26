// 엔진 단위/퍼즈 테스트: (1) 타임아웃만으로 모든 게임이 종료되는지 (2) 무작위 행동 + 뷰 생성이 예외 없이 도는지
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GAMES } from '../server/games/index.js';
import { GameError } from '../server/games/_util.js';
import { R, randActs } from './randacts.js';

const mk = (n) => { const players = Array.from({ length: n }, (_, i) => ({ id: i + 1, name: `P${i + 1}` })); return { players, allPlayers: players, opts: {} }; };

function runTimeouts(g, n) {
  const ctx = mk(n); const st = g.setup(ctx);
  let steps = 0;
  while (!st.over) {
    assert.ok(st.deadline, `${g.id}: phase ${st.phase} has no deadline`);
    st.deadline = Date.now() - 1;
    g.timeout(st, ctx);
    for (const p of ctx.players) g.view(st, p.id, ctx);
    if (++steps > 5000) assert.fail(`${g.id} n=${n} did not finish by timeouts`);
  }
  const ids = new Set(st.result.ranking.map(r => r.id));
  for (const p of ctx.players) assert.ok(ids.has(p.id), `${g.id}: ranking missing ${p.id}`);
  return steps;
}

function runRandom(g, n) {
  const ctx = mk(n); const st = g.setup(ctx);
  const ids = ctx.players.map(p => p.id);
  let steps = 0, errors = 0;
  while (!st.over && steps < 4000) {
    steps++;
    const me = R(ids);
    const v = g.view(st, me, ctx);
    const act = randActs[g.id](v, me, ids);
    if (act && Math.random() < 0.85) {
      try { g.action(st, me, act, ctx); }
      catch (e) { if (!(e instanceof GameError)) throw new Error(`${g.id} n=${n} action threw non-GameError: ${e.stack}`); errors++; }
    } else if (st.deadline) { st.deadline = Date.now() - 1; g.timeout(st, ctx); }
  }
  assert.ok(st.over, `${g.id} n=${n} random run did not finish (phase ${st.phase})`);
  const rids = new Set(st.result.ranking.map(r => r.id));
  for (const p of ctx.players) assert.ok(rids.has(p.id), `${g.id}: ranking missing ${p.id}`);
  for (const p of ctx.players) JSON.stringify(g.view(st, p.id, ctx));
  return { steps, errors };
}

for (const g of Object.values(GAMES)) {
  test(`${g.id} (${g.name}) finishes by timeouts`, () => {
    for (const n of [g.players.min, Math.min(g.players.max, g.players.min + 2), g.players.max]) for (let i = 0; i < 6; i++) runTimeouts(g, n);
  });
  test(`${g.id} (${g.name}) survives random actions`, () => {
    for (const n of [g.players.min, Math.min(g.players.max, g.players.min + 1)]) for (let i = 0; i < 8; i++) runRandom(g, n);
  });
  test(`${g.id} leave() during play keeps game consistent`, () => {
    const n = g.players.min + (g.players.max > g.players.min ? 1 : 0);
    const ctx = mk(n); const st = g.setup(ctx);
    const leaver = ctx.players[ctx.players.length - 1].id;
    g.leave?.(st, leaver, ctx);
    const rest = { ...ctx, players: ctx.players.filter(p => p.id !== leaver) };
    let steps = 0;
    while (!st.over && steps++ < 5000) { if (!st.deadline) break; st.deadline = Date.now() - 1; g.timeout(st, rest); }
    assert.ok(st.over || !st.deadline, `${g.id}: stuck after leave`);
  });
}
