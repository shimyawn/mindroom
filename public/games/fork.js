import { h, scoreboard, status } from '../app.js';
export default { render(area, v, ctx) {
  area.append(h('div', { class: 'row' }, h('b', {}, `라운드 ${v.round} / ${v.total}`), h('span', { class: 'badge' }, v.kind === 'mini' ? '미니 라운드' : '선택 라운드'), h('div', { class: 'grow' }), h('span', { class: 'muted small' }, `제출 ${v.submitted.length}/${ctx.players.length}`)));
  if (v.phase === 'choice') {
    area.append(status(v.mine ? '선택 완료. 다른 사람들을 기다리는 중…' : '둘 중 하나를 고르세요. 규칙은 모두 고른 뒤 공개됩니다.', v.mine ? 'wait' : ''));
    area.append(h('div', { class: 'opts' }, ...['A', 'B'].map((k, i) => h('div', { class: `opt ${v.mine === k ? 'sel' : ''}`, onClick: () => !v.mine && ctx.send({ type: 'choose', choice: k }) }, h('div', { class: 'muted small' }, k), v.labels[i]))));
  } else if (v.phase === 'mini') {
    const g = v.puzzle;
    let val = '';
    area.append(status(v.mine ? `답 제출: ${v.mine.value}. 기다리는 중…` : `합이 ${g.target}인 직사각형(정사각형 포함)은 몇 개?`, v.mine ? 'wait' : 'alert'));
    area.append(h('div', { class: 'grid', style: { gridTemplateColumns: 'repeat(4,1fr)', maxWidth: '280px', margin: '0 auto' } }, ...g.grid.flat().map(n => h('div', { class: 'cell dis', style: { fontSize: '22px' } }, n))));
    if (!v.mine) area.append(h('form', { class: 'row', onSubmit: e => { e.preventDefault(); if (val !== '') ctx.send({ type: 'answer', value: Number(val) }); } }, h('input', { type: 'number', inputmode: 'numeric', placeholder: '개수', min: 0, onInput: e => val = e.target.value }), h('button', { class: 'primary', type: 'submit' }, '제출')));
  } else if (v.phase === 'reveal' && v.reveal) {
    const r = v.reveal;
    if (r.kind === 'choice') {
      area.append(h('div', { class: 'card' }, h('div', { class: 'muted small' }, '공개된 규칙'), h('b', {}, r.ruleText), h('div', { class: 'row', style: { marginTop: '8px' } }, h('span', { class: 'badge' }, `${v.labels[0]} ${r.a}명`), h('span', { class: 'badge' }, `${v.labels[1]} ${r.b}명`))));
      area.append(h('div', { class: 'scoreboard' }, ...ctx.players.map(p => h('div', { class: `score ${ctx.isMe(p.id) ? 'me' : ''}` }, h('span', {}, p.name, h('span', { class: 'muted small' }, ` · ${r.picks[p.id] === 'A' ? v.labels[0] : v.labels[1]}`)), h('b', { class: r.gains[p.id] > 0 ? 'kind-final' : r.gains[p.id] < 0 ? 'kind-prison' : '' }, (r.gains[p.id] > 0 ? '+' : '') + r.gains[p.id])))));
    } else {
      area.append(h('div', { class: 'card' }, h('div', { class: 'muted small' }, '정답'), h('b', { style: { fontSize: '26px' } }, `${r.answer}개`)));
      area.append(h('div', { class: 'scoreboard' }, ...ctx.players.map(p => h('div', { class: `score ${ctx.isMe(p.id) ? 'me' : ''}` }, h('span', {}, p.name, h('span', { class: 'muted small' }, ` · 답 ${r.answers[p.id] ?? '—'}`)), h('b', {}, `+${r.gains[p.id]}`)))));
    }
    area.append(h('button', { class: 'block', onClick: () => ctx.send({ type: 'next' }) }, '다음 라운드 →'));
  }
  area.append(h('h3', { style: { marginTop: '6px' } }, '누적 승점'), scoreboard(ctx, v.scores));
} };
