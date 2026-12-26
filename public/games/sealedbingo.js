import { h, status, stepper } from '../app.js';
export default { render(area, v, ctx) {
  const L = ctx.local; if (L.round !== v.round) { L.round = v.round; L.bid = 0; }
  const done = v.myBid !== null;
  area.append(h('div', { class: 'row' }, h('b', {}, `라운드 ${v.round} / ${v.total}`), h('span', { class: 'badge' }, `내 크레딧 ${v.credits[ctx.me]}`), h('div', { class: 'grow' }), h('span', { class: 'muted small' }, `입찰 ${v.submitted.length}/${ctx.players.length}`)));
  if (v.phase === 'bid') {
    area.append(h('div', { class: 'card center' }, h('div', { class: 'muted small' }, '이번 경매 도형'), h('div', { style: { fontSize: '56px', lineHeight: 1.1 } }, v.shape), h('div', { class: 'tiny muted' }, `동점 기준 좌석: ${ctx.nameOf(v.baseSeat)} · 다음: ${v.upcoming.join(' ')}`)));
    area.append(status(done ? `${v.myBid} 크레딧 입찰 완료. 기다리는 중…` : '비밀 입찰 금액을 정하세요 (0 = 불참).', done ? 'wait' : ''));
    if (!done) area.append(h('div', { class: 'row', style: { justifyContent: 'center' } }, stepper(0, 0, v.credits[ctx.me], val => L.bid = val), h('button', { class: 'primary', onClick: () => ctx.send({ type: 'bid', amount: L.bid }) }, '입찰')));
  } else if (v.lastResult) {
    const r = v.lastResult;
    area.append(h('div', { class: 'card center' }, h('div', { style: { fontSize: '40px' } }, r.shape), r.winner ? h('div', {}, h('b', {}, ctx.nameOf(r.winner)), ` ${r.bid} 크레딧에 낙찰`) : h('div', { class: 'muted' }, '유찰'),
      h('div', { class: 'row wrap', style: { justifyContent: 'center', marginTop: '8px' } }, ...ctx.players.map(p => h('span', { class: 'badge' }, `${p.name} ${r.bids[p.id] ?? 0}`)))));
    area.append(h('button', { class: 'block', onClick: () => ctx.send({ type: 'next' }) }, '다음 →'));
  }
  area.append(h('h3', {}, `내 빙고판 · ${v.myLines}줄`), h('div', { class: 'grid', style: { gridTemplateColumns: 'repeat(3,1fr)', maxWidth: '240px', margin: '0 auto' } }, ...v.board.layout.map((s, i) => h('div', { class: `cell dis ${v.board.filled[i] ? 'hint' : ''}`, style: { fontSize: '26px', opacity: v.board.filled[i] ? 1 : .5 } }, s))));
  area.append(h('div', { class: 'scoreboard' }, ...ctx.players.filter(p => p.id !== ctx.me).map(p => h('div', { class: 'score' }, h('span', {}, p.name), h('span', { class: 'small muted' }, `${v.others[p.id].filled}칸 · ${v.others[p.id].lines}줄 · ₵${v.credits[p.id]}`)))));
} };
