import { h, status } from '../app.js';
const PAL = ['#e05b7a', '#f5b942', '#4cd27a', '#5aa2ff', '#b57bee', '#38c6b0', '#ff8c42', '#f3d35c', '#2d6cdf', '#9bd44c', '#ff6fa6', '#7dd3fc', '#c084fc', '#fb7185'];
export default { render(area, v, ctx) {
  const L = ctx.local; if (L.g !== 'ct' || L.round !== v.roundNo || L.phase !== v.phase) { L.g = 'ct'; L.round = v.roundNo; L.phase = v.phase; L.color = null; L.pending = []; L.paths = {}; L.cur = null; }
  const me = ctx.me; const other = v.order.find(id => id !== me); const N = v.size;
  const colorOf = k => PAL[v.letters.indexOf(k)];
  const redraw = () => { area.replaceChildren(); this.render(area, v, ctx); };
  area.append(h('div', { class: 'row' }, h('b', {}, `${v.roundNo}라운드`), h('span', { class: 'badge' }, `${v.scores[me]} : ${v.scores[other]}`), h('div', { class: 'grow' }), h('span', { class: 'small muted' }, v.phase === 'place' ? `${ctx.nameOf(v.turn)} 차례` : '')));
  const my = v.turn === me && v.phase === 'place';
  const proving = v.phase === 'proof' && v.prover === me;
  if (v.phase === 'place') area.append(status(my ? (L.pending.length < v.need ? `말 ${v.need}개를 놓으세요 (${L.pending.length}/${v.need}). 색을 고른 뒤 빈칸을 누르세요.` : '배치 확인 후 확정하세요.') : `${ctx.nameOf(v.turn)}이(가) 놓는 중…`, my ? '' : 'wait'));
  if (v.phase === 'proof') area.append(status(proving ? `불가능 선언을 받았습니다. 모든 색의 길을 그려 증명하세요. 말을 누르면 그 색 길을 시작하고, 이웃 칸을 차례로 누릅니다 (6칸 이상).` : `${ctx.nameOf(v.prover)}이(가) 증명하는 중…`, proving ? 'alert' : 'wait'));
  if (v.phase === 'between') area.append(status(v.roundLoser === me ? '이번 라운드를 졌습니다. 다음 라운드의 선공/후공을 고르세요.' : `${ctx.nameOf(v.roundLoser)}이(가) 선공/후공을 고르는 중…`, v.roundLoser === me ? 'alert' : 'wait'));
  if (v.proofResult && (v.phase === 'between' || v.over)) area.append(h('div', { class: 'card tight small' }, v.proofResult.ok ? '증명 성공' : `증명 실패: ${v.proofResult.reason}`));
  // 판
  const pathCells = {}; for (const [k, p] of Object.entries(L.paths)) p.forEach(([r, c], i) => pathCells[`${r},${c}`] = { k, i, last: i === p.length - 1 });
  const grid = h('div', { class: 'board', style: { gridTemplateColumns: `repeat(${N},1fr)`, maxWidth: '360px', margin: '0 auto', gap: '2px', background: 'var(--line)' } });
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const x = v.board[r][c]; const pend = L.pending.find(p => p.r === r && p.c === c); const pc = pathCells[`${r},${c}`];
    const cell = h('div', { class: 'sq', style: { background: x === 'W' ? '#3a3a3a' : pc ? colorOf(pc.k) + '55' : '#f1ebdd' }, onClick: () => {
      if (my) {
        if (pend) { L.pending = L.pending.filter(p => p !== pend); redraw(); return; }
        if (x !== null || L.pending.length >= v.need) return;
        if (!L.color) return ctx.toast('색을 먼저 고르세요.', 'error');
        if (L.pending.some(p => p.color === L.color)) return ctx.toast('서로 다른 색이어야 합니다.', 'error');
        L.pending.push({ color: L.color, r, c }); L.color = null; redraw(); return;
      }
      if (proving) {
        if (x && x !== 'W' && !L.cur) { L.cur = x; L.paths[x] = [[r, c]]; redraw(); return; }
        if (L.cur) {
          const p = L.paths[L.cur]; const last = p[p.length - 1];
          if (last[0] === r && last[1] === c) { p.pop(); if (!p.length) { delete L.paths[L.cur]; L.cur = null; } redraw(); return; }
          if (Math.abs(last[0] - r) + Math.abs(last[1] - c) !== 1) return;
          if (x === 'W') return;
          if (pc && pc.k !== L.cur) return ctx.toast('다른 길과 겹칩니다.', 'error');
          if (pc && pc.k === L.cur) return;
          if (x && x !== L.cur) return ctx.toast('다른 말을 지날 수 없습니다.', 'error');
          p.push([r, c]);
          if (x === L.cur || (v.counts[L.cur] === 1 && x === null && p.length >= v.minLen && false)) { L.cur = null; }
          redraw(); return;
        }
      }
    } });
    if (x && x !== 'W') cell.append(h('div', { class: 'piece', style: { background: colorOf(x), color: '#111', fontSize: '15px', fontWeight: 800 } }, x));
    if (pend) cell.append(h('div', { class: 'piece', style: { background: colorOf(pend.color), opacity: .6, color: '#111' } }, pend.color));
    if (pc && !x) cell.append(h('div', { style: { width: '40%', height: '40%', borderRadius: '50%', background: colorOf(pc.k) } }));
    grid.append(cell);
  }
  area.append(grid);
  if (my) {
    area.append(h('div', { class: 'row wrap', style: { justifyContent: 'center' } }, ...v.letters.split('').filter(k => v.counts[k] < 2).map(k => h('div', { class: `tile ${L.color === k ? 'sel' : ''}`, style: { background: colorOf(k), color: '#111', width: '36px', height: '36px', fontSize: '14px' }, onClick: () => { L.color = L.color === k ? null : k; redraw(); } }, k, h('sub', { class: 'tiny' }, v.counts[k])))));
    area.append(h('div', { class: 'row' }, h('button', { class: 'danger', disabled: !v.lastPlacer, onClick: () => ctx.send({ type: 'impossible' }) }, '불가능 선언'), h('div', { class: 'grow' }), h('button', { class: 'primary', disabled: L.pending.length !== v.need, onClick: () => ctx.send({ type: 'place', pieces: L.pending }) }, '놓기 확정')));
  }
  if (proving) {
    area.append(h('div', { class: 'tiny muted' }, L.cur ? `${L.cur}색 길 그리는 중 (${L.paths[L.cur].length}칸). 끝 칸을 다시 누르면 지워집니다. 짝이 없는 색은 빈칸에서 "길 끝내기".` : '말을 눌러 길을 시작하세요.'));
    area.append(h('div', { class: 'row' }, L.cur ? h('button', { onClick: () => { L.cur = null; redraw(); } }, '길 끝내기') : null, h('button', { class: 'ghost', onClick: () => { L.paths = {}; L.cur = null; redraw(); } }, '모두 지우기'), h('div', { class: 'grow' }), h('button', { class: 'danger', onClick: () => ctx.send({ type: 'giveup' }) }, '포기'), h('button', { class: 'primary', onClick: () => ctx.send({ type: 'prove', paths: L.paths }) }, '증명 제출')));
  }
  if (v.phase === 'between' && v.roundLoser === me) area.append(h('div', { class: 'row' }, h('button', { class: 'primary grow', onClick: () => ctx.send({ type: 'choose', first: true }) }, '내가 선공'), h('button', { class: 'teal grow', onClick: () => ctx.send({ type: 'choose', first: false }) }, '상대가 선공')));
} };
