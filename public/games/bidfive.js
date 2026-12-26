import { h, status } from '../app.js';
export default { render(area, v, ctx) {
  const L = ctx.local; if (L.turn !== v.turnNo) { L.turn = v.turnNo; L.cell = null; L.pts = 0; }
  const done = !!v.myBid; const N = v.n; const idx = id => v.order.indexOf(id);
  area.append(h('div', { class: 'row' }, h('b', {}, `${v.turnNo}턴`), h('span', { class: 'badge amber' }, `내 포인트 ${v.points[ctx.me]}`), h('div', { class: 'grow' }), ...ctx.players.map(p => h('span', { class: 'chip', style: { padding: '2px 8px' } }, h('i', { class: `stone ${idx(p.id) === 0 ? 'b' : 'w'}`, style: { position: 'static', display: 'inline-block', width: '12px', height: '12px', borderRadius: '50%', background: idx(p.id) === 0 ? '#111' : '#eee' } }), p.name))));
  area.append(status(done ? `(${v.myBid.r + 1},${v.myBid.c + 1})에 ${v.myBid.pts}p. 상대를 기다리는 중…` : L.cell ? `(${L.cell.r + 1},${L.cell.c + 1}) 선택됨. 걸 포인트를 정하세요.` : '돌을 놓고 싶은 자리를 고르세요.', done ? 'wait' : ''));
  const newSet = new Set((v.lastTurn?.placed || []).map(p => `${p.r},${p.c}`));
  const go = h('div', { class: 'go', style: { gridTemplateColumns: `repeat(${N},1fr)` } });
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const x = v.board[r][c];
    go.append(h('div', { class: `pt ${L.cell && L.cell.r === r && L.cell.c === c ? 'sel' : ''} ${newSet.has(`${r},${c}`) ? 'new' : ''}`, onClick: () => { if (done || x) return; L.cell = { r, c }; go.querySelectorAll('.pt').forEach((el, i) => el.classList.toggle('sel', i === r * N + c)); area.querySelector('.status').textContent = `(${r + 1},${c + 1}) 선택됨. 걸 포인트를 정하세요.`; } }, x ? h('i', { class: `stone ${idx(x) === 0 ? 'b' : 'w'}` }) : null));
  }
  area.append(go);
  if (!done) {
    const slider = h('input', { type: 'range', min: 0, max: v.points[ctx.me], value: 0, style: { padding: 0, minHeight: '32px' }, onInput: e => { L.pts = Number(e.target.value); lbl.textContent = `${L.pts}p`; } });
    const lbl = h('b', { class: 'mono', style: { minWidth: '44px' } }, '0p');
    area.append(h('div', { class: 'row' }, slider, lbl, h('button', { class: 'primary', onClick: () => { if (!L.cell) return ctx.toast('자리를 먼저 고르세요.', 'error'); ctx.send({ type: 'bid', r: L.cell.r, c: L.cell.c, pts: L.pts }); } }, '확정')));
  }
  if (v.lastTurn) area.append(h('div', { class: 'tiny muted' }, `지난 턴: ` + ctx.players.map(p => `${p.name} (${v.lastTurn.bids[p.id].r + 1},${v.lastTurn.bids[p.id].c + 1}) ${v.lastTurn.bids[p.id].pts}p`).join(' · ')));
} };
