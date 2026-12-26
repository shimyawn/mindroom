import { h, status } from '../app.js';
export default { render(area, v, ctx) {
  const L = ctx.local; if (L.g !== 'cm' || L.turn !== v.turnNo || L.phase !== v.phase) { L.g = 'cm'; L.turn = v.turnNo; L.phase = v.phase; L.b = 1; L.w = 0; L.ans = ''; }
  const my = v.turn === ctx.me;
  const coins = (b, w) => h('span', {}, ...Array(b).fill(0).map(() => h('i', { class: 'coin b' })), ...Array(w).fill(0).map(() => h('i', { class: 'coin w' })));
  area.append(h('div', { class: 'row' }, h('b', {}, `${v.turnNo}번째 투입`), h('div', { class: 'grow' }), h('span', { class: 'small' }, `다음 질문 색: `, h('b', {}, v.askColor === 'black' ? '흰색' : '검정'))));
  if (v.lastAdd) area.append(h('div', { class: 'card center' }, h('div', { class: 'muted small' }, `${ctx.nameOf(v.lastAdd.by)}이(가) 방금 넣음`), h('div', { style: { fontSize: '22px' } }, coins(v.lastAdd.black, v.lastAdd.white)), h('div', { class: 'tiny muted' }, `검정 ${v.lastAdd.black} · 흰색 ${v.lastAdd.white}`)));
  if (v.lastAnswer) area.append(h('div', { class: `small ${v.lastAnswer.ok ? 'kind-final' : 'kind-prison'}` }, `${ctx.nameOf(v.lastAnswer.by)}: ${v.lastAnswer.color === 'black' ? '검정' : '흰색'} ${v.lastAnswer.answer}개 → ${v.lastAnswer.ok ? '정답' : '오답'}`));
  if (v.phase === 'add') {
    if (my) {
      area.append(status('내 차례: 넣을 동전(1~3개)을 고르세요.'));
      const total = () => L.b + L.w;
      area.append(h('div', { class: 'row', style: { justifyContent: 'center' } }, h('span', {}, '검정'), h('div', { class: 'stepper' }, h('button', { onClick: () => { L.b = Math.max(0, L.b - 1); redraw(); } }, '−'), h('span', {}, L.b), h('button', { onClick: () => { if (total() < 3) { L.b++; redraw(); } } }, '+')), h('span', {}, '흰색'), h('div', { class: 'stepper' }, h('button', { onClick: () => { L.w = Math.max(0, L.w - 1); redraw(); } }, '−'), h('span', {}, L.w), h('button', { onClick: () => { if (total() < 3) { L.w++; redraw(); } } }, '+'))));
      area.append(h('div', { class: 'center', style: { fontSize: '26px' } }, coins(L.b, L.w)));
      area.append(h('button', { class: 'primary block', disabled: total() < 1, onClick: () => ctx.send({ type: 'add', black: L.b, white: L.w }) }, '넣기'));
    } else area.append(status(`${ctx.nameOf(v.turn)}이(가) 동전을 넣는 중…`, 'wait'));
  } else if (v.phase === 'answer') {
    const color = v.askColor === 'black' ? '검정' : '흰색';
    if (my) area.append(status(`저금통을 넘겨받았습니다! 지금 ${color} 동전은 모두 몇 개?`, 'alert'), h('form', { class: 'row', onSubmit: e => { e.preventDefault(); if (L.ans !== '') ctx.send({ type: 'answer', count: Number(L.ans) }); } }, h('input', { type: 'number', inputmode: 'numeric', min: 0, placeholder: `${color} 개수`, onInput: e => L.ans = e.target.value }), h('button', { class: 'primary', type: 'submit' }, '답하기')));
    else area.append(status(`${ctx.nameOf(v.turn)}이(가) ${color} 동전 개수를 답하는 중…`, 'wait'));
  }
  const redraw = () => { area.replaceChildren(); this.render(area, v, ctx); };
  area.append(h('div', { class: 'players' }, ...ctx.players.map(p => h('span', { class: `chip ${ctx.isMe(p.id) ? 'me' : ''} ${v.turn === p.id ? 'turn' : ''} ${v.lives[p.id] <= 0 ? 'off' : ''}` }, p.name, ' ', h('span', { class: 'heart' }, '♥'.repeat(Math.max(0, v.lives[p.id]))), h('span', { class: 'tiny muted' }, ` 정답 ${v.correct[p.id]}`)))));
  if (v.totals) area.append(h('div', { class: 'card center' }, `최종 저금통: 검정 ${v.totals.black} · 흰색 ${v.totals.white}`));
} };
