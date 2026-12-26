import { h, status } from '../app.js';
export default { render(area, v, ctx) {
  const my = v.turn === ctx.me; const L = ctx.local; if (L.g !== 'cyl') { L.g = 'cyl'; L.ch = 0; L.amt = 1; }
  area.append(status(my ? `내 차례 · 크레딧 ${v.myCredits}` : `${ctx.nameOf(v.turn)} 차례… (내 크레딧 ${v.myCredits})`, my ? '' : 'wait'));
  // 실린더 그림: 약실 6개 원형 배치, 총구는 위(= muzzle 좌석)
  const cyl = h('div', { class: 'cyl' }, h('div', { class: 'muz' }, '▼'));
  for (let k = 0; k < 6; k++) { const ang = (k / 6) * 2 * Math.PI - Math.PI / 2; const x = 100 + 68 * Math.cos(ang) - 25, y = 100 + 68 * Math.sin(ang) - 25; const ch = (v.offset + k) % 6;
    cyl.append(h('div', { class: `chamber ${L.ch === ch ? 'sel' : ''} ${v.bullets?.includes(ch) ? 'bullet' : ''}`, style: { left: x + 'px', top: y + 'px' }, onClick: () => { L.ch = ch; area.querySelectorAll('.chamber').forEach((el, i) => el.classList.toggle('sel', (v.offset + i) % 6 === ch)); } }, ch)); }
  area.append(cyl);
  const seatOf = k => ctx.nameOf(v.seats[(v.muzzle + k) % v.seats.length]);
  area.append(h('div', { class: 'tiny muted center' }, `발사 순서: ` + [0, 1, 2, 3, 4, 5].map(k => `약실${k}→${seatOf(k)}`).join(', ')));
  area.append(h('div', { class: 'players' }, ...ctx.players.map((p, i) => h('span', { class: `chip ${ctx.isMe(p.id) ? 'me' : ''} ${v.turn === p.id ? 'turn' : ''}` }, `${i + 1}. ${p.name}`, v.broke[p.id] ? h('span', { class: 'tiny kind-prison' }, ' 소진') : null, i === v.muzzle ? ' 🎯' : null))));
  if (v.publicInfo.length) area.append(h('div', { class: 'card tight' }, h('b', { class: 'small' }, '공개 조사 결과'), ...v.publicInfo.map(i => h('div', { class: 'small' }, `약실 ${i.pair[0]}·${i.pair[1]}: 탄 ${i.n}발 (${ctx.nameOf(i.by)})`))));
  if (v.privateInfo.length) area.append(h('div', { class: 'card tight', style: { borderColor: 'var(--amber)' } }, h('b', { class: 'small' }, '나만 아는 정보'), ...v.privateInfo.map(i => h('div', { class: 'small' }, i.swap ? `약실 ${i.swap[0]}↔${i.swap[1]} 내용물을 바꿨음` : `약실 ${i.pair[0]}·${i.pair[1]}: 탄 ${i.n}발`))));
  if (my) {
    const C = v.costs;
    area.append(h('div', { class: 'muted small' }, `선택한 약실: ${L.ch} (쌍 ${L.ch}·${(L.ch + 1) % 6})`));
    area.append(h('div', { class: 'grid', style: { gridTemplateColumns: '1fr 1fr', gap: '8px' } },
      h('button', { disabled: v.myCredits < C.inspect, onClick: () => ctx.send({ type: 'inspect', chamber: L.ch }) }, `공개 조사 (${C.inspect})`),
      h('button', { disabled: v.myCredits < C.pinspect, onClick: () => ctx.send({ type: 'pinspect', chamber: L.ch }) }, `비밀 조사 (${C.pinspect})`),
      h('button', { disabled: v.myCredits < C.rotate1, onClick: () => ctx.send({ type: 'rotate', steps: 1 }) }, `총구 1칸 회전 (${C.rotate1})`),
      h('button', { disabled: v.myCredits < C.rotate2, onClick: () => ctx.send({ type: 'rotate', steps: 2 }) }, `총구 2칸 회전 (${C.rotate2})`),
      h('div', { class: 'row' }, h('select', { onChange: e => L.amt = Number(e.target.value) }, ...[1, 2, 3].map(a => h('option', { value: a, selected: L.amt === a }, `조작 적립 ${a}`))), h('button', { disabled: v.myCredits < 1, onClick: () => ctx.send({ type: 'manip', amount: L.amt, chamber: L.ch }) }, '적립')),
      h('button', { class: 'ghost', onClick: () => ctx.send({ type: 'pass' }) }, '패스'),
    ));
  }
  if (v.actions.length) area.append(h('div', { class: 'tiny muted' }, '최근 행동: ' + v.actions.map(a => `${ctx.nameOf(a.pid)}·${{ pass: '패스', inspect: '공개조사', pinspect: '비밀조사', rotate: '회전', manip: '적립' }[a.type]}`).join(' / ')));
} };
