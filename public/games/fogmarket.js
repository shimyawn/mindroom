import { h, scoreboard, status, stepper } from '../app.js';
export default { render(area, v, ctx) {
  const L = ctx.local; if (L.round !== v.round) { L.round = v.round; L.qty = [0, 0, 0, 0]; }
  const done = v.myOrder !== null && v.myOrder !== undefined;
  area.append(h('div', { class: 'row' }, h('b', {}, `라운드 ${v.round} / ${v.total}`), h('div', { class: 'grow' }), h('span', { class: 'muted small' }, `제출 ${v.submitted.length}/${ctx.players.length}`)));
  area.append(status(done ? '주문 제출 완료. 마감을 기다리는 중…' : `현금 ${v.me.cash} · 종목별 수량을 정하고 주문하세요 (+ 매수 / − 매도)`, done ? 'wait' : ''));
  const cost = () => L.qty.reduce((a, q, i) => a + q * v.prices[i], 0);
  const costEl = h('b', { class: 'mono' });
  const upd = () => { const c = cost(); costEl.textContent = (c > 0 ? `−${c}` : `+${-c}`) + ` → 현금 ${v.me.cash - c}`; costEl.className = 'mono ' + (v.me.cash - c < 0 ? 'kind-prison' : ''); };
  area.append(h('div', { class: 'col' }, ...v.names.map((n, i) => h('div', { class: 'card tight' },
    h('div', { class: 'row' }, h('b', {}, n), h('span', { class: 'badge amber' }, `가격 ${v.prices[i]}`), h('span', { class: 'muted small' }, `보유 ${v.me.hold[i]}`), h('div', { class: 'grow' }), done ? h('span', { class: 'badge' }, `주문 ${v.myOrder[i] > 0 ? '+' : ''}${v.myOrder[i]}`) : stepper(L.qty[i], -Math.max(0, v.me.hold[i]), 99, val => { L.qty[i] = val; upd(); })),
    v.hints[i].length ? h('ul', { class: 'rules', style: { marginTop: '6px', fontSize: '13px' } }, ...v.hints[i].map(t => h('li', {}, t))) : h('div', { class: 'tiny muted', style: { marginTop: '4px' } }, '규칙 힌트는 6라운드부터 공개'),
    v.history.length ? h('div', { class: 'tiny muted mono' }, '최근 변동 ' + v.history.map(hh => (hh.moves[i] >= 0 ? '+' : '') + hh.moves[i]).join(' ')) : null,
  ))));
  if (!done) { upd(); area.append(h('div', { class: 'row' }, costEl, h('div', { class: 'grow' }), h('button', { class: 'primary', onClick: () => { if (v.me.cash - cost() < 0) return ctx.toast('현금이 부족합니다.', 'error'); ctx.send({ type: 'order', qty: L.qty }); } }, '주문 제출'))); }
  area.append(h('h3', {}, '총자산'), scoreboard(ctx, v.assets));
} };
