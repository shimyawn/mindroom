import { h, status } from '../app.js';
export default { render(area, v, ctx) {
  const L = ctx.local; if (L.g !== 'gj' || L.match !== v.matchNo) { L.g = 'gj'; L.match = v.matchNo; L.flip = [false, false, false]; }
  const me = ctx.me; const other = v.order.find(id => id !== me);
  const redraw = () => { area.replaceChildren(); this.render(area, v, ctx); };
  area.append(h('div', { class: 'row' }, h('b', {}, v.phase === 'arrange' ? '배치' : `${v.round} / 7 라운드`), h('span', { class: 'badge' }, `${v.scores[me]} : ${v.scores[other]}`), h('div', { class: 'grow' }), v.phase === 'play' ? h('span', { class: 'small muted' }, `선: ${ctx.nameOf(v.leader)}`) : null));
  if (v.phase === 'arrange') {
    const mineDone = v.arranged.includes(me);
    area.append(status(mineDone ? '상대가 배치하는 중…' : '각 통 쌍에 어느 숫자를 넣을지 정하세요. 통을 누르면 쌍이 뒤바뀝니다.', mineDone ? 'wait' : 'alert'));
    const pairs = [[1, 7], [2, 6], [3, 5]];
    const cubes = Array(7); pairs.forEach(([x, y], i) => { cubes[i] = L.flip[i] ? y : x; cubes[6 - i] = L.flip[i] ? x : y; }); cubes[3] = 4;
    area.append(h('div', { class: 'row', style: { justifyContent: 'center' } }, ...v.jars.map((col, j) => h('div', { class: `jar ${col}`, onClick: () => { if (mineDone) return; const i = j < 3 ? j : 6 - j; if (j !== 3) { L.flip[i] = !L.flip[i]; redraw(); } } }, v.mine ? v.mine[j] : cubes[j]))));
    if (!mineDone) area.append(h('button', { class: 'primary block', onClick: () => ctx.send({ type: 'arrange', cubes }) }, '배치 확정'));
  } else {
    const my = v.turn === me;
    const otherJar = v.otherPlayedJar;
    area.append(status(my ? (v.leader === me ? '내가 선입니다. 낼 통을 고르세요. 상대는 색만 봅니다.' : `상대가 ${v.jarName[v.jars[otherJar]]} 통을 냈습니다. 내 통을 고르세요.`) : (v.leader === other ? `${ctx.nameOf(other)}이(가) 먼저 통을 고르는 중…` : `${ctx.nameOf(other)}이(가) 내 ${v.jarName[v.jars[v.played[me]]] || ''} 통을 보고 고르는 중…`), my ? '' : 'wait'));
    area.append(h('div', { class: 'tiny muted center' }, '상대 통'), h('div', { class: 'row', style: { justifyContent: 'center' } }, ...v.jars.map((col, j) => h('div', { class: `jar ${col} ${v.used[other].includes(j) && otherJar !== j ? 'used' : ''} ${otherJar === j ? 'sel' : ''}`, style: { width: '36px', height: '48px', fontSize: '14px' } }, otherJar === j ? '?' : ''))));
    area.append(h('div', { class: 'tiny muted center', style: { marginTop: '8px' } }, '내 통'), h('div', { class: 'row', style: { justifyContent: 'center' } }, ...v.jars.map((col, j) => h('div', { class: `jar ${col} ${v.used[me].includes(j) ? 'used' : ''}`, onClick: () => { if (my && !v.used[me].includes(j)) ctx.send({ type: 'play', jar: j }); } }, v.mine[j]))));
  }
  if (v.history.length) area.append(h('div', { class: 'card tight' }, h('div', { class: 'tiny muted' }, '지난 라운드'), ...v.history.slice(-7).map(hh => h('div', { class: 'small row' }, h('span', { class: 'mono' }, `${hh.round}R`), h('span', {}, `${ctx.nameOf(hh.leader)} 선`), h('span', { class: 'grow' }, `${hh.values[me]} vs ${hh.values[other]}`), h('b', { class: hh.winner === me ? 'kind-final' : hh.winner ? 'kind-prison' : 'muted' }, hh.winner === me ? '승' : hh.winner ? '패' : '무')))));
} };
