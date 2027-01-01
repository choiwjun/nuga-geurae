import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createClient } from '../src/genrank.js';
import { MAX_CHARS, SAMPLE, modelCodes, readPasted } from '../src/pasted.js';
import { createApp } from '../src/server.js';
import { startFake } from './fake-genrank.js';

let fake, dir, server, at;
const post = (answer, headers = {}) => fetch(`${at}/read`, { method: 'POST', body: new URLSearchParams({ answer }), headers });

before(async () => {
  fake = await startFake();
  dir = await mkdtemp(path.join(tmpdir(), 'nuga-'));
  server = http.createServer(createApp(createClient({ key: 'test-key', base: fake.base, dir, perMinute: 1000 })));
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  at = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { server.closeAllConnections(); server.close(); await fake.close(); await rm(dir, { recursive: true }); });

const names = (r) => r.recalled.map((p) => p.id);

test('붙여 넣은 답: 공지 있는 모델과 비슷한 이름을 나눈다', () => {
  const r = readPasted(SAMPLE);
  assert.deepEqual(names(r), ['stokke-yoyo3']);
  assert.deepEqual(r.similar.map((s) => s.name), ['부가부 드래곤플라이 플러스']);
  assert.deepEqual(r.kinds, ['유모차']);
});

test('모델 번호는 용량과 가르고, 같은 종류의 공지에서 글자까지 같을 때만 찾는다', () => {
  assert.deepEqual(modelCodes('PB2030MI(Xiaomi 33W 보조배터리 20000mAh(통합케이블))'), ['PB2030MI']);
  assert.deepEqual(modelCodes('21700-5000mAh'), []);
  const coded = (t) => readPasted(t).coded.map((n) => n.no);
  assert.deepEqual(coded('보조배터리는 샤오미 PB2030MI를 권합니다.'), ['10021490']);
  assert.deepEqual(coded('보조배터리는 샤오미 PB2030MIX를 권합니다.'), []);
  assert.deepEqual(coded('로봇청소기는 샤오미 PB2030MI를 권합니다.'), []);
});

test('같은 모델로 이은 공지는 다른 모델 공지에 다시 나오지 않는다', () => {
  const r = readPasted('유모차는 스토케 요요3, 보조배터리는 앤커 맥고 A1642가 좋습니다.');
  const rest = [...r.coded, ...r.others.flatMap((o) => o.list)].map((n) => n.no);
  assert.deepEqual(names(r).sort(), ['anker-maggo-10k', 'stokke-yoyo3']);
  for (const p of r.recalled) assert.ok(!rest.includes(p.notice.no));
});

test('답에 붙은 주소: 같은 글은 한 번 세고, 모르는 주소와 깨진 주소는 링크로 만들지 않는다', async () => {
  const r = readPasted('유모차 [비교](https://nobody.example/a?utm_source=x), https://www.nobody.example/a. 공식 https://www.stokke.com/kr https://%');
  assert.equal(r.links.total, 2);
  assert.deepEqual(r.links.known.map((s) => s.status), ['seller']);
  const page = await (await post('유모차 https://nobody.example/a')).text();
  assert.match(page, /1개는 아직 확인하지 않은 글/);
  assert.ok(!page.includes('href="https://nobody.example'));
});

test('붙여 넣기 화면: 결과, 이번 주 GenRank 답, 이스케이프, 저장 안 함', async () => {
  const res = await post('<script>alert(2)</script> 유모차는 스토케 요요3');
  const page = await res.text();
  assert.equal(res.status, 200);
  assert.match(res.headers.get('cache-control'), /no-store/);
  assert.match(page, /모델 1개에 리콜 공지가 있어요/);
  assert.match(page.replace(/<[^>]+>/g, ''), /Claude도 이 이름을 말했어요/);
  assert.match(page, /action="\/m\/stokke-yoyo3/);
  assert.match(page, /출처: GenRank\.com/);
  assert.ok(!page.includes('<script>alert(2)'));
});

test('못 찾으면 안전하다고 하지 않고, 빈 글이면 다시 적게 한다', async () => {
  assert.match(await (await post('냉장고는 아무거나 좋습니다.')).text(), /못 찾았다고 안전하다는 뜻은 아니에요/);
  const blank = await (await post('  ')).text();
  assert.ok(!blank.includes('id="found"'));
  assert.match(await (await fetch(`${at}/read?sample=1`)).text(), /지어낸 예시 답이에요/);
});

test('너무 긴 글은 413, 다른 화면에는 보낼 수 없다', async () => {
  assert.equal((await post('가'.repeat(MAX_CHARS))).status, 200);
  assert.equal((await post('가'.repeat(MAX_CHARS + 200))).status, 413);
  assert.equal((await fetch(`${at}/about`, { method: 'POST' })).status, 405);
});

test('API가 멈춰도 붙여 넣은 답은 읽는다', async () => {
  fake.state.mode = 'down';
  try {
    const cold = http.createServer(createApp(createClient({ key: 'test-key', base: fake.base, dir: path.join(dir, 'none'), perMinute: 1000 })));
    await new Promise((r) => cold.listen(0, '127.0.0.1', r));
    const res = await fetch(`http://127.0.0.1:${cold.address().port}/read`, { method: 'POST', body: new URLSearchParams({ answer: '스토케 요요3' }) });
    assert.equal(res.status, 200);
    assert.match(await res.text(), /모델 1개에 리콜 공지가 있어요/);
    cold.closeAllConnections(); cold.close();
  } finally { fake.state.mode = 'ok'; }
});
