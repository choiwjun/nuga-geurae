import { gunzipSync } from 'node:zlib';
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createClient } from '../src/genrank.js';
import { createApp } from '../src/server.js';
import { STAMP, checkItem } from '../src/check.js';
import { pairs, partlyRecalled } from '../src/recalls.js';
import { qrSvg } from '../src/qr.js';
import { brands, kinds } from '../src/shelves.js';
import { hasWords } from '../public/mine.js';
import { answers, startFake } from './fake-genrank.js';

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

test('공유 그림: 사이트맵의 주소마다 제 그림이 있고 실제로 열린다', async () => {
  const get = await serve(client());
  const open = async (at) => {
    const img = await get(at);
    assert.equal(img.status, 200, at);
    assert.equal(img.headers.get('content-type'), 'image/png');
  };
  const paths = [...(await (await get('/sitemap.xml')).text()).matchAll(/<loc>https?:\/\/[^/]+([^<]*)<\/loc>/g)].map((m) => m[1]);
  const seen = new Map();
  for (const p of paths) {
    if (p.startsWith('/q/') && !answers[p.slice(3)]) { await open(`/og/q-${p.slice(3)}.png`); continue; } // 가짜 API가 모르는 질문은 그림만 본다
    const at = (await (await get(p)).text()).match(/og:image" content="[^"]*?(\/og\/[^"]+)"/)[1];
    await open(at);
    assert.ok(!seen.has(at), `${p}와 ${seen.get(at)}의 그림이 같다: ${at}`);
    seen.set(at, p);
  }
  assert.equal(seen.get('/og/q-baby-strollers-best-strollers.png'), '/q/baby-strollers-best-strollers');
  assert.ok(seen.size > 30);
});

