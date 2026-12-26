// E2E QA: 실제 서버 + 여러 브라우저 컨텍스트(모바일 뷰포트)로 코드 참가 → 게임 시작 → 무작위 플레이 → 종료까지, 화면 오류 수집 + 스크린샷
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'); // 전역 설치된 playwright 사용
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { R, randActs } from './randacts.js';

const PORT = 3123, BASE = `http://localhost:${PORT}`;
const SHOTS = path.resolve('qa/screenshots');
fs.rmSync(SHOTS, { recursive: true, force: true }); fs.mkdirSync(SHOTS, { recursive: true });
const DB = path.resolve('data/e2e.db'); for (const f of [DB, DB + '-wal', DB + '-shm']) fs.rmSync(f, { force: true });
const only = process.argv[2] || null;
const report = { games: {}, errors: [], passed: 0, failed: 0 };
const mobile = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' };

const server = spawn(process.execPath, ['--no-warnings=ExperimentalWarning', 'server/index.js'], { env: { ...process.env, PORT, DB_PATH: DB }, stdio: ['ignore', 'pipe', 'pipe'] });
server.stdout.on('data', d => process.stdout.write('[server] ' + d));
server.stderr.on('data', d => { process.stderr.write('[server:err] ' + d); report.errors.push('server: ' + d.toString().trim()); });
await new Promise(r => setTimeout(r, 1200));

const browser = await chromium.launch();
const shot = (page, name) => page.screenshot({ path: path.join(SHOTS, name + '.jpg'), type: 'jpeg', quality: 82, fullPage: false });

