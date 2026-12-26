import { h, scoreboard, status } from '../app.js';
export default { render(area, v, ctx) {
  const L = ctx.local; if (L.turn !== v.turnNo || L.stage !== v.stage) { L.turn = v.turnNo; L.stage = v.stage; L.text = ''; }
  const presenter = v.presenter === ctx.me;
  area.append(h('div', { class: 'row' }, h('b', {}, `${v.turnNo} / ${v.totalTurns}턴`), h('span', { class: `badge ${v.cycle === 2 ? 'amber' : ''}` }, v.cycle === 2 ? '2바퀴째 · 점수 2배' : '1바퀴째'), h('div', { class: 'grow' }), h('span', { class: 'small' }, '출제자: ', h('b', {}, ctx.nameOf(v.presenter)))));
  if (presenter && v.word) area.append(h('div', { class: 'card center', style: { borderColor: 'var(--amber)' } }, h('div', { class: 'muted small' }, '내 비밀 단어'), h('div', { style: { fontSize: '30px', fontWeight: 800 } }, v.word)));
  area.append(h('div', { class: 'card tight' }, h('div', { class: 'muted small' }, '힌트'), v.hints.length ? h('div', { class: 'row wrap' }, ...v.hints.map((x, i) => h('span', { class: 'badge teal' }, `${i + 1}. ${x}`))) : h('div', { class: 'muted small' }, '아직 없음')));
  if (v.phase === 'hint') {
    if (presenter) area.append(status(`${v.stage + 1}번째 힌트를 내세요 (한 단어). 맞히면 상대가 ${(v.stage + 1) * (v.cycle === 2 ? 2 : 1)}점, 3번째까지 아무도 못 맞히면 내가 ${3 * (v.cycle === 2 ? 2 : 1)}점.`), h('form', { class: 'row', onSubmit: e => { e.preventDefault(); if (L.text.trim()) ctx.send({ type: 'hint', text: L.text.trim() }); } }, h('input', { placeholder: '힌트 한 단어', maxlength: 12, onInput: e => L.text = e.target.value }), h('button', { class: 'primary', type: 'submit' }, '내기')));
    else area.append(status(`${ctx.nameOf(v.presenter)}이(가) ${v.stage + 1}번째 힌트를 고르는 중…`, 'wait'));
  } else if (v.phase === 'guess') {
    if (presenter) area.append(status(`다른 사람들이 추리하는 중… (${v.submitted.length}명 제출)`, 'wait'));
    else if (v.solved.includes(ctx.me)) area.append(status('이미 맞혔습니다! 다른 사람들을 기다리는 중…', 'wait'));
    else if (v.myGuess !== undefined) area.append(status(`"${v.myGuess}" 제출. 결과를 기다리는 중…`, 'wait'));
    else area.append(status(`지금 맞히면 ${v.stage * (v.cycle === 2 ? 2 : 1)}점. 정답을 적으세요.`, 'alert'), h('form', { class: 'row', onSubmit: e => { e.preventDefault(); ctx.send({ type: 'guess', text: L.text.trim() || '-' }); } }, h('input', { placeholder: '정답 추리', maxlength: 20, onInput: e => L.text = e.target.value }), h('button', { class: 'primary', type: 'submit' }, '제출')));
  } else if (v.phase === 'reveal' && v.lastReveal) {
    const r = v.lastReveal;
    area.append(h('div', { class: 'card center' }, h('div', { class: 'muted small' }, '정답'), h('div', { style: { fontSize: '30px', fontWeight: 800 } }, r.word), h('div', { class: 'small' }, r.solved.length ? `맞힌 사람: ${r.solved.map(ctx.nameOf).join(', ')}` : '아무도 못 맞힘 → 출제자 득점')));
    area.append(h('button', { class: 'block', onClick: () => ctx.send({ type: 'next' }) }, '다음 출제자 →'));
  }
  area.append(h('h3', {}, '점수'), scoreboard(ctx, v.scores, { turn: v.presenter }));
} };
