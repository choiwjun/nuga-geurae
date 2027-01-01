import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../src/server.js';
import { createClient } from '../src/genrank.js';
import { changes, hasWords, headline, isOld, settle, topLine } from '../public/mine.js';
import { noticesAbout, pairs } from '../src/recalls.js';
import { startFake } from './fake-genrank.js';

const notice = (no, item) => ({ no, announced: '2026-01-02', item, model: 'M-1', brand: '가나', url: 'https://example.com' });
const now = {
  week: '2026-01-04', checkedOn: '2026-01-05',
  models: { a: { ais: ['ChatGPT', 'Gemini'], slug: 'q', notices: ['1', '2'] }, b: { ais: [], slug: null, notices: ['1'] } },
  notices: [notice('1', '유모차'), notice('2', '유모차 둘'), notice('3', '전기 매트')],
};

test('내 물건: 저장한 뒤 새 주에 또 나오거나 새 공지가 생긴 것만 알린다', () => {
  const saved = { id: 'a', name: '가', week: '2025-12-28', notices: ['1'] };
  const c = changes(saved, now);
  assert.equal(c.again, true);
  assert.deepEqual(c.fresh.map((n) => n.no), ['2']);
  const seen = changes(settle(saved, now), now);
  assert.equal(seen.again, false);
  assert.deepEqual(seen.fresh, []);
  // 새 주여도 아무 AI도 말하지 않았거나, 저장할 때 주를 몰랐으면 알리지 않는다
  assert.equal(changes({ id: 'b', name: '나', week: '2025-12-28', notices: ['1'] }, now).again, false);
  assert.equal(changes({ ...saved, week: null }, now).again, false);
  assert.equal(changes(saved, { ...now, week: null }).again, false);
});

test('내 물건: 이름만 저장한 것은 그 낱말이 모두 든 새 공지를 알린다', () => {
  assert.deepEqual(changes({ name: '전기 매트', week: null, notices: [] }, now).fresh.map((n) => n.no), ['3']);
  assert.deepEqual(changes({ name: '전기 난로', week: null, notices: [] }, now).fresh, []);
  assert.equal(hasWords('a', now.notices[0]), false);
  assert.equal(hasWords('CB131R145-7001', { ...now.notices[0], cert: 'CB131R145-7001' }), true); // 번호로 저장한 것도 인증번호로 찾는다
  // 공지에 영어로만 적힌 이름도 한글로 저장한 물건에 알린다
  assert.equal(hasWords('줄즈', { ...now.notices[0], brand: 'Joolz', also: '줄즈 Joolz' }), true);
  assert.equal(hasWords('중고 리콜', now.notices[0]), false);
});

test('내 물건: 바꿔 찾은 종류로 저장하면 그 종류의 새 공지를 모두 알리고, 그때 놓친 옛 공지는 새 공지라고 하지 않는다', () => {
  const saved = { name: '아기 유모차', thing: '유모차', week: null, checked: '2026-01-05', notices: ['1', '2'] };
  const later = { ...now, checkedOn: '2026-01-12', notices: [...now.notices, { ...notice('4', '유모차 넷'), announced: '2026-01-06' }, { ...notice('5', '아기 유모차 다섯'), announced: '2024-05-01' }] };
  const { fresh } = changes(saved, later);
  assert.deepEqual(fresh.map((n) => [n.no, isOld(n, saved)]), [['4', false], ['5', true]]);
  assert.deepEqual(changes(settle(saved, later), later).fresh, []);
  assert.equal(settle(saved, later).checked, '2026-01-12');
  assert.equal(isOld(fresh[1], { ...saved, checked: undefined }), false);
});

test('내 물건: 새 소식은 첫 화면 맨 위 한 줄로 적고, 확인했으면 지운다', () => {
  const a = { id: 'a', name: '가', week: '2026-01-04', checked: '2026-01-05', notices: ['1', '2'] }, b = { name: '전기 매트', week: null, checked: '2026-01-01', notices: [] };
  assert.equal(headline([a], now), '');
  assert.equal(headline([a, b], now), '전기 매트, 새 리콜 공지 1건');
  assert.equal(headline([{ ...a, week: '2025-12-28' }], now), '가, 새 주 AI 답에 또 나왔어요');
  assert.equal(headline([{ ...a, notices: ['1'] }], now), '가, 더 찾은 리콜 공지 1건'); // 저장하기 전에 나온 공지를 나중에 찾았다
  assert.equal(headline([{ ...a, week: '2025-12-28' }, b], now), '2개에 새 소식이 있어요');
  assert.equal(headline([settle(b, now)], now), '');
});

