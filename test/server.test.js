import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createClient } from '../src/genrank.js';
import { createApp } from '../src/server.js';
import { pairs } from '../src/recalls.js';
import { startFake } from './fake-genrank.js';

let fake, dir, clock = 1_000_000_000_000;
const servers = [];
const HOUR = 3600e3;

const client = (over = {}) => createClient({ key: 'test-key', base: fake.base, dir, now: () => clock, perMinute: 1000, ...over });
async function serve(api) {
  const s = http.createServer(createApp(api));
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  servers.push(s);
  return (p, init) => fetch(`http://127.0.0.1:${s.address().port}${p}`, { redirect: 'manual', ...init });
}

before(async () => { fake = await startFake(); dir = await mkdtemp(path.join(tmpdir(), 'nuga-')); });
after(async () => { for (const s of servers) { s.closeAllConnections(); s.close(); } await fake.close(); await rm(dir, { recursive: true }); });

test('질문 화면: 리콜 모델, 출처 링크, 이스케이프, 보안 머리글', async () => {
  const get = await serve(client());
  const res = await get('/q/baby-strollers-best-strollers');
  const page = await res.text();
  assert.equal(res.status, 200);
  assert.match(page, /스토케 요요3/);
  assert.match(page, /genrank\.com\/ko-kr\/q\/baby-strollers-best-strollers/);
  assert.match(page, /2026년 1월 4일 주/);
  assert.ok(!page.includes('<script>alert(1)'));
  assert.ok(!page.includes('test-key'));
  assert.match(res.headers.get('content-security-policy'), /default-src 'none'/);
});

test('질문 화면에서 바로 라벨 번호를 확인하고, 대상이면 문의처까지 보인다', async () => {
  const get = await serve(client());
  const res = await get('/q/baby-strollers-best-strollers?m=stokke-yoyo3&v=142AA0062238');
  const page = await res.text();
  assert.match(page, /공지에 적힌 대상과 맞아요/);
  assert.match(page, /tel:02-6049-4045/);
  assert.match(page, /data-copy="ask-stokke-yoyo3"/);
  assert.match(res.headers.get('cache-control'), /no-store/);
  const plain = await (await get('/q/baby-strollers-best-strollers')).text();
  assert.ok(!plain.includes('class="verdict'));
  assert.match(plain, /genrank\.com\/ko-kr\/c\/products-baby-strollers/);
  // 답에 없는 모델을 주소에 적어도 결과를 만들지 않는다
  assert.ok(!(await (await get('/q/baby-strollers-best-strollers?m=anker-maggo-10k&v=A1642')).text()).includes('class="verdict'));
});

test('공유 그림: 화면마다 있고 실제로 열린다', async () => {
  const get = await serve(client());
  for (const p of ['/', '/about', '/q/baby-strollers-best-strollers', ...pairs.map((x) => `/m/${x.id}`)]) {
    const at = (await (await get(p)).text()).match(/og:image" content="[^"]*?(\/og\/[^"]+)"/)[1];
    const img = await get(at);
    assert.equal(img.status, 200, at);
    assert.equal(img.headers.get('content-type'), 'image/png');
  }
});

test('첫 화면은 불러오지 못한 질문 수를 밝힌다', async () => {
  const page = await (await (await serve(client()))('/')).text();
  assert.match(page, /질문 8개는 불러오지 못해 빠졌어요/);
});

test('모델 화면: 적은 번호에 따라 결과가 바뀌고 저장하지 않게 한다', async () => {
  const get = await serve(client());
  const hit = await get('/m/stokke-yoyo3?v=142AA0062238');
  assert.match(await hit.text(), /공지에 적힌 대상과 맞아요/);
  assert.match(hit.headers.get('cache-control'), /no-store/);
  assert.match(await (await get('/m/stokke-yoyo3?v=142AA0062239')).text(), /범위에는 들지 않아요/);
  assert.ok(!(await (await get('/m/stokke-yoyo3?v=%3Cimg%20src%3Dx%3E')).text()).includes('<img'));
});

