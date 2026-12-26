import { h, status } from '../app.js';
export default { render(area, v, ctx) {
  const L = ctx.local; if (L.g !== 'ms') { L.g = 'ms'; L.grid = v.puzzle.map(r => r.map(x => x)); L.sel = null; }
  const N = v.n;
  const used = new Set(L.grid.flat().filter(Boolean));
  const redraw = () => { area.replaceChildren(); this.render(area, v, ctx); };
  area.append(status(v.mySolved ? '완성! 다른 사람들을 기다리는 중…' : `모든 가로·세로·대각선 합이 ${v.magic}이 되게 1~16을 채우세요. (완성 ${v.solved.length}/${ctx.players.length})`, v.mySolved ? 'wait' : ''));
  const sums = { r: L.grid.map(r => r.reduce((a, b) => a + (b || 0), 0)), c: Array.from({ length: N }, (_, c) => L.grid.reduce((a, r) => a + (r[c] || 0), 0)) };
  const grid = h('div', { class: 'grid', style: { gridTemplateColumns: `repeat(${N + 1},1fr)`, maxWidth: '320px', margin: '0 auto' } });
  for (let r = 0; r < N; r++) { for (let c = 0; c < N; c++) { const fixed = v.puzzle[r][c] !== null; grid.append(h('div', { class: `cell ${fixed ? 'dis' : ''} ${L.sel && L.sel.r === r && L.sel.c === c ? 'sel' : ''}`, style: { fontSize: '20px', background: fixed ? 'var(--card2)' : 'var(--bg2)' }, onClick: () => { if (fixed || v.mySolved) return; L.sel = { r, c }; redraw(); } }, L.grid[r][c] ?? '')); } grid.append(h('div', { class: `cell dis tiny ${sums.r[r] === v.magic ? 'kind-final' : 'muted'}`, style: { background: 'transparent', border: 0 } }, sums.r[r])); }
  for (let c = 0; c < N; c++) grid.append(h('div', { class: `cell dis tiny ${sums.c[c] === v.magic ? 'kind-final' : 'muted'}`, style: { background: 'transparent', border: 0 } }, sums.c[c]));
  area.append(grid);
  if (!v.mySolved) {
    area.append(h('div', { class: 'keys', style: { gridTemplateColumns: 'repeat(8,1fr)' } }, ...Array.from({ length: 16 }, (_, i) => i + 1).map(n => h('button', { disabled: used.has(n) && !(L.sel && L.grid[L.sel.r][L.sel.c] === n), class: 'sm', onClick: () => { if (!L.sel) return ctx.toast('칸을 먼저 고르세요.', 'error'); L.grid[L.sel.r][L.sel.c] = n; L.sel = null; redraw(); } }, n)), h('button', { class: 'sm danger', onClick: () => { if (L.sel && v.puzzle[L.sel.r][L.sel.c] === null) { L.grid[L.sel.r][L.sel.c] = null; redraw(); } } }, '지우기')));
    const pen = Math.max(0, Math.ceil((v.penaltyUntil - Date.now()) / 1000));
    area.append(h('button', { class: 'primary block', disabled: pen > 0 || L.grid.flat().some(x => !x), onClick: () => ctx.send({ type: 'submit', grid: L.grid }) }, pen > 0 ? `오답 — ${pen}초 뒤 다시 제출` : '제출'));
  }
  area.append(h('div', { class: 'players' }, ...ctx.players.map(p => h('span', { class: `chip ${ctx.isMe(p.id) ? 'me' : ''} ${v.solved.includes(p.id) ? 'turn' : ''}` }, p.name, v.solved.includes(p.id) ? ' ✓' : h('span', { class: 'tiny muted' }, ` 시도 ${v.attempts[p.id]}`)))));
  if (v.solution) area.append(h('div', { class: 'grid', style: { gridTemplateColumns: `repeat(${N},1fr)`, maxWidth: '200px', margin: '0 auto' } }, ...v.solution.flat().map(n => h('div', { class: 'cell dis tiny' }, n))));
} };
