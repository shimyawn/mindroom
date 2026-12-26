import { h, status } from '../app.js';
export default { render(area, v, ctx) {
  const L = ctx.local; if (L.g !== 'fence') { L.g = 'fence'; L.piece = null; L.dest = null; }
  const my = v.turn === ctx.me; const N = v.n;
  const idx = id => v.order.indexOf(id);
  area.append(status(v.phase === 'place' ? (my ? '내 말을 놓을 빈칸을 고르세요.' : `${ctx.nameOf(v.turn)}이(가) 말을 놓는 중…`) : my ? (L.piece === null ? '움직일 내 말을 고르세요 (0~2칸).' : L.dest === null ? '도착할 칸을 고르세요.' : '세울 담장(노란 막대)을 고르세요.') : `${ctx.nameOf(v.turn)} 차례…`, my ? '' : 'wait'));
  const board = h('div', { class: 'fence', style: { gridTemplateColumns: `repeat(${N},1fr)` } });
  const myMoves = v.moves || [];
  const reach = L.piece !== null ? (myMoves.find(m => m.piece === L.piece)?.cells || []) : [];
  const destCell = L.dest ? reach.find(c => c.r === L.dest.r && c.c === L.dest.c) : null;
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const owner = Object.entries(v.pieces).find(([, ps]) => ps.some(p => p.r === r && p.c === c));
    const pi = owner ? v.pieces[owner[0]].findIndex(p => p.r === r && p.c === c) : -1;
    const isHint = reach.some(x => x.r === r && x.c === c) && L.dest === null;
    const regionCls = v.scores ? '' : '';
    const cell = h('div', { class: `fc ${isHint ? 'hint' : ''} ${regionCls}`, onClick: () => {
      if (!my) return;
      if (v.phase === 'place') { if (!owner) ctx.send({ type: 'place', r, c }); return; }
      if (L.dest !== null) { L.piece = null; L.dest = null; rerender(); return; }
      if (owner && Number(owner[0]) === ctx.me && L.piece === null) { L.piece = pi; rerender(); return; }
      if (L.piece !== null && reach.some(x => x.r === r && x.c === c)) { L.dest = { r, c }; rerender(); return; }
      L.piece = null; rerender();
    } });
    if (owner) cell.append(h('div', { class: `piece p${idx(Number(owner[0]))} ${Number(owner[0]) === ctx.me && L.piece === pi && L.dest === null ? 'sel' : ''}` }, ''));
    if (v.walls.includes(`h:${r}:${c}`)) cell.append(h('i', { class: 'wall h' }));
    if (v.walls.includes(`v:${r}:${c}`)) cell.append(h('i', { class: 'wall v' }));
    if (destCell && r === destCell.r && c === destCell.c) {
      cell.append(h('div', { class: `piece p${idx(ctx.me)}`, style: { opacity: .6 } }));
      for (const w of destCell.walls) {
        const [t, wr, wc] = w.split(':').map((x, i) => i ? Number(x) : x);
        let cls = t === 'h' ? (wr === r ? 'wopt h' : 'wopt h hT') : (wc === c ? 'wopt v' : 'wopt v vL');
        cell.append(h('i', { class: cls, onClick: (e) => { e.stopPropagation(); ctx.send({ type: 'move', piece: L.piece, r, c, wall: w }); L.piece = null; L.dest = null; } }));
      }
    }
    board.append(cell);
  }
  const rerender = () => { const parent = area; parent.replaceChildren(); this.render(parent, v, ctx); };
  area.append(board);
  if (my && v.phase === 'move' && L.piece !== null) area.append(h('button', { class: 'sm ghost', onClick: () => { L.piece = null; L.dest = null; rerender(); } }, '선택 취소'));
  area.append(h('div', { class: 'players' }, ...ctx.players.map(p => h('span', { class: `chip ${ctx.isMe(p.id) ? 'me' : ''} ${v.turn === p.id ? 'turn' : ''}` }, h('i', { class: `piece p${idx(p.id)}`, style: { width: '14px', height: '14px' } }), p.name, v.scores ? h('b', { class: 'mono' }, ` ${v.scores[p.id].total}칸`) : null))));
} };
