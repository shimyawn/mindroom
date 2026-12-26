import { h, scoreboard, status } from '../app.js';
export default { render(area, v, ctx) {
  const my = v.turn === ctx.me; const L = ctx.local;
  if (L.phase !== 'limit13') { L.phase = 'limit13'; L.card = null; }
  if (L.card !== null && !v.hand.includes(L.card)) L.card = null;
  area.append(status(my ? '내 차례: 카드를 고른 뒤 받침대를 누르세요.' : `${ctx.nameOf(v.turn)} 차례…`, my ? '' : 'wait'));
  area.append(h('div', { class: 'grid', style: { gridTemplateColumns: 'repeat(3,1fr)', gap: '10px' } }, ...v.stands.map((s, i) => h('div', { class: 'stand', onClick: () => { if (my && L.card !== null) { ctx.send({ type: 'play', card: L.card, stand: i }); L.card = null; } } },
    h('div', { class: 'muted small' }, `${i + 1}번`), h('div', { class: `sum ${s.sum >= 10 ? 'kind-prison' : ''}` }, s.sum), h('div', { class: 'tiny muted' }, `한계 ${v.limit}`), h('div', { class: 'cards' }, ...s.cards.map(c => h('span', {}, c.v)))))));
  if (v.lastCollapse) area.append(h('div', { class: 'small muted' }, `최근 붕괴: ${ctx.nameOf(v.lastCollapse.by)} → ${v.lastCollapse.stand + 1}번 받침대, 벌점 +${v.lastCollapse.pen}`));
  area.append(h('h3', {}, '내 카드'), h('div', { class: 'hand' }, ...v.hand.map((c, i) => h('div', { class: `pcard ${L.card === c ? 'sel' : ''}`, onClick: () => { if (my) { L.card = L.card === c ? null : c; ctx.rerender?.(); area.querySelectorAll('.pcard').forEach((el, j) => el.classList.toggle('sel', v.hand[j] === L.card && L.card !== null)); } } }, c))));
  area.append(h('h3', {}, '벌점'), scoreboard(ctx, v.penalty, { turn: v.turn, extra: id => h('span', { class: 'muted small' }, ` · ${v.handCounts[id]}장`) }));
} };