test('내 물건: 맨 위 줄은 저장한 것이 있으면 늘 있어서, 새 소식을 받는 동안에도 화면이 밀리지 않는다', () => {
  const a = { id: 'a', name: '가', week: '2026-01-04', checked: '2026-01-05', notices: ['1', '2'] };
  assert.deepEqual(topLine([a], undefined), ['내 물건 1개', '새 소식을 보고 있어요']);
  assert.deepEqual(topLine([a], now), ['내 물건 1개', '새 소식은 없어요']);
  assert.deepEqual(topLine([a], null), ['내 물건 1개', '새 소식을 못 받았어요']);
  assert.deepEqual(topLine([{ ...a, week: '2025-12-28' }], now), ['내 물건', '가, 새 주 AI 답에 또 나왔어요']);
});

test('모델마다 고정한 공지는 늘 그 모델의 공지에 들어 있다', () => {
  for (const p of pairs) assert.ok(noticesAbout(p).includes(p.notice.no), p.id);
});

const HOUR = 3600e3;
async function open({ patience } = {}) {
  let clock = Date.UTC(2026, 0, 6);
  const fake = await startFake(), dir = mkdtempSync(path.join(os.tmpdir(), 'nuga-'));
  const api = createClient({ base: fake.base, key: 'test-key', dir, now: () => clock, perMinute: 1000, ...(patience && { patience }) });
  const server = http.createServer(createApp(api));
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return {
    fake, later: (hours = 7) => { clock += hours * HOUR; },
    get: (p) => fetch(`http://127.0.0.1:${server.address().port}${p}`),
    close: async () => { server.closeAllConnections(); await new Promise((r) => server.close(r)); await fake.close(); rmSync(dir, { recursive: true }); },
  };
}

test('모델 표의 줄: 질문과 브랜드가 GenRank로 이어지고 주와 저장 단추가 있다. 저장한 물건이 나올 자리는 첫 화면에 있다', async () => {
  const app = await open();
  try {
    const html = await (await app.get('/reach')).text();
    assert.match(html.replace(/<[^>]+>/g, ''), /\n1\/4 주 [^\n]*Claude/);
    assert.match(html, /<li><a href="https:\/\/www\.genrank\.com\/ko-kr\/q\/baby-strollers-best-strollers"/);
    assert.match(html, /<button[^>]* data-save data-id="stokke-yoyo3"[^>]* data-week="2026-01-04"[^>]* disabled>/); // 처음부터 제자리에 있고, 스크립트가 켜면 누를 수 있다
    assert.match(await (await app.get('/')).text(), /<section class="mine" id="mine"[^>]* hidden>/);
    const res = await app.get('/now.json');
    const data = await res.json();
    assert.equal(data.week, '2026-01-04');
    assert.ok(data.models['stokke-yoyo3'].ais.length > 0);
    assert.equal(data.models['stokke-yoyo3'].slug, 'baby-strollers-best-strollers');
    assert.equal((await app.get('/mine.js')).status, 200);
  } finally { await app.close(); }
});

test('모델 화면: 저장하는 것은 확인 결과뿐이고 적은 번호는 단추에 없다', async () => {
  const app = await open();
  try {
    const html = await (await app.get('/m/stokke-yoyo3?v=142AA0062238')).text();
    const button = html.match(/<button[^>]*data-save[^>]*>/)[0];
    assert.match(button, /data-result="target"/);
    assert.doesNotMatch(button, /142AA0062238/);
  } finally { await app.close(); }
});

const WEEK = 7 * 24;
for (const [when, mode, hours, told] of [['API가 멈추면', 'down', 7, true], ['새 주의 답이 늦으면', 'slow', WEEK, true], ['이번 주 답을 들고 있는데 새 답이 늦으면', 'slow', 7, false]]) {
  test(`${when} 첫 화면, 모델, 질문 화면이 모두 ${told ? '지난 값이라고 적고' : '알림 없이 그 답을 보여 주고'} 오래 저장하지 않게 한다`, async () => {
    const app = await open({ patience: 50 });
    try {
      for (const p of ['/', '/m/stokke-yoyo3', '/q/baby-strollers-best-strollers']) {
        app.fake.state.mode = 'ok';
        assert.doesNotMatch(await (await app.get(p)).text(), /저장해 둔 값을 보여/, p);
        app.later(hours);
        app.fake.state.mode = mode;
        const res = await app.get(p);
        assert.equal(res.status, 200);
        assert.equal(/저장해 둔 값을 보여/.test(await res.text()), told, p);
        assert.match(res.headers.get('cache-control'), /no-store/, p);
        app.fake.state.mode = 'ok';
        await new Promise((r) => setTimeout(r, 400));
        app.later();
      }
    } finally { await app.close(); }
  });
}
