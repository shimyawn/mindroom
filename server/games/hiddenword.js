// 비밀 단어: 출제자가 비밀 단어에 대한 한 단어 힌트를 최대 3번 준다. 늦게 맞힐수록 점수가 크고, 아무도 못 맞히면 출제자 득점.
import { rng, fail, log, rankByScore, finish, deadlineIn, nameOf } from './_util.js';
const HINT_SEC = 45, GUESS_SEC = 30;
const WORDS = ['사과', '기차', '우산', '피아노', '거울', '달력', '바다', '사막', '연필', '시계', '나침반', '촛불', '망원경', '구름', '지도', '열쇠', '그네', '등대', '화분', '모래시계',
  '도서관', '병원', '공항', '시장', '박물관', '놀이터', '극장', '우체국', '목욕탕', '동물원', '소방서', '은행', '학교', '편의점', '정류장',
  '의사', '요리사', '탐정', '농부', '어부', '화가', '마법사', '해적', '기자', '선생님', '소방관', '우주인', '건축가', '가수', '판사',
  '김치', '떡볶이', '라면', '초콜릿', '커피', '수박', '바나나', '치즈', '꿀', '팝콘', '만두', '피자', '아이스크림', '빵', '계란',
  '고양이', '펭귄', '코끼리', '거북이', '독수리', '문어', '늑대', '다람쥐', '개미', '공룡', '고래', '여우', '부엉이', '카멜레온', '나비',
  '축구', '바둑', '요가', '낚시', '등산', '수영', '마라톤', '체스', '볼링', '서핑', '스키', '양궁', '태권도', '줄넘기', '볼펜',
  '겨울', '무지개', '천둥', '안개', '화산', '빙하', '폭포', '은하수', '일식', '지진', '장마', '노을', '눈사람', '태풍', '별똥별',
  '비밀', '약속', '추억', '용기', '행운', '질투', '휴가', '졸업', '생일', '우정', '꿈', '거짓말', '습관', '소문', '그림자',
  '자전거', '헬리콥터', '잠수함', '로켓', '유람선', '엘리베이터', '스케이트', '마차', '지하철', '열기구', '트럭', '썰매', '카누', '소방차', '구급차',
  '드라큘라', '로봇', '유령', '인어', '산타', '도깨비', '외계인', '좀비', '공주', '왕', '천사', '거인', '요정', '닌자', '광대'];
const norm = (s) => String(s || '').replace(/\s+/g, '').trim().toLowerCase();