async function newPlayer(name, pageErrors) {
  const ctx = await browser.newContext(mobile);
  const page = await ctx.newPage();
  page.on('pageerror', e => pageErrors.push(`${name}: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') pageErrors.push(`${name} console: ${m.text()}`); });
  await page.goto(BASE + '/');
  await page.getByPlaceholder('닉네임 (1~12자)').fill(name);
  await page.getByRole('button', { name: '바로 시작' }).click();
  await page.waitForSelector('.gcard');
  return { ctx, page, name };
}
const games = await (await fetch(BASE + '/api/games')).json().then(d => d.games);
let first = true;
const allErrs = [];
const pool = []; for (let i = 0; i < 3; i++) pool.push(await newPlayer(`테스터${i + 1}`, allErrs));
const backToLobby = async (p) => { await p.page.evaluate(() => window.__mr.emit('room:leave')); await p.page.goto(BASE + '/#/lobby'); await p.page.waitForSelector('.gcard'); };
for (const g of games) {
  if (only && g.id !== only) continue;
  const errs = [];
  const errStart = allErrs.length;
  const n = Math.max(g.players.min, Math.min(g.players.max, g.players.min === 2 ? 2 : 3));
  const t0 = Date.now();
  const players = pool.slice(0, n);
  try {
    for (const p of players) await backToLobby(p);
    const host = players[0].page;
    if (first) { await shot(host, '00-lobby'); }
    // 방 만들기
    await host.locator('.gcard', { hasText: g.name }).first().click();
    await host.waitForSelector('.codebox');
    const code = (await host.locator('.codebox').textContent()).trim();
    if (first) await shot(host, '01-room-waiting');
    // 코드로 참가 (2번째는 링크로 참가해 링크 흐름도 검증)
    for (let i = 1; i < n; i++) {
      const p = players[i].page;
      if (i === 1) { await p.goto(`${BASE}/?join=${code}`); }
      else { await p.locator('input.code').fill(code); await p.getByRole('button', { name: '참가', exact: true }).click(); }
      await p.waitForSelector('.codebox');
    }
    await host.waitForFunction((n) => document.querySelectorAll('.players .chip').length >= n, n);
    if (first) await shot(host, '02-room-full');
    await host.getByRole('button', { name: '게임 시작' }).click();
    for (const p of players) await p.page.waitForFunction(() => window.__mr?.view());
    await host.waitForTimeout(400);
    await shot(host, `${g.id}-1-start`);
    // 재접속 검증: 두 번째 플레이어 새로고침 후 뷰 복원
    await players[1].page.reload(); await players[1].page.waitForFunction(() => window.__mr?.view(), null, { timeout: 8000 });
    // 무작위 플레이 (실제 소켓 경유), 중간 스크린샷 1장
    let steps = 0, midShot = false, over = false;
    const ids = await host.evaluate(() => window.__mr.room().players.map(p => p.id));
    while (steps < 600) {
      steps++;
      const pl = R(players);
      const v = await pl.page.evaluate(() => window.__mr.view());
      if (!v) { await pl.page.waitForTimeout(100); continue; }
      if (v.over) { over = true; break; }
      const me = await pl.page.evaluate(() => window.__mr.user().id);
      const act = randActs[g.id](v, me, ids);
      if (act) await pl.page.evaluate((a) => window.__mr.send(a), act);
      else if (Math.random() < 0.3) await host.evaluate(() => window.__mr.emit('room:force'));
      if (!midShot && steps > 12) { midShot = true; await host.waitForTimeout(250); await shot(host, `${g.id}-2-mid`); await shot(players[1].page, `${g.id}-2-mid-guest`); }
      await pl.page.waitForTimeout(60);
      // 대기 상태가 길어지면 방장 강제 진행
      if (steps % 25 === 0) await host.evaluate(() => window.__mr.emit('room:force'));
    }
    if (!over) { // 남은 건 강제 진행으로 종료
      for (let k = 0; k < 400 && !over; k++) { await host.evaluate(() => window.__mr.emit('room:force')); await host.waitForTimeout(40); over = await host.evaluate(() => !!window.__mr.view()?.over); }
    }
    await host.waitForTimeout(300);
    await shot(host, `${g.id}-3-result`);
    const result = await host.evaluate(() => window.__mr.view()?.result);
    if (!over || !result?.ranking?.length) throw new Error('게임이 종료되지 않음');
    // 채팅 + 같은 방에서 다시
    if (await host.locator('.drawer').count()) await host.getByRole('button', { name: '닫기' }).click();
    await host.locator('.fab').click(); await host.getByPlaceholder('메시지…').fill('잘했어요!'); await host.getByRole('button', { name: '보내기' }).click();
    await players[1].page.locator('.fab').click(); await players[1].page.waitForFunction(() => document.body.innerText.includes('잘했어요!'), null, { timeout: 5000 }); await shot(players[1].page, `${g.id}-4-chat-guest`); await players[1].page.getByRole('button', { name: '닫기' }).click(); await host.getByRole('button', { name: '닫기' }).click();
    await host.getByRole('button', { name: '같은 방에서 다시' }).click(); await host.waitForSelector('.codebox');
    errs.push(...allErrs.slice(errStart));
    report.games[g.id] = { name: g.name, players: n, steps, ms: Date.now() - t0, ok: errs.length === 0, errors: errs, ranking: result.ranking.map(r => `${r.rank}. ${r.name} (${r.detail ?? r.score})`) };
    if (errs.length) report.failed++; else report.passed++;
    console.log(`${errs.length ? '✗' : '✓'} ${g.id} ${g.name} · ${n}명 · ${steps}스텝 · ${Date.now() - t0}ms`, errs.length ? errs : '');
  } catch (e) {
    report.failed++; report.games[g.id] = { name: g.name, ok: false, errors: [...errs, e.message] };
    console.log(`✗ ${g.id} ${g.name}: ${e.message}`);
    try { await shot(players[0].page, `${g.id}-ERROR`); } catch {}
  } finally { first = false; }
}
for (const p of pool) await p.ctx.close();
// 프로필/순위표 화면 캡처 + 회원가입/로그인 흐름
try {
  const ctx = await browser.newContext(mobile); const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(BASE + '/');
  await page.getByRole('button', { name: '회원가입' }).click();
  await page.getByPlaceholder('아이디 (영문 소문자·숫자 3~20자)').fill('qa_user1'); await page.getByPlaceholder('비밀번호 (6자 이상)').fill('secret123'); await page.getByPlaceholder('닉네임 (1~12자)').fill('QA회원');
  await page.getByRole('button', { name: '가입하고 시작' }).click(); await page.waitForSelector('.gcard');
  await page.goto(BASE + '/#/leaderboard'); await page.waitForSelector('.tbl, .card'); await page.waitForTimeout(400); await shot(page, '90-leaderboard');
  await page.goto(BASE + '/#/profile/1'); await page.waitForSelector('.tbl, .card'); await page.waitForTimeout(400); await shot(page, '91-profile');
  // 로그아웃 → 로그인
  await page.evaluate(() => fetch('/api/auth/logout', { method: 'POST' })); await page.evaluate(() => localStorage.removeItem('mr_token')); await page.goto(BASE + '/'); await page.reload();
  await page.getByRole('button', { name: '로그인' }).click(); await page.getByPlaceholder('아이디 (영문 소문자·숫자 3~20자)').fill('qa_user1'); await page.getByPlaceholder('비밀번호 (6자 이상)').fill('secret123'); await page.locator('form button[type=submit]').click(); await page.waitForSelector('.gcard');
  await shot(page, '92-after-login');
  report.auth = { ok: errs.length === 0, errors: errs };
  console.log(errs.length ? '✗ auth flow' : '✓ auth flow (register/leaderboard/profile/logout/login)');
  await ctx.close();
} catch (e) { report.auth = { ok: false, errors: [e.message] }; console.log('✗ auth flow', e.message); }

await browser.close(); server.kill();
fs.writeFileSync(path.join('qa', 'report.json'), JSON.stringify(report, null, 2));
console.log(`\n통과 ${report.passed} / 실패 ${report.failed} · 스크린샷 ${fs.readdirSync(SHOTS).length}장 → qa/screenshots`);
process.exit(report.failed || report.errors.length ? 1 : 0);
