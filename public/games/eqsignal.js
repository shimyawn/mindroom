import { h, status } from '../app.js';
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '+', '-', '×', '÷', '^', '='];
export default { render(area, v, ctx) {
  const L = ctx.local; if (L.g !== 'eqs' || L.round !== v.roundNo) { L.g = 'eqs'; L.round = v.roundNo; L.buf = ''; }
  const me = ctx.me; const other = v.order.find(id => id !== me);
  const row = (s, fb) => h('div', { class: 'row', style: { gap: '4px', justifyContent: 'center' } }, ...Array.from({ length: v.len }, (_, i) => h('div', { class: `sig ${fb ? fb[i] : ''}` }, s ? s[i] : '')));
  area.append(h('div', { class: 'row' }, h('b', {}, v.phase === 'make' ? '수식 만들기' : `${v.turnNo + 1}번째 추리 / ${v.maxTurns}`), h('div', { class: 'grow' }), v.mySecret ? h('span', { class: 'badge amber mono' }, `내 수식 ${v.mySecret}`) : null));
  const canType = (v.phase === 'make' && !v.mySecret) || (v.phase === 'guess' && !v.pendingMine);
  if (v.phase === 'make') area.append(status(v.mySecret ? '상대가 수식을 만드는 중…' : '9칸짜리 올바른 등식을 만드세요. 예) 12×3+4=40', v.mySecret ? 'wait' : 'alert'));
  else area.append(status(v.pendingMine ? '제출 완료. 상대의 추리를 기다리는 중…' : '상대 수식을 추리해 9칸 등식을 제출하세요.', v.pendingMine ? 'wait' : ''));
  if (v.myGuesses.length) area.append(h('div', { class: 'col', style: { gap: '4px' } }, h('div', { class: 'tiny muted center' }, '내 추리 기록'), ...v.myGuesses.map(g => row(g.guess || '—'.repeat(9), g.fb))));
  if (canType) {
    const bufRow = row(L.buf.padEnd(v.len, ' '), null);
    area.append(bufRow);
    const keys = h('div', { class: 'keys' }, ...KEYS.map(k => h('button', { onClick: () => { if (L.buf.length < v.len) { L.buf += k; refresh(); } } }, k)), h('button', { class: 'danger', onClick: () => { L.buf = L.buf.slice(0, -1); refresh(); } }, '⌫'), h('button', { class: 'ghost', onClick: () => { L.buf = ''; refresh(); } }, 'C'));
    const submit = h('button', { class: 'primary block', disabled: L.buf.length !== v.len, onClick: () => ctx.send({ type: v.phase === 'make' ? 'make' : 'guess', eq: L.buf }) }, v.phase === 'make' ? '이 수식으로 확정' : '추리 제출');
    const refresh = () => { bufRow.replaceWith(row(L.buf.padEnd(v.len, ' '), null)); area.querySelectorAll('.sig').length; submit.disabled = L.buf.length !== v.len; area.replaceChildren(); this.render(area, v, ctx); };
    area.append(keys, submit);
  }
  if (v.otherGuesses.length) area.append(h('div', { class: 'col', style: { gap: '4px' } }, h('div', { class: 'tiny muted center' }, `${ctx.nameOf(other)}의 신호 (내 수식에 대한 추리)`), ...v.otherGuesses.map(g => row(null, g.fb))));
  if (v.otherSecret) area.append(h('div', { class: 'card center' }, '상대 수식: ', h('b', { class: 'mono' }, v.otherSecret)));
} };
