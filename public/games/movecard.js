import { h, status } from '../app.js';
const KEYS = ['rat', 'monkey', 'elephant', 'giraffe', 'horse'];
export default { render(area, v, ctx) {
  const L = ctx.local; if (L.g !== 'mc' || L.round !== v.roundNo || L.phase !== v.phase) { L.g = 'mc'; L.round = v.roundNo; L.phase = v.phase; L.order = []; L.piece = null; }
  const me = ctx.me; const other = v.order.find(id => id !== me); const idx = id => v.order.indexOf(id);
  const redraw = () => { area.replaceChildren(); this.render(area, v, ctx); };
  area.append(h('div', { class: 'row' }, h('b', {}, `${v.roundNo}라운드`), h('span', { class: 'badge' }, `${v.wins[me]} : ${v.wins[other]}`), h('div', { class: 'grow' }), h('span', { class: 'small muted' }, `선공 ${ctx.nameOf(v.firstOf)}`)));
  if (v.phase === 'arrange') {
    if (v.needArrange) {
      area.append(status('카드 5장의 순서를 몰래 정하세요. 누르는 순서대로 배치됩니다.', 'alert'));
      area.append(h('div', { class: 'row wrap', style: { justifyContent: 'center' } }, ...KEYS.map(k => { const pos = L.order.indexOf(k); return h('div', { class: `pcard ${pos >= 0 ? 'sel' : ''}`, style: { width: '64px', height: '84px', fontSize: '13px', flexDirection: 'column' }, onClick: () => { if (pos >= 0) L.order.splice(pos, 1); else L.order.push(k); redraw(); } }, h('div', {}, v.cards[k].name), pos >= 0 ? h('b', {}, pos + 1) : null); })));
      area.append(h('ul', { class: 'rules', style: { fontSize: '12px' } }, ...KEYS.map(k => h('li', {}, `${v.cards[k].name}: ${v.cards[k].desc}`))));
      area.append(h('button', { class: 'primary block', disabled: L.order.length !== 5, onClick: () => ctx.send({ type: 'arrange', order: L.order }) }, '배치 확정'));
    } else area.append(status(`${v.waitingFor.map(ctx.nameOf).join(', ')}이(가) 카드를 배치하는 중…`, 'wait'));
  }
  if (v.phase === 'between') area.append(h('div', { class: 'card center' }, h('b', {}, `${ctx.nameOf(v.roundWinner)} 라운드 승리`), h('div', { class: 'muted small' }, '잠시 후 다음 라운드')), h('button', { class: 'block', onClick: () => ctx.send({ type: 'next' }) }, '다음 라운드 →'));
  const my = v.phase === 'move' && v.turn === me;
  if (v.phase === 'move') area.append(status(my ? (v.moves.length ? `내 차례 · 공개 카드: ${v.cards[v.open[me]].name} (${v.cards[v.open[me]].desc})` : '움직일 수 있는 말이 없습니다. 패스하세요.') : `${ctx.nameOf(v.turn)} 차례… (상대 카드: ${v.open[other] ? v.cards[v.open[other]].name : '-'})`, my ? '' : 'wait'));
  // 판: 내 쪽이 아래로 오도록 뒤집기
  const flip = idx(me) === 0;
  const board = h('div', { class: 'board', style: { gridTemplateColumns: `repeat(${v.cols},1fr)`, maxWidth: '320px', margin: '0 auto', gap: '2px' } });
  const sel = L.piece !== null ? v.pieces[me][L.piece] : null;
  const targets = sel ? v.moves.filter(m => m.piece === L.piece) : [];
  for (let rr = 0; rr < v.rows; rr++) for (let cc = 0; cc < v.cols; cc++) {
    const r = flip ? v.rows - 1 - rr : rr, c = flip ? v.cols - 1 - cc : cc;
    const found = Object.entries(v.pieces).map(([pid, ps]) => [Number(pid), ps.findIndex(p => p.alive && p.r === r && p.c === c)]).find(([, i]) => i >= 0);
    const isGoal = Object.values(v.goal).some(g => g.r === r && g.c === c);
    const hint = targets.some(t => t.r === r && t.c === c);
    const cell = h('div', { class: `sq ${(r + c) % 2 ? 'dark' : ''} ${hint ? 'hint' : ''} ${isGoal ? 'goal' : ''}`, onClick: () => {
      if (!my) return;
      if (hint) { ctx.send({ type: 'move', piece: L.piece, r, c }); L.piece = null; return; }
      if (found && found[0] === me) { L.piece = L.piece === found[1] ? null : found[1]; redraw(); return; }
      L.piece = null; redraw();
    } });
    if (found) { const p = v.pieces[found[0]][found[1]]; cell.append(h('div', { class: `piece p${idx(found[0])} ${p.big ? 'big' : ''} ${found[0] === me && L.piece === found[1] ? 'sel' : ''}` }, p.big ? '王' : '')); }
    board.append(cell);
  }
  area.append(board);
  if (my && !v.moves.length) area.append(h('button', { class: 'block', onClick: () => ctx.send({ type: 'pass' }) }, '패스'));
  area.append(h('div', { class: 'row', style: { justifyContent: 'space-between' } },
    h('div', { class: 'small' }, h('div', { class: 'muted tiny' }, '내 다음 카드'), h('div', { class: 'row' }, ...(v.myQueue.length ? v.myQueue.map(k => h('span', { class: 'badge' }, v.cards[k].name)) : [h('span', { class: 'muted tiny' }, '없음')]))),
    h('div', { class: 'small', style: { textAlign: 'right' } }, h('div', { class: 'muted tiny' }, '상대 남은 카드'), h('b', {}, v.remaining[other] ?? 0))));
  if (v.lastMove) area.append(h('div', { class: 'tiny muted' }, `마지막 수: ${ctx.nameOf(v.lastMove.pid)} ${v.cards[v.lastMove.card].name}${v.lastMove.captured ? ' · 포획!' : ''}`));
} };
