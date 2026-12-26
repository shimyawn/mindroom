// 게임 엔진 공용 도우미
export const rng = {
  int: (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1)),
  pick: (arr) => arr[Math.floor(Math.random() * arr.length)],
  shuffle(arr) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; },
  chance: (p) => Math.random() < p,
};

export class GameError extends Error { constructor(msg) { super(msg); this.name = 'GameError'; } }
export const fail = (msg) => { throw new GameError(msg); };

export function log(state, text) {
  state.log = state.log || [];
  state.log.push({ t: Date.now(), text });
  if (state.log.length > 40) state.log.splice(0, state.log.length - 40);
}

// 점수 높은 순으로 순위 매기기 (동점은 같은 순위)
export function rankByScore(players, scoreOf, { asc = false } = {}) {
  const arr = players.map(p => ({ id: p.id, name: p.name, score: scoreOf(p.id) }));
  arr.sort((a, b) => asc ? a.score - b.score : b.score - a.score);
  let rank = 0, prev = null;
  arr.forEach((r, i) => { if (prev === null || r.score !== prev) { rank = i + 1; prev = r.score; } r.rank = rank; });
  return arr;
}

export function finish(state, ranking, summary) {
  state.over = true;
  state.phase = 'over';
  state.deadline = null;
  state.result = { ranking, summary };
}

export const deadlineIn = (sec) => Date.now() + sec * 1000;
export const sum = (a) => a.reduce((x, y) => x + y, 0);
export const range = (n) => Array.from({ length: n }, (_, i) => i);
export const seatOrder = (players) => players.map(p => p.id);

// 수식 평가: 토큰 배열 (숫자/연산자 문자열) → 값 또는 null (정수 결과만 유효)
export function evalTokens(tokens) {
  // tokens: 예) ['1','2','+','3','=', ...] 는 아님; 여기서는 '=' 없는 한 쪽 식
  const s = tokens.join('');
  return evalExpr(s);
}
export function evalExpr(s) {
  // 허용 문자: 0-9 + - × ÷ ^ * /
  if (!/^[0-9+\-×÷^*/]+$/.test(s)) return null;
  const str = s.replace(/×/g, '*').replace(/÷/g, '/');
  // 토큰화: 숫자(선행 0 금지, 단독 0 허용), 연산자
  const toks = str.match(/\d+|[+\-*/^]/g);
  if (!toks || toks.join('') !== str) return null;
  for (const t of toks) if (/^\d+$/.test(t) && t.length > 1 && t[0] === '0') return null;
  // 단항 마이너스 불허, 연산자 연속 불허
  if (!/^\d+$/.test(toks[0]) || !/^\d+$/.test(toks[toks.length - 1])) return null;
  for (let i = 0; i < toks.length - 1; i++) if (!/^\d+$/.test(toks[i]) && !/^\d+$/.test(toks[i + 1])) return null;
  // 셔팅야드 (^ 우선, 우결합)
  const prec = { '^': 3, '*': 2, '/': 2, '+': 1, '-': 1 };
  const out = [], ops = [];
  for (const t of toks) {
    if (/^\d+$/.test(t)) out.push(Number(t));
    else {
      while (ops.length && (prec[ops[ops.length - 1]] > prec[t] || (prec[ops[ops.length - 1]] === prec[t] && t !== '^'))) out.push(ops.pop());
      ops.push(t);
    }
  }
  while (ops.length) out.push(ops.pop());
  const st = [];
  for (const t of out) {
    if (typeof t === 'number') { st.push(t); continue; }
    const b = st.pop(), a = st.pop();
    if (a === undefined || b === undefined) return null;
    let v;
    if (t === '+') v = a + b; else if (t === '-') v = a - b; else if (t === '*') v = a * b;
    else if (t === '/') { if (b === 0 || a % b !== 0) return null; v = a / b; }
    else if (t === '^') { if (b > 12 || (a === 0 && b === 0 && false)) return null; v = Math.pow(a, b); if (!Number.isFinite(v) || Math.abs(v) > 1e9) return null; }
    st.push(v);
  }
  if (st.length !== 1) return null;
  return st[0];
}
// "좌변=우변" 형태 전체 검증
export function validEquation(s) {
  const parts = s.split('=');
  if (parts.length !== 2) return false;
  const a = evalExpr(parts[0]), b = evalExpr(parts[1]);
  return a !== null && b !== null && a === b;
}

// 나간 플레이어도 포함해 이름 찾기
export function nameOf(ctx, id) {
  const p = (ctx.allPlayers || ctx.players).find(x => x.id === id) || ctx.players.find(x => x.id === id);
  return p ? p.name : `#${id}`;
}
