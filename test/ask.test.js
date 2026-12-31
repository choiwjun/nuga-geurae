import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { inflateSync } from 'node:zlib';
import { createClient } from '../src/genrank.js';
import { createApp } from '../src/server.js';
import { todayKst } from '../src/check.js';
import { pairs } from '../src/recalls.js';
import { startFake } from './fake-genrank.js';

const TODAY = todayKst().replaceAll('-', '');
const servers = [];
let fake, dir, get;

async function serve(api) {
  const s = http.createServer(createApp(api));
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  servers.push(s);
  return (p, init) => fetch(`http://127.0.0.1:${s.address().port}${p}`, { redirect: 'manual', ...init });
}
const write = (p, v, ask = get) => ask(p, { method: 'POST', body: new URLSearchParams({ v }) });
const text = async (p, ask = get) => (await ask(p)).text();

before(async () => {
  fake = await startFake();
  dir = await mkdtemp(path.join(tmpdir(), 'nuga-'));
  get = await serve(createClient({ key: 'test-key', base: fake.base, dir, now: () => 1e12, perMinute: 1000 }));
});
after(async () => {
  for (const s of servers) { s.closeAllConnections(); s.close(); }
  await fake.close();
  await rm(dir, { recursive: true });
});

test('파는 사람이 적은 번호는 끝 세 자리만 남고, 보낼 글에 받는 사람의 주소가 들어간다', async () => {
  const res = await write('/ask/stokke-yoyo3', '142aa0071845');
  assert.equal(res.status, 303);
  assert.equal(res.headers.get('location'), `/ask/stokke-yoyo3?r=o.845.${TODAY}`);
  assert.equal(res.headers.get('cache-control'), 'private, no-store');
  const next = await get(res.headers.get('location'));
  const page = await next.text();
  assert.equal(next.headers.get('cache-control'), 'private, no-store');
  assert.ok(!page.includes('0071845'), '번호 전체가 화면에 없다');
  assert.match(page, /공지의 대상 범위 밖이에요/);
  assert.match(page, new RegExp(`http://127\\.0\\.0\\.1:\\d+/tag/stokke-yoyo3\\?r=o\\.845\\.${TODAY}`));
  assert.match(page, /끝 세 자리 845/);
});

test('대상 번호면 파는 사람에게 할 일과 문의처를 알리고, 교환받았는지 고르게 한다', async () => {
  const page = await text(`/ask/stokke-yoyo3?r=t.238.${TODAY}`);
  assert.match(page, /리콜 대상이에요/);
  assert.match(page, /tel:02-6049-4045/);
  assert.match(page, new RegExp(`href="/ask/stokke-yoyo3\\?r=t\\.238\\.${TODAY}\\.y"`));
  assert.match(await text(`/tag/stokke-yoyo3?r=t.238.${TODAY}.y`), /교환이나 수리를 받았다고 했어요/);
  assert.match(await text(`/tag/stokke-yoyo3?r=t.238.${TODAY}.n`), /교환이나 수리는 아직이래요/);
});

test('받는 날 읽은 번호가 같으면 이어지고, 다르면 내가 읽은 번호의 결과를 말한다', async () => {
  const mine = await write(`/tag/stokke-yoyo3?r=o.239.${TODAY}`, '142AA0062239');
  assert.equal(mine.headers.get('location'), `/tag/stokke-yoyo3?r=o.239.${TODAY}&b=o.239.${TODAY}`);
  const same = await text(mine.headers.get('location'));
  assert.match(same, /번호가 이어졌어요/);
  assert.doesNotMatch(same, /같은 물건이에요/);
  const far = await write(`/tag/stokke-yoyo3?r=o.845.${TODAY}`, '142AA0071845');
  assert.ok(!(await text(far.headers.get('location'))).includes('0071845'), '번호 전체는 되돌려 보이지 않는다');

  const other = await text((await write(`/tag/stokke-yoyo3?r=o.239.${TODAY}`, '142AA0062238')).headers.get('location'));
  assert.match(other, /번호가 달라요/);
  assert.match(other, /내가 읽은 번호로는 리콜 대상이에요/);
  assert.match(other, /대상이면 할 일/);
});

test('끝자리가 같아도 결과가 다르면 이어졌다고 하지 않는다', async () => {
  const page = await text(`/tag/stokke-yoyo3?r=o.239.${TODAY}&b=t.239.${TODAY}`);
  assert.match(page, /번호가 달라요/);
  assert.match(page, /끝자리는 같은데 결과가 달라요/);
});

test('모델마다 같은 인증번호는 이어져도 같은 물건인지는 모른다고 적는다', async () => {
  const token = `t.CB131R214-9001.${TODAY}`;
  assert.match(await text(`/tag/daiichi-allie?r=${token}&b=${token}`), /같은 물건인지까지는 알려 주지 않아요/);
});

