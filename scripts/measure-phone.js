// 화면을 실제 크롬으로 열어 가로 넘침, 글자 대비, 누르는 곳의 크기, 확인표 숫자의 위아래 반쪽이 맞물리는지를 잰다. 받아 쓰는 패키지는 없다.
//   CHROME=/크롬/경로 npm run measure:phone -- https://주소 [화면을 담을 폴더]
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const base = (process.argv[2] ?? 'http://127.0.0.1:3000').replace(/\/$/, '');
const shots = process.argv[3];
const WIDTHS = [320, 360, 390, 414, 430, 768, 900, 1280];
const PAGES = [
  ['첫 화면', '/'],
  ['첫 화면, 견본을 누른 뒤', '/', null, '#try'],
  ['첫 화면, 저장한 물건 2개', '/', [{ id: 'stokke-yoyo3', name: '스토케 요요3', week: '2026-12-13', notices: ['10020829'], result: 'outside' }, { name: '보조배터리', week: null, notices: [] }]],
  ['질문', '/q/lightweight-strollers-travel-ko'],
  ['모델, 번호를 적은 뒤', '/m/stokke-yoyo3?v=142AA0062238'],
  ['종류', '/k/strollers'],
  ['브랜드', '/b/stokke'],
  ['부탁받은 화면', '/ask/stokke-yoyo3'],
  ['받은 표, 번호를 맞춘 뒤', '/tag/stokke-yoyo3?r=t.238.20261231&b=t.238.20261231'],
  ['라벨', '/label?m=stokke-yoyo3'],
  ['찾기', `/find?q=${encodeURIComponent('유모차')}`],
  ['만든 방법', '/about'],
  ['합계를 푼 화면', '/reach'],
];
// 없는 주소의 안내 화면을 재고 지나가지 않게, 재기 전에 모두 200으로 열리는지 본다
for (const [name, url] of PAGES) {
  const { status } = await fetch(base + url);
  if (status !== 200) throw new Error(`'${name}' 화면이 열리지 않음: ${url} (${status})`);
}

