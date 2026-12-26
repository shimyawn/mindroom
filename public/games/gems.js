import { h, status } from '../app.js';
export default { render(area, v, ctx) {
  const L = ctx.local; if (L.round !== v.round) { L.round = v.round; L.gem = null; L.to = null; }
  const G = Object.fromEntries(v.gems.map(g => [g.key, g]));
  const COLOR = { ruby: '#e05b7a', sapphire: '#5aa2ff', emerald: '#4cd27a', amber: '#f5b942', quartz: '#cfd8e8' };
  const done = !!v.myOrder;
  area.append(h('div', { class: 'row' }, h('b', {}, `라운드 ${v.round} / ${v.total}`), h('div', { class: 'grow' }), h('span', { class: 'muted small' }, `제출 ${v.submitted.length}/${ctx.players.length}`)));
  area.append(h('div', { class: 'card tight', style: { borderColor: 'var(--amber)' } }, h('span', { class: 'small' }, '내 비밀 후원 대상: '), h('b', {}, ctx.nameOf(v.manito)), h('span', { class: 'muted small' }, ' — 이 사람이 상위 절반이면 나는 +5')));
  if (v.lastRound) area.append(h('div', { class: 'small muted' }, `지난 라운드에 받은 카드: ${v.lastRound.received.length ? v.lastRound.received.map(g => G[g].name).join(', ') : '없음'}`));
  area.append(status(done ? `${G[v.myOrder.gem].name}을(를) ${ctx.nameOf(v.myOrder.to)}에게 건넴. 기다리는 중…` : '건넬 보석과 받을 사람을 고르세요.', done ? 'wait' : ''));
  area.append(h('div', { class: 'hand' }, ...v.hand.map((g, i) => h('div', { class: `pcard ${L.gem === i ? 'sel' : ''}`, style: { background: COLOR[g], color: g === 'quartz' || g === 'amber' ? '#222' : '#fff', fontSize: '14px', flexDirection: 'column' }, onClick: () => { if (done) return; L.gem = i; area.querySelectorAll('.hand .pcard').forEach((el, j) => el.classList.toggle('sel', j === i)); } }, h('div', {}, G[g].name), h('div', { class: 'tiny' }, G[g].value)))));
  area.append(h('div', { class: 'muted small' }, `현재 내 점수(2장 이상 종류만): ${v.currentScore}`));
  if (!done) {
    area.append(h('div', { class: 'players' }, ...ctx.players.filter(p => p.id !== ctx.me).map(p => h('span', { class: `chip ${L.to === p.id ? 'turn' : ''}`, onClick: () => { L.to = p.id; area.querySelectorAll('.players .chip').forEach(el => el.classList.toggle('turn', el.dataset.id == p.id)); }, 'data-id': p.id }, p.name, h('span', { class: 'muted tiny' }, ` ${v.handCounts[p.id]}장`)))));
    area.append(h('button', { class: 'primary block', onClick: () => { if (L.gem === null || !L.to) return ctx.toast('보석과 받을 사람을 고르세요.', 'error'); ctx.send({ type: 'give', gem: v.hand[L.gem], to: L.to }); } }, '건네기'));
  }
} };