test('산 날짜로 가리는 모델은 라벨 대신 날짜를 묻는다', async () => {
  const page = await text('/ask/bugaboo-dragonfly');
  assert.match(page, /type="date"/);
  assert.doesNotMatch(page, /id="scan"/);
  const res = await write('/ask/bugaboo-dragonfly', '2023-05-20');
  assert.equal(res.headers.get('location'), `/ask/bugaboo-dragonfly?r=t.20230520.${TODAY}`);
  const received = await text(`/tag/bugaboo-dragonfly?r=t.20230520.${TODAY}`);
  assert.match(received, /산 날짜 2023년 5월 20일/);
  for (const p of [page, received]) assert.match(p, /<h2>영수증이 그래<\/h2>/);
});

test('확인할 값이 있는 모델은 모두 부탁 화면이 열리고, 없는 모델은 공지 화면으로 간다', async () => {
  const list = await text('/ask');
  for (const pair of pairs) {
    const res = await get(`/ask/${pair.id}`);
    assert.equal(res.status, pair.check ? 200 : 303, pair.id);
    if (!pair.check) assert.equal(res.headers.get('location'), `/m/${pair.id}#ask`);
    assert.doesNotMatch(await res.text(), /바로 나/, '사진을 읽는 데 몇 초에서 1분이 걸린다');
    assert.ok(list.includes(`href="/m/${pair.id}#ask"`), pair.id);
  }
  assert.equal((await get('/ask/no-such-model')).status, 404);
  assert.equal((await get('/tag/no-such-model')).status, 404);
});

test('읽을 수 없는 값은 같은 화면에서 다시 묻고, 적은 글은 글로만 보인다', async () => {
  const res = await write('/ask/stokke-yoyo3', '"><script>alert(1)</script>');
  const page = await res.text();
  assert.equal(res.status, 200);
  assert.match(page, /이 값으로는 가릴 수 없어요/);
  assert.ok(!page.includes('<script>alert(1)'));
  assert.match(await (await write(`/tag/stokke-yoyo3?r=o.239.${TODAY}`, '몰라요')).text(), /이 값으로는 가릴 수 없어요/);
});

test('대상 번호와 한 글자만 다르면 확인표를 만들지 않고 라벨을 다시 보게 한다', async () => {
  for (const p of ['/ask/stokke-yoyo3', `/tag/stokke-yoyo3?r=o.239.${TODAY}`]) {
    const res = await write(p, '142A40062238'), page = await res.text();
    assert.equal(res.status, 200, p);
    assert.match(page, /라벨을 한 번 더 봐 주세요/, p);
    assert.match(page, /142A(?:<mark>)?4/, p);
    assert.match(page, /value="142A40062238"/, p); // 고쳐 적을 수 있게 그대로 둔다
    assert.doesNotMatch(page, /번호가 이어졌어요|번호가 달라요|내가 읽은 번호로는/, p);
  }
});

test('잘리거나 고친 링크는 결과를 보여 주지 않는다', async () => {
  for (const r of ['', 'o.239', 'o.239.99999999', 'm.239.20261231', '<b>', `o.CB131R214-9001.${TODAY}`]) {
    const page = await text(`/tag/stokke-yoyo3?r=${encodeURIComponent(r)}`);
    assert.match(page, /링크가 잘렸어요/, r);
  }
  // 인증번호는 주소에 다 들어 있어서, 결과만 고친 링크도 걸러진다
  assert.match(await text(`/tag/daiichi-allie?r=o.CB131R214-9001.${TODAY}`), /링크가 잘렸어요/);
  assert.equal((await get('/ask/stokke-yoyo3?r=o.239')).headers.get('location'), '/ask/stokke-yoyo3');
});

test('견본 표에는 견본이라고 적히고, 다른 모델에는 붙지 않는다', async () => {
  assert.match(await text(`/tag/stokke-yoyo3?r=o.239.${TODAY}&sample=1`), /견본이에요/);
  assert.doesNotMatch(await text(`/tag/stokke-yoyo3?r=o.239.${TODAY}`), /견본/);
  assert.doesNotMatch(await text(`/tag/daiichi-allie?r=t.CB131R214-9001.${TODAY}&sample=1`), /견본이에요/);
  assert.match(await text('/'), new RegExp(`/tag/stokke-yoyo3\\?r=o\\.239\\.${TODAY}&amp;sample=1`));
});