test('찾기: 질문으로 잇고, 끝난 질문은 빼고, 빈말은 첫 화면으로', async () => {
  const get = await serve(client());
  const page = await (await get(`/find?q=${encodeURIComponent('유모차')}`)).text();
  assert.match(page, /\/q\/baby-strollers-best-strollers/);
  assert.ok(!page.includes('끝난 유모차 질문'));
  assert.match(await (await get(`/find?q=${encodeURIComponent('없는물건')}`)).text(), /찾지 못했어요/);
  assert.equal((await get('/find?q=%20')).status, 303);
});

test('없는 주소는 404, 다른 방식은 405, 이상한 주소는 API에 보내지 않는다', async () => {
  const get = await serve(client());
  assert.equal((await get('/q/none')).status, 404);
  assert.equal((await get('/m/none')).status, 404);
  assert.equal((await get('/', { method: 'POST' })).status, 405);
  const before = fake.state.hits.length;
  assert.equal((await get('/q/..%2Fbrands')).status, 404);
  assert.equal(fake.state.hits.length, before);
});

test('API가 멈추면 저장해 둔 값을 쓰고 그렇다고 적는다', async () => {
  const api = client();
  const get = await serve(api);
  await get('/q/baby-strollers-best-strollers');
  clock += 7 * HOUR;
  fake.state.mode = 'down';
  try {
    const res = await get('/q/baby-strollers-best-strollers');
    assert.equal(res.status, 200);
    assert.match(await res.text(), /저장해 둔 값/);
    const cold = await (await serve(client({ dir: path.join(dir, 'empty') })))('/q/baby-strollers-best-strollers');
    assert.equal(cold.status, 503);
    assert.ok(cold.headers.get('retry-after'));
    assert.match(await cold.text(), /\/m\/stokke-yoyo3/);
    const model = await (await serve(client({ dir: path.join(dir, 'empty') })))('/m/stokke-yoyo3?v=142AA0062238');
    const text = await model.text();
    assert.match(text, /공지에 적힌 대상과 맞아요/);
    assert.match(text, /지금은 AI 답을 불러오지 못했어요/);
  } finally { fake.state.mode = 'ok'; }
});

test('API가 느리면 지난 값을 먼저 보여 주고, 늦게 온 답은 다음에 쓴다', async () => {
  const api = client({ patience: 50 });
  await api.results('baby-strollers-best-strollers');
  clock += 7 * HOUR;
  fake.state.mode = 'slow';
  assert.equal((await api.results('baby-strollers-best-strollers')).fallback, true);
  await new Promise((r) => setTimeout(r, 500));
  assert.equal((await api.results('baby-strollers-best-strollers')).fallback, false);
});

test('여섯 시간 뒤에는 ETag로 다시 확인한다', async () => {
  const api = client();
  await api.results('baby-strollers-best-strollers');
  const n = fake.state.hits.length, etags = fake.state.etagHits;
  await api.results('baby-strollers-best-strollers');
  assert.equal(fake.state.hits.length, n);
  clock += 7 * HOUR;
  const again = await api.results('baby-strollers-best-strollers');
  assert.equal(again.fallback, false);
  assert.equal(fake.state.etagHits, etags + 1);
});

test('429를 받으면 기다리라는 동안 다시 묻지 않는다', async () => {
  const api = client();
  fake.state.mode = 'limited';
  await assert.rejects(api.results('one'), { code: 'RATE_LIMITED' });
  const n = fake.state.hits.length;
  await assert.rejects(api.results('two'), { code: 'RATE_LIMITED' });
  assert.equal(fake.state.hits.length, n);
  fake.state.mode = 'ok';
  clock += 31e3;
  await api.results('baby-strollers-best-strollers');
});

test('한꺼번에 물어도 한 번만 부르고, 파일로 남긴 값은 키 없이도 읽는다', async () => {
  const api = client();
  const n = fake.state.hits.length;
  await Promise.all([1, 2, 3].map(() => api.results('baby-strollers-best-strollers')));
  assert.equal(fake.state.hits.length, n + 1);
  await api.save();
  const offline = await client({ key: '' }).results('baby-strollers-best-strollers');
  assert.equal(offline.data.question.text, '시험용 유모차 질문');
});

test('검색 엔진용 파일', async () => {
  const get = await serve(client());
  const map = await (await get('/sitemap.xml')).text();
  assert.match(map, /\/m\/stokke-yoyo3<\/loc>/);
  assert.match(await (await get('/robots.txt')).text(), /Sitemap: http/);
});
