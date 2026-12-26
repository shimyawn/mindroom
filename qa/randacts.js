// 게임별 무작위 행동 생성기 (엔진 테스트와 e2e가 공유) — 뷰를 보고 가능한 행동을 추측
export const R = (a) => a[Math.floor(Math.random() * a.length)];
export const randActs = {
  fork: (v) => v.phase === 'choice' ? { type: 'choose', choice: R(['A', 'B']) } : v.phase === 'mini' ? { type: 'answer', value: Math.floor(Math.random() * 8) } : { type: 'next' },
  limit13: (v) => ({ type: 'play', card: R(v.hand), stand: R([0, 1, 2]) }),
  fogmarket: () => ({ type: 'order', qty: [0, 0, 0, 0].map(() => Math.floor(Math.random() * 7) - 3) }),
  cylinder: () => R([{ type: 'pass' }, { type: 'inspect', chamber: R([0, 1, 2, 3, 4, 5]) }, { type: 'pinspect', chamber: 2 }, { type: 'rotate', steps: R([1, 2]) }, { type: 'manip', amount: R([1, 2, 3]), chamber: R([0, 3]) }]),
  gems: (v, me, ids) => ({ type: 'give', gem: R(v.hand), to: R(ids.filter(i => i !== me)) }),
  sealedbingo: (v, me) => v.phase === 'bid' ? { type: 'bid', amount: Math.floor(Math.random() * (v.credits[me] + 1)) } : { type: 'next' },
  fence: (v) => { if (v.phase === 'place') return { type: 'place', r: R([0, 1, 2, 3, 4, 5, 6]), c: R([0, 1, 2, 3, 4, 5, 6]) }; const m = v.moves?.filter(x => x.cells.length); if (!m?.length) return null; const pc = R(m); const cell = R(pc.cells.filter(c => c.walls.length)); if (!cell) return null; return { type: 'move', piece: pc.piece, r: cell.r, c: cell.c, wall: R(cell.walls) }; },
  hiddenword: (v, me) => v.phase === 'hint' ? (me === v.presenter ? { type: 'hint', text: R(['힌트', '단서', '노랑', '큰것']) } : null) : v.phase === 'guess' ? (me !== v.presenter ? { type: 'guess', text: R(['사과', '기차', v.word || '모름']) } : null) : { type: 'next' },
  eqblocks: (v, me) => v.phase === 'bid' ? { type: 'bid', n: R([1, 2, 3, 4, 5]) } : v.phase === 'solve' ? (v.isChallenger ? R([{ type: 'solve', swaps: [[0, 1], [2, 3]] }, { type: 'giveup' }]) : null) : { type: 'next' },
  limitdraw: (v, me) => v.phase === 'reveal' ? { type: 'next' } : v.turn !== me ? null : v.phase === 'bet' ? R([{ type: 'call' }, { type: 'raise', amount: R([1, 2, 3]) }, { type: 'fold' }, { type: 'call' }]) : R([{ type: 'hit' }, { type: 'stay' }]),
  bidfive: (v, me) => { const e = []; v.board.forEach((row, r) => row.forEach((x, c) => { if (!x) e.push([r, c]); })); const [r, c] = R(e); return { type: 'bid', r, c, pts: Math.floor(Math.random() * (v.points[me] + 1)) }; },
  movecard: (v, me) => v.phase === 'arrange' ? (v.needArrange ? { type: 'arrange', order: ['rat', 'monkey', 'elephant', 'giraffe', 'horse'].sort(() => Math.random() - 0.5) } : null) : v.phase === 'move' ? (v.turn === me ? (v.moves.length ? { type: 'move', ...R(v.moves) } : { type: 'pass' }) : null) : { type: 'next' },
  colorthreads: (v, me) => { if (v.phase === 'place') { if (v.turn !== me) return null; if (Math.random() < 0.15 && v.lastPlacer) return { type: 'impossible' }; const e = []; v.board.forEach((row, r) => row.forEach((x, c) => { if (x === null) e.push([r, c]); })); const cols = v.letters.split('').filter(k => v.counts[k] < 2); const pieces = []; for (let i = 0; i < v.need && e.length && cols.length; i++) { const [r, c] = e.splice(Math.floor(Math.random() * e.length), 1)[0]; const k = cols.splice(Math.floor(Math.random() * cols.length), 1)[0]; pieces.push({ color: k, r, c }); } return { type: 'place', pieces }; } if (v.phase === 'proof') return v.prover === me ? R([{ type: 'giveup' }, { type: 'prove', paths: { A: [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4], [0, 5]] } }]) : null; if (v.phase === 'between') return v.roundLoser === me ? { type: 'choose', first: Math.random() < 0.5 } : null; return null; },
  eqsignal: (v) => v.phase === 'make' ? { type: 'make', eq: R(['12×3+4=40', '10+20=030'.slice(0, 9), '2^3×4=032'.slice(0, 9), '15+25=040'.slice(0, 9)]) } : { type: 'guess', eq: R(['12×3+4=40', '9×9-1=080'.slice(0, 9), '7+8×2=023'.slice(0, 9)]) },
  coinmemory: (v, me) => v.turn !== me ? null : v.phase === 'add' ? { type: 'add', black: R([0, 1, 2]), white: R([0, 1]) } : { type: 'answer', count: Math.floor(Math.random() * 5) },
  greyjars: (v, me) => v.phase === 'arrange' ? (v.arranged.includes(me) ? null : { type: 'arrange', cubes: R([[1, 2, 3, 4, 5, 6, 7], [7, 6, 5, 4, 3, 2, 1], [1, 6, 3, 4, 5, 2, 7]]) }) : (v.turn === me ? { type: 'play', jar: R([0, 1, 2, 3, 4, 5, 6].filter(j => !v.used[me].includes(j))) } : null),
  magicsquare: (v) => ({ type: 'submit', grid: v.puzzle.map(r => r.map(x => x ?? Math.floor(Math.random() * 16) + 1)) }),
};

