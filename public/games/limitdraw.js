import { h, status } from '../app.js';
export default { render(area, v, ctx) {
  const my = v.turn === ctx.me;
  const card = (c, sm) => h('div', { class: `pcard ${sm ? 'sm' : ''} ${c === null ? 'back' : ''} ${c < 0 ? 'neg' : ''}` }, c === null ? '?' : c);
  area.append(h('div', { class: 'row' }, h('b', {}, `라운드 ${v.round}`), h('span', { class: 'badge amber' }, `한계 ${v.limit}`), h('span', { class: 'badge' }, `판돈 ${v.pot}`), h('div', { class: 'grow' }), h('span', { class: 'muted small' }, `내 칩 ${v.chips[ctx.me]}`)));
  if (v.phase === 'reveal' && v.lastResult) {
    const r = v.lastResult;
    area.append(status(`승자: ${r.winners.map(ctx.nameOf).join(', ')} (+${Math.floor(r.pot / r.winners.length)})`, 'alert'));
    area.append(h('div', { class: 'col' }, ...v.inHand.map(id => h('div', { class: 'row' }, h('span', { style: { minWidth: '80px' } }, ctx.nameOf(id), r.folded[id] ? h('span', { class: 'tiny muted' }, ' 폴드') : null), h('div', { class: 'hand' }, ...r.hands[id].map(c => card(c, true))), h('b', { class: 'mono' }, r.hands[id].reduce((a, b) => a + b, 0))))));
    area.append(h('button', { class: 'block', onClick: () => ctx.send({ type: 'next' }) }, '다음 라운드 →'));
  } else {
    area.append(status(my ? (v.phase === 'bet' ? `내 차례: 현재 베팅 ${v.currentBet} (내 베팅 ${v.bets[ctx.me]})` : `내 차례: 합 ${v.myTotal} · 히트 또는 스테이`) : `${ctx.nameOf(v.turn)} 차례… (${v.phase === 'bet' ? '베팅' : '드로우'})`, my ? '' : 'wait'));
    area.append(h('div', { class: 'col' }, ...v.inHand.map(id => h('div', { class: `row ${v.turn === id ? 'turn' : ''}`, style: { opacity: v.folded[id] ? .4 : 1 } },
      h('span', { style: { minWidth: '84px' } }, h('b', {}, ctx.nameOf(id)), h('div', { class: 'tiny muted' }, `칩 ${v.chips[id]} · 베팅 ${v.bets[id]}`)),
      h('div', { class: 'hand' }, ...(v.hands[id] || []).map(c => card(c, true))),
      h('span', { class: 'small' }, v.folded[id] ? '폴드' : v.busted[id] ? h('span', { class: 'kind-prison' }, '버스트') : v.stayed[id] ? '스테이' : id === ctx.me ? h('b', {}, `합 ${v.myTotal}`) : '')))));
    if (my && v.phase === 'bet') {
      const toCall = v.currentBet - v.bets[ctx.me];
      area.append(h('div', { class: 'grid', style: { gridTemplateColumns: 'repeat(3,1fr)', gap: '8px' } },
        h('button', { class: 'teal', onClick: () => ctx.send({ type: 'call' }) }, toCall > 0 ? `콜 (${toCall})` : '체크'),
        h('button', { disabled: v.raises >= 3, onClick: () => ctx.send({ type: 'raise', amount: 1 }) }, '레이즈 +1'),
        h('button', { disabled: v.raises >= 3, onClick: () => ctx.send({ type: 'raise', amount: 3 }) }, '레이즈 +3'),
        h('button', { class: 'danger', style: { gridColumn: '1 / -1' }, onClick: () => ctx.send({ type: 'fold' }) }, '폴드')));
    }
    if (my && v.phase === 'draw') area.append(h('div', { class: 'grid', style: { gridTemplateColumns: '1fr 1fr', gap: '8px' } }, h('button', { class: 'primary', onClick: () => ctx.send({ type: 'hit' }) }, '히트 (한 장 더)'), h('button', { class: 'teal', onClick: () => ctx.send({ type: 'stay' }) }, '스테이')));
  }
  const out = ctx.players.filter(p => !v.inHand.includes(p.id));
  if (out.length) area.append(h('div', { class: 'tiny muted' }, '탈락/대기: ' + out.map(p => p.name).join(', ')));
} };
