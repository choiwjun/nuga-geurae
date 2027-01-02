import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createClient } from '../src/genrank.js';
import { createApp } from '../src/server.js';
import { pairs } from '../src/recalls.js';
import { countSources } from '../src/sources.js';
import { answersAfterNotice, compareWeeks, countAnswers, sameName, weeksAfterNotice, weeksBefore, weeksCounted } from '../src/weeks.js';
import { startFake } from './fake-genrank.js';

const SLUG = 'baby-strollers-best-strollers';
const FRIDAY = Date.parse('2026-01-09T03:00:00Z');
const SUNDAY = Date.parse('2026-01-10T16:00:00Z'); // 한국 시간으로 1월 11일 일요일 새벽 1시
let fake, dir, n = 0;
const client = (over = {}) => createClient({ key: 'test-key', base: fake.base, dir: path.join(dir, String(n++)), now: () => FRIDAY, ...over });

before(async () => { fake = await startFake(); dir = await mkdtemp(path.join(tmpdir(), 'nuga-weeks-')); });
after(async () => { await fake.close(); await rm(dir, { recursive: true }); });

async function page(api, at = `/q/${SLUG}`) {
  const s = http.createServer(createApp(api));
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  try {
    const res = await fetch(`http://127.0.0.1:${s.address().port}${at}`);
    return { cache: res.headers.get('cache-control'), text: await res.text() };
  } finally { s.closeAllConnections(); s.close(); }
}

test('앞선 세 주의 시작일은 해가 바뀌어도 맞다', () => {
  assert.deepEqual(weeksBefore('2026-01-04'), ['2025-12-28', '2025-12-21', '2025-12-14']);
});

test('이번 주에도 물은 AI의 답만 견주고, 재지 않은 주는 뺀다', async () => {
  const api = client();
  const { data } = await api.results(SLUG);
  const past = await Promise.all(weeksBefore(data.week_start).map(async (w) => (await api.pastResults(SLUG, w)).data));
  assert.equal(past[2], null);
  const t = compareWeeks(data, past);
  assert.deepEqual(t.weeks, [{ week: '2025-12-21', answered: 1 }, { week: '2025-12-28', answered: 2 }, { week: '2026-01-04', answered: 3 }]);
  const yoyo = t.models.find((m) => m.pair.id === 'stokke-yoyo3');
  assert.deepEqual(yoyo.ais, [[], ['Claude', 'Gemini'], ['Claude']]);
  assert.equal(yoyo.count, 2);
  assert.ok(!t.models.some((m) => m.pair.id === 'joolz-aer2-adapter'));
  assert.deepEqual(t.steady.map((x) => x.name), ['첫째']);
  assert.deepEqual(t.fresh.map((x) => x.name), ['둘째', '순위 없음']);
});

test('다르게 적힌 같은 이름은 새 이름으로 세지 않는다', async () => {
  assert.ok(sameName('미마', 'MIMA (미마)'));
  assert.ok(!sameName('가나 (A-100)', '가나 (A-200)'));
  const { data } = await client().results(SLUG);
  const past = { ...data, week_start: '2025-12-28', responses: [{ ...data.responses[0], entities: [{ slug: 'x', name: 'Second (둘째)', rank: 1 }] }] };
  assert.deepEqual(compareWeeks(data, [past]).fresh.map((x) => x.name), ['첫째', '순위 없음']);
});

test('견줄 지난 주가 없으면 견주지 않는다', async () => {
  const { data } = await client().results(SLUG);
  assert.equal(compareWeeks(data, [null, undefined]), null);
  assert.equal(compareWeeks(data, [data]), null);
});

test('질문 화면에 주마다 말한 AI 수가 나온다', async () => {
  const { text, cache } = await page(client());
  assert.match(cache, /max-age=300/);
  assert.match(text, /최근 3주 답과 견주기/);
  assert.match(text, /최근 3주 중 2주 답에 나왔어요/);
  assert.match(text, /<th scope="col">12\/28<\/th>/);
  assert.match(text, /앞선 2주에는 없던 이름 2개/);
});

test('지난 주 답을 못 불러와도 화면은 나오고 그렇다고 적는다', async () => {
  // 이번 주 답을 받고 나면 지난 주 답에 쓸 몫이 남지 않는 한도
  const { text, cache } = await page(client({ perMinute: 2 }));
  assert.equal(cache, 'no-store'); // 다시 열면 바로 새로 보이게
  assert.match(text, /스토케 요요3/);
  assert.match(text, /지난 주 답 3개는 지금 불러오지 못해/);
});

test('지난 주 답은 다시 묻지 않고, 재지 않은 주도 기억한다', async () => {
  let t = FRIDAY;
  const api = client({ now: () => t });
  for (const w of weeksBefore('2026-01-04')) await api.pastResults(SLUG, w);
  const hits = fake.state.hits.length;
  t += 7 * 24 * 3600e3;
  for (const w of weeksBefore('2026-01-04')) await api.pastResults(SLUG, w);
  assert.equal(fake.state.hits.length, hits);
  // 이번 주 답으로 받은 것은 다음 주에 지난주 답으로 쓴다
  await api.results(SLUG);
  const after = fake.state.hits.length;
  assert.equal((await api.pastResults(SLUG, '2026-01-04')).data.week_start, '2026-01-04');
  assert.equal(fake.state.hits.length, after);
});