const profile = mkdtempSync(path.join(os.tmpdir(), 'nuga-chrome-'));
const chrome = spawn(process.env.CHROME ?? 'google-chrome', ['--headless=new', '--no-sandbox', '--hide-scrollbars', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const address = await new Promise((resolve, reject) => {
  let text = '';
  chrome.stderr.on('data', (d) => { text += d; const m = text.match(/ws:\/\/\S+/); if (m) resolve(m[0]); });
  chrome.on('error', reject);
  chrome.on('exit', () => reject(new Error(text)));
});

const socket = new WebSocket(address);
await new Promise((r) => socket.addEventListener('open', r));
let id = 0;
const waiting = new Map(), events = new Set();
socket.addEventListener('message', ({ data }) => {
  const m = JSON.parse(data);
  if (m.id) { const w = waiting.get(m.id); waiting.delete(m.id); if (m.error) w.no(new Error(m.error.message)); else w.yes(m.result); } else for (const f of events) f(m);
});
const call = (method, params = {}, sessionId) => new Promise((yes, no) => { waiting.set(++id, { yes, no }); socket.send(JSON.stringify({ id, method, params, sessionId })); });
const once = (method, sessionId) => new Promise((r) => { const f = (m) => { if (m.method === method && m.sessionId === sessionId) { events.delete(f); r(m.params); } }; events.add(f); });

/** 화면 안에서 도는 함수. 눈에 보이는 글자마다 뒤에 깔린 색을 찾아 대비를 잰다. */
function measure() {
  const rgba = (s) => { const [r, g, b, a = 1] = s.match(/[\d.]+/g).map(Number); return [r, g, b, a]; };
  const over = (top, under) => top.slice(0, 3).map((v, i) => v * top[3] + under[i] * (1 - top[3]));
  const light = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  const canvas = matchMedia('(prefers-color-scheme: dark)').matches ? [18, 18, 18] : [255, 255, 255];
  const ground = (el) => { const stack = []; for (let e = el; e; e = e.parentElement) stack.push(rgba(getComputedStyle(e).backgroundColor)); return stack.reverse().reduce((under, c) => over(c, under), canvas); };
  const shown = (el) => { const r = el.getBoundingClientRect(); return r.width > 1 && r.height > 1 && el.checkVisibility(); };
  let low = null;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let texts = 0;
  while (walker.nextNode()) {
    const el = walker.currentNode.parentElement;
    if (!walker.currentNode.data.trim() || !shown(el) || ['SCRIPT', 'STYLE'].includes(el.tagName)) continue;
    if (el.closest('.blank .half')) continue; // 아직 안 읽은 반쪽의 흐린 8은 글자가 아니라 빈자리 그림이다
    texts++;
    const under = ground(el), value = ratio(over(rgba(getComputedStyle(el).color), under), under);
    if (!low || value < low.value) low = { value, text: walker.currentNode.data.trim().slice(0, 24) };
  }
  // 사진 고르는 칸은 감춰져 있고 그 이름표가 단추다
  const controls = [...document.querySelectorAll('button, input:not([type=file]), label[for=photo], select, summary')].filter(shown).map((el) => ({ h: el.getBoundingClientRect().height, text: (el.textContent || el.name).trim().slice(0, 20) }));
  const small = controls.sort((a, b) => a.h - b.h)[0];
  const width = document.documentElement.clientWidth;
  const wide = [...document.body.querySelectorAll('*')].filter((el) => shown(el) && el.getBoundingClientRect().right > width + 0.5).map((el) => `${el.tagName}.${el.className}`).slice(0, 3);
  // 확인표 숫자는 위아래 반쪽을 따로 그린다. 이어 붙인 표에서 두 반쪽의 글자가 같은 높이에 있어야 숫자가 눌리거나 벌어져 보이지 않는다
  const top = (t, half) => t.querySelector(`.half.${half} > span`).getBoundingClientRect().top;
  const slip = Math.max(0, ...[...document.querySelectorAll('.ticket.joined')].map((t) => Math.abs(top(t, 'up') - top(t, 'down'))));
  return { width, slip, scroll: document.documentElement.scrollWidth, wide, texts, low, small, font: Math.min(...[...document.querySelectorAll('p, li, a, button, td, dd')].filter(shown).map((el) => parseFloat(getComputedStyle(el).fontSize))) };
}

const rows = [];
/** 화면을 폭마다 한 번 열고, 밝은 화면과 어두운 화면은 그 자리에서 바꿔 잰다 */
async function visit([name, url, mine, press], width) {
  const { browserContextId } = await call('Target.createBrowserContext');
  const { targetId } = await call('Target.createTarget', { url: 'about:blank', browserContextId });
  const { sessionId } = await call('Target.attachToTarget', { targetId, flatten: true });
  const tab = (method, params) => call(method, params, sessionId);
  await tab('Page.enable');
  await tab('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: shots ? 2 : 1, mobile: width < 768 });
  if (mine) await tab('Page.addScriptToEvaluateOnNewDocument', { source: `localStorage.setItem('nuga-mine', ${JSON.stringify(JSON.stringify(mine))})` });
  const loaded = once('Page.loadEventFired', sessionId);
  await tab('Page.navigate', { url: base + url });
  await loaded;
  const run = async (expression) => { const r = await tab('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception.description); return r.result.value; };
  if (mine) await run(`new Promise((ok, no) => { const end = Date.now() + 15000; (function look() { if (document.querySelector('#mine li')) ok(); else if (Date.now() > end) no(new Error('내 물건이 나오지 않음')); else setTimeout(look, 50); })(); })`);
  // 누르는 화면은 도장이 찍힐 때까지 기다린다
  if (press) await run(`new Promise((ok, no) => { document.querySelector('${press}').click(); const end = Date.now() + 5000; (function look() { if (document.querySelector('.stamp')) ok(); else if (Date.now() > end) no(new Error('도장이 나오지 않음')); else setTimeout(look, 50); })(); })`);
  for (const scheme of ['light', 'dark']) {
    // 표가 맞붙는 움직임이 끝난 모습을 잰다
    await tab('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }, { name: 'prefers-reduced-motion', value: 'reduce' }] });
    await run(`new Promise((ok, no) => { const end = Date.now() + 5000; (function look() { if (matchMedia('(prefers-color-scheme: ${scheme})').matches) requestAnimationFrame(() => ok()); else if (Date.now() > end) no(new Error('화면 색이 바뀌지 않음')); else setTimeout(look, 20); })(); })`);
    rows.push({ name, width, scheme, ...(await run(`(${measure})()`)) });
    if (!shots) continue;
    mkdirSync(shots, { recursive: true });
    const { data } = await tab('Page.captureScreenshot', { format: 'png' });
    writeFileSync(path.join(shots, `${PAGES.findIndex((p) => p[0] === name)}-${width}-${scheme}.png`), Buffer.from(data, 'base64'));
  }
  await call('Target.disposeBrowserContext', { browserContextId });
}

try {
  for (const page of PAGES) await Promise.all(WIDTHS.map((w) => visit(page, w)));
  console.log(`잰 곳: ${base}\n\n| 화면 | ${WIDTHS.map((w) => `${w}`).join(' | ')} | 가장 낮은 글자 대비 (밝은 / 어두운 화면) | 가장 낮은 단추·칸 높이 | 가장 작은 글자 |\n|---|${WIDTHS.map(() => '---').join('|')}|---|---|---|`);
  let bad = 0;
  for (const [name] of PAGES) {
    const mine = rows.filter((r) => r.name === name);
    const low = (s) => mine.filter((r) => r.scheme === s).reduce((a, b) => (b.low.value < a.low.value ? b : a)).low;
    const cell = WIDTHS.map((w) => { const over = Math.max(...mine.filter((r) => r.width === w).map((r) => r.scroll - r.width)); if (over > 0) bad++; return over > 0 ? `${over}px 넘침` : '0'; });
    if (Math.min(low('light').value, low('dark').value) < 4.5) bad++;
    bad += WIDTHS.filter((w) => mine.some((r) => r.width === w && r.slip >= 1)).length;
    const small = mine.filter((r) => r.small).sort((a, b) => a.small.h - b.small.h)[0]?.small;
    console.log(`| ${name} | ${cell.join(' | ')} | ${low('light').value.toFixed(2)} / ${low('dark').value.toFixed(2)} | ${small ? `${Math.round(small.h)}px` : '없음'} | ${Math.min(...mine.map((r) => r.font))}px |`);
    if (process.env.DETAIL) console.log(low('light'), low('dark'), small, mine.flatMap((r) => r.wide));
  }
  console.log(`\n화면 ${PAGES.length}개 × 폭 ${WIDTHS.length}가지 × 밝고 어두운 화면 = ${rows.length}번, 글자 조각 ${rows.reduce((n, r) => n + r.texts, 0)}개. 확인표 숫자의 두 반쪽이 가장 크게 어긋난 곳 ${Math.max(...rows.map((r) => r.slip)).toFixed(1)}px. 기준에 못 미친 것 ${bad}개`);
  process.exitCode = bad ? 1 : 0;
} finally {
  chrome.removeAllListeners('exit');
  const closed = new Promise((r) => chrome.on('exit', r));
  chrome.kill();
  await closed;
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
