import { h, scoreboard, status } from '../app.js';
export default { render(area, v, ctx) {
  const L = ctx.local; if (L.round !== v.round || L.phase !== v.phase) { L.round = v.round; L.phase = v.phase; L.arr = v.puzzle.slice(); L.swaps = []; L.sel = null; L.bid = 2; }
  area.append(h('div', { class: 'row' }, h('b', {}, `라운드 ${v.round}`), h('span', { class: 'badge' }, `${v.target}점 선취`), h('div', { class: 'grow' })));
  const tiles = (arr, clickable) => h('div', { class: 'row wrap', style: { justifyContent: 'center' } }, ...arr.map((t, i) => h('div', { class: `tile ${/[+\-×÷]/.test(t) ? 'op' : t === '=' ? 'eq' : ''} ${clickable && L.sel === i ? 'sel' : ''}`, onClick: clickable ? () => { if (L.sel === null) L.sel = i; else { if (L.sel !== i) { L.swaps.push([L.sel, i]); [L.arr[L.sel], L.arr[i]] = [L.arr[i], L.arr[L.sel]]; } L.sel = null; } redraw(); } : null }, t)));
  const redraw = () => { area.replaceChildren(); this.render(area, v, ctx); };
  if (v.phase === 'bid') {
    area.append(h('div', { class: 'card center' }, h('div', { class: 'muted small' }, '섞인 식'), tiles(v.puzzle, false)));
    const cur = Object.entries(v.bids); const minBid = cur.length ? Math.min(...cur.map(([, n]) => n)) : null;
    area.append(status(minBid === null ? '몇 번 바꾸면 등식이 될까요? 횟수를 제시하세요.' : `현재 최저 제시 ${minBid}회 (${ctx.nameOf(Number(cur.find(([, n]) => n === minBid)[0]))}). 더 낮게 부를 수 있습니다.`, 'alert'));
    const max = minBid === null ? 9 : minBid - 1;
    if (max >= 1) area.append(h('div', { class: 'row', style: { justifyContent: 'center' } }, h('select', { onChange: e => L.bid = Number(e.target.value) }, ...Array.from({ length: max }, (_, i) => i + 1).map(n => h('option', { value: n, selected: n === Math.min(L.bid, max) }, `${n}회`))), h('button', { class: 'primary', onClick: () => ctx.send({ type: 'bid', n: Math.min(L.bid, max) }) }, '제시')));
    if (cur.length) area.append(h('div', { class: 'row wrap' }, ...cur.map(([id, n]) => h('span', { class: 'badge' }, `${ctx.nameOf(Number(id))} ${n}회${Number(id) === v.firstBidder ? ' (최초)' : ''}`))));
  } else if (v.phase === 'solve') {
    if (v.isChallenger) {
      area.append(status(`내가 도전! ${v.bid}회 이하로 바꿔 올바른 등식을 만드세요. 블록 두 개를 차례로 누르면 자리가 바뀝니다. (사용 ${L.swaps.length}/${v.bid})`, 'alert'));
      area.append(h('div', { class: 'card center' }, tiles(L.arr, true)));
      area.append(h('div', { class: 'row' }, h('button', { class: 'ghost', onClick: () => { L.arr = v.puzzle.slice(); L.swaps = []; L.sel = null; redraw(); } }, '처음으로'), h('div', { class: 'grow' }), h('button', { class: 'danger', onClick: () => ctx.send({ type: 'giveup' }) }, '포기'), h('button', { class: 'primary', onClick: () => ctx.send({ type: 'solve', swaps: L.swaps }) }, '제출')));
    } else { area.append(status(`${ctx.nameOf(v.challenger)}이(가) ${v.bid}회 안에 도전하는 중…`, 'wait')); area.append(h('div', { class: 'card center' }, tiles(v.puzzle, false))); }
  } else if (v.phase === 'reveal' && v.lastResult) {
    const r = v.lastResult;
    area.append(h('div', { class: 'card center' }, r.none ? h('div', {}, '아무도 제시하지 않음') : h('div', {}, h('b', {}, ctx.nameOf(r.challenger)), r.success ? ` 성공! +${r.weight}` : ` 실패 −${r.weight}`), r.result ? tiles(r.result, false) : null, h('div', { class: 'muted small', style: { marginTop: '6px' } }, '정답 예시: ' + r.solution.join(''))));
    area.append(h('button', { class: 'block', onClick: () => ctx.send({ type: 'next' }) }, '다음 →'));
  }
  area.append(h('h3', {}, '점수'), scoreboard(ctx, v.scores));
} };