function startTurn(state, ctx) {
  const ids = ctx.players.map(p => p.id).filter(id => !state.left[id]);
  state.turnNo++;
  const cycleLen = ids.length;
  state.cycle = Math.ceil(state.turnNo / cycleLen);
  if (state.cycle > 2) {
    const ranking = rankByScore(ctx.players, id => state.scores[id]);
    finish(state, ranking, `${ranking[0].name} ${ranking[0].score}점`);
    return;
  }
  state.presenter = ids[(state.turnNo - 1) % cycleLen];
  state.word = state.deck.pop();
  state.hints = []; state.guesses = {}; state.solved = []; state.stage = 0;
  state.phase = 'hint'; state.deadline = deadlineIn(HINT_SEC); state.lastReveal = null;
}
function resolveGuesses(state, ctx) {
  const mult = state.cycle === 2 ? 2 : 1;
  const stage = state.stage;
  const newly = [];
  for (const [idStr, g] of Object.entries(state.guesses)) {
    const id = Number(idStr);
    if (state.solved.includes(id)) continue;
    if (norm(g) === norm(state.word)) { state.solved.push(id); state.scores[id] += stage * mult; newly.push(id); }
  }
  const guessers = ctx.players.filter(p => p.id !== state.presenter && !state.left[p.id]).map(p => p.id);
  const allSolved = guessers.every(id => state.solved.includes(id));
  const names = newly.map(id => nameOf(ctx, id));
  if (newly.length) log(state, `${stage}번째 힌트에서 ${names.join(', ')} 정답! (+${stage * mult})`);
  if (state.stage >= 3 || allSolved) {
    if (state.solved.length === 0) { state.scores[state.presenter] += 3 * mult; log(state, `아무도 못 맞혀 출제자 +${3 * mult}`); }
    state.lastReveal = { word: state.word, presenter: state.presenter, solved: state.solved.slice(), hints: state.hints.slice() };
    state.phase = 'reveal'; state.deadline = deadlineIn(7);
  } else { state.phase = 'hint'; state.deadline = deadlineIn(HINT_SEC); state.guesses = {}; }
}
export default {
  id: 'hiddenword', name: '비밀 단어', icon: '🗝️', kind: 'main',
  tagline: '너무 쉬우면 손해, 너무 어려우면 아무도 못 맞힌다.',
  origin: '5일차 메인매치 형식(히든 워드)에서 영감을 받은 오리지널 게임',
  players: { min: 3, max: 8 },
  rules: [
    '돌아가며 출제자가 됩니다. 출제자는 비밀 단어를 받고 한 단어짜리 힌트를 최대 3번 냅니다(힌트에 정답을 그대로 쓸 수 없음).',
    '힌트가 나올 때마다 나머지 플레이어는 정답을 하나씩 제출합니다. 1번째 힌트에서 맞히면 1점, 2번째 2점, 3번째 3점.',
    '3번째 힌트까지 아무도 못 맞히면 출제자가 3점을 얻습니다. 즉 출제자는 "맞힐 듯 말 듯"하게 힌트를 내야 유리합니다.',
    '모두가 한 번씩 출제한 뒤 2번째 바퀴가 돌며, 2번째 바퀴는 모든 점수가 2배입니다.',
    '총점이 높은 순서로 순위가 정해집니다.',
  ],
  setup(ctx) {
    const state = { phase: 'hint', turnNo: 0, cycle: 1, deck: rng.shuffle(WORDS), presenter: null, word: null, hints: [], guesses: {}, solved: [], stage: 0, scores: Object.fromEntries(ctx.players.map(p => [p.id, 0])), left: {}, lastReveal: null };
    startTurn(state, ctx);
    return state;
  },
  action(state, pid, act, ctx) {
    if (state.phase === 'hint') {
      if (pid !== state.presenter) fail('출제자가 힌트를 내는 중입니다.');
      if (act.type !== 'hint') fail('힌트를 내세요.');
      const h = String(act.text || '').trim();
      if (!h || h.length > 12 || /\s/.test(h)) fail('힌트는 띄어쓰기 없는 한 단어(12자 이내)입니다.');
      if (norm(h).includes(norm(state.word)) || norm(state.word).includes(norm(h)) && norm(h).length >= 2) fail('정답이 드러나는 힌트는 낼 수 없습니다.');
      state.hints.push(h); state.stage++;
      state.phase = 'guess'; state.guesses = {}; state.deadline = deadlineIn(GUESS_SEC);
      log(state, `${state.stage}번째 힌트: ${h}`);
      return;
    }
    if (state.phase === 'guess') {
      if (pid === state.presenter) fail('출제자는 기다립니다.');
      if (act.type !== 'guess') fail('정답을 제출하세요.');
      if (state.solved.includes(pid)) fail('이미 맞혔습니다.');
      state.guesses[pid] = String(act.text || '').trim().slice(0, 20);
      const pending = ctx.players.filter(p => p.id !== state.presenter && !state.left[p.id] && !state.solved.includes(p.id));
      if (pending.every(p => state.guesses[p.id] !== undefined)) resolveGuesses(state, ctx);
      return;
    }
    if (state.phase === 'reveal' && act.type === 'next') { startTurn(state, ctx); return; }
    fail('지금은 할 수 없는 행동입니다.');
  },
  timeout(state, ctx) {
    if (state.phase === 'hint') { // 출제자 시간 초과: 힌트 없이 넘어감
      state.hints.push('(힌트 없음)'); state.stage++; state.phase = 'guess'; state.guesses = {}; state.deadline = deadlineIn(GUESS_SEC); return;
    }
    if (state.phase === 'guess') { resolveGuesses(state, ctx); return; }
    if (state.phase === 'reveal') startTurn(state, ctx);
  },
  leave(state, pid, ctx) { state.left[pid] = true; if (state.presenter === pid) { state.lastReveal = { word: state.word, presenter: pid, solved: [], hints: state.hints }; state.phase = 'reveal'; state.deadline = deadlineIn(3); } },
  view(state, pid, ctx) {
    return {
      game: 'hiddenword', phase: state.phase, cycle: state.cycle, turnNo: state.turnNo, presenter: state.presenter, stage: state.stage,
      hints: state.hints, scores: state.scores, word: pid === state.presenter || state.over ? state.word : null,
      myGuess: state.guesses[pid], submitted: Object.keys(state.guesses).map(Number), solved: state.solved, lastReveal: state.lastReveal,
      totalTurns: ctx.players.length * 2,
    };
  },
};