test('브랜드와 종류 화면: 제 주소와 제목이 있고, 카드와 모델 화면에서 이어진다', async () => {
  const get = await serve(client());
  assert.equal(brands.flatMap((b) => b.pairs).length, pairs.length);
  assert.equal(kinds.flatMap((k) => k.pairs).length, pairs.length);
  const titles = new Set();
  for (const p of [...kinds.map((k) => `/k/${k.slug}`), ...brands.map((b) => `/b/${b.slug}`)]) {
    const res = await get(p), page = await res.text();
    assert.equal(res.status, 200, p);
    assert.match(page, new RegExp(`rel="canonical" href="http[^"]*${p}"`));
    titles.add(page.match(/<title>(.*?)<\/title>/)[1]);
  }
  assert.equal(titles.size, kinds.length + brands.length);
  const stokke = await (await get('/b/stokke')).text();
  assert.match(stokke, /근거 글 2개/);
  assert.match(stokke, /2026년 1월 4일 주/);
  assert.match(await (await get('/k/strollers')).text(), /genrank\.com\/ko-kr\/c\/products-baby-strollers/);
  for (const p of ['/', '/m/stokke-yoyo3']) {
    const page = await (await get(p)).text();
    assert.match(page, /href="\/b\/stokke"/);
    assert.match(page, /href="\/k\/strollers"/);
  }
  assert.equal((await get('/b/none')).status, 404);
  assert.equal((await get('/k/none')).status, 404);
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

test('모델 화면: 한 글자를 잘못 읽은 대상 번호에는 결과를 내지 않고 다른 글자를 짚어 준다', async () => {
  const get = await serve(client());
  const page = await (await get('/m/daiichi-allie?v=C8131R214-9001')).text();
  assert.match(page, /라벨을 한 번 더 봐 주세요/);
  assert.match(page, /C<mark>8<\/mark>131R214-9001/);
  assert.match(page, /CB131R214-9001/);
  for (const no of [/대상 범위 밖/, /이 결과를 사는 사람에게 보내기/, /data-result="(?:target|maybe|outside)"/]) assert.doesNotMatch(page, no);
});

test('줄즈 어댑터: 실물에 적힌 번호도 대상으로 보고, 공지마다 번호가 다른 까닭과 원문을 보인다', async () => {
  const get = await serve(client());
  for (const v of ['NL311-2505001', 'NLL311-2505001']) {
    const page = await (await get(`/m/joolz-aer2-adapter?v=${v}`)).text();
    assert.match(page, /번호는 공지의 대상과 맞아요/, v);
    assert.match(page, /<a href="https:\/\/www\.gov\.uk\/product-safety-alerts[^>]+>영국 공지</, v);
  }
});

test('번호로 가리지 않는 공지: 모델 전체가 대상이면 대상이라고 답하고, 번호 범위가 없으면 물어볼 곳을 적는다', async () => {
  const get = await serve(client());
  const whole = pairs.filter((p) => p.whole);
  assert.deepEqual(whole.map((p) => p.id), ['alton-nimo-fd']);
  for (const p of whole) {
    assert.ok(p.notice.defect.includes(p.whole.match(/‘(.+)’/)[1]), '옮긴 말이 공지에 있다');
    const page = await (await get(`/m/${p.id}`)).text();
    assert.match(page, /모두 대상이에요/);
    assert.doesNotMatch(page, /가릴 수 없어요/);
    assert.ok(page.indexOf(p.contact.tel) < page.indexOf('id="ask"'), '문의처가 부탁 글보다 먼저 나온다');
  }
  assert.match(await (await get('/m/britax-dualfix')).text(), /여기서는 가릴 수 없어요\. 판매처나 수입사에 물어보세요/);
});
test('찾기: 질문으로 잇고, 끝난 질문은 빼고, 빈말은 첫 화면으로', async () => {
  const get = await serve(client());
  const page = await (await get(`/find?q=${encodeURIComponent('유모차')}`)).text();
  assert.match(page, /\/q\/baby-strollers-best-strollers/);
  assert.ok(!page.includes('끝난 유모차 질문'));
  assert.match(await (await get(`/find?q=${encodeURIComponent('없는물건')}`)).text(), /찾지 못했어요[^]*내 물건으로 저장/);
  assert.equal((await get('/find?q=%20')).status, 303);
});

test('찾기: 찾는 물건이 적힌 질문만 보여 주고, 종류만 맞으면 그렇다고 적는다', async () => {
  const get = await serve(client());
  for (const q of ['전기매트', '전기 매트', '온수매트']) {
    const page = await (await get(`/find?q=${encodeURIComponent(q)}`)).text();
    assert.match(page, /href="\/q\/heating"/, q);
    assert.doesNotMatch(page, /제습기|종류의 질문을 보여 줘요/, q);
  }
  assert.match(await (await get(`/find?q=${encodeURIComponent('냉난방')}`)).text(), /'냉난방 가전' 종류의 질문을 보여 줘요[^]*href="\/q\/humidity"[^]*모아 둔 공지에서는 이 이름을 찾지 못했어요/);
});

test('찾기: 적은 말이 든 공지가 없으면 바꿔 찾은 종류를 화면에 적는다', async () => {
  const get = await serve(client());
  const page = await (await get(`/find?q=${encodeURIComponent('아기 유아차')}`)).text();
  assert.match(page, /대신 '유모차' 공지를 모두 보여 줘요[^]*새 유모차 리콜 공지가 나올 때[^]*data-thing="유모차"/);
  assert.match(page, /href="\/q\/baby-strollers-best-strollers"/);
  const same = await (await get(`/find?q=${encodeURIComponent('유아차')}`)).text();
  assert.match(same, /이 이름의 새 리콜 공지가 나올 때[^]*data-thing=""/);
  assert.doesNotMatch(same, /대신 '|공지만 보여 줘요/);
  assert.match(await (await get(`/find?q=${encodeURIComponent('휴대용 유모차')}`)).text(), /이 이름이 적힌 공지만 보여 줘요\. <a href="\/find\?q=[^"]+">유모차 공지 \d+건 모두 보기/);
});

test('찾기: 낱말이 많아도 GenRank에는 네 번까지만 묻는다', async () => {
  const get = await serve(client());
  const before = fake.state.hits.length;
  await get(`/find?q=${encodeURIComponent('하나둘 셋넷 다섯 여섯 일곱 여덟')}`);
  assert.equal(fake.state.hits.length - before, 4);
});

test('찾기: 모델로 보여 준 공지도 저장 단추에 넣어, 저장하자마자 새 공지라고 알리지 않는다', async () => {
  const get = await serve(client());
  const page = await (await get(`/find?q=${encodeURIComponent('줄즈')}`)).text();
  const pair = pairs.find((p) => p.id === 'joolz-aer2-adapter');
  assert.match(page, new RegExp(`<a class="name" href="/m/${pair.id}"`));
  assert.match(page, new RegExp(`data-notices="${pair.notice.no}"`));
  const { notices: now } = await (await get('/now.json')).json();
  assert.ok(hasWords('줄즈', now.find((n) => n.no === pair.notice.no)));
  assert.match(await (await get(`/find?q=${encodeURIComponent('드래곤플라이 플러스')}`)).text(), /공지에 없는 모델[^]*href="\/m\/bugaboo-dragonfly"/);
});

test('보조배터리에만 비행기 안내와 항공사 공지 원문이 있다', async () => {
  const get = await serve(client());
  for (const p of ['/m/anker-maggo-10k?v=A1642', '/k/power-banks']) {
    const page = await (await get(p)).text();
    assert.equal(page.match(/제주항공과 에어서울은 리콜 대상 보조배터리를/g).length, 1, p);
    if (page.includes('href="#flight"')) assert.equal(page.match(/id="flight"/g).length, 1, p);
    assert.match(page, /href="https:\/\/www\.jejuair\.net\/[^"]+"/, p);
    assert.match(page, /href="https:\/\/flyairseoul\.com\/[^"]+"/, p);
  }
  for (const p of ['/m/stokke-yoyo3', '/k/strollers']) assert.doesNotMatch(await (await get(p)).text(), /에어서울/, p);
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

test('200인데 답의 꼴이 아니면 저장해 둔 값을 지키고, 없으면 못 불러왔다고 적는다', async () => {
  const slug = 'baby-strollers-best-strollers';
  const api = client();
  const get = await serve(api);
  await get(`/q/${slug}`);
  clock += 7 * HOUR;
  try {
    for (const mode of ['broken', 'html']) {
      fake.state.mode = mode;
      assert.match(await (await get(`/q/${slug}`)).text(), /저장해 둔 값/);
      const cold = await serve(client({ dir: path.join(dir, `empty-${mode}`) }));
      assert.equal((await cold(`/q/${slug}`)).status, 503);
      for (const page of ['/', '/m/stokke-yoyo3?v=142AA0062238']) assert.equal((await cold(page)).status, 200, page);
    }
  } finally { fake.state.mode = 'ok'; }
  const back = await api.results(slug);
  assert.equal(back.fallback, false);
  assert.equal(back.data.week_start, '2026-01-04');
});

test('새 답이 늦으면 들고 있던 답을 먼저 보여 주고 늦게 온 답은 다음에 쓴다. 지난 주 답일 때만 지난 값이라고 알린다', async () => {
  const slug = 'baby-strollers-best-strollers', monday = Date.UTC(2026, 0, 5, 3);
  for (const [name, wait, shown] of [['same-week', 7 * HOUR, { fallback: false, stale: true }], ['next-week', 7 * 24 * HOUR, { fallback: true, stale: false }]]) {
    let at = monday;
    const api = client({ patience: 50, dir: path.join(dir, name), now: () => at });
    await api.results(slug);
    at += wait;
    fake.state.mode = 'slow';
    const early = await api.results(slug);
    assert.deepEqual({ fallback: early.fallback, stale: early.stale }, shown, name);
    assert.equal(early.savedAt, monday, name);
    await new Promise((r) => setTimeout(r, 500));
    const next = await api.results(slug);
    assert.deepEqual([next.fallback, next.savedAt], [false, at], name);
  }
});

test('이번 주 답을 들고 있으면 새 답이 끝내 안 와도 화면이 바로 나오고, 분당 한도에 걸려도 멈춘 것처럼 알리지 않는다', async () => {
  let at = MONDAY, stuck = false;
  const get = await serve(client({ dir: path.join(dir, 'quick'), now: () => at, fetch: (url, init) => (stuck && url.includes('/baby-strollers-best-strollers/') ? new Promise(() => {}) : fetch(url, init)) }));
  const look = async () => {
    for (const p of ['/', '/m/stokke-yoyo3', '/q/baby-strollers-best-strollers', '/k/strollers', '/b/stokke']) {
      const began = performance.now(), res = await get(p), page = await res.text();
      assert.ok(performance.now() - began < 1500, `${p}: 답을 들고 있는데 끝까지 기다렸다`);
      assert.equal(res.status, 200, p);
      assert.doesNotMatch(page, /저장해 둔 값을 보여/, p);
      assert.match(res.headers.get('cache-control'), /no-store/, p);
      if (p === '/') assert.match(page, /에 GenRank API에서 받은 답이에요/);
    }
  };
  await get('/');
  at += 7 * HOUR;
  fake.state.mode = 'limited';
  try { await look(); } finally { fake.state.mode = 'ok'; }
  at += HOUR;
  stuck = true;
  await look();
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
  for (const p of ['m/stokke-yoyo3', 'b/anker', 'k/power-banks']) assert.ok(map.includes(`/${p}</loc>`), p);
  assert.match(await (await get('/robots.txt')).text(), /Sitemap: http/);
});

test('사이트맵의 주소는 모두 열리고, 제목과 설명이 서로 겹치지 않고, 검색을 막지 않는다', async () => {
  const get = await serve(client());
  const paths = [...(await (await get('/sitemap.xml')).text()).matchAll(/<loc>https?:\/\/[^/]+([^<]*)<\/loc>/g)].map((m) => m[1]);
  const seen = new Set();
  for (const p of paths.filter((x) => !x.startsWith('/q/') || answers[x.slice(3)])) { // 가짜 API가 아는 질문만
    const res = await get(p), page = await res.text();
    assert.equal(res.status, 200, p);
    assert.doesNotMatch(page, /noindex/, p);
    for (const found of [page.match(/<title>([^<]+)/)?.[1], page.match(/<meta name="description" content="([^"]+)/)?.[1]]) {
      assert.ok(found && !seen.has(found), `${p}: ${found}`);
      seen.add(found);
    }
  }
  assert.ok(seen.size > 50);
});

test('라벨 화면: 손으로 적는 칸은 늘 있고, 고른 모델이면 결과로, 아니면 번호가 같은 공지로 간다', async () => {
  const get = await serve(client());
  const res = await get('/label?m=stokke-yoyo3');
  const page = await res.text();
  assert.match(page, /<option value="stokke-yoyo3"[^>]*selected/);
  assert.ok(!page.includes('value="bugaboo-dragonfly"')); // 산 날짜는 라벨에 없다
  assert.match(page, /name="v"/);
  assert.match(page, /<div id="scan"(?![^>]* hidden)[^>]*>/); // 처음부터 제자리에 있어 화면이 밀리지 않고,
  for (const id of ['photo', 'sample']) assert.match(page, new RegExp(`id="${id}"[^>]* disabled>`)); // 누르는 것은 스크립트가 다 온 뒤다
  assert.ok(!/<form[^>]*multipart|name="photo"/.test(page)); // 사진은 양식에 실려 가지 않는다
  const policy = res.headers.get('content-security-policy');
  assert.match(policy, /connect-src 'self'/);
  assert.match(policy, /'wasm-unsafe-eval'/);
  assert.equal(res.headers.get('cross-origin-embedder-policy'), 'require-corp');
  const go = await get('/label?m=stokke-yoyo3&v=142AA0062238');
  assert.equal(go.status, 303);
  assert.equal(go.headers.get('location'), '/m/stokke-yoyo3?v=142AA0062238#result-stokke-yoyo3');
  const loose = await get('/label?m=&v=a1642');
  const found = await loose.text();
  assert.match(found, /이 번호가 적힌 리콜 공지가 \d+건 있어요/);
  assert.match(found, /name="robots" content="noindex"/);
  assert.match(loose.headers.get('cache-control'), /no-store/);
  assert.match(await (await get('/label?m=&v=ZZ99999')).text(), /못 찾았다고 안전하다는 뜻은 아니에요/);
  assert.match(await (await get('/label?m=&v=CB131R145-7001')).text(), /이 번호가 적힌 리콜 공지가 2건 있어요/); // 인증번호
  assert.match(await (await get('/label?m=&v=A1112')).text(), /비슷한 번호가 적힌 공지가 있어요/);
});

test('사진에서 읽은 번호를 견줄 규칙: 고를 수 있는 물건마다 있고, 화면의 글보다 뒤에 온다', async () => {
  const get = await serve(client());
  for (const p of ['/', '/label', '/ask/stokke-yoyo3', '/tag/stokke-yoyo3?r=o.239.20261231']) {
    const page = await (await get(p)).text();
    assert.ok(page.indexOf('id="rules"') > page.indexOf('</footer>'), p);
    const rules = JSON.parse(page.match(/data-rules="([^"]+)"/)[1].replaceAll('&quot;', '"').replaceAll('&amp;', '&'));
    const ids = [...page.matchAll(/<option value="([^"]+)"|id="m" value="([^"]+)"/g)].map((m) => m[1] ?? m[2]);
    assert.ok(ids.length, p);
    for (const id of ids) assert.deepEqual(rules[id], pairs.find((x) => x.id === id).check, `${p}: ${id}`);
  }
  assert.ok(!(await (await get('/m/stokke-yoyo3')).text()).includes('id="rules"')); // 비추는 칸이 없는 화면
});

test('다른 화면의 보안 규칙은 라벨 화면 때문에 느슨해지지 않는다', async () => {
  const get = await serve(client());
  for (const p of ['/about', '/m/stokke-yoyo3', '/q/baby-strollers-best-strollers', '/read']) {
    const res = await get(p);
    assert.ok(!res.headers.get('content-security-policy').includes('wasm'));
    assert.equal(res.headers.get('cross-origin-embedder-policy'), null);
  }
  const home = (await get('/')).headers.get('content-security-policy');
  assert.match(home, /wasm-unsafe-eval/);
  assert.match(home, /connect-src 'self'(;|$)/);
  assert.ok(!/unsafe-inline|'unsafe-eval'/.test(home));
});

test('글자 읽는 프로그램: 라벨 화면이 쓰는 파일이 모두 열리고, 큰 파일은 눌러서 준다', async () => {
  const get = await serve(client());
  for (const p of ['/label.js', '/label-worker.js', '/label-reader.js', '/check.js', '/label/ort.wasm.min.mjs', '/label/ort-wasm-simd-threaded.mjs', '/label/ch_PP-OCRv4_det_infer.onnx', '/label/ppocr_keys_v1.txt', '/label/sample.png', '/label/NOTICE.txt', '/label/LICENSE-Apache-2.0.txt']) {
    const res = await get(p);
    assert.equal(res.status, 200, p);
    await res.arrayBuffer();
  }
  const engine = new Uint8Array(await (await get('/label/ort-wasm-simd-threaded.wasm.gz')).arrayBuffer());
  assert.ok(engine.length < 4e6);
  assert.equal(gunzipSync(engine).subarray(1, 4).toString(), 'asm');
});

test('홈 화면에 추가할 때 쓰는 이름과 그림: 적은 주소가 모두 열리고 그림 크기가 적은 것과 같다', async () => {
  const get = await serve(client()), res = await get('/about'), page = await res.text();
  const size = async (at) => { const png = Buffer.from(await (await get(at)).arrayBuffer()); return `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`; };
  assert.equal(await size(page.match(/rel="apple-touch-icon" href="([^"]+)"/)[1]), '180x180');
  const list = await get(page.match(/rel="manifest" href="([^"]+)"/)[1]), app = await list.json();
  assert.match(list.headers.get('content-type'), /^application\/manifest\+json/);
  assert.match(res.headers.get('content-security-policy'), /manifest-src 'self'/);
  assert.equal(app.name, '누가 그래');
  assert.equal((await get(app.start_url)).status, 200);
  for (const icon of app.icons) assert.equal(await size(icon.src), icon.sizes);
});

test('화면에 쓴 class는 모두 모양이 정해져 있거나 스크립트가 찾는 것이다', async () => {
  const read = (at) => readFile(new URL(`../${at}`, import.meta.url), 'utf8');
  const files = async (at) => (await Promise.all((await readdir(new URL(`../${at}/`, import.meta.url))).filter((f) => /\.(js|css)$/.test(f)).map((f) => read(`${at}/${f}`)))).join('\n');
  const known = await files('public'), views = await files('src');
  const names = new Set([...views.matchAll(/class="([^"$]+)"/g)].flatMap((m) => m[1].split(' ')));
  assert.ok(names.size > 40, [...names].join());
  assert.deepEqual([...names].filter((name) => !known.includes(`.${name}`)), []);
});

test('모든 화면: 맨 위에 AI 답의 출처가 보인다', async () => {
  const get = await serve(client());
  for (const p of ['/', '/about', '/reach', '/label', '/read', '/find?q=유모차', '/q/baby-strollers-best-strollers', `/m/${pairs[0].id}`, `/k/${kinds[0].slug}`, `/b/${brands[0].slug}`, '/없는-주소']) {
    const page = await (await get(p)).text();
    assert.match(page.match(/<header[^]*?<\/header>/)[0], /출처: GenRank\.com/, p);
  }
});

test('센 수마다 바로 옆에 GenRank 종류 화면 링크가 있고, 나눈 수를 더하면 합계다', async () => {
  const get = await serve(client());
  const block = async (p, id) => { const page = await (await get(p)).text(); return page.slice(page.indexOf(`id="${id}"`)); };
  const sum = (line, each) => [...line.matchAll(each)].reduce((n, m) => n + Number(m[1]), 0);
  // 첫 화면과 합계를 푼 화면의 답 수, 이번 주 답에 나온 모델 수
  for (const [p, id, whole, each] of [
    ['/', 'reach', /AI 답 <b>(\d+)개<\/b> 중/, /답 (\d+)개 중/g],
    ['/reach', 'reach', /AI 답 <b>(\d+)개<\/b> 중/, /답 (\d+)개 중/g],
    ['/reach', 'models', /<b>모델 (\d+)개<\/b>가 나왔어요/, /모델 (\d+)개/g],
  ]) {
    const text = await block(p, id), lines = text.match(/출처: GenRank\.com<\/span> .*?<\/(?:p|span><\/li)>/gs);
    for (const line of lines) assert.match(line, /<a href="https:\/\/www\.genrank\.com\/ko-kr\/c\/[^"]+" rel="noopener" target="_blank">/, p);
    const total = Number(text.match(whole)[1]);
    assert.ok(total > 0);
    assert.equal(sum(lines[0], each), total, `${p} ${id}`);
  }
  assert.match(await block('/', 'reach'), /에 GenRank API에서 받은 답이에요/);
});

test('첫 화면의 QR은 지금 연 주소를 담는다', async () => {
  const get = await serve(client());
  const res = await get('/qr.svg'), home = await get('/');
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'image/svg+xml');
  assert.equal(await res.text(), qrSvg(new URL('/', home.url).href));
  assert.match(await home.text(), /<img src="\/qr\.svg"[^>]*loading="lazy"/);
});

test('합계를 푼 화면: 첫 화면과 같은 수를 쓰고, 미리보기 그림은 지금 센 값으로 그린다', async () => {
  const get = await serve(client({ now: () => MONDAY })), home = await (await get('/')).text(), page = await (await get('/reach')).text();
  const total = /AI 답 <b>\d+개<\/b> 중 리콜을 함께 말한 답은 <b>\d+개<\/b>/;
  assert.equal(page.match(total)[0], home.match(total)[0]);
  assert.match(home, /href="\/reach"/);
  assert.match(page, /<title>리콜 소식은 AI 답까지 왔나, 답 4개 중 0개 \| 누가 그래<\/title>/);
  assert.match(page, /og:image" content="[^"]+\/og\/reach\.png"/);
  // 다른 사람에게 보낼 말에도 같은 수와 이 화면의 주소, 출처가 있다
  const [, here] = page.match(/rel="canonical" href="([^"]+)"/), [, words] = page.match(/id="tell-text">([^<]+)</);
  assert.match(words, /^리콜 공지에 나온 모델을 말한 AI 답 4개 중 리콜도 말한 답은 0개예요\./);
  assert.ok(words.includes(` ${here}\n`) && words.includes('출처: GenRank.com'), words);
  const still = await readFile(new URL('../public/og/reach.png', import.meta.url));
  const picture = async (from) => Buffer.from(await (await from('/og/reach.png')).arrayBuffer());
  assert.ok(!(await picture(get)).equals(still));
  // 셀 답이 없으면 미리 그려 둔 그림이 나가고, 리콜 확인은 된다고 적는다
  fake.state.mode = 'down';
  try {
    const none = await serve(client({ dir: path.join(dir, 'reach-none') }));
    assert.match(await (await none('/reach')).text(), /지금은 셀 답이 없어요\. 리콜 대상 확인은 그대로 돼요/);
    assert.ok((await picture(none)).equals(still));
  } finally { fake.state.mode = 'ok'; }
});

test('첫 화면: 확인표 다음에 번호마다 할 일, 부탁하는 길, 센 수, 일부만 대상인 공지가 차례로 나온다. 모델 표는 합계를 푼 화면에 있다', async () => {
  const get = await serve(client()), page = await (await get('/')).text();
  const at = ['id="v"', '>라벨이 그래</p><h2', '>파는 사람이 그래</p><h2', 'id="reach"', '>공지가 그래</p><h2', 'id="shelves"'].map((k) => page.indexOf(k));
  assert.ok(at.every((n, i) => n > (at[i - 1] ?? 0)), at.join(' '));
  assert.match(page.slice(at.at(-1)), /<a href="\/reach#models">/);
  assert.doesNotMatch(page, /class="models"/);
  assert.match(await (await get('/reach')).text(), /<h2 id="models">[^]*<ul class="models">/);
});

test('첫 화면의 두 번호: 도장, 할 일, 문의할 때 쓸 말이 이어지는 결과 화면의 것과 같다', async () => {
  const get = await serve(client()), home = await (await get('/')).text();
  const items = home.match(/<ul class="edge">[^]*?<\/ul>/)[0].split('<li>').slice(1), words = (text) => text.replace(/<[^>]+>/g, '');
  assert.equal(items.length, 2);
  for (const [i, [value, tone]] of [['142AA0062238', 'bad'], ['142AA0062239', 'ok']].entries()) {
    const item = items[i], [, to] = item.match(/<a href="(\/m\/[^"]+)">/);
    assert.ok(to.startsWith(`/m/stokke-yoyo3?v=${value}#`), to);
    assert.equal(words(item.match(/class="num">(.*?<\/b>)/)[1]), value);
    const result = await (await get(to)).text(), [, id] = to.split('#');
    assert.ok(result.includes(`id="${id}"`), id);
    const [, kind, said] = item.match(/class="stamp ([a-z]+)">([^<]+)</);
    assert.equal(kind, tone);
    assert.ok(result.includes(`class="stamp ${tone}">${said}<`), said);
    const todo = words(item.match(/<p class="head">([^]*?)<\/p>/)[1]).replace(/\.$/, '');
    assert.ok(words(result).includes(todo), todo);
    const message = item.match(/<p class="message">([^]*?)<\/p>/)?.[1];
    assert.equal(Boolean(message), tone === 'bad');
    if (message) assert.ok(words(result).includes(words(message)), message);
  }
});

/** 확인표 맨 위의 띠: 누구를 말한 답인지, 몇 개인지, 그중 리콜을 말한 답은 몇 개인지, GenRank의 어디로 가는지 */
const strip = (page) => {
  const [band] = page.match(/<div class="ai">[^]*?<\/dl>/) ?? [];
  return band && { name: band.match(/class="of">([^<]+)</)[1], said: Number(band.match(/class="said">(\d+)</)[1]), warned: Number(band.match(/class="warned">(\d+)</)[1]), at: band.match(/href="([^"]+)"/)[1], week: band.match(/(\d+\/\d+) 주/)[1] };
};
const STROLLERS = 'https://www.genrank.com/ko-kr/c/products-baby-strollers';

// 다른 시험의 시계는 일요일이라 지난 주 답을 받을 몫이 모자란다. 4주를 다 세는 시험은 월요일에 한다.
const MONDAY = 1_000_100_000_000;

test('첫 화면: 일부만 대상인 공지는 방법 화면에 문장까지 모두 있고, 저장해 두면 무엇을 알려 주는지 적는다', async () => {
  const get = await serve(client());
  const home = await (await get('/')).text(), about = await (await get('/about')).text();
  assert.match(home, /href="\/about#partly"/);
  // 무엇을 하는 화면인지는 번호를 적는 자리보다 먼저, 아직 사기 전인 사람이 할 말은 대상 번호의 칸에 적는다
  assert.ok(home.indexOf('<p class="lead">') < home.indexOf('라벨에 적힌 번호'));
  assert.match(home.slice(home.indexOf('class="edge"')), /아직 사기 전이면, 교환이나 수리를 받은 내역부터 보여 달라고/);
  assert.match(home, /‘내 물건으로 저장’해 두세요\. 새 리콜 공지가 나오거나/);
  const list = about.slice(about.indexOf('id="partly"')).split('</ul>')[0], { some } = partlyRecalled();
  assert.equal(list.match(/<li>/g).length, some.length);
  for (const r of some) assert.ok(list.includes(r.url), r.url);
});

test('확인표의 AI 줄: 첫 화면은 견본 모델의 수를 적고, 고를 물건마다 제 수가 적혀 있고, 아래의 합계는 그 수들의 합이다', async () => {
  const page = await (await (await serve(client({ now: () => MONDAY })))('/')).text(), band = strip(page);
  // 요요3만 1월 4일 주 1개, 12월 28일 주 3개. '드래곤플라이 플러스'는 이름만 비슷한 모델이라 세지 않는다.
  // 답을 받은 주는 셋이라 '3주 동안'이다. 공지가 그 뒤에 나온 줄즈 에어2에는 센 주가 없다
  assert.deepEqual(band, { name: '3주 동안 스토케 요요3를', said: 4, warned: 0, at: STROLLERS, week: '1/4' });
  const total = [...page.matchAll(/<option value="[^"]+" data-of="[^"]+" data-said="(\d+)"/g)].reduce((n, m) => n + Number(m[1]), 0);
  assert.equal(total, 4);
  assert.ok(page.slice(page.indexOf('id="reach"')).includes(`AI 답 <b>${total}개</b> 중 리콜을 함께 말한 답은 <b>0개</b>`));
  for (const [id, name, said, at, where] of [['stokke-yoyo3', '3주 동안 스토케 요요3를', 4, STROLLERS, ' 유모차·카시트 종류의 답'], ['joolz-aer2-adapter', '줄즈 에어2를', 0, 'https://www.genrank.com/ko-kr', ''], ['anker-maggo-10k', '3주 동안 앤커 맥고를', 0, 'https://www.genrank.com/ko-kr', '']]) {
    assert.ok(page.includes(`<option value="${id}" data-of="${name}" data-said="${said}" data-warned="0" data-at="${at}" data-where="${where}">`), `${id}: ${page.match(new RegExp(`<option value="${id}"[^>]*>`))}`);
  }
  // 링크가 어느 화면을 여는지는 화면 낭독기에도 들린다
  assert.match(page, new RegExp(`<a href="${STROLLERS}"[^>]*>[^]*?GenRank\\.com[^]*?<span class="sr where"> 유모차·카시트 종류의 답</span>`));
});

test('확인표의 AI 줄: 번호를 적은 결과, 파는 사람 화면, 받은 표에 같은 수가 나온다', async () => {
  const get = await serve(client({ now: () => MONDAY }));
  for (const p of ['/m/stokke-yoyo3?v=142AA0062238', '/ask/stokke-yoyo3', '/ask/stokke-yoyo3?r=t.238.20260105', '/tag/stokke-yoyo3?r=t.238.20260105', '/tag/stokke-yoyo3?r=t.238.20260105&b=o.239.20260105']) {
    assert.deepEqual(strip(await (await get(p)).text()), { name: '3주 동안 스토케 요요3를', said: 4, warned: 0, at: STROLLERS, week: '1/4' }, p);
  }
  // 말한 답이 없으면 0개라고 적고, '그중' 줄은 감춘다
  const none = await (await get('/m/anker-maggo-10k?v=A1642')).text();
  assert.equal(strip(none).said, 0);
  assert.match(none, /<div hidden><dt>그중 리콜을 말한 답/);
});

/** 화면에 옮긴 AI의 말과 그 옆의 링크 */
const quoted = (block) => [...block.matchAll(/“([^”]+)”[^]*?<a href="([^"]+)"/g)].map((m) => [m[1], m[2]]);
const ABOUT_YOYO = ['스토케 요요3가 가볍습니다.', 'https://www.genrank.com/ko-kr/q/baby-strollers-best-strollers'];

test('AI가 한 말: 받은 그대로 한 문장을 확인표 맨 위에 옮기고 답이 모두 있는 GenRank 질문으로 잇는다. 받은 표와 결과 표에는 센 수만 둔다', async () => {
  const get = await serve(client({ now: () => MONDAY }));
  const band = (page) => page.match(/<div class="ai">[^]*?<\/dl>/)[0];
  for (const p of ['/', '/ask/stokke-yoyo3']) assert.deepEqual(quoted(band(await (await get(p)).text()))[0], ABOUT_YOYO, p);
  for (const p of ['/tag/stokke-yoyo3?r=t.238.20260105', '/m/stokke-yoyo3?v=142AA0062238']) assert.deepEqual(quoted(band(await (await get(p)).text())), [], p);
  const home = await (await get('/')).text(), lines = JSON.parse(home.match(/id="lines" data-lines="([^"]+)"/)[1].replaceAll('&quot;', '"').replaceAll('&amp;', '&'));
  assert.deepEqual(Object.keys(lines), [...home.matchAll(/<option value="([^"]+)"/g)].map((m) => m[1]));
  assert.ok(lines['stokke-yoyo3'].text.includes(ABOUT_YOYO[0]));
});

test('합계를 푼 화면의 카드: AI가 한 말과 공지를 같은 모델끼리 놓고, 센 답이 많은 모델을 앞에 둔다', async () => {
  const slug = 'baby-strollers-best-strollers', text = '**스토케 요요3**는 가볍게 접힙니다.\n\n**부가부 드래곤플라이**는 바퀴가 큽니다.\n\n**다이치 앨리**는 오래 씁니다.';
  const own = JSON.stringify({ ...answers[slug], responses: [{ ...answers[slug].responses[0], response_text: text }] });
  const get = await serve(client({ dir: path.join(dir, 'cards'), now: () => MONDAY, fetch: (url, init) => (url.includes(`/${slug}/results?language=ko`) && !url.includes('week=') ? Promise.resolve(new Response(own)) : fetch(url, init)) }));
  const page = await (await get('/reach')).text(), cards = page.slice(page.indexOf('id="answers"')).split('</ul>')[0];
  const ids = [...cards.matchAll(/<h3><a href="\/m\/([^"]+)">/g)].map((m) => m[1]);
  assert.equal(ids[0], 'stokke-yoyo3');
  assert.deepEqual(ids.toSorted(), ['bugaboo-dragonfly', 'daiichi-allie', 'stokke-yoyo3']);
  const told = Object.fromEntries(ids.map((id, i) => [id, cards.split('<li>')[i + 1]]));
  for (const [id, line] of [['stokke-yoyo3', '스토케 요요3는 가볍게 접힙니다.'], ['bugaboo-dragonfly', '부가부 드래곤플라이는 바퀴가 큽니다.'], ['daiichi-allie', '다이치 앨리는 오래 씁니다.']]) {
    assert.equal(quoted(told[id])[0][0], line);
    assert.ok(told[id].includes(pairs.find((p) => p.id === id).notice.url), id);
  }
});

/** 질문 화면에서 리콜 공지가 있는 모델 하나의 칸 */
const cardOn = (page, id) => page.split('<li class="model" ').find((part) => part.startsWith(`id="${id}"`));

test('질문 화면의 카드: 이 질문에 온 답의 한 문장과 센 수를 공지의 문제와 나란히 놓는다', async () => {
  const get = await serve(client({ now: () => MONDAY }));
  const card = cardOn(await (await get('/q/baby-strollers-best-strollers')).text(), 'stokke-yoyo3');
  assert.deepEqual(quoted(card)[0], ABOUT_YOYO);
  // 이 화면은 그 주 답만 센다. 여러 주를 센 수처럼 적지 않는다
  assert.ok(!card.includes('주 동안'));
  assert.match(card, /말한 답<\/dt><dd><b class="said">1<\/b>개/); // 지난 주에 온 답 3개는 이 질문의 이번 주 답이 아니다
  assert.match(card, /<div><dt>그중 리콜을 말한 답<\/dt><dd><b class="warned">0<\/b>개/);
  const at = ['AI가 그래</h4>', ABOUT_YOYO[0], '공지가 그래</h4>', '2024년 10월 28일', '브레이크가 걸려 있는데도', '<form'].map((s) => card.indexOf(s));
  assert.ok(at.every((n, i) => n > (at[i - 1] ?? -1)), at.join());
});

test('질문 화면의 카드: 공지가 그 주보다 늦게 나왔으면 AI가 리콜을 말했는지는 따지지 않는다', async () => {
  const slug = 'baby-strollers-best-strollers', joolz = pairs.find((p) => p.id === 'joolz-aer2-adapter');
  assert.ok(joolz.notice.announced > answers[slug].week_start);
  const own = JSON.stringify({ ...answers[slug], responses: [{ ...answers[slug].responses[0], response_text: '**줄즈 에어2**는 접으면 작아집니다.' }] });
  const get = await serve(client({ dir: path.join(dir, 'early'), now: () => MONDAY, fetch: (url, init) => (url.includes(`/${slug}/results?language=ko`) && !url.includes('week=') ? Promise.resolve(new Response(own)) : fetch(url, init)) }));
  const card = cardOn(await (await get(`/q/${slug}`)).text(), joolz.id);
  assert.equal(quoted(card)[0][0], '줄즈 에어2는 접으면 작아집니다.');
  assert.match(card, /<div hidden><dt>그중 리콜을 말한 답/);
});

test('첫 화면: 견본 단추의 두 번호는 정말 대상과 범위 밖이고, 도장 자리는 비워 둔다', async () => {
  const page = await (await (await serve(client()))('/')).text(), { check } = pairs.find((p) => p.id === 'stokke-yoyo3');
  const [tag, value, other] = page.match(/<button[^>]* id="try" data-value="([^"]+)" data-other="([^"]+)"[^>]*>/);
  assert.match(tag, / disabled>$/); // 눌러도 되는 것은 스크립트가 켠 뒤다
  assert.deepEqual([checkItem(check, value), checkItem(check, other)], ['target', 'outside']);
  assert.ok(page.includes('<span id="mark" role="status"></span>'));
  assert.match(page, /<p class="fine" id="why"><\/p>/);
});

test('도장: 첫 화면이 찍는 말과 결과 화면, 파는 사람 화면, 받은 표의 말이 같다', async () => {
  const get = await serve(client());
  for (const [result, token, value] of [['target', 't.238', '142AA0062238'], ['outside', 'o.239', '142AA0062239']]) {
    for (const p of [`/m/stokke-yoyo3?v=${value}`, `/ask/stokke-yoyo3?r=${token}.20260105`, `/tag/stokke-yoyo3?r=${token}.20260105`]) {
      assert.match(await (await get(p)).text(), new RegExp(`class="stamp[^"]*">${STAMP[result].text}<`), p);
    }
  }
});

test('번호를 확인한 모델 화면: 결과, 할 일, 전화, 문의할 때 쓸 말, 저장이 이 차례로 먼저 나오고 적는 칸은 그 뒤에 온다', async () => {
  const get = await serve(client()), main = async (p) => { const page = await (await get(p)).text(); return page.slice(page.indexOf('<main')); };
  const bad = await main('/m/stokke-yoyo3?v=142AA0062238');
  assert.match(bad.match(/<h1>[^]*?<\/h1>/)[0], /스토케 요요3[^]*리콜 대상이에요/);
  const at = ['</h1>', 'class="verdict bad"', '바로 사용을 멈추고', 'href="tel:02-6049-4045">전화하기', '문의할 때 쓸 말', ' data-save', 'id="v-stokke-yoyo3"'].map((k) => bad.indexOf(k));
  assert.ok(at.every((n, i) => n > (at[i - 1] ?? 0)), at.join(' '));
  const ready = bad.match(/id="call-stokke-yoyo3"[^>]*>([^]+?)<\/p>/)[1];
  for (const words of ['스토케 요요3', '2024년 10월 28일', '142AA0062238']) assert.ok(ready.includes(words), words);
  const fine = await main('/m/stokke-yoyo3?v=142AA0062239');
  assert.match(fine.match(/<h1>[^]*?<\/h1>/)[0], /공지의 대상 범위 밖이에요/);
  assert.doesNotMatch(fine, /전화하기|문의할 때 쓸 말/);
  // 가려지지 않았으면 적는 칸이 먼저다
  for (const [p, asks] of [['', true], ['?v=142AA', true], ['?v=142AA0062238', false], ['?v=142AA0062239', false]]) assert.equal((await main(`/m/stokke-yoyo3${p}`)).includes('id="ask"'), asks, p);
});

test('번호를 확인한 모델 화면의 제목: 탭과 공유에서 결과가 보인다', async () => {
  const get = await serve(client()), title = async (p) => (await (await get(p)).text()).match(/<title>([^<]+)/)[1];
  assert.equal(await title('/m/stokke-yoyo3?v=142AA0062238'), '스토케 요요3, 리콜 대상이에요 | 누가 그래');
  assert.equal(await title('/m/stokke-yoyo3?v=142AA0062239'), '스토케 요요3, 공지의 대상 범위 밖이에요 | 누가 그래');
  assert.equal(await title('/m/stokke-yoyo3?v=몰라요'), await title('/m/stokke-yoyo3'));
});

test('확인표의 AI 줄: 새 답이 늦어도 파는 사람 화면은 저장해 둔 답으로 바로 나온다', async () => {
  let at = MONDAY, stuck = false;
  const get = await serve(client({ dir: path.join(dir, 'seller'), now: () => at, fetch: (url, init) => (stuck && url.includes('/baby-strollers-best-strollers/') ? new Promise(() => {}) : fetch(url, init)) }));
  await get('/');
  at += 7 * HOUR;
  stuck = true;
  const began = performance.now(), res = await get('/ask/stokke-yoyo3'), band = strip(await res.text());
  assert.ok(performance.now() - began < 1500, '저장해 둔 답이 있는데 끝까지 기다렸다');
  assert.deepEqual([band.said, band.week], [4, '1/4']);
  assert.match(res.headers.get('cache-control'), /no-store/);
});

test('첫 화면: API가 멈추면 저장한 날을 적고, 저장한 값도 없으면 리콜 확인은 된다고 적는다', async () => {
  const api = client({ dir: path.join(dir, 'home-down') });
  await (await serve(api))('/');
  clock += 7 * HOUR;
  fake.state.mode = 'down';
  try {
    // 확인표의 숫자가 이 화면의 첫 AI 답이다. 그 바로 아래, 다른 설명보다 먼저 적는다
    const beside = (page, said) => assert.match(page.replace(/<[^>]+>/g, '').replace(/\s+/g, ' '), new RegExp(`대상인지 보기 .{0,400}${said} (?:확인한 물건은|먼저 파는 사람이)`));
    beside(await (await (await serve(api))('/')).text(), '지금 GenRank에서 답이 오지 않아 \\d+년 \\d+월 \\d+일에 저장해 둔 값을 보여 줘요\\.');
    const cold = await (await (await serve(client({ dir: path.join(dir, 'home-none') })))('/')).text();
    beside(cold, '지금은 AI 답을 불러오지 못했어요\\. 리콜 대상 확인은 지금도 돼요\\.');
    assert.equal(cold.split('지금은 AI 답을 불러오지 못했어요').length, 2, '같은 말을 두 번 한다');
  } finally { fake.state.mode = 'ok'; }
});