test('확인표는 검색에 나오지 않고, 긴 글과 다른 방식은 받지 않는다', async () => {
  for (const p of ['/ask/stokke-yoyo3', `/tag/stokke-yoyo3?r=o.239.${TODAY}`]) assert.match(await text(p), /<meta name="robots" content="noindex/);
  assert.equal((await write('/ask/stokke-yoyo3', '1'.repeat(5000))).status, 413);
  assert.equal((await get('/ask/stokke-yoyo3', { method: 'PUT' })).status, 405);
  assert.equal((await get('/ask', { method: 'POST' })).status, 405);
});

test('AI 답을 못 불러와도 파는 사람과 사는 사람은 번호를 맞출 수 있다', async () => {
  const down = async () => { throw Object.assign(new Error('down'), { status: 503 }); };
  const quiet = await serve({ results: down, pastResults: down });
  assert.equal((await write('/ask/stokke-yoyo3', '142AA0062238', quiet)).headers.get('location'), `/ask/stokke-yoyo3?r=t.238.${TODAY}`);
  const page = await text(`/tag/stokke-yoyo3?r=t.238.${TODAY}&b=t.238.${TODAY}`, quiet);
  assert.match(page, /번호가 이어졌어요/);
  assert.match(page, /지금은 AI 답을 불러오지 못했어요/);
  for (const p of [page, await text('/ask/stokke-yoyo3', quiet), await text('/m/stokke-yoyo3?v=142AA0062238', quiet)]) assert.doesNotMatch(p, /class="ai"/);
});

test('AI 답이 늦으면 파는 사람을 기다리게 하지 않고, 그 줄이 빈 화면은 저장해 두지 않게 한다', async () => {
  const never = () => new Promise(() => {});
  const res = await (await serve({ results: never, pastResults: never }))('/ask/stokke-yoyo3', { signal: AbortSignal.timeout(3000) });
  const page = await res.text();
  assert.match(page, /확인표 만들기/);
  assert.doesNotMatch(page, /class="ai"/);
  assert.equal(res.headers.get('cache-control'), 'no-store');
});

test('제목 글꼴과 라이선스 글을 이 서버에서 준다', async () => {
  for (const [file, type] of [['nuga-sans-bold.woff2', 'font/woff2'], ['nuga-mono-bold.woff2', 'font/woff2'], ['OFL.txt', 'text/plain; charset=utf-8']]) {
    const res = await get(`/fonts/${file}`);
    assert.equal(res.status, 200, file);
    assert.equal(res.headers.get('content-type'), type);
  }
});

test('확인표 링크마다 파는 사람이 읽은 반쪽이 미리보기 그림으로 나온다', async () => {
  const image = async (token) => /<meta property="og:image" content="http:\/\/[^/]+([^"]+)">/.exec(await text(`/tag/stokke-yoyo3?r=${token}`))[1];
  const seen = new Set();
  for (const token of [`o.239.${TODAY}`, `o.845.${TODAY}`, `t.238.${TODAY}`]) {
    const res = await get(await image(token));
    const png = Buffer.from(await res.arrayBuffer());
    assert.equal(res.headers.get('content-type'), 'image/png');
    assert.equal(png.toString('hex', 0, 8), '89504e470d0a1a0a');
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
    // 그림의 높이만큼 줄이 있고, 줄마다 거르개 1바이트와 색 번호 1200개다
    const size = png.readUInt32BE(png.indexOf('IDAT') - 4), from = png.indexOf('IDAT') + 4;
    assert.equal(inflateSync(png.subarray(from, from + size)).length, 630 * 1201);
    seen.add(png.toString('base64'));
  }
  assert.equal(seen.size, 3, '번호가 다르면 그림도 다르다');
  assert.equal((await get('/og/half/outside-<b>.png')).status, 404);
  assert.equal((await get('/og/half/nobody-239.png')).status, 404);
  assert.equal((await get('/og/half/outside-239555.png')).status, 404);
});

test('모델 화면에서 먼저 확인한 파는 사람은 같은 번호로 바로 확인표를 만든다', async () => {
  const page = await text('/m/stokke-yoyo3?v=142AA0062238');
  assert.match(page, /<form method="post" action="\/ask\/stokke-yoyo3"><input type="hidden" name="v" value="142AA0062238"><button[^>]*>이 결과를 사는 사람에게 보내기/);
  assert.match(page, /class="verdict bad"[\s\S]*리콜 대상<\/b>[\s\S]*142AA0062238/);
  for (const p of ['/m/stokke-yoyo3', '/m/stokke-yoyo3?v=몰라요']) assert.doesNotMatch(await text(p), /이 결과를 사는 사람에게 보내기/);
});

test('화면 글에 쓰는 한글이 제목 글꼴에 모두 들어 있다', async () => {
  const root = new URL('../', import.meta.url), have = new Set(await readFile(new URL('data/font-letters.txt', root), 'utf8'));
  const files = ['data/pairs.json', 'data/questions.json'];
  for (const dir of ['src', 'public']) files.push(...(await readdir(new URL(dir, root))).filter((f) => f.endsWith('.js')).map((f) => `${dir}/${f}`));
  const missing = new Set();
  for (const file of files) for (const letter of (await readFile(new URL(file, root), 'utf8')).match(/[가-힣]/g) ?? []) if (!have.has(letter)) missing.add(letter);
  assert.equal([...missing].join(''), '', 'scripts/make-fonts.py로 글꼴을 다시 만드세요');
});