test('일요일에는 분당 9번까지만 부르고, 지난 주 답은 그 절반까지만 쓴다', async () => {
  const api = client({ now: () => SUNDAY, perMinute: 1000 });
  const before = fake.state.hits.length;
  for (let i = 0; i < 6; i++) await api.pastResults(SLUG, `2025-0${i + 1}-05`).catch(() => {});
  assert.equal(fake.state.hits.length, before + 4);
  for (let i = 0; i < 8; i++) await api.results(`none-${i}`).catch(() => {});
  assert.equal(fake.state.hits.length, before + 9);
});

test('공지 뒤 주 수: 공지 전에 시작한 주와 한 질문이라도 빠진 주는 세지 않는다', () => {
  const pair = { ...pairs[0], notice: { ...pairs[0].notice, announced: '2025-12-15' } };
  const trend = (said) => ({
    weeks: Object.keys(said).map((week) => ({ week, answered: 1 })),
    models: [{ pair, ais: Object.values(said).map((yes) => (yes ? ['Claude'] : [])) }],
  });
  const one = trend({ '2025-12-14': true, '2025-12-21': true, '2025-12-28': false, '2026-01-04': true });
  const two = trend({ '2025-12-21': true, '2025-12-28': true, '2026-01-04': false });
  assert.deepEqual(weeksAfterNotice(pair, [one]), { weeks: 3, seen: 2 });
  assert.deepEqual(weeksAfterNotice(pair, [one, two]), { weeks: 3, seen: 3 });
  assert.deepEqual(weeksAfterNotice(pair, [one, trend({ '2026-01-04': false })]), { weeks: 1, seen: 1 });
  assert.deepEqual(weeksAfterNotice(pair, [one, null]), { weeks: 0, seen: 0 });
  assert.deepEqual(weeksAfterNotice(pair, []), { weeks: 0, seen: 0 });
});

test('근거 글은 주소 꼬리표만 다르면 한 번만 센다', () => {
  const s = (url, status) => ({ url, status });
  assert.deepEqual(
    countSources([s('https://blog.example/2?utm_source=x', 'commission'), s('https://www.blog.example/2/', 'commission'), s('https://shop.example/1', 'seller'), s('깨진 주소', 'not_checked')]),
    { total: 3, seller: 1, commission: 1, checkedNone: 0, notOpened: 0, notChecked: 1 },
  );
});

test('합계를 푼 화면의 모델 표: 공지 뒤 몇 주나 나왔는지와 근거 글을 쓴 곳이 나온다', async () => {
  const { text: whole, cache } = await page(client({ perMinute: 1000 }), '/reach'), text = whole.slice(whole.indexOf('id="models"'));
  assert.match(text, /리콜 공지 뒤 최근 3주 중 2주 답에 나왔어요/);
  assert.match(text.replace(/<[^>]+>/g, ''), /근거 글 2개: 파는 곳·만든 회사 1, 수수료 안내 0, 확인 전 1/);
  assert.match(text, /이번 주 답에는 <b>모델 1개<\/b>가/);
  const [, total, warned] = whole.replace(/<[^>]+>/g, '').match(/말한 AI 답 (\d+)개 중 리콜을 함께 말한 답은 (\d+)개/);
  assert.equal(Number(warned), 0);
  assert.ok(Number(total) > 0);
  assert.ok(!text.includes('주 내내'));
  assert.match(cache, /public/);
});

test('첫 화면과 합계를 푼 화면: 지난 주 답을 못 불러오면 주 수를 적지 않고 그렇다고 적는다', async () => {
  const api = client();
  api.pastResults = async () => { throw new Error('x'); };
  for (const p of ['/', '/reach']) {
    const { text, cache } = await page(api, p);
    assert.ok(!text.includes('리콜 공지 뒤 최근'), p);
    assert.match(text, /주 수는 모두 받은 주만, 답 수는 받은 답만 셌어요/, p);
    assert.equal(cache, 'no-store', p);
  }
});

test('리콜과 라벨 번호를 말한 답 세기: 공지 뒤 답만, 모델을 말한 답만, 두 모델을 말한 답은 한 번만', () => {
  const [yoyo, dragonfly] = ['stokke-yoyo3', 'bugaboo-dragonfly'].map((id) => ({ ...pairs.find((p) => p.id === id) }));
  yoyo.notice = { ...yoyo.notice, announced: '2025-12-28' };
  const answer = (week_start, ...texts) => ({
    week_start, models: [], question: { slug: 'q', text: '질문', categories: ['products-baby-strollers'] },
    responses: texts.map((response_text, i) => ({ model_id: ['anthropic/claude-haiku-5.5', 'google/gemini-3.5-flash-lite', 'openai/gpt-6-luna'][i], response_text, status: 'ok', entities: [], citations: [] })),
  });
  const rounds = [
    answer('2026-01-04', '스토케 요요3와 부가부 드래곤플라이를 권합니다.', '스토케 요요3는 회수 공지가 있으니 일련번호를 확인하세요.', '리콜을 확인하세요.'),
    answer('2025-12-28', '스토케 요요3를 권합니다.'),
  ];
  const own = answersAfterNotice(yoyo, rounds);
  assert.deepEqual(own.map((a) => [a.week, a.ai, a.warned, a.label]), [['2026-01-04', 'Claude', false, false], ['2026-01-04', 'Gemini', true, true]]);
  assert.deepEqual(countAnswers([own, answersAfterNotice(dragonfly, rounds)]), { total: 2, warned: 1, label: 1 });
  // 공지가 나온 12월 28일 주는 빼고 센다. 질문 둘이 같은 주에 답해도 한 주다
  assert.deepEqual([yoyo, dragonfly].map((pair) => weeksCounted(pair, [...rounds, rounds[0]])), [1, 2]);
});
